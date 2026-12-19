import './isolate-data-dir';
import { describe, it, expect } from 'vitest';
import { diffDoc, applyDelta, type DB } from '../src/lib/server/db';

/**
 * These exercise the write path without Postgres: a diff is taken against the
 * document an instance last saw, then replayed onto what another instance
 * committed in the meantime. Every case here is a shape the old whole-document
 * merge got wrong — rows without an `id` were dropped outright.
 */

const empty = (over: Partial<Record<string, any>> = {}) =>
        ({
                users: [],
                sessions: [],
                progress: [],
                watchlist: [],
                comments: [],
                posts: [],
                notifications: [],
                friendships: [],
                messages: [],
                rooms: [],
                tickets: [],
                requests: [],
                chat: [],
                level_events: [],
                shop_claims: [],
                lists: [],
                invites: [],
                shop: [],
                quests: [],
                media: [],
                news_views: [],
                votes: [],
                site: { notice: { enabled: false, message: '' } },
                ...over
        }) as unknown as DB;

const rebase = (base: DB, local: DB, remote: DB) => applyDelta(remote, diffDoc(base, local));

describe('sessions survive a concurrent write', () => {
        it('keeps the session this instance created next to one another instance created', () => {
                const base = empty();
                const local = empty({
                        sessions: [{ token: 'mine', user_id: 'u1', created_at: '2026-01-01T00:00:00Z' }]
                });
                const remote = empty({
                        sessions: [{ token: 'theirs', user_id: 'u2', created_at: '2026-01-01T00:00:01Z' }]
                });
                const merged = rebase(base, local, remote);
                expect(merged.sessions.map((s) => s.token).sort()).toEqual(['mine', 'theirs']);
        });

        it('does not duplicate a session that already landed', () => {
                const row = { token: 'mine', user_id: 'u1', created_at: '2026-01-01T00:00:00Z' };
                const base = empty();
                const local = empty({ sessions: [row] });
                const merged = rebase(base, local, empty({ sessions: [row] }));
                expect(merged.sessions).toHaveLength(1);
        });
});

describe('votes survive a concurrent write', () => {
        it('keeps both votes and their direction', () => {
                const base = empty();
                const local = empty({
                        votes: [{ user_id: 'u1', target_type: 'comment', target_id: 'c1', direction: 1, at: 't' }]
                });
                const remote = empty({
                        votes: [{ user_id: 'u2', target_type: 'comment', target_id: 'c1', direction: -1, at: 't' }]
                });
                const merged = rebase(base, local, remote);
                expect(merged.votes).toHaveLength(2);
                expect(merged.votes.find((v) => v.user_id === 'u1')?.direction).toBe(1);
        });

        it('applies a flip over the committed vote', () => {
                const before = { user_id: 'u1', target_type: 'comment', target_id: 'c1', direction: 1, at: 't1' };
                const after = { ...before, direction: -1, at: 't2' };
                const base = empty({ votes: [before] });
                const local = empty({ votes: [after] });
                const remote = empty({ votes: [before] });
                const merged = rebase(base, local, remote);
                expect(merged.votes).toHaveLength(1);
                expect(merged.votes[0].direction).toBe(-1);
        });

        it('removes the row when a vote is cleared', () => {
                const before = { user_id: 'u1', target_type: 'comment', target_id: 'c1', direction: 1, at: 't1' };
                const merged = rebase(empty({ votes: [before] }), empty({ votes: [] }), empty({ votes: [before] }));
                expect(merged.votes).toHaveLength(0);
        });
});

describe('watchlist status updates stick', () => {
        const entry = (status: string) => ({
                user_id: 'u1',
                anime_id: 'a1',
                status,
                score: 0,
                progress: 0,
                rewatch_count: 0,
                notes: '',
                is_private: false,
                added_at: '2026-01-01T00:00:00Z',
                updated_at: '2026-01-01T00:00:00Z'
        });

        it('overwrites the committed row instead of keeping the old status', () => {
                const base = empty({ watchlist: [entry('WATCHING')] });
                const local = empty({ watchlist: [entry('PLANNING')] });
                const remote = empty({ watchlist: [entry('WATCHING')] });
                const merged = rebase(base, local, remote);
                expect(merged.watchlist).toHaveLength(1);
                expect((merged.watchlist[0] as any).status).toBe('PLANNING');
        });

        it('keeps a row another instance added', () => {
                const base = empty();
                const local = empty({ watchlist: [entry('PLANNING')] });
                const remote = empty({
                        watchlist: [{ ...entry('WATCHING'), user_id: 'u2', anime_id: 'a2' }]
                });
                const merged = rebase(base, local, remote);
                expect(merged.watchlist).toHaveLength(2);
        });
});

describe('account settings land on an existing user row', () => {
        const user = (settings: Record<string, unknown>) => ({
                id: 'u1',
                username: 'owner',
                email: 'o@example.com',
                settings
        });

        it('writes the changed branch of the row', () => {
                const base = empty({ users: [user({ showComments: false, skipIntro: true })] });
                const local = empty({ users: [user({ showComments: true, skipIntro: true })] });
                const remote = empty({ users: [user({ showComments: false, skipIntro: true })] });
                const merged = rebase(base, local, remote);
                expect((merged.users[0] as any).settings.showComments).toBe(true);
        });
});

describe('document shape', () => {
        it('reports an untouched document as empty', () => {
                const doc = empty();
                expect(diffDoc(doc, doc).empty).toBe(true);
        });

        it('applies a top-level object change', () => {
                const base = empty();
                const local = empty({ site: { notice: { enabled: true, message: 'hi' } } });
                const merged = rebase(base, local, base);
                expect((merged as any).site.notice.message).toBe('hi');
        });

        it('handles a collection the local document introduced', () => {
                const base = empty();
                const local = empty({ aura_awards: [{ id: 'x', amount: 1 }] });
                const merged = applyDelta(base, diffDoc(base, local));
                expect((merged as any).aura_awards).toHaveLength(1);
        });
});
