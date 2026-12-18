/**
 * Creates or updates the admin account in this deployment's store.
 *
 *   DATABASE_URL=... node scripts/create-admin.mjs
 *
 * Reads ADMIN_EMAIL / ADMIN_USERNAME / ADMIN_PASSWORD when set, otherwise uses
 * admin@reanime.local / admin and generates a password. The store must already
 * exist: load the site once so the seed document is written.
 */
import { randomBytes, scryptSync } from 'node:crypto';
import { Pool } from 'pg';

const url = process.env.DATABASE_URL;
if (!url) {
console.error('DATABASE_URL is required');
process.exit(1);
}

const SCHEMA = process.env.PG_SCHEMA ?? 'reanime';
const email = (process.env.ADMIN_EMAIL ?? 'admin@reanime.local').trim().toLowerCase();
const username = (process.env.ADMIN_USERNAME ?? 'admin').trim();
const password = process.env.ADMIN_PASSWORD ?? randomBytes(15).toString('base64url');

const hash = (pw) => {
const salt = randomBytes(16).toString('hex');
return `${salt}:${scryptSync(pw, salt, 32).toString('hex')}`;
};

const cleanUrl = new URL(url);
cleanUrl.searchParams.delete('sslmode');
const pool = new Pool({
connectionString: cleanUrl.toString(),
ssl: url.includes('sslmode=disable') ? false : { rejectUnauthorized: false }
});

try {
const { rows } = await pool.query(`select doc, version from ${SCHEMA}.state where id = 'main'`);
if (!rows.length) {
console.error('No state document yet. Open the site once so it seeds, then rerun.');
process.exit(2);
}
const doc = rows[0].doc;
const existing = doc.users.find((u) => u.email?.toLowerCase() === email || u.username === username);

if (existing) {
existing.email = email;
existing.username = username;
existing.password = hash(password);
existing.role = 'Admin';
existing.email_verified = true;
existing.seed = false;
existing.verify_token = null;
existing.reset_token = null;
console.log(`Updated existing account ${username} (${existing.id})`);
} else {
const user = {
id: randomBytes(10).toString('hex'),
username,
email,
password: hash(password),
role: 'Admin',
created_at: new Date().toISOString(),
xp: 0,
level: 1,
selenite: 250,
pfp: '',
banner: '',
bio: '',
avatarFrame: '',
nameplate: '',
profileEffect: '',
title: '',
isPrivate: false,
showOnlineStatus: false,
settings: {
autoplay: true,
autoNext: true,
autoSkipIntro: false,
autoSkipOutro: false,
defaultQuality: 'auto',
defaultServer: 'hd-1',
defaultLanguage: 'sub',
subtitleLanguage: 'en',
subtitleSize: 100,
subtitleOpacity: 100,
subtitleBackground: 50,
reduceMotion: false,
hideSpoilers: true,
showAdult: false,
notifications: { anime: true, community: true, friends: true, system: true },
syncThreshold: 85
},
badges: ['staff'],
streak: 0,
last_claim: null,
claimed_quests: [],
email_verified: true
};
doc.users.push(user);
console.log(`Created account ${username} (${user.id})`);
}

doc.sessions = doc.sessions ?? [];
await pool.query(`update ${SCHEMA}.state set doc = $1::jsonb, version = version + 1, updated_at = now() where id = 'main'`, [JSON.stringify(doc)]);

console.log('');
console.log('  sign in at  https://ch.4kun.top/login');
console.log(`  email       ${email}`);
console.log(`  username    ${username}`);
console.log(`  password    ${password}`);
console.log('');
console.log('Store this password now; it is not saved anywhere else.');
} finally {
await pool.end();
}
