#!/usr/bin/env node
/**
 * CloudHub v1 → v2 parity migration.
 *
 * v1 (4kun.top, project xddljjtxbssmyyzvhxcm) is READ ONLY: this script only
 * issues SELECTs against it, through the Supabase Management API.
 * v2 (ch.4kun.top, SUPABASE_V2_PROJECT_REF) receives the transformed rows.
 *
 * Everything the v2 UI renders is produced here: users (cosmetics, level),
 * watchlist, comments keyed by v2 anime_id, votes, notifications with actor,
 * friendships, shop stock (incl. the Fallen Angel set), ownership, and the
 * credit/XP ledgers. Shards and level come straight from v1's own SQL functions
 * so the leaderboard order matches v1 exactly.
 *
 * Usage:
 *   SUPABASE_ACCESS_TOKEN=... SUPABASE_V2_ACCESS_TOKEN=... \
 *   SUPABASE_V2_PROJECT_REF=... node scripts/migrate-v1-parity.mjs [--dry]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { Client } from 'pg';

const V1_REF = 'xddljjtxbssmyyzvhxcm';
const V2_REF = process.env.SUPABASE_V2_PROJECT_REF;
const V1_TOKEN = process.env.SUPABASE_ACCESS_TOKEN;
const V2_TOKEN = process.env.SUPABASE_V2_ACCESS_TOKEN;
const DRY = process.argv.includes('--dry');

if (!V2_REF || !V1_TOKEN || !V2_TOKEN) {
        console.error('need SUPABASE_ACCESS_TOKEN, SUPABASE_V2_ACCESS_TOKEN, SUPABASE_V2_PROJECT_REF');
        process.exit(2);
}

async function sql(ref, token, query) {
        const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ query })
        });
        const text = await res.text();
        if (!res.ok) throw new Error(`${ref} ${res.status}: ${text.slice(0, 300)}`);
        try {
                return JSON.parse(text);
        } catch {
                return text;
        }
}

const q = async (query) => sql(V1_REF, V1_TOKEN, query);

// v2 writes go through the app's own pooler connection: the Management API token
// is read-only, so the document is written with DATABASE_URL (same role the app
// uses) and the whole migration runs in one transaction.
let pgClient = null;
async function pg() {
        if (!pgClient) {
                const raw = process.env.DATABASE_URL;
                if (!raw) throw new Error('DATABASE_URL is required for writes');
                const url = new URL(raw);
                url.searchParams.delete('sslmode');
                pgClient = new Client({ connectionString: url.toString(), ssl: { rejectUnauthorized: false } });
                await pgClient.connect();
        }
        return pgClient;
}
const w = async (query) => (await pg()).query(query);

// ---------------------------------------------------------------- load v1 ---
console.log('reading v1…');
const [profiles, watchlist, comments, votes, notifs, friends, xpEvents, credits, inventory, catalogItems, catalogOwn, titleOwn, _titles, shopItems, follows, favorites] =
        await Promise.all([
                q(`select * from public.profiles order by created_at`),
                q(`select * from public.watchlist`),
                q(`select * from public.comments`),
                q(`select * from public.comment_votes`),
                q(`select * from public.notifications order by id`),
                q(`select * from public.friendships`),
                q(`select * from public.xp_events order by occurred_at`),
                q(`select * from public.credit_ledger order by created_at`),
                q(`select * from public.user_inventory`),
                q(`select * from public.catalog_items`),
                q(`select * from public.catalog_ownership`),
                q(`select * from public.title_ownership`),
                q(`select * from public.titles`),
                q(`select * from public.shop_items`),
                q(`select * from public.follows`),
                q(`select * from public.profile_favorites`)
        ]);
const shardRows = await q(`select p.id, public.shards_breakdown(p.id) shards,
        public.level_from_xp(coalesce(p.xp_total,0)) lvl
        from public.profiles p`);
console.log(`  users=${profiles.length} watchlist=${watchlist.length} comments=${comments.length} votes=${votes.length} notifs=${notifs.length} credits=${credits.length} xp=${xpEvents.length}`);

const shardsById = new Map(shardRows.map((r) => [r.id, { ...r.shards, level: r.lvl }]));

// ------------------------------------------------------------- anime map ---
const catalog = JSON.parse(readFileSync('data/catalog.json', 'utf8')).anime;
const search = JSON.parse(readFileSync('data/search-catalog.json', 'utf8')).anime;
const inCatalog = new Set(catalog.map((a) => a.anime_id));
const alToId = new Map();
for (const a of search) if (a.anilist_id && !alToId.has(a.anilist_id)) alToId.set(a.anilist_id, a.anime_id);
for (const a of catalog) if (a.anilist_id) alToId.set(a.anilist_id, a.anime_id);
const searchByAl = new Map(search.map((a) => [a.anilist_id, a]));

const needed = new Set();
for (const wl of watchlist) needed.add(wl.anilist_id);
for (const c of comments) needed.add(c.anilist_id);
for (const n of notifs) {
        const m = /[?&]id=(\d+)/.exec(n.link ?? '');
        if (m) needed.add(Number(m[1]));
}

// Resolve ids missing from both catalog and search via AniList.
const missing = [...needed].filter((id) => id && !alToId.has(id));
if (missing.length) {
        console.log(`  resolving ${missing.length} ids via AniList…`);
        for (let i = 0; i < missing.length; i += 50) {
                const chunk = missing.slice(i, i + 50);
                const res = await fetch('https://graphql.anilist.co', {
                        method: 'POST',
                        headers: { 'content-type': 'application/json' },
                        body: JSON.stringify({
                                query: `query($ids:[Int]){Page(perPage:50){media(id_in:$ids,type:ANIME){
                                        id title{romaji english native} coverImage{large medium color}
                                        bannerImage format status genres season seasonYear episodes duration
                                        averageScore popularity}}}`,
                                variables: { ids: chunk }
                        })
                });
                const body = await res.json().catch(() => null);
                for (const m of body?.data?.Page?.media ?? []) {
                        const slug = `v1-${m.id}`;
                        alToId.set(m.id, slug);
                        searchByAl.set(m.id, {
                                anime_id: slug,
                                anilist_id: m.id,
                                title: { english: m.title.english ?? m.title.romaji, native: m.title.native ?? '', romaji: m.title.romaji },
                                cover_image: { color: m.coverImage?.color ?? '#1a1a1a', large: m.coverImage?.large ?? '', medium: m.coverImage?.medium ?? '' },
                                banner_image: m.bannerImage ?? '',
                                format: m.format ?? 'TV',
                                status: m.status ?? 'FINISHED',
                                genres: m.genres ?? [],
                                season: m.season ?? '',
                                season_year: m.seasonYear ?? 0,
                                episodes: m.episodes ?? 0,
                                duration: m.duration ?? 0,
                                average_score: m.averageScore ?? 0,
                                popularity: m.popularity ?? 0
                        });
                }
                await new Promise((r) => setTimeout(r, 700));
        }
}

// Extra anime (not in catalog.json) the app must resolve for cards and pages.
const extra = [];
for (const id of needed) {
        const animeId = alToId.get(id);
        if (!animeId || inCatalog.has(animeId)) continue;
        const s = searchByAl.get(id);
        if (!s) continue;
        extra.push({
                anime_id: animeId,
                anilist_id: id,
                mal_id: 0,
                title: s.title,
                description: '',
                cover_image: s.cover_image ?? { color: '#1a1a1a', large: '', medium: '' },
                banner_image: s.banner_image ?? '',
                clearart: '',
                format: s.format ?? 'TV',
                status: s.status ?? 'FINISHED',
                raw_status: s.status ?? 'FINISHED',
                genres: s.genres ?? [],
                season: s.season ?? '',
                season_year: s.season_year ?? 0,
                episodes: s.episodes ?? 0,
                duration: String(s.duration ?? ''),
                subbed: 0,
                dubbed: 0,
                average_score: s.average_score ?? 0,
                mal_score: 0,
                popularity: s.popularity ?? 0,
                rating: '',
                can_watch: false,
                can_request: true,
                studios: [],
                next_airing: null
        });
}
if (!DRY) {
        writeFileSync('data/v1-extra-anime.json', JSON.stringify(extra, null, 0));
        console.log(`  wrote data/v1-extra-anime.json (${extra.length} titles)`);
}

const animeIdFor = (anilist) => alToId.get(anilist) ?? null;

// ------------------------------------------------------------- transform ---
const STATUS = { plan: 'Planning', planning: 'Planning', watching: 'Watching', completed: 'Completed', paused: 'Paused', dropped: 'Dropped', rewatching: 'Rewatching' };
const norm = (s) => {
        if (!s) return null;
        const k = String(s).toLowerCase().trim();
        if (STATUS[k]) return STATUS[k];
        if (k.startsWith('{')) {
                try {
                        return STATUS[String(JSON.parse(k).status).toLowerCase()] ?? null;
                } catch {
                        return null;
                }
        }
        return null;
};
const iso = (v) => (v ? new Date(v).toISOString() : new Date().toISOString());

const users = profiles.filter((p) => p.username);

// current v2 users, so passwords/sessions survive
const curDocRows = await w(`select doc from reanime.state where id='main'`);
const curDoc = curDocRows.rows[0].doc;
const curUsers = new Map((curDoc.users ?? []).map((u) => [u.id, u]));

const ownedTitles = new Map();
for (const t of titleOwn) {
        if (!ownedTitles.has(t.user_id)) ownedTitles.set(t.user_id, []);
        ownedTitles.get(t.user_id).push(t.title_id);
}
const equippedFrame = new Map();
for (const ui of inventory) {
        if (!ui.equipped) continue;
        const item = shopItems.find((s) => s.id === ui.item_id);
        if (item && item.type === 'frame' && item.image_url) equippedFrame.set(ui.user_id, item.image_url);
}
const ownerBadge = new Set(inventory.filter((ui) => shopItems.find((s) => s.id === ui.item_id)?.type === 'badge').map((ui) => ui.user_id));

const outUsers = users.map((p) => {
        const prev = curUsers.get(p.id) ?? {};
        const shards = shardsById.get(p.id) ?? {};
        const owned = ownedTitles.get(p.id) ?? [];
        const title1 = p.title_id ?? owned[0] ?? '';
        const title2 = p.title_id_2 ?? owned.find((t) => t !== title1) ?? '';
        const frame = equippedFrame.get(p.id) ?? prev.avatarFrame ?? '';
        const badges = Array.isArray(p.badges) && p.badges.length ? p.badges : [];
        if (ownerBadge.has(p.id) && !badges.includes('Owner')) badges.push('Owner');
        if (p.is_donator && !badges.includes('DONATOR')) badges.push('DONATOR');
        return {
                ...prev,
                id: p.id,
                username: p.username,
                email: prev.email ?? '',
                password: prev.password ?? '',
                role: p.is_admin ? 'Admin' : prev.role ?? 'User',
                created_at: iso(p.created_at),
                xp: Number(p.xp_total ?? 0),
                level: Number(shards.level ?? 1),
                selenite: Number(p.credits ?? 0),
                pfp: prev.pfp || p.avatar_url || '',
                banner: prev.banner || p.banner_url || '',
                bio: p.bio ?? prev.bio ?? '',
                display_name: p.display_name || p.username,
                avatarFrame: frame,
                nameplate: p.nameplate_id || prev.nameplate || '',
                profileEffect: p.effect_id || prev.profileEffect || '',
                title: title1,
                title2,
                isPrivate: Boolean(p.hidden),
                showOnlineStatus: p.show_active_status !== false,
                settings: {
                        ...(prev.settings ?? {}),
                        publicWatchlist: p.show_watchlist !== false,
                        watchlistVisibility: p.show_watchlist === false ? 'private' : 'public',
                        watchingVisibility: p.show_current_watching === false ? 'private' : 'public',
                        notifFriends: p.notify_friend_requests !== false,
                        friendActivity: p.notify_follow_activity !== false,
                        showComments: true
                },
                banned: Boolean(p.status === 'banned'),
                ban_reason: p.ban_reason ?? prev.ban_reason,
                badges,
                streak: Number(p.current_streak ?? 0),
                last_claim: p.last_claim_date ?? prev.last_claim ?? null,
                claimed_quests: prev.claimed_quests ?? [],
                last_seen: p.last_seen ? iso(p.last_seen) : (prev.last_seen ?? null),
                shards: { ...shards, total: Number(shards.total ?? 0) }
        };
});
const userIds = new Set(outUsers.map((u) => u.id));
const byName = new Map();
for (const u of outUsers) {
        byName.set(u.username.toLowerCase(), u);
        byName.set(String(u.display_name ?? '').toLowerCase(), u);
}

const outWatchlist = [];
for (const wl of watchlist) {
        const status = norm(wl.status);
        const animeId = animeIdFor(wl.anilist_id);
        if (!status || !animeId || !userIds.has(wl.user_id)) continue;
        outWatchlist.push({
                user_id: wl.user_id,
                anime_id: animeId,
                status,
                score: Number(wl.score ?? 0),
                progress: Number(wl.progress_ep ?? 0),
                rewatch_count: 0,
                notes: '',
                is_private: false,
                added_at: iso(wl.updated_at),
                updated_at: iso(wl.updated_at)
        });
}

const commentIdSet = new Set(comments.map((c) => c.id));
const outComments = [];
for (const c of comments) {
        const animeId = animeIdFor(c.anilist_id);
        if (!animeId) continue;
        const ep = Number(c.episode ?? 0);
        outComments.push({
                id: c.id,
                target_type: ep > 0 ? 'episode' : 'anime',
                target_id: ep > 0 ? `${animeId}:${ep}` : animeId,
                user_id: c.user_id,
                body: c.body,
                parent_id: c.parent_id ?? null,
                likes: Number(c.upvotes ?? 0),
                dislikes: Number(c.downvotes ?? 0),
                created_at: iso(c.created_at),
                pinned: false,
                hidden: false,
                spoiler: false,
                edited_at: c.updated_at && c.updated_at !== c.created_at ? iso(c.updated_at) : undefined,
                source_id: c.id
        });
}

const outVotes = votes
        .filter((v) => commentIdSet.has(v.comment_id))
        .map((v) => ({ user_id: v.user_id, target_type: 'comment', target_id: v.comment_id, direction: v.value >= 0 ? 1 : -1, at: iso(v.created_at) }));

const FOLDER = { comment: 'community', follow_activity: 'community', follow: 'friends', friend_request: 'friends', party: 'friends', system: 'system', episode: 'anime', shards: 'system' };
function actorOf(n) {
        const text = `${n.title ?? ''} ${n.message ?? ''} ${n.body ?? ''}`;
        for (const u of outUsers) {
                if (u.id === n.user_id) continue;
                const names = [u.username, u.display_name].filter(Boolean);
                if (names.some((nm) => text.toLowerCase().includes(String(nm).toLowerCase()))) return u.id;
        }
        const m = /\/profile\/([^/?#]+)/.exec(n.link ?? '');
        if (m) {
                const hit = byName.get(decodeURIComponent(m[1]).toLowerCase());
                if (hit) return hit.id;
        }
        return null;
}
function hrefOf(link) {
        if (!link) return '/';
        const profile = /^\/profile\/([^/?#]+)/.exec(link);
        if (profile) return `/@${profile[1]}`;
        const watch = /^\/watch\?id=(\d+)(?:&ep=(\d+))?/.exec(link);
        if (watch) {
                const id = animeIdFor(Number(watch[1]));
                return id ? `/watch/${id}${watch[2] ? `?ep=${watch[2]}` : ''}` : '/';
        }
        return link;
}
const outNotifs = notifs
        .filter((n) => userIds.has(n.user_id))
        .map((n) => ({
                id: `v1-${n.id}`,
                user_id: n.user_id,
                folder: FOLDER[n.type] ?? 'system',
                title: n.title ?? '',
                body: n.message || n.body || '',
                href: hrefOf(n.link),
                created_at: iso(n.created_at),
                read: Boolean(n.read),
                image: n.image || null,
                actor_id: actorOf(n)
        }));

const seenPair = new Set();
const outFriends = [];
for (const f of friends) {
        if (!userIds.has(f.user_id) || !userIds.has(f.friend_id)) continue;
        const key = [f.user_id, f.friend_id].sort().join('|');
        if (seenPair.has(key)) continue;
        seenPair.add(key);
        outFriends.push({ id: f.id, from_id: f.user_id, to_id: f.friend_id, status: f.status === 'accepted' ? 'accepted' : 'pending', created_at: iso(f.created_at) });
}

const outFollows = follows
	.filter((f) => userIds.has(f.follower_id) && userIds.has(f.following_id))
	.map((f) => ({ follower_id: f.follower_id, following_id: f.following_id, at: iso(f.created_at) }));

const outFavorites = favorites
	.filter((f) => userIds.has(f.user_id))
	.map((f) => ({
		user_id: f.user_id,
		anilist_id: f.anilist_id,
		title: f.title,
		cover: f.cover_image,
		position: Number(f.position ?? 0),
		at: iso(f.created_at)
	}));

const CREDIT_LABEL = { watch: 'Watched episode', manga: 'Read chapter', streak: 'Daily streak', purchase: 'Shop purchase', admin: 'Admin adjustment', transfer_in: 'Credits received', transfer_out: 'Credits sent', bounty: 'Weekly bounty', race_stake: 'Race stake', race_win: 'Race win', sale: 'Item sale', grant: 'Grant', invite: 'Invite reward' };
const outAura = credits
        .filter((c) => userIds.has(c.user_id))
        .map((c) => ({ user_id: c.user_id, key: `credit:${c.id}`, amount: Number(c.amount), reason: c.description || CREDIT_LABEL[c.kind] || c.kind, at: iso(c.created_at) }));

const XP_LABEL = { chapter: 'Chapter read', social: 'Social activity', streak: 'Daily streak', series: 'Series completed', episode: 'Episode watched' };
const outXp = xpEvents
        .filter((x) => userIds.has(x.user_id))
        .map((x) => ({ user_id: x.user_id, key: `xpevent:${x.id}`, amount: Number(x.amount), reason: XP_LABEL[x.kind] || x.kind, at: iso(x.occurred_at) }));

// shop stock: v1 built-in cosmetics + community frames/badges
const outShop = [];
for (const c of catalogItems) {
        outShop.push({
                id: c.id,
                type: c.kind === 'effect' ? 'profile_effect' : c.kind === 'nameplate' ? 'nameplate' : c.kind,
                name: c.name,
                description: c.description ?? '',
                price: Number(c.price ?? 0),
                rarity: String(c.rarity ?? 'common').toLowerCase(),
                seasonId: 'v1'
        });
}
for (const s of shopItems) {
        outShop.push({
                id: s.id,
                type: s.type === 'badge' ? 'frame' : s.type,
                name: s.name,
                description: s.description ?? '',
                price: Number(s.price ?? 0),
                rarity: 'common',
                seasonId: 'v1-community',
                // Community frames are copied into static/shop-frames at build; serve
                // them from our own deployment, never the v1 storage host.
                image: s.image_url ? `/shop-frames/${basename(new URL(s.image_url).pathname)}` : null
        });
}
const claims = [];
for (const o of catalogOwn) if (userIds.has(o.user_id)) claims.push({ user_id: o.user_id, item_id: o.item_id, at: iso(o.purchased_at) });
for (const ui of inventory) if (userIds.has(ui.user_id)) claims.push({ user_id: ui.user_id, item_id: ui.item_id, at: iso(ui.purchased_at) });

console.log(`  → users=${outUsers.length} watchlist=${outWatchlist.length} comments=${outComments.length} votes=${outVotes.length} notifs=${outNotifs.length} friends=${outFriends.length} credits=${outAura.length} xp=${outXp.length} shop=${outShop.length} claims=${claims.length}`);
if (DRY) {
        console.log('dry run — nothing written');
        process.exit(0);
}

// ----------------------------------------------------------------- write ---
const dollar = (json) => `$MIG$${JSON.stringify(json)}$MIG$::jsonb`;
async function setArray(col, arr) {
        const CHUNK = 1200;
        if (arr.length <= CHUNK) {
                await w(`update reanime.state set doc = jsonb_set(doc, '{${col}}', ${dollar(arr)}), version = version + 1, updated_at = now() where id='main'`);
                return;
        }
        // Build in place so a 6000-row ledger never becomes one oversized statement.
        await w(`update reanime.state set doc = jsonb_set(doc, '{${col}}', '[]'::jsonb), version = version + 1 where id='main'`);
        for (let i = 0; i < arr.length; i += CHUNK) {
                const part = arr.slice(i, i + CHUNK);
                await w(`update reanime.state set doc = jsonb_set(doc, '{${col}}', (doc->'${col}') || ${dollar(part)}), version = version + 1 where id='main'`);
        }
}

console.log('writing v2…');
const client = await pg();
await client.query('begin');
try {
        await setArray('users', outUsers);
        await setArray('watchlist', outWatchlist);
        await setArray('comments', outComments);
        await setArray('votes', outVotes);
        await setArray('notifications', outNotifs);
        await setArray('friendships', outFriends);
        await setArray('follows', outFollows);
        await setArray('favorites', outFavorites);
        await setArray('aura_awards', outAura);
        await setArray('xp_awards', outXp);
        await setArray('shop', outShop);
        await setArray('shop_claims', claims);
        await client.query('commit');
} catch (err) {
        await client.query('rollback');
        throw err;
} finally {
        await client.end();
}
console.log('done.');
