import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	SESSION_PREFIX,
	SESSION_TTL_SECONDS,
	dropSession,
	getSession,
	pingRedis,
	putSession,
	redis,
	upstashEnabled
} from '../src/lib/server/upstash';

const sent: { url: string; auth: string | null; body: unknown }[] = [];
let reply: (command: unknown[]) => Response = () => Response.json({ result: 'OK' });

beforeEach(() => {
	sent.length = 0;
	reply = () => Response.json({ result: 'OK' });
	process.env.UPSTASH_REDIS_REST_URL = 'https://example.upstash.io/';
	process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';
	vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
		const command = JSON.parse(String(init.body)) as unknown[];
		sent.push({
			url,
			auth: (init.headers as Record<string, string>).authorization,
			body: command
		});
		return reply(command);
	});
});

afterEach(() => {
	delete process.env.UPSTASH_REDIS_REST_URL;
	delete process.env.UPSTASH_REDIS_REST_TOKEN;
	vi.unstubAllGlobals();
});

describe('upstash client', () => {
	it('is off until both variables are present', async () => {
		delete process.env.UPSTASH_REDIS_REST_TOKEN;
		expect(upstashEnabled()).toBe(false);
		expect(await redis(['PING'])).toBeNull();
		expect(sent).toHaveLength(0);
	});

	it('posts the command as JSON to the endpoint without a trailing slash', async () => {
		await redis(['PING']);
		expect(sent[0].url).toBe('https://example.upstash.io');
		expect(sent[0].auth).toBe('Bearer test-token');
		expect(sent[0].body).toEqual(['PING']);
	});

	it('throws on a failed call rather than pretending it wrote', async () => {
		reply = () => new Response('nope', { status: 500 });
		await expect(redis(['PING'])).rejects.toThrow('upstash 500');
	});

	it('throws when the API reports an error in a 200 body', async () => {
		reply = () => Response.json({ error: 'WRONGTYPE' });
		await expect(redis(['PING'])).rejects.toThrow('WRONGTYPE');
	});
});

describe('session mirror', () => {
	it('writes the row with the cookie lifetime', async () => {
		await putSession('tok', 'user-1', '2026-01-01T00:00:00.000Z');
		const [command] = sent[0].body as string[];
		expect(command).toBe('SET');
		expect(sent[0].body).toEqual([
			'SET',
			`${SESSION_PREFIX}tok`,
			JSON.stringify({ user_id: 'user-1', created_at: '2026-01-01T00:00:00.000Z' }),
			'EX',
			SESSION_TTL_SECONDS
		]);
	});

	it('reads a row back', async () => {
		reply = () =>
			Response.json({
				result: JSON.stringify({ user_id: 'user-9', created_at: '2026-02-02T00:00:00.000Z' })
			});
		expect(await getSession('tok')).toEqual({
			user_id: 'user-9',
			created_at: '2026-02-02T00:00:00.000Z'
		});
	});

	it('treats a missing or unreadable value as no session', async () => {
		reply = () => Response.json({ result: null });
		expect(await getSession('tok')).toBeNull();
		reply = () => Response.json({ result: 'not json' });
		expect(await getSession('tok')).toBeNull();
		reply = () => Response.json({ result: JSON.stringify({ created_at: 'x' }) });
		expect(await getSession('tok')).toBeNull();
	});

	it('deletes the key on sign-out', async () => {
		await dropSession('tok');
		expect(sent[0].body).toEqual(['DEL', `${SESSION_PREFIX}tok`]);
	});
});

describe('health probe', () => {
	it('reports true only for PONG', async () => {
		reply = () => Response.json({ result: 'PONG' });
		expect(await pingRedis()).toBe(true);
		reply = () => Response.json({ result: 'NO' });
		expect(await pingRedis()).toBe(false);
	});

	it('reports false instead of throwing when Redis is unreachable', async () => {
		reply = () => new Response('down', { status: 503 });
		expect(await pingRedis()).toBe(false);
	});
});
