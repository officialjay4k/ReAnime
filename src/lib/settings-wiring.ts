import { toasts } from '$lib/stores/app.svelte';
import { session } from '$lib/stores/session.svelte';

/**
 * The settings page is the original markup, so the controls are reached by their
 * copy and given a listener here. Every control on the page that changes state
 * is handled in this file; nothing on it is decorative.
 */

type State = Record<string, any>;
type SyncState = { service: 'anilist' | 'mal'; anilist: boolean; mal: boolean };

export type SettingsDeps = {
	state: State;
	save: (key: string) => void;
	sync: SyncState;
};

const section = (id: string) => document.querySelector<HTMLElement>(`#section-${id}`);

const once = (element: HTMLElement | null | undefined, flag: string): boolean => {
	if (!element || element.dataset[flag]) return false;
	element.dataset[flag] = '1';
	return true;
};

const post = async (path: string, body?: unknown) =>
	fetch(path, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		...(body === undefined ? {} : { body: JSON.stringify(body) })
	}).catch(() => null);

/** Watchlist folder checkboxes decide which list folders raise an alert. */
function wireNotifFolders(deps: SettingsDeps) {
	const root = section('preferences');
	if (!once(root, 'wiredFolders')) return;
	for (const box of root!.querySelectorAll<HTMLInputElement>(
		'input[type="checkbox"].custom-checkbox'
	)) {
		const label = box.closest('label')?.textContent?.trim().toUpperCase() ?? '';
		if (!label) continue;
		box.checked = (deps.state.notifFolders as string[]).includes(label);
		box.addEventListener('change', () => {
			const current = new Set<string>(deps.state.notifFolders ?? []);
			if (box.checked) current.add(label);
			else current.delete(label);
			deps.state.notifFolders = [...current];
			deps.save('notifFolders');
		});
	}
}

const connectButton = () =>
	[...document.querySelectorAll<HTMLButtonElement>('#section-sync button')].find((candidate) =>
		/Connect|Disconnect/.test(candidate.textContent ?? '')
	);

/** One painter for the trigger, the stats line and the connect button, so the
 *  cards read the stored state on mount and after every change. */
export function applySyncUi(sync: SyncState): void {
	const mal = sync.service === 'mal';
	const connected = mal ? sync.mal : sync.anilist;
	const trigger = document.querySelector<HTMLButtonElement>('.sync-service-trigger');
	const label = trigger?.querySelector('span');
	const logo = trigger?.querySelector<HTMLImageElement>('.sync-service-logo');
	if (label) label.textContent = mal ? 'MyAnimeList' : 'AniList';
	if (logo) logo.src = mal ? '/mal.svg' : '/anilist.svg';
	// The threshold slider is only live behind a linked tracker: until then the
	// reference keeps it dimmed and covered by "…connection required".
	const control = document.querySelector<HTMLElement>('.sync-control');
	const slider = control?.querySelector<HTMLInputElement>('.sync-slider');
	if (slider) slider.disabled = !connected;
	control?.classList.toggle('opacity-20', !connected);
	const overlay = slider?.closest('.pref-item')?.querySelector<HTMLElement>('.lock-overlay');
	if (overlay) overlay.style.display = connected ? 'none' : '';
	const stats = document.querySelector<HTMLElement>('.anilist-stats-text');
	if (stats) stats.textContent = connected ? 'Connected' : 'Not Connected';
	const button = connectButton();
	if (button) {
		// The label is the trailing text node after the icon.
		const text = [...button.childNodes].reverse().find((node) => node.nodeType === Node.TEXT_NODE);
		if (text) text.nodeValue = connected ? ' Disconnect' : ' Connect';
		button.setAttribute(
			'title',
			connected
				? `Disconnect ${mal ? 'MyAnimeList' : 'AniList'}`
				: `Connect ${mal ? 'MyAnimeList' : 'AniList'}`
		);
	}
}

/** Two-item service menu under the trigger. */
function wireSyncService(deps: SettingsDeps) {
	const trigger = document.querySelector<HTMLButtonElement>('.sync-service-trigger');
	if (!once(trigger, 'wired')) return;
	const paint = () => applySyncUi(deps.sync);
	paint();
	const button = connectButton();
	if (button && !button.dataset.wired) {
		button.dataset.wired = '1';
		button.addEventListener('click', async () => {
			const mal = deps.sync.service === 'mal';
			const connected = mal ? deps.sync.mal : deps.sync.anilist;
			const res = await post('/api/v1/user/sync', {
				service: deps.sync.service,
				connected: !connected
			});
			const body = res && res.ok ? await res.json() : null;
			if (!body?.success) return toasts.push('Sync', 'Could not reach the sync service.', 'error');
			deps.sync.mal = Boolean(body.mal);
			deps.sync.anilist = Boolean(body.anilist);
			paint();
			toasts.push(
				'Sync',
				`${mal ? 'MyAnimeList' : 'AniList'} ${connected ? 'disconnected' : 'connected'}.`,
				'success'
			);
		});
	}
	const menu = document.createElement('div');
	menu.className = 'sync-service-menu';
	menu.hidden = true;
	menu.innerHTML = (['anilist', 'mal'] as const)
		.map(
			(id) =>
				`<button type="button" data-service="${id}"><img src="/${id === 'mal' ? 'mal' : 'anilist'}.svg" alt="" /> <span>${id === 'mal' ? 'MyAnimeList' : 'AniList'}</span></button>`
		)
		.join('');
	trigger!.parentElement?.appendChild(menu);
	trigger!.addEventListener('click', () => (menu.hidden = !menu.hidden));
	menu.addEventListener('click', async (event) => {
		const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-service]');
		if (!button) return;
		deps.sync.service = button.dataset.service === 'mal' ? 'mal' : 'anilist';
		menu.hidden = true;
		paint();
		await post('/api/v1/user/sync', { service: deps.sync.service, connected: true });
		toasts.push(
			'Sync',
			`${deps.sync.service === 'mal' ? 'MyAnimeList' : 'AniList'} selected.`,
			'success'
		);
		location.reload();
	});
}

/** Show/hide the password fields. */
function wirePasswordToggles() {
	for (const button of document.querySelectorAll<HTMLButtonElement>('.pw-toggle')) {
		if (!once(button, 'wired')) continue;
		button.setAttribute('aria-label', 'Show password');
		button.setAttribute('aria-pressed', 'false');
		button.addEventListener('click', () => {
			const input = button.parentElement?.querySelector<HTMLInputElement>('input');
			if (!input) return;
			const reveal = input.type === 'password';
			input.type = reveal ? 'text' : 'password';
			button.setAttribute('aria-label', reveal ? 'Hide password' : 'Show password');
			button.setAttribute('aria-pressed', String(reveal));
			button.classList.toggle('revealed', reveal);
		});
	}
}

/** The pencil opens the file picker; the file becomes a data URL on the account. */
function wireAvatar() {
	const button = document.querySelector<HTMLButtonElement>('.avatar-upload-btn');
	const input = button
		?.closest<HTMLElement>('.avatar-frame-wrapper')
		?.querySelector<HTMLInputElement>('input[type="file"]');
	if (!button || !input || !once(button, 'wired')) return;
	button.addEventListener('click', () => input.click());
	input.addEventListener('change', async () => {
		const file = input.files?.[0];
		if (!file) return;
		if (file.size > 300_000) return toasts.push('Account', 'Pick an image under 300 KB.', 'error');
		const dataUrl = await new Promise<string>((resolve, reject) => {
			const reader = new FileReader();
			reader.onload = () => resolve(String(reader.result));
			reader.onerror = () => reject(reader.error);
			reader.readAsDataURL(file);
		}).catch(() => '');
		if (!dataUrl) return toasts.push('Account', 'Could not read that image.', 'error');
		const res = await post('/api/v1/user/avatar', { dataUrl });
		const body = res && res.ok ? await res.json() : null;
		if (!body?.success)
			return toasts.push('Account', body?.message ?? 'Could not save that image.', 'error');
		toasts.push('Account', 'Avatar updated.', 'success');
		await session.refresh();
	});
}

/** Per-anime overrides: list what is set and let it be cleared. */
function wireOverrides() {
	const root = section('preferences');
	const button = root
		? [...root.querySelectorAll<HTMLButtonElement>('button')].find(
				(candidate) => candidate.textContent?.trim() === 'Manage'
			)
		: undefined;
	if (!button || !once(button, 'wired')) return;
	const summary = button
		.closest('.pref-control')
		?.querySelector<HTMLElement>('[data-overrides-summary]');
	const count = (n: number) =>
		n === 0
			? 'No overrides yet — set one from any anime page with the bell button.'
			: `${n} anime ${n === 1 ? 'ignores' : 'ignore'} the rules above with its own setting.`;
	const panel = document.createElement('div');
	panel.className = 'overrides-panel form-field pref-full';
	panel.hidden = true;
	button.closest('.form-field')?.after(panel);
	const render = async () => {
		const res = await fetch('/api/v1/user/anime-notify').catch(() => null);
		const body = res?.ok ? await res.json() : null;
		const prefs = (body?.prefs ?? {}) as Record<string, string>;
		const rows = Object.entries(prefs).filter(([, mode]) => mode !== 'off');
		if (summary) summary.textContent = count(rows.length);
		panel.innerHTML = rows.length
			? `<label>Per-anime overrides</label>${rows
					.map(
						([id, mode]) =>
							`<div class="override-row"><span>${id}</span><span>${mode}</span><button type="button" data-clear="${id}">Remove</button></div>`
					)
					.join('')}`
			: '<label>Per-anime overrides</label><p>No show has its own setting yet. Open a show and use its bell.</p>';
		panel.onclick = async (event) => {
			const target = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-clear]');
			if (!target) return;
			await post('/api/v1/user/anime-notify', { anime_id: target.dataset.clear, mode: 'off' });
			await render();
		};
	};
	button.addEventListener('click', async () => {
		panel.hidden = !panel.hidden;
		if (!panel.hidden) await render();
	});
	// The reference shows the empty sentence before anything is pressed.
	void render();
}

/** Send the confirmation link for the signed-in address. */
export async function requestVerification(): Promise<void> {
	const res = await post('/api/v1/user/verify-email');
	const body = res && res.ok ? await res.json() : null;
	if (!body) return toasts.push('Account', 'Could not send the confirmation link.', 'error');
	if (body.already) return toasts.push('Account', 'This address is already confirmed.', 'default');
	if (body.sent) return toasts.push('Account', 'A confirmation link is on its way.', 'success');
	toasts.push('Account', `No mailer configured. Confirm here: ${body.link}`, 'default');
}

/** Open the sync cards in the shape the stored state describes. */
export async function loadSyncState(sync: SyncState): Promise<void> {
	const res = await fetch('/api/v1/user/sync').catch(() => null);
	const body = res?.ok ? await res.json() : null;
	if (!body?.success) return;
	sync.anilist = Boolean(body.anilist);
	sync.mal = Boolean(body.mal);
	sync.service = body.service === 'mal' ? 'mal' : 'anilist';
	applySyncUi(sync);
}

export function wireSettings(deps: SettingsDeps): void {
	wireNotifFolders(deps);
	wireSyncService(deps);
	wirePasswordToggles();
	wireAvatar();
	wireOverrides();
}
