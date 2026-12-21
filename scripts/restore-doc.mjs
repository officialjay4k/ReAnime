#!/usr/bin/env node
/**
 * Puts a snapshot from `reanime-backups` back into the document store.
 *
 * Dry run by default: it prints what the file holds and what would change, which
 * is the check worth having before an overwrite. Pass `--confirm` to write.
 *
 *   node scripts/restore-doc.mjs latest.json
 *   node scripts/restore-doc.mjs snapshots/2026-12-20T17-50-22Z.json --confirm
 *
 * Credentials come from UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN, the
 * same pair the Worker uses. The snapshot's own version is restored, so a client
 * holding an older version still fails its compare-and-set instead of clobbering.
 */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const SESSION_PREFIX = 'reanime:session:';
const SESSION_TTL_SECONDS = 30 * 86_400;

const args = process.argv.slice(2);
const file = args.find((arg) => !arg.startsWith('--'));
const confirm = args.includes('--confirm');

if (!file) {
        console.error('usage: node scripts/restore-doc.mjs <snapshot.json> [--confirm]');
        process.exit(1);
}

const endpoint = (process.env.UPSTASH_REDIS_REST_URL ?? '').trim().replace(/\/+$/, '');
const token = (process.env.UPSTASH_REDIS_REST_TOKEN ?? '').trim();
if (!endpoint || !token) {
        console.error('UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN must be set');
        process.exit(1);
}

const redis = async (command) => {
        const res = await fetch(endpoint, {
                method: 'POST',
                headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
                body: JSON.stringify(command)
        });
        const body = await res.json();
        if (!res.ok || body.error) throw new Error(body.error ?? `upstash ${res.status}`);
        return body.result;
};

const raw = await readFile(file);
const snapshot = JSON.parse(raw.toString('utf8'));
const schema = snapshot.schema ?? 'reanime';
const docKey = `reanime:doc:${schema}`;
const versionKey = `${docKey}:version`;

const counts = Object.fromEntries(
        Object.entries(snapshot.doc ?? {}).map(([key, value]) => [
                key,
                Array.isArray(value) ? value.length : value && typeof value === 'object' ? Object.keys(value).length : 0
        ])
);

const live = await redis(['GET', docKey]);
const liveVersion = live ? Number(JSON.parse(live).version) || 0 : 0;

console.log(`snapshot   ${file}`);
console.log(`taken_at   ${snapshot.taken_at}`);
console.log(`version    ${snapshot.version} (live ${liveVersion})`);
console.log(`users      ${counts.users ?? 0} (live ${live ? (JSON.parse(live).doc?.users ?? []).length : 0})`);
console.log(`sessions   ${snapshot.sessions_mirrored ?? Object.keys(snapshot.sessions ?? {}).length}`);
console.log(`sha256     ${createHash('sha256').update(raw).digest('hex')}`);

if (!confirm) {
        console.log('\ndry run: pass --confirm to write this snapshot over the live document');
        process.exit(0);
}

await redis(['SET', docKey, JSON.stringify({ version: snapshot.version, doc: snapshot.doc })]);
await redis(['SET', versionKey, String(snapshot.version)]);

const sessions = Object.entries(snapshot.sessions ?? {});
for (const [sessionToken, row] of sessions) {
        await redis([
                'SET',
                SESSION_PREFIX + sessionToken,
                JSON.stringify(row),
                'EX',
                SESSION_TTL_SECONDS
        ]);
}

console.log(`\nrestored version ${snapshot.version} and ${sessions.length} session keys`);
