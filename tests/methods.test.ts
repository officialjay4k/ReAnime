import './isolate-data-dir';
import { describe, expect, it } from 'vitest';
import { call } from './helpers/api';

/**
 * A method the route does not implement must be refused, never answered by the
 * route's read handler. The dispatcher used to fall back to GET, so a PATCH that
 * reached a read-only route returned 200 with the current record and a mutation
 * the server never performed looked applied.
 */
describe('methods a route does not implement', () => {
	it('answers 405 instead of running the GET handler', async () => {
		const res = await call(null, '/search/trending', { method: 'PATCH', body: {} });

		expect(res.status).toBe(405);
		expect(res.body.message).toBe('Method not allowed');
	});

	it('names the methods the route does implement', async () => {
		const res = await call(null, '/search/trending', { method: 'DELETE' });

		expect(res.status).toBe(405);
		expect(res.headers.get('allow')).toBe('GET');
	});
});
