import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('$app/environment', () => ({ browser: true }));

// The store module reads localStorage at import time (UiState guest id);
// with browser mocked on, give it a minimal in-memory stand-in first.
vi.hoisted(() => {
	const store = new Map<string, string>();
	globalThis.localStorage = {
		getItem: (k: string) => store.get(k) ?? null,
		setItem: (k: string, v: string) => void store.set(k, v),
		removeItem: (k: string) => void store.delete(k),
		clear: () => store.clear(),
		key: () => null,
		length: 0
	} as Storage;
});

import { inbox } from '$lib/stores/app.svelte';

/**
 * The bell preloads the full notification list at page load (deduped,
 * TTL-cached) so clicking it never waits on a fetch. These pin the
 * coalescing: concurrent triggers share one request, and repeat calls
 * inside the TTL make no network call at all.
 */

const ROWS = [
	{ id: '1', title: 'Hello', read: false },
	{ id: '2', title: 'World', read: true }
];

let calls = 0;
const realFetch = globalThis.fetch;

beforeEach(() => {
	calls = 0;
	inbox.items = [];
	inbox.listLoadedAt = 0;
	inbox.bell = 0;
	globalThis.fetch = vi.fn(async () => {
		calls++;
		return { ok: true, json: async () => ({ notifications: ROWS }) } as Response;
	}) as unknown as typeof fetch;
});

afterEach(() => {
	globalThis.fetch = realFetch;
});

describe('inbox.loadList preload cache', () => {
	it('dedupes concurrent loads into one request', async () => {
		const [a, b] = await Promise.all([inbox.loadList(), inbox.loadList(), inbox.loadList()]);
		expect(calls).toBe(1);
		expect(a).toHaveLength(2);
		expect(b).toBe(a);
	});

	it('serves the cached list within the TTL without refetching', async () => {
		await inbox.loadList();
		const again = await inbox.loadList();
		expect(calls).toBe(1);
		expect(again).toHaveLength(2);
		expect(inbox.bell).toBe(1);
	});

	it('force refresh refetches', async () => {
		await inbox.loadList();
		await inbox.loadList(true);
		expect(calls).toBe(2);
	});
});
