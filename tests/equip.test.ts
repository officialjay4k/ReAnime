import './isolate-data-dir';
import { describe, expect, it } from 'vitest';
import { call, signup, topUp } from './helpers/api';

/**
 * Equipping a cosmetic. The shop UI sent PATCH /user and was told the item was
 * now worn, but nothing was routed there and nothing validated ownership, so a
 * hand-written request could wear the whole shop for free.
 */
const buy = (token: string, id: string) =>
	call(token, '/user/shop/claim', { method: 'POST', body: { id } });

const equip = (token: string, field: string, id: string) =>
	call(token, '/user', { method: 'PATCH', body: { [field]: id } });

describe('equipping cosmetics', () => {
	it('is routed at all', async () => {
		const user = await signup();
		topUp(user.token, 250);
		const res = await equip(user.token, 'avatarFrame', 'aurora_ice_fox');
		expect(res.status).not.toBe(404);
		expect(res.status).not.toBe(405);
	});

	it('refuses an item the account does not own', async () => {
		const user = await signup();
		topUp(user.token, 250);
		const res = await equip(user.token, 'avatarFrame', 'aurora_ice_fox');

		expect(res.status).toBe(403);
		expect(res.body.success).toBe(false);

		const me = await call(user.token, '/user');
		expect(me.body.user.avatarFrame ?? '').not.toBe('aurora_ice_fox');
	});

	it('wears an item that was bought', async () => {
		const user = await signup();
		topUp(user.token, 250);
		await buy(user.token, 'aurora_ice_fox');
		const res = await equip(user.token, 'avatarFrame', 'aurora_ice_fox');

		expect(res.status).toBe(200);
		const me = await call(user.token, '/user');
		expect(me.body.user.avatarFrame).toBe('aurora_ice_fox');
	});

	it('lets an account take a cosmetic off', async () => {
		const user = await signup();
		topUp(user.token, 250);
		await buy(user.token, 'aurora_ice_fox');
		await equip(user.token, 'avatarFrame', 'aurora_ice_fox');

		const res = await equip(user.token, 'avatarFrame', '');
		expect(res.status).toBe(200);
		const me = await call(user.token, '/user');
		expect(me.body.user.avatarFrame).toBe('');
	});

	it('keeps profile edits working through the same route', async () => {
		const user = await signup();
		topUp(user.token, 250);
		const res = await call(user.token, '/user', {
			method: 'PATCH',
			body: { display_name: 'Kitsune' }
		});
		expect(res.status).toBe(200);
		const me = await call(user.token, '/user');
		expect(me.body.user.displayName).toBe('Kitsune');
	});
});
