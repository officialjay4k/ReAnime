/**
 * Session state. The layout loader gives the first paint, then the client
 * re-reads `GET /api/v1/user` — which is exactly what the original does, and it
 * is what makes sign-in and sign-out take effect without a full reload.
 */
import { get } from '$lib/api';
import { browser } from '$app/environment';

class Session {
	user = $state<any | null>(null);
	settings = $state<any | null>(null);
	ready = $state(false);

	hydrate(user: any) {
		// A guest is a known state too: without this the client asked
		// `GET /api/v1/user` on every signed-out page and collected a 401.
		if (!this.ready) {
			this.user = user ?? null;
			this.ready = true;
		} else if (user && !this.user) {
			this.user = user;
		}
	}

	async refresh() {
		if (!browser) return;
		try {
			const res = await get<{ success: boolean; user: any }>('/api/v1/user');
			this.user = res.user ?? null;
		} catch {
			this.user = null;
		}
		this.ready = true;
	}

	async loadSettings() {
		try {
			this.settings = await get('/api/v1/user/settings');
		} catch {
			this.settings = null;
		}
		return this.settings;
	}

	clear() {
		this.user = null;
		this.settings = null;
	}
}

export const session = new Session();
