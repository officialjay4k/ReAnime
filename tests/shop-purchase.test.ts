import './isolate-data-dir';
import { describe, expect, it } from 'vitest';
import { call, signup, topUp } from './helpers/api';

/**
 * A purchase moves money and grants an item in one handler. The case that matters
 * is the second click: it used to charge again for something already owned, which
 * is a free way to drain an account and leaves two claims for one cosmetic.
 */

const buy = (token: string, id: string) =>
	call(token, '/user/shop/claim', { method: 'POST', body: { id } });

const shop = async (token: string) => {
	const res = await call(token, '/shop');
	expect(res.status).toBe(200);
	return res.body as {
		wallet: { available: number; spent: number };
		owned: { type: string; id: string }[];
	};
};

describe('shop purchases', () => {
	it('charges once and owns the item', async () => {
		const user = await signup();
		topUp(user.token, 250);
		const res = await buy(user.token, 'aurora_ice_fox');

		expect(res.status).toBe(200);
		expect(res.body.already_owned).toBeUndefined();
		expect(res.body.wallet.available).toBe(150);
		expect(res.body.owned).toEqual({ type: 'frame', id: 'aurora_ice_fox' });
	});

	it('refuses to charge twice for an item already owned', async () => {
		const user = await signup();
		topUp(user.token, 250);
		await buy(user.token, 'aurora_ice_fox');
		const again = await buy(user.token, 'aurora_ice_fox');

		expect(again.status).toBe(200);
		expect(again.body.already_owned).toBe(true);
		expect(again.body.wallet.available, 'a second claim must not charge').toBe(150);
		expect(again.body.wallet.spent).toBe(100);
	});

	it('keeps exactly one claim for one item', async () => {
		const user = await signup();
		topUp(user.token, 250);
		await buy(user.token, 'aurora_ice_fox');
		await buy(user.token, 'aurora_ice_fox');
		await buy(user.token, 'aurora_ice_fox');

		const after = await shop(user.token);
		expect(after.owned.filter((row) => row.id === 'aurora_ice_fox')).toHaveLength(1);
		expect(after.wallet.available).toBe(150);
	});

	it('refuses a purchase the balance cannot cover, and charges nothing', async () => {
		const user = await signup();
		topUp(user.token, 250);
		await buy(user.token, 'aurora_ice_fox');
		const tooExpensive = await buy(user.token, 'streak_restore');

		expect(tooExpensive.status).toBe(402);
		const after = await shop(user.token);
		expect(after.wallet.available).toBe(150);
		expect(after.owned.some((row) => row.id === 'streak_restore')).toBe(false);
	});
});
