/**
 * Client-side app state. Storage keys reuse the ones the site actually writes
 * (`project_r_*`, see docs/reanime-notes/ARCHITECTURE.md#storage-keys) so the
 * behaviour — which preferences survive a reload — matches.
 */
import { browser } from '$app/environment';
import type { Row } from '$lib/notifications';

const read = <T>(key: string, fallback: T): T => {
	if (!browser) return fallback;
	try {
		const raw = localStorage.getItem(`project_r_${key}`);
		if (raw === null) return fallback;
		// The site stores booleans as "1"; everything else is JSON.
		if (raw === '1') return true as T;
		if (raw === '0') return false as T;
		return JSON.parse(raw) as T;
	} catch {
		return fallback;
	}
};

/** Older builds stored the ad answer under `disable_ads` without the prefix. The
 *  reference writes no ads key at all — its switch is inert — so this only reads
 *  a legacy value and never writes. */
const readAds = (): boolean => {
	if (!browser) return false;
	try {
		return localStorage.getItem('disable_ads') === 'true';
	} catch {
		return false;
	}
};

/**
 * What a visitor who has never touched a switch gets. A key still holding its
 * default is not written, so a fresh browser carries no preference keys at all,
 * which is what the reference leaves behind.
 */
const DEFAULTS: Record<string, unknown> = {
	sidebar_hidden: false,
	sidebar_more: false,
	romaji_titles: false,
	theater_mode: false,
	global_chat: true,
	sidebar: true,
	zoom: 1,
	xmas_theme: false,
	dim_watched: true,
	ep_lang_filter: { sub: true, dub: true }
};

const write = (key: string, value: unknown) => {
	if (!browser) return;
	try {
		const name = `project_r_${key}`;
		// The site writes "1" and "0" rather than deleting the key; an absent key
		// means the flag's default, so deleting a switch that defaults to on would
		// read back as on.
		if (value === true) localStorage.setItem(name, '1');
		else if (value === false) localStorage.setItem(name, '0');
		else localStorage.setItem(name, JSON.stringify(value));
	} catch {
		/* storage full or blocked: the preference is just not remembered */
	}
};

/**
 * The site gives every browser an anonymous id on first paint and keeps it in
 * `project_r_guest`; it is what guest-side state is keyed on.
 */
const guestId = (): string => {
	if (!browser) return '';
	const existing = localStorage.getItem('project_r_guest');
	if (existing) return existing;
	const id = crypto.randomUUID();
	try {
		localStorage.setItem('project_r_guest', id);
	} catch {
		/* private mode: the id just will not persist */
	}
	return id;
};

class UiState {
	guest = $state(guestId());
	sidebarHidden = $state(
		read<boolean>('sidebar_hidden', false) || read<boolean>('sidebar', true) === false
	);
	sidebarMore = $state(read('sidebar_more', false));
	romajiTitles = $state(read('romaji_titles', false));
	theaterMode = $state(read('theater_mode', false));
	/** The bar's expanded state is session-only; the reference stores one chat key. */
	chatOpen = $state(false);
	chatVisible = $state(read('global_chat', true));
	zoom = $state(read('zoom', 1));
	xmasTheme = $state(read('xmas_theme', false));
	dimWatched = $state(read('dim_watched', true));
	disableAds = $state(readAds());
	epLangFilter = $state(
		read<{ sub: boolean; dub: boolean }>('ep_lang_filter', { sub: true, dub: true })
	);
	authOpen = $state(false);
	authTab = $state<'login' | 'register' | 'forgot'>('login');

	persist() {
		const keep = (key: string, value: unknown) => {
			if (!browser) return;
			const same = JSON.stringify(value) === JSON.stringify(DEFAULTS[key]);
			if (same && localStorage.getItem(`project_r_${key}`) === null) return;
			write(key, value);
		};
		// The site keeps the answer in project_r_sidebar and mirrors it into
		// project_r_sidebar_hidden, which the layout reads.
		keep('sidebar', !this.sidebarHidden);
		if (!this.sidebarHidden && localStorage.getItem('project_r_sidebar') !== null)
			write('sidebar_hidden', false);
		keep('sidebar_more', this.sidebarMore);
		keep('romaji_titles', this.romajiTitles);
		keep('theater_mode', this.theaterMode);
		keep('global_chat', this.chatVisible);
		keep('zoom', this.zoom);
		keep('xmas_theme', this.xmasTheme);
		keep('dim_watched', this.dimWatched);
		keep('ep_lang_filter', this.epLangFilter);
	}
}

export const ui = new UiState();

export interface Toast {
	id: number;
	title: string;
	body?: string;
	tone: 'default' | 'success' | 'error';
}

class ToastState {
	items = $state<Toast[]>([]);
	private next = 1;

	push(title: string, body?: string, tone: Toast['tone'] = 'default') {
		const id = this.next++;
		this.items = [...this.items, { id, title, body, tone }];
		setTimeout(() => this.dismiss(id), 4200);
	}
	dismiss(id: number) {
		this.items = this.items.filter((t) => t.id !== id);
	}
}

export const toasts = new ToastState();

/** Search history, used by the palette and the search page. */
class RecentSearches {
	items = $state<string[]>(read('recent_searches', [] as string[]));
	add(term: string) {
		const clean = term.trim();
		if (!clean) return;
		this.items = [clean, ...this.items.filter((t) => t !== clean)].slice(0, 8);
		write('recent_searches', this.items);
	}
}
export const recentSearches = new RecentSearches();

/** Watch progress cache used to paint the "watched" tick without a round trip. */
class WatchedCache {
	ids = $state<string[]>(read('watched', [] as string[]));
	mark(key: string) {
		if (this.ids.includes(key)) return;
		this.ids = [...this.ids, key];
		write('watched', this.ids);
	}
	has(key: string) {
		return this.ids.includes(key);
	}
}
export const watched = new WatchedCache();

/** How long the preloaded notification list is trusted before a background refresh. */
const NOTIF_LIST_TTL = 30_000;

class InboxState {
	unread = $state(0);
	bell = $state(0);
	/** Full notification list, preloaded at page load so the bell opens instantly. */
	items = $state<Row[]>([]);
	listLoadedAt = $state(0);
	listInflight: Promise<Row[]> | null = null;
	/** 'loading' only while a list fetch is actually in flight. */
	listState = $state<'idle' | 'loading'>('idle');

	/**
	 * Load (or reuse) the notification list. One in-flight request at a time;
	 * within the TTL the cached list is returned with no network call, so
	 * hover/focus/open triggers coalesce instead of hammering the API.
	 */
	async loadList(force = false): Promise<Row[]> {
		if (!browser) return this.items;
		const fresh = this.listLoadedAt > 0 && Date.now() - this.listLoadedAt < NOTIF_LIST_TTL;
		if (!force && fresh) return this.items;
		if (this.listInflight) return this.listInflight;
		this.listInflight = (async () => {
			this.listState = 'loading';
			try {
				const res = await fetch('/api/v1/notifications').catch(() => null);
				const body = res?.ok ? await res.json().catch(() => null) : null;
				if (body && Array.isArray(body.notifications)) {
					this.items = body.notifications.map((n: Row) => ({ ...n }));
					this.listLoadedAt = Date.now();
					this.bell = this.items.filter((n) => !n.read).length;
				}
			} finally {
				this.listState = 'idle';
				this.listInflight = null;
			}
			return this.items;
		})();
		return this.listInflight;
	}

	async load() {
		if (!browser) return;
		try {
			const [community, notifications] = await Promise.all([
				fetch('/api/v1/community/unread-count').then((r) => (r.ok ? r.json() : null)),
				fetch('/api/v1/notifications/count').then((r) => (r.ok ? r.json() : null))
			]);
			this.unread = Number(community?.count ?? community?.data?.count ?? 0) || 0;
			this.bell =
				Number(notifications?.count ?? notifications?.total ?? notifications?.data?.count ?? 0) ||
				0;
		} catch {
			/* offline: keep the last known counts */
		}
	}

	/** The menu clears one row; the badge follows the number the server reports back. */
	async markRead(id: string) {
		if (!browser) return;
		this.items = this.items.map((n) => (n.id === id ? { ...n, read: true } : n));
		const res = await fetch(`/api/v1/notifications/${encodeURIComponent(id)}/read`, {
			method: 'POST'
		}).catch(() => null);
		const body = res?.ok ? await res.json().catch(() => null) : null;
		if (typeof body?.unread === 'number') this.bell = body.unread;
		else this.bell = Math.max(0, this.bell - 1);
	}

	async markAllRead() {
		if (!browser) return;
		const before = this.items;
		this.items = this.items.map((n) => ({ ...n, read: true }));
		const res = await fetch('/api/v1/notifications/mark-all-read', { method: 'POST' }).catch(
			() => null
		);
		if (res?.ok) this.bell = 0;
		else this.items = before;
	}
}

export const inbox = new InboxState();
