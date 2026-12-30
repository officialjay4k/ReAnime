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
		// The loader is the first paint, not the last word: a cold isolate can fail to reach
		// the session row and answer "nobody" for a member who is signed in. A null from the
		// loader therefore never removes a member the client already has -- `refresh()` ends a
		// session only when the server says 401, and sign-out clears this store itself.
		if (!this.ready) {
			this.user = user ?? null;
			this.ready = true;
		} else if (user) {
			this.user = user;
		}
	}

	async refresh() {
		if (!browser) return;
		// Only the server may end a session. A dropped request, a gateway error page or a
		// 5xx used to fall into the same `catch` as a real 401 and blank the member out,
		// which is what made a tab switch or a VPN hop look like a sign-out.
		let attempt = 0;
		while (attempt < 3) {
			try {
				const res = await get<{ success: boolean; user: any }>('/api/v1/user');
				this.user = res?.user ?? null;
				this.ready = true;
				return;
			} catch (err) {
				const status = (err as { status?: number })?.status;
				if (status === 401 || status === 403) {
					this.user = null;
					this.ready = true;
					return;
				}
				attempt++;
				if (attempt < 3) await new Promise((r) => setTimeout(r, 300 * attempt));
			}
		}
		// Three failed reads in a row say nothing about the cookie, so the member stays as
		// they were and the next interaction tries again.
		this.ready = true;
	}

	/**
	 * Reads the member back from the server and says whether the cookie works.
	 *
	 * Signing in used to close the dialog and toast "Welcome back" whatever the
	 * refresh returned, so a sign-in whose session did not survive produced a member
	 * who believed they were logged in. This answers with the person the server
	 * named, and nothing else, so the caller can keep the dialog open on a failure.
	 */
	async verify(): Promise<any | null> {
		if (!browser) return null;
		for (let attempt = 0; attempt < 3; attempt++) {
			try {
				const res = await get<{ success: boolean; user: any }>('/api/v1/user');
				if (res?.user) {
					this.user = res.user;
					this.ready = true;
					return res.user;
				}
			} catch {
				// The row may not be readable on the request that follows the write yet.
			}
			await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
		}
		this.user = null;
		this.ready = true;
		return null;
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
