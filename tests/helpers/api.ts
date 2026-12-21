import '../isolate-data-dir';
import { expect } from 'vitest';
import type { Cookies } from '@sveltejs/kit';
import { dispatch } from '../../src/lib/server/api';
import { challenge, issueToken } from '../../src/lib/server/human';
import { db } from '../../src/lib/server/db';
import { applyAura } from '../../src/lib/server/store';
import { TOKEN_COOKIE } from '../../src/lib/server/store';

/**
 * Drives the real router over the real store, so endpoint tests exercise the
 * handlers and the JSON they write rather than a reimplementation of them.
 */

const jar = (token: string | null) =>
	({
		get: (name: string) => (name === TOKEN_COOKIE ? (token ?? undefined) : undefined),
		getAll: () => [],
		set: () => {},
		delete: () => {},
		serialize: () => ''
	}) as unknown as Cookies;

export const call = async (
	token: string | null,
	path: string,
	init: { method?: string; body?: unknown; ip?: string } = {}
) => {
	const url = new URL(`http://local/api/v1${path}`);
	const request = new Request(url, {
		method: init.method ?? 'GET',
		headers: {
			'content-type': 'application/json',
			// Signups are rate limited per address; each fake client gets its own.
			...(init.ip ? { 'cf-connecting-ip': init.ip } : {})
		},
		body: init.body === undefined ? undefined : JSON.stringify(init.body)
	});
	const response = await dispatch(request, url, jar(token));
	return { status: response.status, headers: response.headers, body: await response.json() };
};

/**
 * Fund a fixture account. The shop tests need a wallet, and Selenite is earned in
 * production rather than granted at signup, so the balance is credited here the
 * way `applyAura` credits it: a ledger row plus the wallet it pays into.
 */
export const topUp = (token: string, amount: number): void => {
        const session = db().sessions.find((row) => row.token === token);
        const user = db().users.find((row) => row.id === session?.user_id);
        if (!user) throw new Error('topUp called before signup');
        applyAura(user, { amount, reason: 'Test fixture funding', key: `test:topup:${token}` });
};

let seq = 0;

/** A real account through the real signup handler, human check and all. */
export const signup = async (): Promise<{ token: string; username: string }> => {
	const name = `probe${++seq}${Date.now().toString(36).slice(-4)}`;
	const chal = challenge();
	const res = await call(null, '/auth/signup', {
		method: 'POST',
		ip: `203.0.113.${seq}`,
		body: {
			email: `${name}@example.test`,
			username: name,
			password: 'probe-pass-1234',
			human: { challenge: chal.challenge, token: issueToken(chal.challenge) }
		}
	});
	expect(res.status).toBe(200);
	return { token: res.body.token as string, username: name };
};
