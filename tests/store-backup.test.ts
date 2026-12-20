import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createServer, type Server } from 'node:http';
import { createServer as createNetServer, type Server as NetServer } from 'node:net';
import {
	assertBackupable,
	expiringKeys,
	openRedis,
	seal,
	snapshot,
	unseal
} from '$lib/server/store-backup';

/**
 * The backup is the only copy of the store that survives losing the store, so its
 * two transports are exercised against real sockets rather than a mock client: a
 * REST stub for Upstash (what production uses) and a RESP stub for a plain Redis
 * (what a restore target looks like).
 */

const DATA: Record<string, { value: string; ttl: number }> = {
	'reanime:doc:reanime': { value: JSON.stringify({ users: [{ id: 'u1' }], version: 7 }), ttl: -1 },
	'reanime:session:abc': { value: JSON.stringify({ user_id: 'u1' }), ttl: 2_592_000 },
	'other:key': { value: 'ignored', ttl: -1 }
};

let rest: Server;
let resp: NetServer;
let restUrl = '';
let respUrl = '';

beforeAll(async () => {
	rest = createServer((req, res) => {
		let body = '';
		req.on('data', (c) => (body += c));
		req.on('end', () => {
			const args = JSON.parse(body) as string[];
			const cmd = args[0]?.toUpperCase();
			const keys = Object.keys(DATA);
			let result: unknown = null;
			if (cmd === 'SCAN') {
				const match = args[3] ?? '*';
				const prefix = match.replace(/\*$/, '');
				// Two pages, so the cursor loop is covered rather than assumed.
				result =
					args[1] === '0'
						? ['7', keys.slice(0, 1).filter((k) => k.startsWith(prefix))]
						: ['0', keys.slice(1).filter((k) => k.startsWith(prefix))];
			} else if (cmd === 'TYPE') {
				result = DATA[args[1]] ? 'string' : 'none';
			} else if (cmd === 'GET') {
				result = DATA[args[1]]?.value ?? null;
			} else if (cmd === 'TTL') {
				result = DATA[args[1]]?.ttl ?? -2;
			}
			res.setHeader('content-type', 'application/json');
			res.end(JSON.stringify({ result }));
		});
	});
	await new Promise<void>((resolve) => rest.listen(0, '127.0.0.1', resolve));
	restUrl = `http://127.0.0.1:${(rest.address() as { port: number }).port}`;

	resp = createNetServer((socket) => {
		let buffer = '';
		socket.on('data', (chunk) => {
			buffer += chunk.toString();
			// Replay complete RESP arrays only; a command can arrive split.
			for (;;) {
				if (!buffer.startsWith('*')) return;
				const lines = buffer.split('\r\n');
				const count = Number(lines[0].slice(1));
				const args: string[] = [];
				let index = 1;
				let consumed = lines[0].length + 2;
				for (let i = 0; i < count; i++) {
					const length = Number(lines[index]?.slice(1) ?? '0');
					args.push(lines[index + 1] ?? '');
					consumed += lines[index].length + 2 + length + 2;
					index += 2;
				}
				if (buffer.length < consumed) return;
				buffer = buffer.slice(consumed);
				const cmd = args[0]?.toUpperCase();
				const keys = Object.keys(DATA);
				if (cmd === 'SCAN') {
					const match = args[3] ?? '*';
					const prefix = match.replace(/\*$/, '');
					const matched = keys.filter((k) => k.startsWith(prefix));
					socket.write(
						`*2\r\n$1\r\n0\r\n*${matched.length}\r\n` +
							matched.map((k) => `$${Buffer.byteLength(k)}\r\n${k}\r\n`).join('')
					);
				} else if (cmd === 'TYPE') {
					socket.write(`+${DATA[args[1]] ? 'string' : 'none'}\r\n`);
				} else if (cmd === 'GET') {
					const value = DATA[args[1]]?.value;
					socket.write(value == null ? '$-1\r\n' : `$${Buffer.byteLength(value)}\r\n${value}\r\n`);
				} else if (cmd === 'TTL') {
					socket.write(`:${DATA[args[1]]?.ttl ?? -2}\r\n`);
				} else if (cmd === 'AUTH') {
					socket.write('+OK\r\n');
				}
			}
		});
	});
	await new Promise<void>((resolve) => resp.listen(0, '127.0.0.1', resolve));
	respUrl = `redis://127.0.0.1:${(resp.address() as { port: number }).port}`;
});

afterAll(async () => {
	await new Promise<void>((resolve) => rest.close(() => resolve()));
	await new Promise<void>((resolve) => resp.close(() => resolve()));
});

describe('store backup', () => {
	it('reads the whole keyspace over the Upstash REST transport', async () => {
		const reader = await openRedis({
			UPSTASH_REDIS_REST_URL: restUrl,
			UPSTASH_REDIS_REST_TOKEN: 't'
		});
		try {
			const snap = await snapshot(reader);
			// `other:key` is outside the match and must not reach the backup.
			expect(snap.keys.map((k) => k.key)).toEqual(['reanime:doc:reanime', 'reanime:session:abc']);
			expect(snap.keys.find((k) => k.key === 'reanime:doc:reanime')?.value).toContain(
				'"version":7'
			);
		} finally {
			reader.close();
		}
	});

	it('reads the whole keyspace over a RESP socket', async () => {
		const reader = await openRedis({ REDIS_URL: respUrl });
		try {
			const snap = await snapshot(reader);
			expect(snap.key_count).toBe(2);
			expect(snap.keys.find((k) => k.key === 'reanime:session:abc')?.value).toContain('u1');
		} finally {
			reader.close();
		}
	});

	it('marks the keys that would expire without a restore', async () => {
		const reader = await openRedis({ REDIS_URL: respUrl });
		try {
			const snap = await snapshot(reader);
			expect(expiringKeys(snap).map((k) => k.key)).toEqual(['reanime:session:abc']);
		} finally {
			reader.close();
		}
	});

	it('seals an envelope that expands to the same snapshot, and rejects a wrong digest', async () => {
		const reader = await openRedis({ REDIS_URL: respUrl });
		try {
			const snap = await snapshot(reader);
			const { body, sha256 } = seal(snap);
			const back = unseal(body, sha256);
			expect(back.keys).toEqual(snap.keys);
			expect(body.length).toBeLessThan(JSON.stringify(snap).length);
			expect(() => unseal(body, 'deadbeef')).toThrow(/checksum/);
		} finally {
			reader.close();
		}
	});

	it('refuses to seal a backup that captured nothing, or captured no document', () => {
		expect(() =>
			assertBackupable({
				taken_at: '',
				match: 'reanime:*',
				key_count: 0,
				bytes: 0,
				sha256: '',
				keys: []
			})
		).toThrow(/empty backup/);
		expect(() =>
			assertBackupable({
				taken_at: '',
				match: 'reanime:*',
				key_count: 1,
				bytes: 2,
				sha256: '',
				keys: [{ key: 'reanime:session:x', type: 'string', ttl: 1, value: '{}' }]
			})
		).toThrow(/no document key/);
	});

	it('fails loudly when no credentials are configured', async () => {
		await expect(openRedis({})).rejects.toThrow(/no store credentials/);
	});
});
