/**
 * Back up the document store to R2.
 *
 * Run by the `store-backup` workflow on a schedule, and by hand before anything
 * risky. It reads the keyspace, seals one gzipped envelope, uploads it, reads it
 * back, expands it and compares digests — an upload that cannot be restored is
 * not a backup. `BACKUP_LOCAL_DIR` writes to disk instead, which is how the drill
 * and the tests exercise every step without touching a bucket.
 *
 * Env: UPSTASH_REDIS_REST_URL/UPSTASH_REDIS_REST_TOKEN or REDIS_URL,
 *      R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY,
 *      BACKUP_PREFIX (default backups/store), BACKUP_KEEP (default 30),
 *      BACKUP_LOCAL_DIR (drill mode).
 */
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import {
	DeleteObjectCommand,
	GetObjectCommand,
	HeadObjectCommand,
	ListObjectsV2Command,
	PutObjectCommand,
	S3Client
} from '@aws-sdk/client-s3';
import {
	assertBackupable,
	expiringKeys,
	openRedis,
	seal,
	snapshot,
	unseal
} from '../src/lib/server/store-backup';

const sha256 = (data: Buffer) => createHash('sha256').update(data).digest('hex');
const prefix = (process.env.BACKUP_PREFIX ?? 'backups/store').replace(/^\/+|\/+$/g, '');
const keep = Number(process.env.BACKUP_KEEP ?? 30);
const localDir = process.env.BACKUP_LOCAL_DIR;

function r2(): { client: S3Client; bucket: string } {
	const missing = ['R2_ENDPOINT', 'R2_BUCKET', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY'].filter(
		(name) => !process.env[name]
	);
	if (missing.length) throw new Error(`missing ${missing.join(', ')}`);
	return {
		bucket: process.env.R2_BUCKET!,
		client: new S3Client({
			region: 'auto',
			endpoint: process.env.R2_ENDPOINT!,
			forcePathStyle: true,
			credentials: {
				accessKeyId: process.env.R2_ACCESS_KEY_ID!,
				secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!
			}
		})
	};
}

const reader = await openRedis(process.env);
let report: Record<string, unknown>;
try {
	const snap = await snapshot(reader);
	assertBackupable(snap);
	const { body, sha256: digest } = seal(snap);
	const stamp = snap.taken_at.replace(/[:.]/g, '-');
	const name = `${prefix}/${stamp}.json.gz`;

	let stored: { bytes: number; verified: boolean; location: string };
	if (localDir) {
		mkdirSync(localDir, { recursive: true });
		const file = join(localDir, `${stamp}.json.gz`);
		writeFileSync(file, body);
		const read = readFileSync(file);
		const back = unseal(read, digest);
		stored = {
			bytes: read.length,
			verified:
				sha256(Buffer.from(JSON.stringify(back))) === sha256(Buffer.from(JSON.stringify(snap))),
			location: file
		};
		const files = readdirSync(localDir)
			.filter((f) => f.endsWith('.json.gz'))
			.sort()
			.reverse();
		for (const old of files.slice(keep)) rmSync(join(localDir, old));
	} else {
		const { client, bucket } = r2();
		await client.send(
			new PutObjectCommand({
				Bucket: bucket,
				Key: name,
				Body: body,
				ContentType: 'application/gzip',
				Metadata: { sha256: digest, keys: String(snap.key_count) }
			})
		);
		const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: name }));
		const got = await client.send(new GetObjectCommand({ Bucket: bucket, Key: name }));
		const read = Buffer.from(await got.Body!.transformToByteArray());
		// Expanding the object is the only check that proves it can be restored.
		const back = unseal(read, digest);
		stored = {
			bytes: read.length,
			verified:
				head.ContentLength === read.length &&
				back.key_count === snap.key_count &&
				sha256(Buffer.from(JSON.stringify(back))) === sha256(Buffer.from(JSON.stringify(snap))),
			location: `r2://${bucket}/${name}`
		};

		const listing = await client.send(
			new ListObjectsV2Command({ Bucket: bucket, Prefix: `${prefix}/` })
		);
		const old = (listing.Contents ?? [])
			.sort((a, b) => String(b.Key).localeCompare(String(a.Key)))
			.slice(keep);
		for (const object of old) {
			await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: object.Key! }));
		}
	}

	const expiring = expiringKeys(snap);
	report = {
		ok: stored.verified,
		taken_at: snap.taken_at,
		keys: snap.key_count,
		plaintext_bytes: snap.bytes,
		stored_bytes: stored.bytes,
		sha256: digest,
		location: stored.location,
		// A key with an expiry is the thing this job exists to survive.
		expiring_keys: expiring.map((k) => ({ key: k.key, ttl: k.ttl })),
		kept: keep
	};
	if (!stored.verified) throw new Error('read-back did not match: the backup is not restorable');
} finally {
	reader.close();
}

console.log(JSON.stringify(report, null, 2));
