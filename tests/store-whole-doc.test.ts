import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * A partial write advances the version without re-reading the collections it did
 * not touch. Writing a whole document from that state passes the version check
 * and erases every row another isolate added to those collections, which is how
 * members' watchlists, watch history and shop claims were lost while their
 * accounts survived. The optimistic branch is therefore gated on the copy being
 * the whole document, not merely on a version being known.
 */
describe('optimistic whole-document writes', () => {
let db: typeof import('$lib/server/db');
let dir: string;

beforeAll(async () => {
delete process.env.DATABASE_URL;
process.env.REANIME_TEST_STORE = '1';
dir = mkdtempSync(join(tmpdir(), 'reanime-whole-doc-'));
process.env.REANIME_DATA_DIR = dir;
db = await import('$lib/server/db');
await db.initStore();
});

afterEach(() => {
process.env.REANIME_DATA_DIR = dir;
});

it('refuses the cached-copy shortcut when the version is unknown', () => {
expect(db.mayWriteOptimistically(true, 0, true)).toBe(false);
});

it('refuses it when the cached copy is not the whole document', () => {
expect(db.mayWriteOptimistically(true, 412, false)).toBe(false);
});

it('allows it only for a whole document at a known version', () => {
expect(db.mayWriteOptimistically(true, 412, true)).toBe(true);
expect(db.mayWriteOptimistically(false, 412, true)).toBe(false);
});

it('treats a freshly loaded document as whole', () => {
db.db();
expect(db.storeWholeDocCurrent()).toBe(true);
});

it('keeps rows a save wrote', async () => {
const store = db.db();
const before = store.watchlist.length;
store.watchlist.push({
user_id: 'probe-user',
anime_id: 'probe-title',
status: 'Watching',
added_at: new Date().toISOString()
} as never);
db.save();
await db.flush();
expect(db.db().watchlist.length).toBe(before + 1);
});

it('cleanup', () => {
rmSync(dir, { recursive: true, force: true });
});
});
