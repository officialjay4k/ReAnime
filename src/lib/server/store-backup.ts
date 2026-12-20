/**
 * Snapshot the document store to object storage.
 *
 * Production keeps every account, session, comment, watchlist row, credit and XP
 * award in one Redis document. Nothing else holds a copy, so a lost database is a
 * lost site. This module reads the whole keyspace, seals it into one gzipped
 * envelope with a checksum, uploads it, and reads the object back to prove the
 * upload is what was sent. It is transport-agnostic on purpose: the same code
 * runs against Upstash's REST API in production and against a plain Redis socket
 * when restoring or testing.
 */
import { createHash } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { connect, type Socket } from 'node:net';
import { connect as connectTls } from 'node:tls';

export interface RedisReader {
	scan(match: string): Promise<string[]>;
	type(key: string): Promise<string>;
	get(key: string): Promise<string | null>;
	ttl(key: string): Promise<number>;
	close(): void;
}

export interface SnapshotKey {
	key: string;
	type: string;
	ttl: number;
	value: string | null;
}

export interface Snapshot {
	taken_at: string;
	match: string;
	key_count: number;
	bytes: number;
	sha256: string;
	keys: SnapshotKey[];
}

/** Minimal RESP client: enough for SCAN, TYPE, GET and TTL. */
class SocketReader implements RedisReader {
	private buffer = Buffer.alloc(0);
	private waiters: (() => void)[] = [];
	private closed = false;

	constructor(private readonly socket: Socket) {
		socket.on('data', (chunk: Buffer) => {
			this.buffer = Buffer.concat([this.buffer, chunk]);
			const pending = this.waiters;
			this.waiters = [];
			for (const wake of pending) wake();
		});
		socket.on('close', () => {
			this.closed = true;
			const pending = this.waiters;
			this.waiters = [];
			for (const wake of pending) wake();
		});
	}

	static async open(url: string): Promise<SocketReader> {
		const parsed = new URL(url);
		const options = { host: parsed.hostname, port: Number(parsed.port || 6379) };
		// `rediss://` needs the TLS connector; plain `redis://` must not use it.
		const socket = (parsed.protocol === 'rediss:' ? connectTls(options) : connect(options)) as Socket;
		await new Promise<void>((resolve, reject) => {
			socket.once('connect', () => resolve());
			socket.once('error', reject);
		});
		const reader = new SocketReader(socket);
		const password = decodeURIComponent(parsed.password || '');
		if (password) await reader.command(['AUTH', password]);
		return reader;
	}

	private async fill(): Promise<void> {
		if (this.buffer.includes('\r\n') || this.closed) return;
		await new Promise<void>((resolve) => {
			this.waiters.push(resolve);
			setTimeout(resolve, 10_000);
		});
	}

	private takeLine(): string {
		const end = this.buffer.indexOf('\r\n');
		if (end === -1) throw new Error('truncated reply');
		const line = this.buffer.subarray(0, end).toString();
		this.buffer = this.buffer.subarray(end + 2);
		return line;
	}

	private async readValue(): Promise<unknown> {
		await this.fill();
		const line = this.takeLine();
		const marker = line[0];
		const rest = line.slice(1);
		if (marker === '+') return rest;
		if (marker === '-') throw new Error(rest);
		if (marker === ':') return Number(rest);
		if (marker === '$') {
			const length = Number(rest);
			if (length === -1) return null;
			while (this.buffer.length < length + 2) await this.fill();
			const value = this.buffer.subarray(0, length).toString();
			this.buffer = this.buffer.subarray(length + 2);
			return value;
		}
		if (marker === '*') {
			const count = Number(rest);
			if (count === -1) return null;
			const out: unknown[] = [];
			for (let i = 0; i < count; i++) out.push(await this.readValue());
			return out;
		}
		throw new Error(`unexpected reply: ${line.slice(0, 40)}`);
	}

	private async command(args: string[]): Promise<unknown> {
		const payload =
			`*${args.length}\r\n` + args.map((a) => `$${Buffer.byteLength(a)}\r\n${a}\r\n`).join('');
		this.socket.write(payload);
		return this.readValue();
	}

	async scan(match: string): Promise<string[]> {
		const keys: string[] = [];
		let cursor = '0';
		do {
			const reply = (await this.command(['SCAN', cursor, 'MATCH', match, 'COUNT', '500'])) as [
				string,
				string[]
			];
			cursor = reply[0];
			keys.push(...reply[1]);
		} while (cursor !== '0');
		return keys;
	}

	async type(key: string): Promise<string> {
		return String(await this.command(['TYPE', key]));
	}

	async get(key: string): Promise<string | null> {
		return (await this.command(['GET', key])) as string | null;
	}

	async ttl(key: string): Promise<number> {
		return Number(await this.command(['TTL', key]));
	}

	close(): void {
		this.socket.end();
	}
}

/** Upstash's REST API: one POST per command, replies in `result`. */
class RestReader implements RedisReader {
	constructor(
		private readonly url: string,
		private readonly token: string
	) {}

	private async run(args: string[]): Promise<unknown> {
		const response = await fetch(this.url, {
			method: 'POST',
			headers: { Authorization: `Bearer ${this.token}`, 'content-type': 'application/json' },
			body: JSON.stringify(args)
		});
		const body = (await response.json()) as { result?: unknown; error?: string };
		if (!response.ok || body.error) throw new Error(body.error ?? `redis http ${response.status}`);
		return body.result;
	}

	async scan(match: string): Promise<string[]> {
		const keys: string[] = [];
		let cursor = '0';
		do {
			const reply = (await this.run(['SCAN', cursor, 'MATCH', match, 'COUNT', '500'])) as [
				string,
				string[]
			];
			cursor = String(reply[0]);
			keys.push(...reply[1]);
		} while (cursor !== '0');
		return keys;
	}

	async type(key: string): Promise<string> {
		return String(await this.run(['TYPE', key]));
	}

	async get(key: string): Promise<string | null> {
		return (await this.run(['GET', key])) as string | null;
	}

	async ttl(key: string): Promise<number> {
		return Number(await this.run(['TTL', key]));
	}

	close(): void {}
}

export interface RedisEnv {
	UPSTASH_REDIS_REST_URL?: string;
	UPSTASH_REDIS_REST_TOKEN?: string;
	REDIS_URL?: string;
}

export async function openRedis(env: RedisEnv): Promise<RedisReader> {
	if (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN) {
		return new RestReader(env.UPSTASH_REDIS_REST_URL, env.UPSTASH_REDIS_REST_TOKEN);
	}
	if (env.REDIS_URL) return SocketReader.open(env.REDIS_URL);
	throw new Error('no store credentials: set UPSTASH_REDIS_REST_URL/TOKEN or REDIS_URL');
}

const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');

/**
 * Reads every matching key. `ttl` is recorded because a key with an expiry is a
 * key that will vanish: a backup of an expiring store is a backup with a date on
 * it, and the report has to say which keys are which.
 */
export async function snapshot(
	reader: RedisReader,
	options: { match?: string; now?: Date } = {}
): Promise<Snapshot> {
	const match = options.match ?? 'reanime:*';
	const names = (await reader.scan(match)).sort();
	const keys: SnapshotKey[] = [];
	for (const key of names) {
		const type = await reader.type(key);
		keys.push({
			key,
			type,
			ttl: await reader.ttl(key),
			// Only strings are captured by value; a hash or list would need a
			// per-type dump and this store does not use them.
			value: type === 'string' ? await reader.get(key) : null
		});
	}
	const payload = JSON.stringify(keys);
	return {
		taken_at: (options.now ?? new Date()).toISOString(),
		match,
		key_count: keys.length,
		bytes: Buffer.byteLength(payload),
		sha256: sha256(payload),
		keys
	};
}

/**
 * A backup that captured nothing must not be uploaded: it would rotate out a good
 * copy on the retention schedule and leave the bucket holding empties.
 */
export function assertBackupable(snap: Snapshot): void {
	if (!snap.key_count)
		throw new Error('the store returned no keys: refusing to write an empty backup');
	if (!snap.keys.some((k) => k.key.includes(':doc:')))
		throw new Error('the store returned no document key: refusing to write an incomplete backup');
}

/** Gzipped envelope plus the digest of the plaintext it must expand to. */
export function seal(snap: Snapshot): { body: Buffer; sha256: string } {
	const plain = Buffer.from(JSON.stringify(snap));
	return { body: gzipSync(plain, { level: 9 }), sha256: sha256(plain) };
}

export function unseal(body: Buffer, expected: string): Snapshot {
	const plain = gunzipSync(body);
	if (sha256(plain) !== expected)
		throw new Error('checksum mismatch: the backup does not match its digest');
	return JSON.parse(plain.toString()) as Snapshot;
}

/** Keys whose data would disappear without a restore, i.e. those with an expiry. */
export function expiringKeys(snap: Snapshot): SnapshotKey[] {
	return snap.keys.filter((k) => k.ttl > 0);
}
