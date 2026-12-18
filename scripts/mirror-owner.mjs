/**
 * Mirror the owner's real reanime.cz account into this deployment's database.
 *
 * The capture directory holds JSON bodies recorded from the live site while
 * signed in (see docs/harness/PROFILE_MIRROR.md). The password is read from the
 * environment and only its scrypt hash is stored, in the same `salt:hash`
 * format src/lib/server/db.ts writes.
 *
 *   CAPTURE_DIR=.tmp/up/account REANIME_OWNER_PASSWORD=… node scripts/mirror-owner.mjs
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes, scryptSync } from 'node:crypto';

const dir = process.env.CAPTURE_DIR ?? '.tmp/up/account';
const password = process.env.REANIME_OWNER_PASSWORD ?? '';
if (!password) {
console.error('set REANIME_OWNER_PASSWORD');
process.exit(1);
}
const dbPath = join(process.env.REANIME_DATA_DIR ?? 'data/runtime', 'db.json');
const body = (file) => {
const path = join(dir, file);
if (!existsSync(path)) {
console.error(`missing capture ${path}`);
process.exit(1);
}
return JSON.parse(JSON.parse(readFileSync(path, 'utf8')).body);
};
const hash = (value) => {
const salt = randomBytes(16).toString('hex');
return `${salt}:${scryptSync(value, salt, 32).toString('hex')}`;
};
const uid = (bytes = 10) => randomBytes(bytes).toString('hex');

const account = body('full_api_v1_user.json').user;
const settings = body('full_api_v1_user_settings.json');
const watchlist = body('full_api_v1_watchlist_limit_50.json');
const continueRows = body('full_api_v1_watch_continue_limit_50.json').data ?? [];

const statuses = {
WATCHING: 'Watching',
REWATCHING: 'Rewatching',
COMPLETED: 'Completed',
PLANNING: 'Planning',
PAUSED: 'Paused',
DROPPED: 'Dropped'
};

const db = JSON.parse(readFileSync(dbPath, 'utf8'));
const template = db.users[0];
const existing = db.users.find((u) => u.email.toLowerCase() === account.email.toLowerCase());
const user = existing ?? {
...template,
id: account.id,
username: account.username,
email: account.email,
created_at: account.joinDate,
xp: 0,
level: 1,
selenite: 250,
bio: '',
badges: ['newcomer'],
streak: 0,
last_claim: null,
claimed_quests: [],
settings: template.settings
};
Object.assign(user, {
id: account.id,
username: account.username,
email: account.email,
password: hash(password),
role: account.role === 'Admin' ? 'Admin' : 'User',
created_at: account.joinDate,
xp: Number(process.env.REANIME_OWNER_XP ?? 109500),
level: Number(process.env.REANIME_OWNER_LEVEL ?? 23),
email_verified: true,
bio: account.bio ?? '',
display_name: account.displayName ?? '',
website: account.website ?? '',
isPrivate: Boolean(account.isPrivate),
showOnlineStatus: Boolean(account.showOnlineStatus),
settings: { ...template.settings, ...settings }
});
if (!existing) db.users.push(user);

db.watchlist = db.watchlist.filter((row) => row.user_id !== user.id);
for (const row of watchlist.results ?? []) {
const animeId = row.animeId ?? row.anime?.anime_id;
const seen = continueRows.find((c) => (c.animeId ?? c.anime?.anime_id) === animeId);
db.watchlist.push({
user_id: user.id,
anime_id: animeId,
status: statuses[row.folder ?? row.viewerFolder] ?? 'Planning',
score: 0,
progress: seen ? Math.max(0, Number(seen.episodeId) || 0) : 0,
rewatch_count: 0,
notes: row.notes ?? '',
is_private: false,
added_at: row.createdAt ?? new Date().toISOString(),
updated_at: row.lastUpdated ?? new Date().toISOString()
});
}

db.progress = db.progress.filter((row) => row.user_id !== user.id);
for (const row of continueRows) {
db.progress.push({
id: uid(8),
user_id: user.id,
anime_id: row.animeId ?? row.anime?.anime_id,
episode_id: String(row.episodeId ?? '1'),
current_time: Number(row.currentTime) || 0,
duration: Number(row.duration) || 0,
server: row.server ?? 'HD-1',
language: row.language === 'dub' ? 'dub' : 'sub',
updated_at: row.lastUpdated ?? new Date().toISOString()
});
}

writeFileSync(dbPath, JSON.stringify(db, null, 2));
console.log(
`mirrored ${user.username} (${user.email}) lvl ${user.level} · ${db.watchlist.filter((w) => w.user_id === user.id).length} watchlist · ${db.progress.filter((p) => p.user_id === user.id).length} progress rows`
);
