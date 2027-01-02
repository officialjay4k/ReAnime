import './isolate-data-dir';
import { describe, expect, it } from 'vitest';
import { call, signup, topUp } from './helpers/api';
import { db } from '../src/lib/server/db';
import { createSession } from '../src/lib/server/store';

/**
 * The collection is what a purchase leaves behind. Stock rotates, so an item a
 * user bought can stop being shelved; the purchase still has to render as the
 * cosmetic it was, with its own name and slot, not as a nameless frame.
 */

const buy = (token: string, id: string) =>
	call(token, '/user/shop/claim', { method: 'POST', body: { id } });

const adminToken = () => {
	const store = db();
	store.users.push({
		id: 'admin-collection-fixture',
		username: 'admin-collection-fixture',
		email: 'admin-collection@reanime.local',
		password: 'x',
		role: 'Admin',
		level: 1,
		xp: 0,
		created_at: new Date().toISOString()
	} as (typeof store.users)[number]);
	return createSession('admin-collection-fixture');
};

describe('collection keeps what was bought', () => {
	it('resolves a purchased item that is no longer shelved', async () => {
		const user = await signup();
		topUp(user.token, 400);

		const bought = await buy(user.token, 'dusk');
		expect(bought.status).toBe(200);

		const admin = adminToken();
		const saved = await call(admin, '/admin/shop', {
			method: 'PUT',
			body: { items: [{ id: 'shelf-only', type: 'frame', name: 'Shelf Only', price: 10 }] }
		});
		expect(saved.status).toBe(200);

		const res = await call(user.token, '/shop');
		expect(res.status).toBe(200);
		const owned = (res.body.owned ?? []) as { id: string; type: string; name?: string }[];
		const row = owned.find((o) => o.id === 'dusk');
		expect(row, 'a purchase must survive stock rotation').toBeTruthy();
		expect(row!.type, 'a nameplate must not come back as a frame').toBe('nameplate');
		expect(row!.name, 'the bought item keeps its own name').toBeTruthy();
	});
});
