<script lang="ts">
	import { signOut } from '$lib/signout';
	import { FRAME_ART } from '$lib/cosmetics';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { session } from '$lib/stores/session.svelte';
	import { toasts, ui } from '$lib/stores/app.svelte';
	import { wireSettings, loadSyncState, requestVerification } from '$lib/settings-wiring';
	import {
		migrateLegacyPlayback,
		readPlaybackPrefs,
		writePlaybackPref
	} from '$lib/settings/device-prefs';
	import { etDate } from '$lib/time';

	let { initial = 'account' }: { initial?: 'account' | 'preferences' | 'sync' | 'security' } =
		$props();

	const data = $derived(page.data as any);
	const user = $derived(data.user?.user ?? data.user ?? session.user ?? {});
	let bannerDraft = $state('');
	$effect(() => {
		bannerDraft = (user as any).banner ?? '';
	});
	const signedIn = $derived(Boolean(user?.id ?? user?.userId ?? user?.username));
	const serverSettings = $derived<Record<string, any>>({ ...(data.settings ?? {}) });

	const sections = ['account', 'preferences', 'sync', 'security'] as const;

	// Four controls cannot work without an account: the comment toggle, notification
	// preferences, privacy and tracking. They are marked where they live, so a guest
	// still reads and uses the rest of the pane instead of facing a blurred page.
	const LOCKED_GROUPS = ['Notifications', 'Privacy', 'Tracking'];
	const LOCKED_ROWS = ['Show comments'];

	$effect(() => {
		if (typeof document === 'undefined') return;
		const locked = !signedIn;
		// `data-lock-scope` names which of the four scopes a locked node belongs to, so the
		// lock can be inspected for exactly what it claims instead of guessed at.
		const lock = (node: HTMLElement, scope: string) => {
			node.classList.toggle('blur-content', locked);
			node.toggleAttribute('inert', locked);
			node.setAttribute('aria-disabled', locked ? 'true' : 'false');
			if (locked) node.dataset.lockScope = scope;
			else delete node.dataset.lockScope;
		};
		for (const row of document.querySelectorAll<HTMLElement>('.settings-main .pref-item')) {
			if (LOCKED_ROWS.includes(row.querySelector('h3')?.textContent?.trim() ?? ''))
				lock(row, 'comments');
		}
		for (const title of document.querySelectorAll<HTMLElement>(
			'.settings-main .pref-group-title'
		)) {
			const scope = title.textContent?.trim().toLowerCase() ?? '';
			if (!LOCKED_GROUPS.includes(title.textContent?.trim() ?? '')) continue;
			lock(title, scope);
			// A group owns the rows between its title and the next title.
			for (let row = title.nextElementSibling; row; row = row.nextElementSibling) {
				if (!(row instanceof HTMLElement) || !row.classList.contains('pref-item')) break;
				lock(row, scope);
			}
		}
	});

	type Section = (typeof sections)[number];
	const titles: Record<Section, string> = {
		account: 'Account',
		preferences: 'Preferences',
		sync: 'Sync',
		security: 'Security'
	};

	/** Device preferences are written to localStorage and the ui store; the rest
	 *  go to the account so they follow the user between devices. */
	const device: Record<string, string> = {
		'Dim watched episodes': 'dimWatched',
		'Global chat': 'globalChat',
		Sidebar: 'sidebar',
		'Anime titles': 'romaji'
	};
	// Playback preferences belong to the account so they follow the user between
	// devices; they are mirrored into the player's localStorage fast path.
	// Playback rows are device answers that the account also keeps a copy of. The
	// reference writes project_r_prefs on every click and PATCHes only with a
	// session, which is why a guest can still set them.
	const playback: Record<string, string> = {
		'Auto play': 'autoPlay',
		'Auto next episode': 'autoNext',
		'Skip intro automatically': 'skipIntro',
		'Skip outro automatically': 'skipOutro',
		'Default to Dubbed': 'defaultLang'
	};
	/** The line each device row prints, in [on, off] order, taken from the site. */
	const DEVICE_TOAST: Record<string, [string, string]> = {
		sidebar: ['Sidebar is on', 'Sidebar is off'],
		romaji: ['Titles in romaji', 'Titles in English'],
		globalChat: ['Global chat is on', 'Global chat is hidden'],
		dimWatched: ['Watched episodes will be dimmed', 'Watched episodes will stay at full brightness']
	};
	/** Only these three rows refuse a visitor; the rest answer locally. */
	const GUEST_DENIED = new Set(['pushNotifications', 'friendActivity', 'notifNews']);
	const account: Record<string, string> = {
		'Show comments': 'showComments',
		'Friend activity': 'friendActivity',
		News: 'notifNews'
	};
	const playbackKeys = new Set(['autoPlay', 'autoNext', 'skipIntro', 'skipOutro', 'preferDub']);

	const storedPlayback = readPlaybackPrefs();
	const hasPlaybackAnswer =
		typeof localStorage !== 'undefined' && localStorage.getItem('project_r_prefs') !== null;
	const deviceState = $state<Record<string, boolean>>({
		autoPlay: hasPlaybackAnswer ? storedPlayback.autoPlay : Boolean(serverSettings.autoPlay),
		autoNext: hasPlaybackAnswer ? storedPlayback.autoNext : Boolean(serverSettings.autoNext),
		skipIntro: hasPlaybackAnswer ? storedPlayback.skipIntro : Boolean(serverSettings.skipIntro),
		skipOutro: hasPlaybackAnswer ? storedPlayback.skipOutro : Boolean(serverSettings.skipOutro),
		// The account payload carries a boolean here; the device blob carries the language name.
		preferDub: hasPlaybackAnswer
			? storedPlayback.defaultLang === 'english'
			: Boolean(serverSettings.defaultLang),
		dimWatched: ui.dimWatched,
		globalChat: ui.chatVisible,
		sidebar: !ui.sidebarHidden,
		romaji: ui.romajiTitles,
		disableAds: ui.disableAds
	});
	const accountState = $state<Record<string, any>>({
		showComments: false,
		friendActivity: false,
		notifNews: true,
		notifFriends: true,
		notifFolders: ['WATCHING', 'REWATCHING', 'PLANNING', 'PAUSED'],
		// Unset until an account answers: the reference selects no tier and shows no
		// chip for a guest.
		watchlistVisibility: '',
		watchingVisibility: '',
		syncPercentage: 80,
		...serverSettings
	});
	const sync = $state<{ service: 'anilist' | 'mal'; anilist: boolean; mal: boolean }>({
		service: 'anilist',
		anilist: false,
		mal: false
	});

	let root: HTMLElement | undefined;
	const joinedDate = $derived(
		(user?.joinDate ?? user?.created_at) ? etDate(user?.joinDate ?? user?.created_at) : 'Recently'
	);
	const joinedAgo = $derived.by(() => {
		const stamp = user?.joinDate ?? user?.created_at;
		if (!stamp) return '';
		// An account made this morning has not been around for a day, so the first
		// day reads "today" rather than rounding up to "1 day ago".
		const days = Math.floor((Date.now() - new Date(stamp).getTime()) / 86400000);
		if (days < 1) return 'today';
		if (days === 1) return 'yesterday';
		if (days < 31) return `${days} days ago`;
		const months = Math.round(days / 30);
		return `${months} month${months === 1 ? '' : 's'} ago`;
	});

	onMount(() => {
		document.body.classList.add('has-settings-tabs');
		try {
			const raw = localStorage.getItem('project_r_settings');
			if (raw) Object.assign(deviceState, JSON.parse(raw));
			migrateLegacyPlayback();
		} catch {}
		// The player reads the device mirror, so seed it with the account's
		// playback preferences the first time this device opens settings.
		saveDevice();
		wireNav();
		wireScrollSpy();
		// The signed-in panes render behind `{#if signedIn}`, so the first frame can arrive
		// before the form exists. Each wire call is idempotent, so a short retry loop is what
		// keeps the buttons live instead of leaving them inert when the DOM settles late.
		const wireSignedIn = () => {
			if (!signedIn) return;
			wireProfile();
			wireSecurity();
			wireSync();
			wireSignOut();
		};
		wireSignedIn();
		if (signedIn) void loadSyncState(sync);
		let wireTries = 0;
		const wireUntilReady = () => {
			wireSignedIn();
			const ready = Boolean(document.querySelector('#section-account .form-actions .btn-primary[data-wired]'));
			if (!ready && ++wireTries < 180) requestAnimationFrame(wireUntilReady);
		};
		requestAnimationFrame(wireUntilReady);

		// A settings page is a fresh page: open it at the top instead of
		// inheriting whatever scroll position the browser restored. The reset
		// runs before the first frame only: a timer that fires later would move
		// the pane out from under a pointer that is already on its way to a
		// button.
		const toTop = () => {
			window.scrollTo(0, 0);
			const main = document.querySelector<HTMLElement>('.settings-main');
			if (main) main.scrollTop = 0;
		};
		toTop();
		requestAnimationFrame(toTop);

		if (initial !== 'account') {
			const jump = () => {
				const target = document.getElementById(`section-${initial}`);
				const main = document.querySelector<HTMLElement>('.settings-main');
				if (!target || !main) return;
				// Below lg the pane grows with the page instead of scrolling, so the
				// section is reached through the window rather than the pane.
				if (main.scrollHeight > main.clientHeight + 4) {
					main.scrollTop = sectionTop(target, main);
				} else {
					const tabs = document.querySelector('.mobile-tabs');
					const offset = tabs ? tabs.getBoundingClientRect().bottom + 8 : 0;
					window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - offset });
				}
				setActiveNav(initial);
			};
			requestAnimationFrame(() => requestAnimationFrame(jump));
		}
		return () => document.body.classList.remove('has-settings-tabs');
	});

	function saveDevice() {
		ui.sidebarHidden = !deviceState.sidebar;
		ui.romajiTitles = deviceState.romaji;
		ui.chatVisible = deviceState.globalChat;
		ui.dimWatched = deviceState.dimWatched;
		ui.persist();
	}

	// The button only renders once an account has a picture, so the listener lives
	// with the markup instead of the mount-time wiring.
	async function saveBanner() {
		if (!signedIn) return;
		const res = await fetch('/api/v1/user/banner', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ url: bannerDraft.trim() })
		}).catch(() => null);
		const body = res && res.ok ? await res.json().catch(() => null) : null;
		if (!body?.success)
			return toasts.push('Account', body?.message ?? 'Could not save that banner.', 'error');
		toasts.push('Account', 'Banner updated.', 'success');
		await session.refresh();
	}

	async function uploadBannerFile(file?: File | null) {
		if (!signedIn || !file) return;
		if (file.size > 900 * 1024)
			return toasts.push('Account', 'Banner must be under 900 KB.', 'error');
		const dataUrl = await new Promise<string>((resolve, reject) => {
			const reader = new FileReader();
			reader.onload = () => resolve(String(reader.result ?? ''));
			reader.onerror = () => reject(new Error('Could not read that image.'));
			reader.readAsDataURL(file);
		}).catch(() => '');
		if (!dataUrl) return;
		const res = await fetch('/api/v1/user/banner', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ dataUrl })
		}).catch(() => null);
		const body = res && res.ok ? await res.json().catch(() => null) : null;
		if (!body?.success)
			return toasts.push('Account', body?.message ?? 'Could not save that banner.', 'error');
		toasts.push('Account', 'Banner updated.', 'success');
		await session.refresh();
	}

	async function removeAvatar() {
		const res = await fetch('/api/v1/user/avatar', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ clear: true })
		}).catch(() => null);
		const body = res && res.ok ? await res.json().catch(() => null) : null;
		if (!body?.success) return toasts.push('Account', 'Could not remove that image.', 'error');
		toasts.push('Account', 'Avatar removed.', 'success');
		await session.refresh();
	}

	async function saveAccount(key: string): Promise<boolean> {
		if (!signedIn) return false;
		const saved = await postSetting({ [key]: accountState[key] });
		if (saved && playbackKeys.has(key)) saveDevice();
		return saved;
	}

	/** One PATCH with a hard deadline. A stalled instance used to hold the reply for
	 *  ten seconds before the toggle gave up; eight seconds plus one retry is more
	 *  patience than a preference is worth. */
	async function postSetting(body: unknown): Promise<boolean> {
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), 8_000);
		try {
			const res = await fetch('/api/v1/user/settings', {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(body),
				signal: controller.signal
			});
			return res.ok;
		} catch {
			return false;
		} finally {
			clearTimeout(timer);
		}
	}

	/** The markup is the original's, so the controls are found by their copy and
	 *  bound here instead of being re-rendered. */
	/** Watchlist folders are a set of uppercase names; the account keeps the list. */
	function wireFolders() {
		const shell = root ?? document.querySelector('.settings-shell');
		if (!shell) return;
		const boxes = shell.querySelectorAll<HTMLInputElement>('input[data-folder]');
		if (!boxes.length) return;
		const current = () =>
			Array.from(shell.querySelectorAll<HTMLInputElement>('input[data-folder]'))
				.filter((box) => box.checked)
				.map((box) => box.dataset.folder ?? '')
				.filter(Boolean);
		for (const box of boxes) {
			box.checked = (accountState.notifFolders as string[]).includes(box.dataset.folder ?? '');
			if (box.dataset.wired) continue;
			box.dataset.wired = '1';
			box.addEventListener('change', () => {
				if (!signedIn) {
					toasts.push(
						'You must be logged in to change notification preferences',
						undefined,
						'error'
					);
					box.checked = true;
					return;
				}
				const previous = [...(accountState.notifFolders as string[])];
				const next = current();
				if (!next.length) {
					toasts.push('You must have at least one folder enabled', undefined, 'error');
					box.checked = true;
					return;
				}
				accountState.notifFolders = next;
				void saveAccount('notifFolders').then((saved) => {
					if (saved) return toasts.push('Notification folders updated', undefined, 'success');
					toasts.push('Failed to update preference', undefined, 'error');
					accountState.notifFolders = previous;
					box.checked = previous.includes(box.dataset.folder ?? '');
				});
			});
		}
	}

	const TOGGLE_KEYS: Record<string, string> = {
		'Auto play': 'autoPlay',
		'Auto next episode': 'autoNext',
		'Skip intro automatically': 'skipIntro',
		'Skip outro automatically': 'skipOutro',
		'Dim watched episodes': 'dimWatched',
		'Global chat': 'globalChat',
		Sidebar: 'sidebar',
		'Romaji titles': 'romaji',
		'Prefer dub': 'preferDub'
	};

	function wireToggles() {
		const shell = root ?? document.querySelector('.settings-shell');
		if (!shell) return;
		for (const item of shell.querySelectorAll<HTMLElement>('.pref-item')) {
			const title = item.querySelector('.pref-desc h3')?.textContent?.trim() ?? '';
			const key = TOGGLE_KEYS[title] ?? device[title] ?? playback[title] ?? account[title];
			// "Disable Ads" is inert on the reference: the switch does not move for a
			// guest or a member, writes nothing and calls nothing.
			if (!key) continue;
			const isDevice = key in device;
			const isPlayback = key in playback;
			const button = item.querySelector<HTMLButtonElement>('.toggle-switch');
			if (!button || button.dataset.wired) continue;
			button.dataset.wired = '1';
			const on =
				isDevice || isPlayback
					? deviceState[key === 'defaultLang' ? 'preferDub' : key]
					: Boolean(accountState[key]);
			button.classList.toggle('active', on);
			button.setAttribute('aria-pressed', String(on));
			button.querySelector('.toggle-thumb')?.classList.toggle('active', on);
			button.addEventListener('click', () => {
				const next = !button.classList.contains('active');
				const paint = (on: boolean) => {
					button.classList.toggle('active', on);
					button.setAttribute('aria-pressed', String(on));
					button.querySelector('.toggle-thumb')?.classList.toggle('active', on);
				};
				paint(next);
				// Each device row toasts its own line, the same one a guest and a member see.
				if (isDevice) {
					deviceState[key] = next;
					saveDevice();
					const line = DEVICE_TOAST[key]?.[next ? 0 : 1];
					if (line) toasts.push(line, undefined, 'success');
					return;
				}
				const mirror = (on: boolean) => {
					if (key === 'defaultLang') writePlaybackPref('defaultLang', on ? 'english' : 'japanese');
					else if (isPlayback) writePlaybackPref(key as 'autoPlay', on);
				};
				if (isPlayback) deviceState[key === 'defaultLang' ? 'preferDub' : key] = next;
				else accountState[key] = next;
				if (isPlayback) mirror(next);
				const revert = () => {
					paint(!next);
					if (isPlayback) {
						deviceState[key === 'defaultLang' ? 'preferDub' : key] = !next;
						mirror(!next);
					} else accountState[key] = !next;
				};
				if (!signedIn) {
					// Three rows need a session; every other row answers locally and says so.
					if (GUEST_DENIED.has(key)) {
						toasts.push('You must be logged in to change this setting', undefined, 'error');
						revert();
						return;
					}
					toasts.push('Setting updated (locally)', undefined, 'success');
					return;
				}
				void postSetting({ [key]: next }).then((saved) => {
					if (saved) return toasts.push('Setting updated', undefined, 'success');
					toasts.push('Failed to update setting', undefined, 'error');
					revert();
				});
			});
		}
		// The reference's switch mirrors a real push subscription, not the permission:
		// it asks the service worker's push manager on mount, and on click it
		// subscribes through /notifications/vapid-public-key or unsubscribes.
		const pushItem = Array.from(shell.querySelectorAll<HTMLElement>('.pref-item')).find(
			(item) => item.querySelector('.pref-desc h3')?.textContent?.trim() === 'Browser Notifications'
		);
		const pushButton = pushItem?.querySelector<HTMLButtonElement>('.toggle-switch');
		if (pushButton && !pushButton.dataset.permission) {
			pushButton.dataset.permission = '1';
			const supported =
				typeof navigator !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window;
			const setPush = (on: boolean) => {
				pushButton.classList.toggle('active', on);
				pushButton.setAttribute('aria-pressed', String(on));
				pushButton.querySelector('.toggle-thumb')?.classList.toggle('active', on);
			};
			const keyBytes = (base64: string) => {
				const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4))
					.replace(/-/g, '+')
					.replace(/_/g, '/');
				const raw = atob(padded);
				return Uint8Array.from(raw, (char) => char.charCodeAt(0));
			};
			if (supported) {
				navigator.serviceWorker.ready
					.then((registration) => registration.pushManager.getSubscription())
					.then((subscription) => setPush(Boolean(subscription)))
					.catch(() => setPush(false));
			} else setPush(false);
			pushButton.addEventListener('click', async () => {
				if (!supported) return;
				if (!signedIn) {
					toasts.push('You must be logged in to enable push notifications', undefined, 'error');
					return;
				}
				try {
					const registration = await navigator.serviceWorker.ready;
					const existing = await registration.pushManager.getSubscription();
					if (existing) {
						await existing.unsubscribe();
						await fetch(
							`/api/v1/notifications/unsubscribe?endpoint=${encodeURIComponent(existing.endpoint)}`,
							{ method: 'DELETE', credentials: 'include' }
						);
						setPush(false);
						toasts.push('Push notifications disabled', undefined, 'success');
						return;
					}
					if ((await Notification.requestPermission()) !== 'granted') return;
					const keyResponse = await fetch('/api/v1/notifications/vapid-public-key');
					const { publicKey } = await keyResponse.json();
					const created = await registration.pushManager.subscribe({
						userVisibleOnly: true,
						applicationServerKey: keyBytes(publicKey)
					});
					await fetch('/api/v1/notifications/subscribe', {
						method: 'POST',
						credentials: 'include',
						headers: { 'content-type': 'application/json' },
						body: JSON.stringify(created.toJSON())
					});
					setPush(true);
					toasts.push('Push notifications enabled', undefined, 'success');
				} catch {
					toasts.push('Failed to enable push notifications', undefined, 'error');
				}
			});
		}

		// The threshold only means something once a tracker is linked, which is why
		// the markup ships it disabled; enable it and persist on change.
		const slider = shell.querySelector<HTMLInputElement>('.sync-slider');
		if (slider && !slider.dataset.wired) {
			slider.dataset.wired = '1';
			const linked = Boolean(sync.anilist || sync.mal);
			slider.disabled = !linked;
			const value = hasPlaybackAnswer
				? storedPlayback.syncPercentage
				: Number(accountState.syncPercentage ?? 80);
			slider.value = String(value);
			const paintSlider = (n: number) => {
				const pct = ((n - 50) / 50) * 100;
				slider.style.background = `linear-gradient(to right, var(--primary) ${pct}%, rgba(255,255,255,0.1) ${pct}%)`;
				const label = slider.parentElement?.querySelector('.sync-value');
				if (label) label.textContent = `${n}%`;
			};
			paintSlider(value);
			slider.addEventListener('input', () => paintSlider(Number(slider.value)));
			slider.addEventListener('change', () => {
				const previous = Number(accountState.syncPercentage ?? 80);
				accountState.syncPercentage = Number(slider.value);
				writePlaybackPref('syncPercentage', accountState.syncPercentage);
				void saveAccount('syncPercentage').then((saved) => {
					if (saved) return;
					accountState.syncPercentage = previous;
					slider.value = String(previous);
					paintSlider(previous);
				});
			});
		}

		// Privacy is a segmented control of role=radio buttons, so the visibility
		// keys are wired here rather than through the radio-input loop below.
		accountState.watchlistVisibility = 'public';
		const tierGroups: Record<string, string> = {
			'Who can see your watchlist': 'watchlistVisibility',
			"Who can see what you're watching": 'watchingVisibility'
		};
		const tierValue = (label: string) =>
			label === 'Friends' ? 'friends' : label === 'Nobody' ? 'private' : 'public';
		for (const group of shell.querySelectorAll<HTMLElement>('.tier-control')) {
			const key = tierGroups[group.getAttribute('aria-label') ?? ''];
			if (!key || group.dataset.wired) continue;
			if (key === 'watchlistVisibility') {
				group.closest('.pref-item')?.remove();
				continue;
			}
			group.dataset.wired = '1';
			const buttons = Array.from(group.querySelectorAll<HTMLButtonElement>('button[role="radio"]'));
			// The chip is the sentence under the control in the reference: measured as
			// "Anyone can see it" for `public` and "Only you" for `private`. No answer yet
			// means no chip; "friends" is unmeasured and borrows the wording.
			const notes: Record<string, string> = {
				public: 'Anyone can see it',
				friends: 'Friends can see it',
				private: 'Only you'
			};
			let chip = group.querySelector<HTMLElement>('.tier-note');
			if (!chip) {
				chip = document.createElement('span');
				chip.className = 'pref-label tier-note c-vqvdfg';
				group.append(chip);
			}
			const seg = group.querySelector<HTMLElement>('.tier-seg');
			const paint = () => {
				// A visitor has no answer to show: the reference leaves all three tiers unselected
				// rather than guessing "Everyone", and the thumb appears only once one is chosen.
				const current = signedIn ? String(accountState[key] ?? '') : '';
				const index = buttons.findIndex(
					(button) => tierValue(button.textContent?.trim() ?? '') === current
				);
				buttons.forEach((button, i) => {
					button.classList.toggle('active', i === index);
					button.setAttribute('aria-checked', String(i === index));
				});
				seg?.classList.toggle('is-set', index >= 0);
				if (index >= 0) {
					// The thumb is the selection: the markup's fixed index put the green pill under
					// "Nobody" whatever the user chose, so the active label sat on the dark track at
					// 2.3:1 and an inactive one on the pill at 1.4:1.
					seg?.style.setProperty('--i', String(index));
				}
				if (chip) chip.textContent = (current && notes[current]) || '';
			};
			paint();
			for (const button of buttons) {
				button.addEventListener('click', () => {
					const previous = String(accountState[key] ?? '');
					accountState[key] = tierValue(button.textContent?.trim() ?? '');
					paint();
					void saveAccount(key).then((saved) => {
						if (saved) return;
						accountState[key] = previous;
						paint();
					});
				});
			}
		}

		for (const input of shell.querySelectorAll<HTMLInputElement>(
			'input[type="radio"][name="notifLang"], input[name="watchlistVisibility"], input[name="watchingVisibility"]'
		)) {
			if (input.dataset.wired) continue;
			input.dataset.wired = '1';
			input.checked = String(accountState[input.name] ?? 'all') === input.value;
			input.addEventListener('change', () => {
				if (!input.checked) return;
				if (!signedIn) {
					toasts.push(
						'You must be logged in to change notification preferences',
						undefined,
						'error'
					);
					return;
				}
				const language = input.name === 'notifLang';
				const previous = String(accountState[input.name] ?? 'all');
				accountState[input.name] = input.value;
				void saveAccount(input.name).then((saved) => {
					if (saved)
						return toasts.push(
							language ? 'Notification language updated' : 'Setting updated',
							undefined,
							'success'
						);
					toasts.push(
						language ? 'Failed to update preference' : 'Failed to update setting',
						undefined,
						'error'
					);
					accountState[input.name] = previous;
					input.checked = true;
				});
			});
		}
	}

	function wireNav() {
		const shell = root ?? document.querySelector('.settings-shell');
		if (!shell) return;

		const go = (id: string) => {
			setActiveNav(id);
			setTimeout(() => setActiveNav(id), 700);
			const target = document.getElementById(`section-${id}`);
			const main = shell.querySelector<HTMLElement>('.settings-main');
			if (!target) return;
			if (main && main.scrollHeight > main.clientHeight + 4)
				main.scrollTo({ top: sectionTop(target, main), behavior: 'smooth' });
			else
				window.scrollTo({
					top: target.getBoundingClientRect().top + window.scrollY,
					behavior: 'smooth'
				});
			const href = `/profile/${id}`;
			if (location.pathname !== href) history.replaceState(history.state, '', href);
		};

		for (const [selector, attr] of [
			['.sidebar-nav-item', 'wired'],
			['.mobile-tab', 'tabs']
		] as const) {
			shell.querySelectorAll<HTMLElement>(selector).forEach((el, index) => {
				if (el.dataset[attr]) return;
				el.dataset[attr] = '1';
				el.addEventListener('click', () => go(sections[index]));
			});
		}
	}

	function sectionTop(section: HTMLElement, main: HTMLElement) {
		return section.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop;
	}

	function setActiveNav(id: string) {
		const shellEl = root ?? document.querySelector('.settings-shell');
		const index = sections.indexOf(id as Section);
		if (!shellEl || index < 0) return;
		shellEl
			.querySelectorAll<HTMLElement>('.sidebar-nav-item')
			.forEach((el, i) => el.classList.toggle('active', i === index));
		shellEl
			.querySelectorAll<HTMLElement>('.mobile-tab')
			.forEach((el, i) => el.classList.toggle('active', i === index));
	}

	function wireScrollSpy() {
		const shellEl = root ?? document.querySelector('.settings-shell');
		const main = shellEl?.querySelector<HTMLElement>('.settings-main');
		if (!shellEl || !main || main.dataset.spy) return;
		main.dataset.spy = '1';
		const ids = sections.filter((id) => document.getElementById(`section-${id}`));
		// Above 1024 the settings column is the scroll container; below it the column is as
		// tall as its content and the page scrolls. Reading whichever one is scrolling is
		// what makes the rail follow in both layouts.
		const columnScrolls = () => main.scrollHeight > main.clientHeight + 1;
		const sectionOffset = (section: HTMLElement) =>
			columnScrolls()
				? sectionTop(section, main) - main.scrollTop
				: section.getBoundingClientRect().top;
		const currentSection = () => {
			let current = ids[0] ?? 'account';
			for (const id of ids) {
				const section = document.getElementById(`section-${id}`);
				if (section && sectionOffset(section) <= 140) current = id;
			}
			return current;
		};
		const mark = () => {
			const current = currentSection();
			setActiveNav(current);
			if (location.pathname.startsWith('/profile')) {
				const path = current === 'account' ? '/profile' : `/profile/${current}`;
				if (location.pathname !== path) history.replaceState(history.state, '', path);
			}
		};
		let frame = 0;
		const onScroll = () => {
			if (frame) return;
			frame = requestAnimationFrame(() => {
				frame = 0;
				mark();
			});
		};
		main.addEventListener('scroll', onScroll, { passive: true });
		window.addEventListener(
			'scroll',
			() => {
				if (!columnScrolls()) onScroll();
			},
			{ passive: true }
		);
		mark();
	}

	function wireProfile() {
		// The account pane opens with the banner form, and the identity fields live in the
		// next one; anchoring on the display-name input picks the form that owns Save Changes.
		const form =
			document.querySelector<HTMLElement>('#edit-displayname')?.closest<HTMLElement>('.profile-form') ??
			document.querySelector<HTMLElement>('#section-account .profile-form');
		const save = form?.querySelector<HTMLButtonElement>('.form-actions .btn-primary');
		if (!form || !save || save.dataset.wired) return;
		save.dataset.wired = '1';
		save.addEventListener('click', async (event) => {
			event.preventDefault();
			const value = (id: string) =>
				(form.querySelector<HTMLInputElement>(`#${id}`)?.value ?? '').trim();
			const res = await fetch('/api/v1/user/profile', {
				method: 'PATCH',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					username: value('edit-username'),
					display_name: value('edit-displayname'),
					bio: value('edit-bio'),
					website: value('edit-website')
				})
			}).catch(() => null);
			if (res?.ok) {
				toasts.push('Account', 'Profile updated.', 'success');
				await session.refresh();
			} else toasts.push('Account', 'Could not save your profile.', 'error');
		});
		const bio = form.querySelector<HTMLTextAreaElement>('#edit-bio');
		const count = form.querySelector<HTMLElement>('.char-count');
		bio?.addEventListener('input', () => {
			if (count) count.textContent = `${bio.value.length}/500`;
		});
	}

	function wireSecurity() {
		const section = document.querySelector<HTMLElement>('#section-security');
		if (!section) return;
		const passwordForm = section.querySelector<HTMLElement>('form');
		const passwordButton = passwordForm?.querySelector<HTMLButtonElement>('button[type="submit"]');
		if (passwordForm && passwordButton && !passwordButton.dataset.wired) {
			passwordButton.dataset.wired = '1';
			passwordForm.addEventListener('submit', async (event) => {
				event.preventDefault();
				const value = (id: string) =>
					passwordForm.querySelector<HTMLInputElement>(`#${id}`)?.value ?? '';
				if (value('new-pw') !== value('confirm-pw'))
					return toasts.push('Security', 'New passwords do not match.', 'error');
				const res = await fetch('/api/v1/user/password', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ current: value('current-pw'), next: value('new-pw') })
				}).catch(() => null);
				const body = res && res.ok ? await res.json() : null;
				if (body?.success) {
					toasts.push('Security', 'Password updated.', 'success');
					passwordForm.querySelectorAll('input').forEach((input) => (input.value = ''));
				} else toasts.push('Security', body?.message ?? 'Could not update your password.', 'error');
			});
		}
		const emailForm = section.querySelectorAll<HTMLElement>('form')[1];
		const emailButton = emailForm?.querySelector<HTMLButtonElement>('button[type="submit"]');
		if (emailForm && emailButton && !emailButton.dataset.wired) {
			emailButton.dataset.wired = '1';
			emailForm.addEventListener('submit', async (event) => {
				event.preventDefault();
				const res = await fetch('/api/v1/user/email', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({
						email: emailForm.querySelector<HTMLInputElement>('#change-email-new')?.value ?? '',
						password: emailForm.querySelector<HTMLInputElement>('#change-email-pw')?.value ?? ''
					})
				}).catch(() => null);
				const body = res && res.ok ? await res.json() : null;
				if (body?.success) {
					toasts.push('Security', 'Email updated.', 'success');
					await session.refresh();
				} else toasts.push('Security', body?.message ?? 'Could not update your email.', 'error');
			});
		}
		// The captured markup ships both buttons with a static `disabled` and leaves
		// them to the page's own script. Nothing opened them, so neither form could
		// ever be submitted — pressing Enter did nothing at all.
		const gate = (form: HTMLElement, button: HTMLButtonElement, ready: () => boolean) => {
			if (button.dataset.gated) return;
			button.dataset.gated = '1';
			const sync = () => (button.disabled = !ready());
			form.addEventListener('input', sync);
			sync();
		};
		const field = (form: HTMLElement, id: string) =>
			form.querySelector<HTMLInputElement>(`#${id}`)?.value ?? '';
		if (passwordForm && passwordButton)
			gate(passwordForm, passwordButton, () => {
				const next = field(passwordForm, 'new-pw');
				return (
					!!field(passwordForm, 'current-pw') &&
					next.length >= 8 &&
					next === field(passwordForm, 'confirm-pw')
				);
			});
		if (emailForm && emailButton)
			gate(emailForm, emailButton, () => {
				const next = field(emailForm, 'change-email-new');
				return next.includes('@') && !!field(emailForm, 'change-email-pw');
			});
	}

	/** AniList and MAL both hand out a code at a redirect URI the owner registers; the
	 *  client ids are build-time public values, so a missing one is reported instead of
	 *  pretending the click did something. MAL additionally demands PKCE. */
	const syncClients = {
		anilist: {
			id: import.meta.env.PUBLIC_ANILIST_CLIENT_ID as string | undefined,
			authorize: 'https://anilist.co/api/v2/oauth/authorize'
		},
		mal: {
			id: import.meta.env.PUBLIC_MAL_CLIENT_ID as string | undefined,
			authorize: 'https://myanimelist.net/v1/oauth2/authorize'
		}
	} as const;

	function base64url(bytes: Uint8Array) {
		return btoa(String.fromCharCode(...bytes))
			.replace(/\+/g, '-')
			.replace(/\//g, '_')
			.replace(/=+$/, '');
	}

	async function startSyncOauth(service: 'anilist' | 'mal') {
		const client = syncClients[service];
		const label = service === 'mal' ? 'MyAnimeList' : 'AniList';
		if (!client.id) {
			toasts.push(
				'Sync',
				`${label} connection needs ${service === 'mal' ? 'PUBLIC_MAL_CLIENT_ID' : 'PUBLIC_ANILIST_CLIENT_ID'} at build time.`,
				'error'
			);
			return;
		}
		const redirect = `${location.origin}/profile?sync=${service}`;
		const url = new URL(client.authorize);
		url.searchParams.set('client_id', client.id);
		url.searchParams.set('response_type', 'code');
		url.searchParams.set('redirect_uri', redirect);
		if (service === 'mal') {
			const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
			const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
			sessionStorage.setItem('mal_pkce_verifier', verifier);
			url.searchParams.set('code_challenge', base64url(new Uint8Array(digest)));
			url.searchParams.set('code_challenge_method', 'S256');
		}
		location.href = url.toString();
	}

	function wireSync() {
		const section = document.querySelector<HTMLElement>('#section-sync');
		if (!section) return;
		const integrator = section.querySelector<HTMLElement>('.anilist-integrator');
		const connect = [...(integrator?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find(
			(b) => /Connect/i.test(b.textContent ?? '')
		);
		if (connect && !connect.dataset.wired) {
			connect.dataset.wired = '1';
			connect.addEventListener('click', () => {
				const alt =
					integrator?.querySelector('.integrator-logo-img')?.getAttribute('alt') ?? 'AniList';
				void startSyncOauth(/myanimelist/i.test(alt) ? 'mal' : 'anilist');
			});
		}
		section.querySelectorAll<HTMLElement>('.format-card').forEach((card) => {
			if (card.dataset.wired) return;
			card.dataset.wired = '1';
			const title = card.querySelector('.fc-title')?.textContent ?? '';
			const format = title.includes('JSON') ? 'json' : title.includes('XML') ? 'xml' : 'txt';
			const buttons = [...card.querySelectorAll<HTMLButtonElement>('button')];
			const download = buttons.find((b) => /Download/.test(b.textContent ?? ''));
			const upload = buttons.find((b) => /Import/.test(b.textContent ?? ''));
			download?.addEventListener('click', async () => {
				const res = await fetch(`/api/v1/user/export?format=${format}`).catch(() => null);
				if (!res?.ok) return toasts.push('Sync', 'Export failed.', 'error');
				const blob = await res.blob();
				const url = URL.createObjectURL(blob);
				const a = document.createElement('a');
				a.href = url;
				a.download = `watchlist.${format}`;
				a.click();
				URL.revokeObjectURL(url);
			});
			upload?.addEventListener('click', () => {
				const input = document.createElement('input');
				input.type = 'file';
				input.accept = format === 'json' ? '.json' : format === 'xml' ? '.xml' : '.txt';
				input.addEventListener('change', async () => {
					const file = input.files?.[0];
					if (!file) return;
					const res = await fetch('/api/v1/user/import', {
						method: 'POST',
						headers: { 'content-type': 'application/json' },
						body: JSON.stringify({ format, data: await file.text() })
					}).catch(() => null);
					if (res?.ok) toasts.push('Sync', 'Watchlist imported.', 'success');
					else toasts.push('Sync', 'Import failed.', 'error');
				});
				input.click();
			});
		});
	}

	function wireSignOut() {
		const button = [
			...document.querySelectorAll<HTMLButtonElement>('#section-account button')
		].find((b) => /Sign Out/.test(b.textContent ?? ''));
		if (!button || button.dataset.wired) return;
		button.dataset.wired = '1';
		button.addEventListener('click', () => void signOut());
		const verify = [
			...document.querySelectorAll<HTMLButtonElement>('#section-account button')
		].find((b) => /Verify Email/.test(b.textContent ?? ''));
		verify?.addEventListener('click', () => void requestVerification());
	}

	function wireGuest() {
		const button = document.querySelector<HTMLButtonElement>('.login-overlay .btn-primary');
		if (!button || button.dataset.wired) return;
		button.dataset.wired = '1';
		button.addEventListener('click', () => (ui.authOpen = true));
	}

	// The reveal buttons are icon-only and ship without a handler; without one the
	// field stays masked and the button reads as broken to a screen reader.
	function togglePw(event: MouseEvent) {
		const button = event.currentTarget as HTMLButtonElement;
		const input = button.previousElementSibling as HTMLInputElement | null;
		if (!input) return;
		const show = input.type === 'password';
		input.type = show ? 'text' : 'password';
		button.setAttribute('aria-pressed', String(show));
		button.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
	}

	$effect(() => {
		if (!root) return;
		wireNav();
		wireScrollSpy();
		wireToggles();
		wireFolders();
		if (signedIn) wireSettings({ state: accountState, save: saveAccount, sync });
		if (!signedIn) wireGuest();
	});
</script>

<svelte:head>
	<title>{titles[initial]} · ReAnime</title>
	<meta
		name="description"
		content="Manage your ReAnime account, preferences, sync and security."
	/>
</svelte:head>

<div class="flex-1 c-vqvdfg">
	<div
		class="settings-shell rail-nav is-ready drts c-vqvdfg"
		bind:this={root}
		class:guest={!signedIn}
		data-ad-free=""
	>
		<aside class="settings-sidebar animate-fade-in c-vqvdfg" style="animation-delay: 50ms;">
			<div>
				<h2 class="sidebar-label c-vqvdfg">Settings</h2>
				<nav class="sidebar-nav c-vqvdfg">
					<button class="sidebar-nav-item active c-vqvdfg"
						><svg
							xmlns="http://www.w3.org/2000/svg"
							width="24"
							height="24"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
							style="width: 16px; height: 16px; flex-shrink: 0;"
							class="lucide-icon lucide lucide-user c-vqvdfg"
							><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"></path><circle
								cx="12"
								cy="7"
								r="4"
							></circle></svg
						> Account</button
					><button class="sidebar-nav-item c-vqvdfg"
						><svg
							xmlns="http://www.w3.org/2000/svg"
							width="24"
							height="24"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
							style="width: 16px; height: 16px; flex-shrink: 0;"
							class="lucide-icon lucide lucide-settings c-vqvdfg"
							><path
								d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"
							></path><circle cx="12" cy="12" r="3"></circle></svg
						> Preferences</button
					><button class="sidebar-nav-item c-vqvdfg"
						><svg
							xmlns="http://www.w3.org/2000/svg"
							width="24"
							height="24"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
							style="width: 16px; height: 16px; flex-shrink: 0;"
							class="lucide-icon lucide lucide-refresh-cw c-vqvdfg"
							><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"></path><path
								d="M21 3v5h-5"
							></path><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"></path><path
								d="M8 16H3v5"
							></path></svg
						> Sync</button
					><button class="sidebar-nav-item c-vqvdfg"
						><svg
							xmlns="http://www.w3.org/2000/svg"
							width="24"
							height="24"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
							style="width: 16px; height: 16px; flex-shrink: 0;"
							class="lucide-icon lucide lucide-lock c-vqvdfg"
							><rect width="18" height="11" x="3" y="11" rx="2" ry="2"></rect><path
								d="M7 11V7a5 5 0 0 1 10 0v4"
							></path></svg
						> Security</button
					>
				</nav>
			</div>
			<div class="sidebar-stats c-vqvdfg">
				<h3 class="sidebar-label c-vqvdfg">Account Info</h3>
				<div class="stat-item c-vqvdfg">
					<span class="stat-label c-vqvdfg">User ID</span>
					<span class="stat-value stat-value-small c-vqvdfg">{user.id ?? '—'}</span>
				</div>
				<div class="stat-item c-vqvdfg">
					<span class="stat-label c-vqvdfg">Email</span>
					<span class="stat-value c-vqvdfg">{user.email ?? 'Guest'}</span>
				</div>
				<div class="stat-item c-vqvdfg">
					<span class="stat-label c-vqvdfg">Status <span class="status-dot c-vqvdfg"></span></span>
					<span class="stat-value c-vqvdfg">Unverified</span>
				</div>
			</div>
		</aside>
		<div class="settings-main c-vqvdfg" class:is-locked={!signedIn}>
			<nav
				class="mobile-tabs c-vqvdfg"
				aria-label="Settings sections"
				style="--tab-index: 0; --tab-glass: 0;"
			>
				<button type="button" class="mobile-tab active c-vqvdfg" aria-current="true">Account</button
				><button type="button" class="mobile-tab c-vqvdfg">Preferences</button><button
					type="button"
					class="mobile-tab c-vqvdfg">Sync</button
				><button type="button" class="mobile-tab c-vqvdfg">Security</button>
				<span class="mobile-tab-ink c-vqvdfg" aria-hidden="true"></span>
			</nav>
			<section
				data-section="account"
				id="section-account"
				class="settings-section c-vqvdfg"
				style="position: relative;"
			>
				<div
					class="section-inner c-vqvdfg"
					class:blur-content={false}
					inert={!signedIn}
					aria-hidden={!signedIn}
				>
					<h1 class="section-heading animate-fade-in-up c-vqvdfg" style="animation-delay: 100ms;">
						Account
					</h1>
					<div class="user-card animate-fade-in-up c-vqvdfg" style="animation-delay: 150ms;">
						<input
							type="file"
							accept="image/png, image/jpeg, image/gif, image/webp"
							style="display: none;"
						/>
						<div class="user-card-info c-vqvdfg">
							<div class="avatar-frame-wrapper group relative c-vqvdfg">
								<img
									src={user.pfp || '/rover.jpg'}
									alt={user.username || 'Your avatar'}
									class="user-avatar c-vqvdfg"
								/>
								{#if FRAME_ART[user.avatarFrame ?? '']}
									<img
										src={FRAME_ART[user.avatarFrame ?? '']}
										alt=""
										aria-hidden="true"
										class="pointer-events-none absolute inset-0 size-full scale-[1.35] object-contain"
									/>
								{/if}
								{#if user.pfp}
									<button
										type="button"
										class="avatar-remove-btn c-vqvdfg"
										title="Remove avatar"
										aria-label="Remove avatar"
										onclick={removeAvatar}>×</button
									>
								{/if}
								<button
									class="avatar-upload-btn c-vqvdfg"
									title="Edit avatar"
									aria-label="Edit avatar"
									aria-expanded="false"
									><svg
										xmlns="http://www.w3.org/2000/svg"
										width="24"
										height="24"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"
										style="width: 11px; height: 11px;"
										class="lucide-icon lucide lucide-pencil text-black c-vqvdfg"
										><path
											d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"
										></path><path d="m15 5 4 4"></path></svg
									></button
								>
								<input
									type="file"
									accept="image/png, image/jpeg, image/gif, image/webp"
									style="display: none;"
								/>
							</div>
							<div class="user-meta c-vqvdfg">
								<p class="user-sync-label c-vqvdfg">Synced To Cloud</p>
								<h3 class="user-name c-vqvdfg">{user.username}</h3>
								<div class="user-join-date c-vqvdfg">
									<svg
										xmlns="http://www.w3.org/2000/svg"
										width="24"
										height="24"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"
										style="width: 12px; height: 12px; flex-shrink: 0;"
										class="lucide-icon lucide lucide-calendar c-vqvdfg"
										><path d="M8 2v4"></path><path d="M16 2v4"></path><rect
											width="18"
											height="18"
											x="3"
											y="4"
											rx="2"
										></rect><path d="M3 10h18"></path></svg
									>
									Joined {joinedDate} <span class="join-ago c-vqvdfg">· {joinedAgo}</span>
								</div>
								<div
									class="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-white/60 c-vqvdfg"
								>
									<svg
										xmlns="http://www.w3.org/2000/svg"
										width="12"
										height="12"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline
											points="17 8 12 3 7 8"
										></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg
									> Max upload size 1MB (JPEG, PNG, GIF, WEBP)
								</div>
							</div>
						</div>
						<div class="user-card-actions c-vqvdfg">
							<button class="btn-primary c-vqvdfg">Verify Email</button>
							<button class="btn-danger c-vqvdfg">Sign Out</button>
						</div>
					</div>
					<div
						class="profile-form animate-fade-in-up c-vqvdfg"
						style="margin-top: 24px; animation-delay: 180ms;"
					>
						<div class="form-field c-vqvdfg">
							<label for="edit-banner">Profile Banner</label>
							<p class="form-hint c-vqvdfg">
								Paste a direct image URL. It appears across the top of your profile.
							</p>
							<input
								id="edit-banner"
								type="url"
								bind:value={bannerDraft}
								placeholder="https://…/banner.webp"
							/>
							<input
								type="file"
								accept="image/png,image/jpeg,image/webp,image/gif"
								class="mt-2 block w-full text-xs text-zinc-400"
								onchange={(e) => uploadBannerFile(e.currentTarget.files?.[0])}
							/>
							<p class="form-hint c-vqvdfg">Or drag and drop an image here.</p>
						</div>
						<button type="button" class="btn-primary c-vqvdfg" onclick={saveBanner}
							>Save Banner</button
						>
					</div>
					<div
						class="profile-form animate-fade-in-up c-vqvdfg"
						style="margin-top: 32px; animation-delay: 200ms;"
					>
						<div class="form-row c-vqvdfg">
							<div class="form-field c-vqvdfg">
								<label for="edit-username">Username</label>
								<p class="form-hint c-vqvdfg">
									3-20 characters: letters, numbers, dots, dashes or underscores.
								</p>
								<input
									id="edit-username"
									type="text"
									maxlength="20"
									placeholder="username"
									value={user.username}
								/>
							</div>
							<div class="form-field c-vqvdfg">
								<label for="edit-displayname">Display Name</label>
								<p class="form-hint c-vqvdfg">How others see your name. Up to 32 characters.</p>
								<input
									id="edit-displayname"
									type="text"
									maxlength="32"
									placeholder="Display Name"
									value={user.displayName ?? ''}
								/>
							</div>
						</div>
						<div class="form-field c-vqvdfg">
							<label for="edit-bio">Bio</label>
							<p class="form-hint c-vqvdfg">Tell others a bit about you.</p>
							<textarea
								id="edit-bio"
								rows="3"
								maxlength="500"
								placeholder="Write something about yourself..."
								value={user.bio ?? ''}
							></textarea> <span class="char-count c-vqvdfg">0/500</span>
						</div>
						<div class="form-field c-vqvdfg">
							<label for="edit-website">Website</label>
							<input
								id="edit-website"
								type="url"
								placeholder="https://yoursite.com"
								value={user.website ?? ''}
							/>
						</div>
						<div class="form-actions c-vqvdfg">
							<button class="btn-primary c-vqvdfg"
								><svg
									xmlns="http://www.w3.org/2000/svg"
									width="24"
									height="24"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
									aria-hidden="true"
									style="width: 16px; height: 16px;"
									class="lucide-icon lucide lucide-save c-vqvdfg"
									><path
										d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"
									></path><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"></path><path
										d="M7 3v4a1 1 0 0 0 1 1h7"
									></path></svg
								> Save Changes</button
							>
						</div>
					</div>
				</div>
				{#if !signedIn}
					<div class="login-overlay-wrap c-vqvdfg">
						<div class="login-overlay xmas-caps c-vqvdfg">
							<div class="lock-icon-container c-vqvdfg">
								<svg
									xmlns="http://www.w3.org/2000/svg"
									width="24"
									height="24"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
									aria-hidden="true"
									><rect width="18" height="11" x="3" y="11" rx="2" ry="2"></rect><path
										d="M7 11V7a5 5 0 0 1 10 0v4"
									></path></svg
								>
							</div>
							<h3>Sign in required</h3>
							<p>Please connect your account to edit your profile.</p>
							<button class="btn-primary c-vqvdfg" onclick={() => (ui.authOpen = true)}
								>Sign In</button
							>
						</div>
					</div>
				{/if}
			</section>
			<section
				data-section="preferences"
				id="section-preferences"
				class="settings-section c-vqvdfg"
				style="position: relative;"
			>
				{#if !signedIn}
					<div class="settings-lock xmas-caps c-vqvdfg">
						<div class="settings-lock-inner c-vqvdfg">
							<span class="settings-lock-icon c-vqvdfg" aria-hidden="true">
								<svg
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
								>
									<rect x="4" y="10" width="16" height="11" rx="2" />
									<path d="M8 10V7a4 4 0 0 1 8 0v3" />
								</svg>
							</span>
							<p class="settings-lock-title c-vqvdfg">Sign in required</p>
							<p class="settings-lock-sub c-vqvdfg">
								Please connect your account to change these settings.
							</p>
							<button
								type="button"
								class="settings-lock-btn c-vqvdfg"
								onclick={() => (ui.authOpen = true)}>Sign In</button
							>
						</div>
					</div>
				{/if}
				<div class="section-inner c-vqvdfg" aria-hidden={!signedIn} inert={!signedIn}>
					<h1 class="section-heading animate-fade-in-up c-vqvdfg" style="animation-delay: 100ms;">
						Preferences
					</h1>
					<div class="pref-grid animate-fade-in-up c-vqvdfg" style="animation-delay: 150ms;">
						<h2 class="pref-group-title pref-guest c-vqvdfg">Playback</h2>
						<div class="pref-item pref-guest c-vqvdfg">
							<div class="pref-desc c-vqvdfg">
								<h3>Auto play</h3>
								<p>Automatically start playing when you navigate to a watch page.</p>
							</div>
							<div class="pref-control c-vqvdfg">
								<button type="button" aria-label="Toggle Auto play" class="toggle-switch c-vqvdfg"
									><span class="toggle-thumb c-vqvdfg"></span></button
								> <span class="pref-label c-vqvdfg">Auto play</span>
							</div>
						</div>
						<div class="pref-item pref-guest c-vqvdfg">
							<div class="pref-desc c-vqvdfg">
								<h3>Auto next episode</h3>
								<p>Automatically play the next episode when the current one finishes.</p>
							</div>
							<div class="pref-control c-vqvdfg">
								<button
									type="button"
									aria-label="Toggle Auto next episode"
									class="toggle-switch active c-vqvdfg"
									><span class="toggle-thumb active c-vqvdfg"></span></button
								> <span class="pref-label c-vqvdfg">Auto next episode</span>
							</div>
						</div>
						<div class="pref-item pref-guest c-vqvdfg">
							<div class="pref-desc c-vqvdfg">
								<h3>Skip intro automatically</h3>
								<p>Automatically skip intro sequences when detected.</p>
							</div>
							<div class="pref-control c-vqvdfg">
								<button
									type="button"
									aria-label="Toggle Skip intro automatically"
									class="toggle-switch active c-vqvdfg"
									><span class="toggle-thumb active c-vqvdfg"></span></button
								> <span class="pref-label c-vqvdfg">Skip intro automatically</span>
							</div>
						</div>
						<div class="pref-item pref-guest c-vqvdfg">
							<div class="pref-desc c-vqvdfg">
								<h3>Skip outro automatically</h3>
								<p>Automatically skip outro/ending sequences when detected.</p>
							</div>
							<div class="pref-control c-vqvdfg">
								<button
									type="button"
									aria-label="Toggle Skip outro automatically"
									class="toggle-switch active c-vqvdfg"
									><span class="toggle-thumb active c-vqvdfg"></span></button
								> <span class="pref-label c-vqvdfg">Skip outro automatically</span>
							</div>
						</div>
						<div class="pref-item pref-guest c-vqvdfg">
							<div class="pref-desc c-vqvdfg">
								<h3>Default to Dubbed</h3>
								<p>When available, prefer dubbed audio over subbed.</p>
							</div>
							<div class="pref-control c-vqvdfg">
								<button
									type="button"
									aria-label="Toggle Default to Dubbed"
									class="toggle-switch active c-vqvdfg"
									><span class="toggle-thumb active c-vqvdfg"></span></button
								> <span class="pref-label c-vqvdfg">Prefer Dub</span>
							</div>
						</div>
						<h2 class="pref-group-title c-vqvdfg">Display</h2>
						<div class="pref-item c-vqvdfg">
							<div class="pref-desc c-vqvdfg">
								<h3>Show comments</h3>
								<p>Display the comments section on the watch page.</p>
							</div>
							<div class="pref-control c-vqvdfg">
								<button
									type="button"
									aria-label="Toggle Show comments"
									class="toggle-switch active c-vqvdfg"
									><span class="toggle-thumb active c-vqvdfg"></span></button
								> <span class="pref-label c-vqvdfg">Show comments</span>
							</div>
						</div>
						<div class="pref-item pref-guest c-vqvdfg">
							<div class="pref-desc c-vqvdfg">
								<h3>Dim watched episodes</h3>
								<p>
									Fade out episodes you've finished in the episode list. Applies to this device
									only.
								</p>
							</div>
							<div class="pref-control c-vqvdfg">
								<button
									type="button"
									aria-label="Toggle Dim watched episodes"
									class="toggle-switch active c-vqvdfg"
									><span class="toggle-thumb active c-vqvdfg"></span></button
								> <span class="pref-label c-vqvdfg">Dim watched episodes</span>
							</div>
						</div>
						<div class="pref-item pref-guest c-vqvdfg">
							<div class="pref-desc c-vqvdfg">
								<h3>Global chat</h3>
								<p>
									Show the chat bar at the bottom of every page, with the room and radio. Applies to
									this device only.
								</p>
							</div>
							<div class="pref-control c-vqvdfg">
								<button
									type="button"
									aria-label="Toggle Global chat"
									class="toggle-switch active c-vqvdfg"
									><span class="toggle-thumb active c-vqvdfg"></span></button
								> <span class="pref-label c-vqvdfg">Show global chat</span>
							</div>
						</div>
						<div class="pref-item pref-guest c-vqvdfg">
							<div class="pref-desc c-vqvdfg">
								<h3>Sidebar</h3>
								<p>
									Show the navigation sidebar on the left of the screen on desktop. Applies to this
									device only.
								</p>
							</div>
							<div class="pref-control c-vqvdfg">
								<button
									type="button"
									aria-label="Toggle Sidebar"
									class="toggle-switch active c-vqvdfg"
									><span class="toggle-thumb active c-vqvdfg"></span></button
								> <span class="pref-label c-vqvdfg">Show sidebar</span>
							</div>
						</div>
						<div class="pref-item pref-guest c-vqvdfg">
							<div class="pref-desc c-vqvdfg">
								<h3>Anime titles</h3>
								<p>
									Show anime titles in Japanese (romaji) instead of English. Applies to this device
									only.
								</p>
							</div>
							<div class="pref-control c-vqvdfg">
								<button
									type="button"
									aria-label="Toggle Anime titles"
									class="toggle-switch c-vqvdfg"><span class="toggle-thumb c-vqvdfg"></span></button
								> <span class="pref-label c-vqvdfg">Romaji titles</span>
							</div>
						</div>
						<h2 class="pref-group-title c-vqvdfg">Notifications</h2>
						<div class="pref-item c-vqvdfg">
							<div class="pref-desc c-vqvdfg">
								<h3>Browser Notifications</h3>
								<p>Receive alerts when new episodes air or any community activities happen.</p>
							</div>
							<div class="pref-control c-vqvdfg">
								<button
									type="button"
									aria-label="Toggle Browser Notifications"
									class="toggle-switch c-vqvdfg"><span class="toggle-thumb c-vqvdfg"></span></button
								> <span class="pref-label c-vqvdfg">Enable Push Notifications</span>
							</div>
						</div>
						<div class="pref-item c-vqvdfg">
							<div class="pref-desc c-vqvdfg">
								<h3>Friend activity</h3>
								<p>Friend requests, room invites and friend post alerts.</p>
							</div>
							<div class="pref-control c-vqvdfg">
								<button
									type="button"
									aria-label="Toggle Friend activity"
									class="toggle-switch active c-vqvdfg"
									><span class="toggle-thumb active c-vqvdfg"></span></button
								> <span class="pref-label c-vqvdfg">Friend activity</span>
							</div>
						</div>
						<div class="pref-item c-vqvdfg">
							<div class="pref-desc c-vqvdfg">
								<h3>News</h3>
								<p>Alerts when news is posted about an anime on your list.</p>
							</div>
							<div class="pref-control c-vqvdfg">
								<button type="button" aria-label="Toggle News" class="toggle-switch active c-vqvdfg"
									><span class="toggle-thumb active c-vqvdfg"></span></button
								> <span class="pref-label c-vqvdfg">News</span>
							</div>
						</div>
						<div class="pref-item pref-full c-vqvdfg">
							<h3
								style="font-size: 15px; font-weight: 600; color: var(--foreground); margin-bottom: 4px;"
							>
								Episode Notifications
							</h3>
							<p style="font-size: 13px; font-weight: 500; color: rgba(255, 255, 255, 0.5);">
								Choose which episode releases and watchlist statuses trigger notifications for you.
							</p>
						</div>
						<div class="form-field c-vqvdfg">
							<label>Language Preference</label>
							<div class="pref-item c-vqvdfg">
								<div
									class="pref-control c-vqvdfg"
									style="display: flex; flex-direction: row; flex-wrap: wrap; align-items: center; justify-content: flex-start; gap: 8px; width: 100%;"
								>
									<label
										style="display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 500; color: var(--foreground); cursor: pointer;"
										><input
											type="radio"
											name="notifLang"
											class="custom-radio c-vqvdfg"
											value="all"
										/>
										<span>All (Sub &amp; Dub)</span></label
									>
									<label
										style="display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 500; color: var(--foreground); cursor: pointer;"
										><input
											type="radio"
											name="notifLang"
											class="custom-radio c-vqvdfg"
											value="sub"
										/>
										<span>Subbed Only</span></label
									>
									<label
										style="display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 500; color: var(--foreground); cursor: pointer;"
										><input
											type="radio"
											name="notifLang"
											class="custom-radio c-vqvdfg"
											value="dub"
										/>
										<span>Dubbed Only</span></label
									>
								</div>
							</div>
						</div>
						<div class="form-field c-vqvdfg">
							<label>Watchlist Folders</label>
							<div class="pref-item c-vqvdfg">
								<div
									class="pref-control c-vqvdfg"
									style="display: flex; flex-direction: row; flex-wrap: wrap; align-items: center; justify-content: flex-start; gap: 8px; width: 100%;"
								>
									<label
										style="display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 500; color: var(--foreground); cursor: pointer;"
										><input
											type="checkbox"
											class="custom-checkbox c-vqvdfg"
											data-folder="WATCHING"
										/> <span>Watching</span></label
									><label
										style="display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 500; color: var(--foreground); cursor: pointer;"
										><input
											type="checkbox"
											class="custom-checkbox c-vqvdfg"
											data-folder="REWATCHING"
										/>
										<span>Rewatching</span></label
									><label
										style="display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 500; color: var(--foreground); cursor: pointer;"
										><input
											type="checkbox"
											class="custom-checkbox c-vqvdfg"
											data-folder="PLANNING"
										/> <span>Planning</span></label
									><label
										style="display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 500; color: var(--foreground); cursor: pointer;"
										><input type="checkbox" class="custom-checkbox c-vqvdfg" data-folder="PAUSED" />
										<span>Paused</span></label
									><label
										style="display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 500; color: var(--foreground); cursor: pointer;"
										><input
											type="checkbox"
											class="custom-checkbox c-vqvdfg"
											data-folder="COMPLETED"
										/> <span>Completed</span></label
									><label
										style="display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 500; color: var(--foreground); cursor: pointer;"
										><input
											type="checkbox"
											class="custom-checkbox c-vqvdfg"
											data-folder="DROPPED"
										/> <span>Dropped</span></label
									>
								</div>
							</div>
						</div>
						<div class="form-field pref-full c-vqvdfg">
							<label>Per-Anime Overrides</label>
							<div class="pref-control c-vqvdfg" style="justify-content: space-between; gap: 16px;">
								<span
									data-overrides-summary
									style="flex: 1; min-width: 0; font-size: 12px; font-weight: 500; color: rgba(255, 255, 255, 0.62);"
									>No overrides yet — set one from any anime page with the bell button.</span
								>
								<button
									class="btn-primary c-vqvdfg"
									style="flex-shrink: 0; padding: 6px 14px; font-size: 12px; white-space: nowrap;"
									>Manage</button
								>
							</div>
						</div>
						<h2 class="pref-group-title c-vqvdfg">Privacy</h2>
						<div class="pref-item c-vqvdfg">
							<div class="pref-desc c-vqvdfg">
								<h3>Who can see your watchlist</h3>
								<p>Shown on your profile. Friends means people you have added.</p>
							</div>
							<div
								class="pref-control tier-control c-vqvdfg"
								role="radiogroup"
								aria-label="Who can see your watchlist"
							>
								<div class="tier-seg is-set c-vqvdfg" style="--i: 2">
									<span class="tier-thumb c-vqvdfg" aria-hidden="true"></span>
									<button type="button" role="radio" aria-checked="false" class="tier-btn c-vqvdfg"
										><svg
											xmlns="http://www.w3.org/2000/svg"
											width="24"
											height="24"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											stroke-linecap="round"
											stroke-linejoin="round"
											class="lucide-icon lucide lucide-globe tier-ic c-vqvdfg"
											aria-hidden="true"
											><circle cx="12" cy="12" r="10"></circle><path
												d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"
											></path><path d="M2 12h20"></path></svg
										> Everyone</button
									><button type="button" role="radio" aria-checked="false" class="tier-btn c-vqvdfg"
										><svg
											xmlns="http://www.w3.org/2000/svg"
											width="24"
											height="24"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											stroke-linecap="round"
											stroke-linejoin="round"
											class="lucide-icon lucide lucide-users tier-ic c-vqvdfg"
											aria-hidden="true"
											><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><path
												d="M16 3.128a4 4 0 0 1 0 7.744"
											></path><path d="M22 21v-2a4 4 0 0 0-3-3.87"></path><circle
												cx="9"
												cy="7"
												r="4"
											></circle></svg
										> Friends</button
									><button
										type="button"
										role="radio"
										aria-checked="true"
										class="tier-btn active c-vqvdfg"
										><svg
											xmlns="http://www.w3.org/2000/svg"
											width="24"
											height="24"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											stroke-linecap="round"
											stroke-linejoin="round"
											class="lucide-icon lucide lucide-eye-off tier-ic c-vqvdfg"
											aria-hidden="true"
											><path
												d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"
											></path><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"></path><path
												d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"
											></path><path d="m2 2 20 20"></path></svg
										> Nobody</button
									>
								</div>
							</div>
						</div>
						<div class="pref-item c-vqvdfg">
							<div class="pref-desc c-vqvdfg">
								<h3>Who can see what you're watching</h3>
								<p>Your live "now watching" line on your profile and on the Friends page.</p>
							</div>
							<div
								class="pref-control tier-control c-vqvdfg"
								role="radiogroup"
								aria-label="Who can see what you're watching"
							>
								<div class="tier-seg is-set c-vqvdfg" style="--i: 0">
									<span class="tier-thumb c-vqvdfg" aria-hidden="true"></span>
									<button
										type="button"
										role="radio"
										aria-checked="true"
										class="tier-btn active c-vqvdfg"
										><svg
											xmlns="http://www.w3.org/2000/svg"
											width="24"
											height="24"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											stroke-linecap="round"
											stroke-linejoin="round"
											class="lucide-icon lucide lucide-globe tier-ic c-vqvdfg"
											aria-hidden="true"
											><circle cx="12" cy="12" r="10"></circle><path
												d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"
											></path><path d="M2 12h20"></path></svg
										> Everyone</button
									><button type="button" role="radio" aria-checked="false" class="tier-btn c-vqvdfg"
										><svg
											xmlns="http://www.w3.org/2000/svg"
											width="24"
											height="24"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											stroke-linecap="round"
											stroke-linejoin="round"
											class="lucide-icon lucide lucide-users tier-ic c-vqvdfg"
											aria-hidden="true"
											><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><path
												d="M16 3.128a4 4 0 0 1 0 7.744"
											></path><path d="M22 21v-2a4 4 0 0 0-3-3.87"></path><circle
												cx="9"
												cy="7"
												r="4"
											></circle></svg
										> Friends</button
									><button type="button" role="radio" aria-checked="false" class="tier-btn c-vqvdfg"
										><svg
											xmlns="http://www.w3.org/2000/svg"
											width="24"
											height="24"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											stroke-linecap="round"
											stroke-linejoin="round"
											class="lucide-icon lucide lucide-eye-off tier-ic c-vqvdfg"
											aria-hidden="true"
											><path
												d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"
											></path><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"></path><path
												d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"
											></path><path d="m2 2 20 20"></path></svg
										> Nobody</button
									>
								</div>
							</div>
						</div>
						<h2 class="pref-group-title c-vqvdfg">Tracking</h2>
						<div class="pref-item pref-full c-vqvdfg" style="position: relative;">
							<div class="lock-overlay animate-in duration-300 fade-in c-vqvdfg">
								<div class="lock-overlay-content c-vqvdfg">
									<div class="lock-icon-circle c-vqvdfg" style="background: transparent;">
										<img src="/anilist.svg" alt="AniList" style="width: 20px; height: 20px;" />
									</div>
									<div
										class="lock-icon-circle c-vqvdfg"
										style="background: transparent; margin-left: -6px;"
									>
										<img src="/mal.svg" alt="MyAnimeList" style="width: 20px; height: 20px;" />
									</div>
									<span>AniList or MyAnimeList connection required</span>
								</div>
							</div>
							<div class="pref-desc c-vqvdfg">
								<h3>Sync threshold</h3>
								<p>
									The watch percentage required to mark an episode as watched on AniList and
									MyAnimeList.
								</p>
							</div>
							<div class="sync-control opacity-20 c-vqvdfg">
								<input
									type="range"
									min="50"
									max="100"
									step="5"
									disabled
									class="sync-slider c-vqvdfg"
									aria-label="Sync percentage"
									style="background: linear-gradient(to right, var(--primary) 60%, rgba(255,255,255,0.1) 60%);"
								/> <span class="sync-value c-vqvdfg">80%</span>
							</div>
						</div>
					</div>
				</div>
			</section>
			<section
				data-section="sync"
				id="section-sync"
				class="settings-section c-vqvdfg"
				style="position: relative;"
			>
				{#if !signedIn}
					<div class="settings-lock xmas-caps c-vqvdfg">
						<div class="settings-lock-inner c-vqvdfg">
							<span class="settings-lock-icon c-vqvdfg" aria-hidden="true">
								<svg
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
								>
									<rect x="4" y="10" width="16" height="11" rx="2" />
									<path d="M8 10V7a4 4 0 0 1 8 0v3" />
								</svg>
							</span>
							<p class="settings-lock-title c-vqvdfg">Sign in required</p>
							<p class="settings-lock-sub c-vqvdfg">
								Please connect your account to change these settings.
							</p>
							<button
								type="button"
								class="settings-lock-btn c-vqvdfg"
								onclick={() => (ui.authOpen = true)}>Sign In</button
							>
						</div>
					</div>
				{/if}
				<div class="section-inner c-vqvdfg" aria-hidden={!signedIn} inert={!signedIn}>
					<div class="sync-heading-row animate-fade-in-up c-vqvdfg" style="animation-delay: 100ms;">
						<h1 class="section-heading c-vqvdfg" style="margin-bottom: 0;">Sync</h1>
						<div class="relative inline-block c-vqvdfg">
							<button class="sync-service-trigger c-vqvdfg" title="Switch sync service"
								><img src="/anilist.svg" alt="" class="sync-service-logo c-vqvdfg" />
								<span>AniList</span>
								<svg
									xmlns="http://www.w3.org/2000/svg"
									width="24"
									height="24"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
									aria-hidden="true"
									style="width: 16px; height: 16px;"
									class="lucide-icon lucide lucide-chevron-down transition-transform duration-200 c-vqvdfg"
									><path d="m6 9 6 6 6-6"></path></svg
								></button
							>
						</div>
					</div>
					<div class="sync-grid animate-fade-in-up c-vqvdfg" style="animation-delay: 150ms;">
						<div class="anilist-integrator animate-in fade-in-0 duration-300 c-vqvdfg">
							<div class="integrator-mesh c-vqvdfg"></div>
							<div class="integrator-header c-vqvdfg">
								<div class="integrator-hero c-vqvdfg">
									<div class="integrator-logo-wrapper c-vqvdfg">
										<img src="/anilist.svg" alt="AniList" class="integrator-logo-img c-vqvdfg" />
									</div>
									<div class="integrator-title c-vqvdfg">
										<h3>AniList Sync</h3>
										<p class="anilist-stats-text c-vqvdfg" style="opacity: 0.5; font-size: 13px;">
											Not Connected
										</p>
									</div>
								</div>
								<div class="integrator-actions c-vqvdfg">
									<button class="btn-primary c-vqvdfg" title="Connect AniList"
										><svg
											xmlns="http://www.w3.org/2000/svg"
											width="24"
											height="24"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											stroke-linecap="round"
											stroke-linejoin="round"
											aria-hidden="true"
											style="width: 16px; height: 16px;"
											class="lucide-icon lucide lucide-link c-vqvdfg"
											><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"
											></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"
											></path></svg
										> Connect</button
									>
								</div>
							</div>
						</div>
						<div class="sync-info-card c-vqvdfg">
							<h4>About Sync</h4>
							<p>
								Sync your watch progress with AniList or MyAnimeList to keep your lists up to date.
								When you finish watching an episode, it will automatically update on your linked
								services based on your sync threshold setting in Preferences.
							</p>
							<div class="sync-features c-vqvdfg">
								<div class="sync-feature c-vqvdfg">
									<svg
										xmlns="http://www.w3.org/2000/svg"
										width="24"
										height="24"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"
										style="width: 14px; height: 14px;"
										class="lucide-icon lucide lucide-refresh-cw c-vqvdfg"
										><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"></path><path
											d="M21 3v5h-5"
										></path><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"
										></path><path d="M8 16H3v5"></path></svg
									> <span>Automatic progress tracking</span>
								</div>
								<div class="sync-feature c-vqvdfg">
									<svg
										xmlns="http://www.w3.org/2000/svg"
										width="24"
										height="24"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"
										style="width: 14px; height: 14px;"
										class="lucide-icon lucide lucide-refresh-cw c-vqvdfg"
										><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"></path><path
											d="M21 3v5h-5"
										></path><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"
										></path><path d="M8 16H3v5"></path></svg
									> <span>Manual sync anytime</span>
								</div>
							</div>
						</div>
						<div class="sync-info-card c-vqvdfg" style="padding-bottom: 24px; margin-bottom: 24px;">
							<div style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px;">
								<svg
									xmlns="http://www.w3.org/2000/svg"
									width="24"
									height="24"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
									aria-hidden="true"
									class="lucide-icon lucide lucide-save text-primary c-vqvdfg"
									style="width: 20px; height: 20px;"
									><path
										d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"
									></path><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"></path><path
										d="M7 3v4a1 1 0 0 0 1 1h7"
									></path></svg
								>
								<h4 style="margin: 0; font-size: 16px;">Data Management</h4>
							</div>
							<p class="data-col-desc c-vqvdfg" style="margin-bottom: 24px;">
								Export your watchlist for backup or migrate your data by importing it into ReAnime.
							</p>
							<input type="file" accept=".json" style="display: none;" />
							<div class="format-cards-grid animate-fade-in c-vqvdfg">
								<div class="format-card c-vqvdfg">
									<div class="fc-header c-vqvdfg">
										<div class="fc-icon c-vqvdfg">
											<svg
												xmlns="http://www.w3.org/2000/svg"
												width="24"
												height="24"
												viewBox="0 0 24 24"
												fill="none"
												stroke="currentColor"
												stroke-width="2"
												stroke-linecap="round"
												stroke-linejoin="round"
												aria-hidden="true"
												style="width: 18px; height: 18px;"
												class="lucide-icon lucide lucide-file-text c-vqvdfg"
												><path
													d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"
												></path><path d="M14 2v5a1 1 0 0 0 1 1h5"></path><path d="M10 9H8"
												></path><path d="M16 13H8"></path><path d="M16 17H8"></path></svg
											>
										</div>
										<div class="fc-info c-vqvdfg">
											<div class="fc-title c-vqvdfg">JSON (ReAnime)</div>
											<div class="fc-desc c-vqvdfg">Native format with full profile data.</div>
										</div>
									</div>
									<div
										class="relative flex w-full rounded-lg bg-white/[0.04] p-1 c-vqvdfg"
										style="margin: 4px 0 8px;"
									>
										<div
											class="absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-md bg-white/10 transition-transform duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] c-vqvdfg"
											style="left: 4px; transform: translateX(0)"
										></div>
										<button
											class="relative flex flex-1 items-center justify-center gap-2 rounded-md py-1.5 text-xs font-semibold transition-colors duration-200 text-white c-vqvdfg"
											>Export</button
										>
										<button
											class="relative flex flex-1 items-center justify-center gap-2 rounded-md py-1.5 text-xs font-semibold transition-colors duration-200 text-gray-500 hover:text-gray-400 c-vqvdfg"
											>Import</button
										>
									</div>
									<button class="btn-primary c-vqvdfg" style="width: 100%; justify-content: center;"
										>Download</button
									>
								</div>
								<div class="format-card c-vqvdfg">
									<div class="fc-header c-vqvdfg">
										<div class="fc-icon c-vqvdfg">
											<svg
												xmlns="http://www.w3.org/2000/svg"
												width="24"
												height="24"
												viewBox="0 0 24 24"
												fill="none"
												stroke="currentColor"
												stroke-width="2"
												stroke-linecap="round"
												stroke-linejoin="round"
												aria-hidden="true"
												style="width: 18px; height: 18px;"
												class="lucide-icon lucide lucide-file-text c-vqvdfg"
												><path
													d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"
												></path><path d="M14 2v5a1 1 0 0 0 1 1h5"></path><path d="M10 9H8"
												></path><path d="M16 13H8"></path><path d="M16 17H8"></path></svg
											>
										</div>
										<div class="fc-info c-vqvdfg">
											<div class="fc-title c-vqvdfg">XML (MyAnimeList)</div>
											<div class="fc-desc c-vqvdfg">Standard schema for tracker compatibility.</div>
										</div>
									</div>
									<div
										class="relative flex w-full rounded-lg bg-white/[0.04] p-1 c-vqvdfg"
										style="margin: 4px 0 8px;"
									>
										<div
											class="absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-md bg-white/10 transition-transform duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] c-vqvdfg"
											style="left: 4px; transform: translateX(0)"
										></div>
										<button
											class="relative flex flex-1 items-center justify-center gap-2 rounded-md py-1.5 text-xs font-semibold transition-colors duration-200 text-white c-vqvdfg"
											>Export</button
										>
										<button
											class="relative flex flex-1 items-center justify-center gap-2 rounded-md py-1.5 text-xs font-semibold transition-colors duration-200 text-gray-500 hover:text-gray-400 c-vqvdfg"
											>Import</button
										>
									</div>
									<button class="btn-primary c-vqvdfg" style="width: 100%; justify-content: center;"
										>Download</button
									>
								</div>
								<div class="format-card c-vqvdfg">
									<div class="fc-header c-vqvdfg">
										<div class="fc-icon c-vqvdfg">
											<svg
												xmlns="http://www.w3.org/2000/svg"
												width="24"
												height="24"
												viewBox="0 0 24 24"
												fill="none"
												stroke="currentColor"
												stroke-width="2"
												stroke-linecap="round"
												stroke-linejoin="round"
												aria-hidden="true"
												style="width: 18px; height: 18px;"
												class="lucide-icon lucide lucide-file-text c-vqvdfg"
												><path
													d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"
												></path><path d="M14 2v5a1 1 0 0 0 1 1h5"></path><path d="M10 9H8"
												></path><path d="M16 13H8"></path><path d="M16 17H8"></path></svg
											>
										</div>
										<div class="fc-info c-vqvdfg">
											<div class="fc-title c-vqvdfg">Plain Text</div>
											<div class="fc-desc c-vqvdfg">Simple list format (legacy ReAnime).</div>
										</div>
									</div>
									<div
										class="relative flex w-full rounded-lg bg-white/[0.04] p-1 c-vqvdfg"
										style="margin: 4px 0 8px;"
									>
										<div
											class="absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-md bg-white/10 transition-transform duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] c-vqvdfg"
											style="left: 4px; transform: translateX(0)"
										></div>
										<button
											class="relative flex flex-1 items-center justify-center gap-2 rounded-md py-1.5 text-xs font-semibold transition-colors duration-200 text-white c-vqvdfg"
											>Export</button
										>
										<button
											class="relative flex flex-1 items-center justify-center gap-2 rounded-md py-1.5 text-xs font-semibold transition-colors duration-200 text-gray-500 hover:text-gray-400 c-vqvdfg"
											>Import</button
										>
									</div>
									<button class="btn-primary c-vqvdfg" style="width: 100%; justify-content: center;"
										>Download</button
									>
								</div>
							</div>
						</div>
					</div>
				</div>
				{#if !signedIn}
					<div class="login-overlay-wrap c-vqvdfg">
						<div class="login-overlay xmas-caps c-vqvdfg">
							<div class="lock-icon-container c-vqvdfg">
								<svg
									xmlns="http://www.w3.org/2000/svg"
									width="24"
									height="24"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
									aria-hidden="true"
									><rect width="18" height="11" x="3" y="11" rx="2" ry="2"></rect><path
										d="M7 11V7a5 5 0 0 1 10 0v4"
									></path></svg
								>
							</div>
							<h3>Sign in required</h3>
							<p>Please connect your account to manage sync settings.</p>
							<button class="btn-primary c-vqvdfg" onclick={() => (ui.authOpen = true)}
								>Sign In</button
							>
						</div>
					</div>
				{/if}
			</section>
			<section
				data-section="security"
				id="section-security"
				class="settings-section c-vqvdfg"
				style="position: relative;"
			>
				{#if !signedIn}
					<div class="settings-lock xmas-caps c-vqvdfg">
						<div class="settings-lock-inner c-vqvdfg">
							<span class="settings-lock-icon c-vqvdfg" aria-hidden="true">
								<svg
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
								>
									<rect x="4" y="10" width="16" height="11" rx="2" />
									<path d="M8 10V7a4 4 0 0 1 8 0v3" />
								</svg>
							</span>
							<p class="settings-lock-title c-vqvdfg">Sign in required</p>
							<p class="settings-lock-sub c-vqvdfg">
								Please connect your account to change these settings.
							</p>
							<button
								type="button"
								class="settings-lock-btn c-vqvdfg"
								onclick={() => (ui.authOpen = true)}>Sign In</button
							>
						</div>
					</div>
				{/if}
				<div class="section-inner c-vqvdfg" aria-hidden={!signedIn} inert={!signedIn}>
					<h1 class="section-heading animate-fade-in-up c-vqvdfg" style="animation-delay: 100ms;">
						Security
					</h1>
					<form class="profile-form animate-fade-in-up c-vqvdfg" style="animation-delay: 150ms;">
						<div class="form-field c-vqvdfg">
							<label for="current-pw">Current Password</label>
							<p class="form-hint c-vqvdfg">
								Enter your existing password to verify your identity.
							</p>
							<div class="pw-input-wrap c-vqvdfg">
								<input
									id="current-pw"
									type="password"
									placeholder="••••••••"
									autocomplete="current-password"
								/>
								<button
									class="pw-toggle c-vqvdfg"
									type="button"
									aria-label="Show password"
									aria-pressed="false"
									onclick={togglePw}
									><svg
										xmlns="http://www.w3.org/2000/svg"
										width="24"
										height="24"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"
										style="width: 16px; height: 16px;"
										class="lucide-icon lucide lucide-eye c-vqvdfg"
										><path
											d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"
										></path><circle cx="12" cy="12" r="3"></circle></svg
									></button
								>
							</div>
						</div>
						<div class="form-field c-vqvdfg">
							<label for="new-pw">New Password</label>
							<p class="form-hint c-vqvdfg">Must be at least 8 characters long.</p>
							<div class="pw-input-wrap c-vqvdfg">
								<input
									id="new-pw"
									type="password"
									placeholder="Min 8 characters"
									autocomplete="new-password"
								/>
								<button
									class="pw-toggle c-vqvdfg"
									type="button"
									aria-label="Show password"
									aria-pressed="false"
									onclick={togglePw}
									><svg
										xmlns="http://www.w3.org/2000/svg"
										width="24"
										height="24"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"
										style="width: 16px; height: 16px;"
										class="lucide-icon lucide lucide-eye c-vqvdfg"
										><path
											d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"
										></path><circle cx="12" cy="12" r="3"></circle></svg
									></button
								>
							</div>
						</div>
						<div class="form-field c-vqvdfg">
							<label for="confirm-pw">Confirm New Password</label>
							<p class="form-hint c-vqvdfg">Re-enter your new password to confirm.</p>
							<input
								id="confirm-pw"
								type="password"
								placeholder="••••••••"
								autocomplete="new-password"
							/>
						</div>
						<div class="form-actions c-vqvdfg">
							<button type="submit" disabled class="btn-primary c-vqvdfg" style="width: 100%;"
								><svg
									xmlns="http://www.w3.org/2000/svg"
									width="24"
									height="24"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
									aria-hidden="true"
									style="width: 16px; height: 16px;"
									class="lucide-icon lucide lucide-shield c-vqvdfg"
									><path
										d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"
									></path></svg
								> Change Password</button
							>
						</div>
					</form>
					<form
						class="profile-form animate-fade-in-up email-change-section c-vqvdfg"
						style="animation-delay: 150ms; margin-top: 40px; border-top: 1px solid rgba(255, 255, 255, 0.05); padding-top: 30px;"
					>
						<h3
							class="section-subheading c-vqvdfg"
							style="font-size: 14px; font-weight: 700; color: #fff; margin-bottom: 8px; display: flex; align-items: center; gap: 8px;"
						>
							<svg
								xmlns="http://www.w3.org/2000/svg"
								width="24"
								height="24"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								stroke-linejoin="round"
								aria-hidden="true"
								style="width: 16px; height: 16px; color: var(--primary);"
								class="lucide-icon lucide lucide-mail c-vqvdfg"
								><path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7"></path><rect
									x="2"
									y="4"
									width="20"
									height="16"
									rx="2"
								></rect></svg
							> Change Email Address
						</h3>
						<p class="form-hint c-vqvdfg" style="margin-bottom: 16px;">
							Update the email address associated with your account. You will need to verify the new
							email address.
						</p>
						<div class="form-field c-vqvdfg">
							<label for="change-email-new">New Email Address</label>
							<input
								id="change-email-new"
								type="email"
								placeholder="new-email@example.com"
								autocomplete="email"
							/>
						</div>
						<div class="form-field c-vqvdfg">
							<label for="change-email-pw">Verify Password</label>
							<p class="form-hint c-vqvdfg">
								Enter your current password to authorize this email change.
							</p>
							<div class="pw-input-wrap c-vqvdfg">
								<input
									id="change-email-pw"
									type="password"
									placeholder="••••••••"
									autocomplete="current-password"
								/>
								<button
									class="pw-toggle c-vqvdfg"
									type="button"
									aria-label="Show password"
									aria-pressed="false"
									onclick={togglePw}
									><svg
										xmlns="http://www.w3.org/2000/svg"
										width="24"
										height="24"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"
										style="width: 16px; height: 16px;"
										class="lucide-icon lucide lucide-eye c-vqvdfg"
										><path
											d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"
										></path><circle cx="12" cy="12" r="3"></circle></svg
									></button
								>
							</div>
						</div>
						<div class="form-actions c-vqvdfg">
							<button type="submit" disabled class="btn-primary c-vqvdfg" style="width: 100%;"
								><svg
									xmlns="http://www.w3.org/2000/svg"
									width="24"
									height="24"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
									aria-hidden="true"
									style="width: 16px; height: 16px;"
									class="lucide-icon lucide lucide-mail c-vqvdfg"
									><path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7"></path><rect
										x="2"
										y="4"
										width="20"
										height="16"
										rx="2"
									></rect></svg
								> Update Email</button
							>
						</div>
					</form>
				</div>
				{#if !signedIn}
					<div class="login-overlay-wrap c-vqvdfg">
						<div class="login-overlay xmas-caps c-vqvdfg">
							<div class="lock-icon-container c-vqvdfg">
								<svg
									xmlns="http://www.w3.org/2000/svg"
									width="24"
									height="24"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
									aria-hidden="true"
									><rect width="18" height="11" x="3" y="11" rx="2" ry="2"></rect><path
										d="M7 11V7a5 5 0 0 1 10 0v4"
									></path></svg
								>
							</div>
							<h3>Sign in required</h3>
							<p>Please connect your account to manage security.</p>
							<button class="btn-primary c-vqvdfg" onclick={() => (ui.authOpen = true)}
								>Sign In</button
							>
						</div>
					</div>
				{/if}
			</section>
			<div style="height: 80px;"></div>
		</div>
	</div>
</div>

<style>
	/* The sign-in veil dims whatever sits behind it, and it used to take the section
	   title with it: a blurred heading reads as a broken render rather than a lock.
	   The mask keeps the top strip out of the effect, so only the form ghosts out. */
	:global(.login-overlay-wrap) {
		background: rgba(10, 10, 10, 0.62);
		-webkit-mask-image: linear-gradient(to bottom, transparent 0 96px, #000 96px);
		mask-image: linear-gradient(to bottom, transparent 0 96px, #000 96px);
	}

	:global(body.has-settings-tabs) {
		height: 100dvh;
		overflow: hidden;
	}
	@media (max-width: 1023px) {
		:global(body.has-settings-tabs) {
			height: auto;
			overflow: visible;
		}
	}
	.settings-shell {
		position: relative;
		display: flex;
		width: 100%;
		height: calc(100dvh / var(--vz) - 4rem);
		overflow: hidden;
	}
	.settings-loader {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		min-height: calc(60vh / var(--vz));
		gap: 16px;
		color: var(--muted-foreground);
		font-size: 14px;
	}
	.loader-icon {
		color: var(--primary);
		animation: 1s linear 0s infinite normal none running -spin;
		width: 32px !important;
		height: 32px !important;
	}
	.lock-icon-wrap {
		width: 64px;
		height: 64px;
		border-radius: 50%;
		background: rgba(255, 255, 255, 0.04);
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.login-overlay-wrap {
		position: absolute;
		inset: 0px;
		z-index: 20;
		display: flex;
		align-items: center;
		justify-content: center;
		background: rgba(10, 10, 10, 0.2);
		backdrop-filter: blur(8px);
		border-radius: 16px;
	}
	.login-overlay {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 8px;
		color: var(--foreground);
		text-align: center;
	}
	.login-overlay .lock-icon-container {
		width: 48px;
		height: 48px;
		border-radius: 50%;
		background: rgba(255, 255, 255, 0.05);
		border: 1px solid rgba(255, 255, 255, 0.08);
		display: flex;
		align-items: center;
		justify-content: center;
		margin-bottom: 8px;
	}
	.login-overlay .btn-primary {
		margin-top: 12px;
	}
	.login-overlay h3 {
		font-size: 24px;
		font-weight: 700;
		letter-spacing: -0.02em;
	}
	.login-overlay p {
		font-size: 14px;
		color: var(--muted-foreground);
		margin-bottom: 8px;
	}
	/* The reference's own rule for a locked scope, taken from its stylesheet: the class
	   is called blur-content but the effect is a dim, not a blur. */
	.blur-content {
		opacity: 0.4;
		filter: none;
		pointer-events: none;
		user-select: none;
	}
	.blur-content button {
		background: rgba(0, 0, 0, 0.5) !important;
		border-color: rgba(255, 255, 255, 0.05) !important;
		color: rgba(255, 255, 255, 0.3) !important;
	}
	.settings-sidebar {
		display: none;
		width: 240px;
		min-width: 240px;
		height: calc(100dvh / var(--vz) - 4rem);
		position: sticky;
		top: 0px;
		flex-direction: column;
		justify-content: space-between;
		border-right: 1px solid rgba(255, 255, 255, 0.06);
		padding: 24px 20px;
		overflow-y: auto;
	}
	@media (min-width: 1024px) {
		.settings-sidebar {
			display: flex;
		}
		.settings-shell.rail-nav .settings-sidebar {
			display: none;
		}
	}
	.sidebar-label {
		font-size: 11px;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		color: var(--muted-foreground);
		margin-bottom: 12px;
		padding-left: 12px;
	}
	.sidebar-nav {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.sidebar-nav-item {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px 12px;
		border-radius: 8px;
		font-size: 14px;
		font-weight: 500;
		color: var(--muted-foreground);
		transition:
			background 0.15s,
			color 0.15s;
		cursor: pointer;
		background: none;
		border-width: medium;
		border-style: none;
		border-color: currentcolor;
		border-image: none;
		width: 100%;
		text-align: left;
	}
	.sidebar-nav-item:hover {
		background: rgba(255, 255, 255, 0.04);
		color: var(--foreground);
	}
	.sidebar-nav-item.active {
		background: color-mix(in oklch, var(--primary) 12%, transparent);
		color: var(--primary);
	}
	.sidebar-stats {
		padding-top: 24px;
		border-top: 1px solid rgba(255, 255, 255, 0.06);
		margin-top: 24px;
	}
	.stat-item {
		margin-bottom: 8px;
	}
	.stat-label {
		display: flex;
		align-items: center;
		gap: 4px;
		font-size: 11px;
		font-weight: 600;
		color: var(--muted-foreground);
	}
	.stat-value {
		display: block;
		font-family: monospace;
		font-size: 12px;
		font-weight: 500;
		color: rgba(255, 255, 255, 0.65);
		word-break: break-all;
	}
	.stat-value-small {
		font-size: 10px;
	}
	.status-dot {
		display: inline-block;
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: rgb(245, 158, 11);
	}
	.status-dot.verified {
		background: rgb(34, 197, 94);
	}

	.settings-gate {
		position: absolute;
		inset: 0;
		z-index: 20;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 24px;
		pointer-events: none;
	}

	.settings-gate-card {
		max-width: 22rem;
		text-align: center;
		pointer-events: auto;
	}

	.settings-gate-icon {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		margin: 0 auto 14px;
		border: 1px solid rgba(255, 255, 255, 0.09);
		border-radius: 9999px;
		background: #0c0d10;
		color: #fff;
	}

	.settings-gate-card h2 {
		font-size: 1.4rem;
		font-weight: 800;
		line-height: 1.2;
		color: #fff;
	}

	.settings-gate-card p {
		margin-top: 8px;
		font-size: 0.85rem;
		font-weight: 500;
		color: rgba(255, 255, 255, 0.62);
	}

	.settings-gate-card .btn-primary {
		margin-top: 20px;
		padding: 0.6rem 2.1rem;
	}

	.settings-shell.is-ready .animate-fade-in-up {
		animation: c-vqvdfg-fadeInUp 1s cubic-bezier(0.19, 1, 0.22, 1) both;
	}
	.settings-shell.is-ready .animate-fade-in {
		animation: 1s cubic-bezier(0.19, 1, 0.22, 1) 0s 1 normal both running -fadeIn;
	}
	.sync-grid {
		display: flex;
		flex-direction: column;
		gap: 24px;
		width: 100%;
	}
	.sync-heading-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		flex-wrap: wrap;
		margin-bottom: 32px;
		position: relative;
		z-index: 40;
	}
	.sync-service-trigger {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 10px 14px;
		background-color: rgba(255, 255, 255, 0.03);
		border: 1px solid rgba(255, 255, 255, 0.08);
		border-radius: 10px;
		color: var(--foreground);
		font-size: 14px;
		font-weight: 600;
		cursor: pointer;
		transition:
			border-color 0.2s,
			background-color 0.2s;
	}
	.sync-service-trigger:hover,
	.sync-service-trigger.is-open {
		border-color: color-mix(in oklch, var(--primary) 40%, transparent);
		background-color: rgba(255, 255, 255, 0.06);
	}
	.sync-service-logo {
		width: 18px;
		height: 18px;
		border-radius: 4px;
		object-fit: cover;
		flex-shrink: 0;
	}
	.sync-connected-dot {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: rgb(34, 197, 94);
		box-shadow: rgba(34, 197, 94, 0.8) 0px 0px 6px;
		flex-shrink: 0;
	}
	.anilist-integrator {
		position: relative;
		background: rgba(15, 15, 20, 0.6);
		backdrop-filter: blur(20px);
		border: 1px solid rgba(255, 255, 255, 0.05);
		border-radius: 16px;
		transition:
			transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1),
			box-shadow 0.3s,
			border-color 0.3s;
		overflow: hidden;
	}
	.integrator-mesh {
		position: absolute;
		top: 0px;
		left: 0px;
		right: 0px;
		height: 120px;
		background:
			radial-gradient(circle at 10% 0%, rgba(2, 169, 255, 0.15) 0%, transparent 70%),
			radial-gradient(
				circle at 90% -20%,
				color-mix(in oklch, var(--primary) 5%, transparent) 0%,
				transparent 60%
			);
		opacity: 0.8;
		pointer-events: none;
		transition: background 0.5s;
	}
	.anilist-integrator.is-connected .integrator-mesh {
		background:
			radial-gradient(
				circle at 10% 0%,
				color-mix(in oklch, var(--primary) 15%, transparent) 0%,
				transparent 70%
			),
			radial-gradient(circle at 90% -20%, rgba(2, 169, 255, 0.05) 0%, transparent 60%);
	}
	.integrator-banner {
		position: absolute;
		top: 0px;
		left: 0px;
		right: 0px;
		height: 120px;
		overflow: hidden;
		pointer-events: none;
		mask-image: linear-gradient(black 60%, transparent 100%);
	}
	.integrator-banner img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		filter: blur(12px) brightness(0.6);
		transform: scale(1.15);
	}
	.integrator-banner::after {
		content: '';
		position: absolute;
		inset: 0px;
		background: linear-gradient(rgba(15, 15, 20, 0.1), rgba(15, 15, 20, 0.7));
	}
	.integrator-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 24px;
		position: relative;
		z-index: 2;
		flex-wrap: wrap;
		gap: 16px;
	}
	.integrator-hero {
		display: flex;
		align-items: center;
		gap: 20px;
	}
	.integrator-avatar-wrapper,
	.integrator-logo-wrapper {
		position: relative;
		width: 64px;
		height: 64px;
		border-radius: 16px;
		display: flex;
		justify-content: center;
		align-items: center;
	}
	.integrator-logo-wrapper {
		background: linear-gradient(135deg, rgb(43, 45, 66), rgb(26, 27, 38));
		box-shadow: rgba(2, 169, 255, 0.2) 0px 8px 24px;
		border: 1px solid rgba(2, 169, 255, 0.3);
	}
	.integrator-logo-img {
		width: 32px;
		height: 32px;
	}
	.integrator-avatar {
		width: 100%;
		height: 100%;
		object-fit: cover;
		border-radius: 16px;
		z-index: 2;
		border: 2px solid rgba(255, 255, 255, 0.1);
	}
	.integrator-pulse-ring {
		position: absolute;
		inset: -4px;
		border-radius: 20px;
		background: var(--primary);
		opacity: 0.3;
		z-index: 1;
		animation: 3s cubic-bezier(0.4, 0, 0.6, 1) 0s infinite normal none running -pulseRing;
	}
	@keyframes -pulseRing {
		0%,
		100% {
			opacity: 0.3;
			transform: scale(1);
		}
		50% {
			opacity: 0.5;
			transform: scale(1.05);
		}
	}
	.integrator-badge {
		position: absolute;
		bottom: -6px;
		right: -6px;
		width: 24px;
		height: 24px;
		background: var(--primary);
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		box-shadow: 0 4px 12px color-mix(in oklch, var(--primary) 40%, transparent);
		border: 3px solid rgb(20, 20, 25);
		z-index: 3;
	}
	.anilist-check {
		width: 14px;
		height: 14px;
		color: rgb(255, 255, 255);
	}
	.integrator-title h3 {
		margin: 0px 0px 6px;
		font-size: 20px;
		font-weight: 700;
		background: linear-gradient(to right, rgb(255, 255, 255), rgba(255, 255, 255, 0.7)) text;
		color: transparent;
	}
	.anilist-stats-text {
		margin: 0px;
		font-size: 13px;
		color: rgba(255, 255, 255, 0.5);
		font-weight: 500;
	}
	.status-pill {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 4px 12px;
		border-radius: 20px;
		font-size: 11px;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.5px;
	}
	.status-pill.connected {
		background: color-mix(in oklch, var(--primary) 10%, transparent);
		color: var(--primary);
		border: 1px solid color-mix(in oklch, var(--primary) 20%, transparent);
	}
	.status-pill.disconnected {
		background: rgba(255, 255, 255, 0.05);
		color: rgba(255, 255, 255, 0.5);
		border: 1px solid rgba(255, 255, 255, 0.1);
	}
	.live-dot {
		flex-shrink: 0;
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: var(--primary);
		box-shadow: 0 0 4px var(--primary);
		animation: 2s ease 0s infinite normal none running -blinkDot;
	}
	@keyframes -blinkDot {
		0%,
		100% {
			opacity: 1;
		}
		50% {
			opacity: 0.4;
		}
	}
	.integrator-stats {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 16px;
		padding: 20px 24px;
		background: rgba(0, 0, 0, 0.15);
		border-top: 1px solid rgba(255, 255, 255, 0.04);
		position: relative;
		z-index: 2;
	}
	.istat-box {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.istat-label {
		font-size: 11px;
		font-weight: 600;
		text-transform: uppercase;
		color: rgba(255, 255, 255, 0.4);
		letter-spacing: 0.5px;
	}
	.istat-val {
		font-size: 14px;
		font-weight: 500;
		color: rgb(255, 255, 255);
	}
	.istat-val.text-green {
		color: var(--primary);
		text-shadow: 0 0 10px color-mix(in oklch, var(--primary) 30%, transparent);
	}
	.btn-ghost-danger {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 8px 16px;
		border-radius: 8px;
		background: transparent;
		color: rgba(239, 68, 68, 0.7);
		border: 1px solid transparent;
		font-weight: 500;
		font-size: 13px;
		cursor: pointer;
		transition: opacity 0.2s;
	}
	.btn-ghost-danger:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
	@media (max-width: 600px) {
		.integrator-header,
		.integrator-stats,
		.sync-progress-container {
			padding: 16px;
		}
		.import-progress-container {
			padding: 16px 20px;
			background: rgba(0, 0, 0, 0.3);
			border: 1px solid rgba(255, 255, 255, 0.06);
			border-radius: 12px;
			display: flex;
			flex-direction: column;
			gap: 12px;
		}
		.integrator-actions,
		.integrator-actions button {
			width: 100%;
			justify-content: center;
		}
		.istat-btn {
			width: 100%;
		}
	}
	.sync-progress-container {
		padding: 16px 24px;
		background: rgba(0, 0, 0, 0.25);
		border-top: 1px solid rgba(255, 255, 255, 0.04);
		display: flex;
		flex-direction: column;
		gap: 12px;
		position: relative;
		z-index: 2;
	}
	.import-progress-container {
		padding: 16px 20px;
		background: rgba(0, 0, 0, 0.3);
		border: 1px solid rgba(255, 255, 255, 0.06);
		border-radius: 12px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.sync-progress-header {
		display: flex;
		align-items: center;
		gap: 8px;
		color: var(--foreground);
		font-size: 13px;
		font-weight: 500;
	}
	.sync-phase-label {
		flex: 1 1 0%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.sync-progress-stats {
		display: flex;
		align-items: center;
		justify-content: space-between;
		font-size: 12px;
		color: rgba(255, 255, 255, 0.5);
		font-variant-numeric: tabular-nums;
	}
	.sync-details {
		color: rgba(255, 255, 255, 0.4);
	}
	.sync-info-card {
		background: rgba(255, 255, 255, 0.02);
		border: 1px solid rgba(255, 255, 255, 0.04);
		border-radius: 12px;
		padding: 20px;
	}
	.sync-info-card h4 {
		font-size: 14px;
		font-weight: 600;
		color: var(--foreground);
		margin: 0px 0px 12px;
	}
	.sync-info-card p {
		font-size: 13px;
		color: var(--muted-foreground);
		line-height: 1.6;
		margin: 0px 0px 16px;
	}
	.sync-features {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.sync-feature {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 13px;
		color: rgba(255, 255, 255, 0.6);
	}
	.export-menu {
		position: absolute;
		top: calc(100% + 8px);
		left: 0px;
		width: 100%;
		background: rgba(20, 20, 20, 0.95);
		backdrop-filter: blur(12px);
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 12px;
		padding: 8px;
		display: flex;
		flex-direction: column;
		gap: 4px;
		z-index: 50;
		box-shadow: rgba(0, 0, 0, 0.5) 0px 10px 40px;
	}
	.export-menu-item {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		padding: 10px 12px;
		border-radius: 8px;
		background: transparent;
		border-width: medium;
		border-style: none;
		border-color: currentcolor;
		border-image: none;
		color: rgba(255, 255, 255, 0.9);
		cursor: pointer;
		transition: background 0.2s;
		text-align: left;
	}
	.export-menu-item:hover {
		background: rgba(255, 255, 255, 0.08);
	}
	.data-col-desc {
		font-size: 13px;
		color: rgba(255, 255, 255, 0.6);
		margin: 0px;
		line-height: 1.5;
	}
	.format-cards-grid {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 16px;
	}
	.format-card {
		background: rgba(255, 255, 255, 0.02);
		border: 1px solid rgba(255, 255, 255, 0.05);
		border-radius: 12px;
		padding: 16px;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		gap: 16px;
		transition: border-color 0.2s;
	}
	.format-card:hover {
		border-color: rgba(255, 255, 255, 0.1);
	}
	.fc-header {
		display: flex;
		align-items: flex-start;
		gap: 12px;
	}
	.fc-icon {
		background: rgba(255, 255, 255, 0.05);
		border-radius: 8px;
		padding: 10px;
		color: rgba(255, 255, 255, 0.6);
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.fc-info {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.fc-title {
		font-size: 14px;
		font-weight: 600;
		color: rgba(255, 255, 255, 0.9);
	}
	.fc-desc {
		font-size: 12px;
		color: rgba(255, 255, 255, 0.5);
		line-height: 1.4;
	}
	@media (max-width: 900px) {
		.format-cards-grid {
			grid-template-columns: 1fr 1fr;
		}
	}
	@media (max-width: 600px) {
		.format-cards-grid {
			grid-template-columns: 1fr;
		}
	}
	.custom-modal-overlay {
		position: fixed;
		top: 0px;
		left: 0px;
		width: calc(100vw / var(--vz));
		height: calc(100vh / var(--vz));
		background: rgba(0, 0, 0, 0.75);
		backdrop-filter: blur(4px);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 100;
	}
	.custom-modal-content {
		background: rgb(10, 10, 10);
		border: 1px solid rgba(255, 255, 255, 0.08);
		border-radius: 12px;
		padding: 24px;
		width: 100%;
		max-width: 400px;
		box-shadow:
			rgba(0, 0, 0, 0.5) 0px 20px 25px -5px,
			rgba(0, 0, 0, 0.5) 0px 10px 10px -5px;
	}
	.modal-header {
		display: flex;
		align-items: center;
		gap: 12px;
		margin-bottom: 12px;
	}
	.modal-header h3 {
		font-size: 18px;
		font-weight: 600;
		margin: 0px;
		color: rgb(255, 255, 255);
	}
	.modal-desc {
		font-size: 14px;
		color: rgba(255, 255, 255, 0.6);
		margin-bottom: 20px;
		line-height: 1.5;
	}
	@keyframes fadeInUp {
		0% {
			opacity: 0;
			transform: translateY(40px);
		}
		100% {
			opacity: 1;
			transform: translateY(0px);
		}
	}

	.settings-shell .settings-main {
		position: relative;
		flex: 1;
		overflow-y: auto;
		overflow-x: hidden;
		scrollbar-width: none;
	}
	.settings-shell .settings-main::-webkit-scrollbar {
		display: none;
	}
	@media (max-width: 1023px) {
		.settings-shell {
			height: auto;
			overflow: visible;
		}
		.settings-shell .settings-main {
			overflow: visible;
		}
	}

	.settings-section {
		position: relative;
	}

	.pref-desc h3 {
		font-size: 14px;
		font-weight: 600;
		color: var(--foreground);
		margin-bottom: 4px;
		line-height: 1.5;
	}
	.pref-desc p {
		font-size: 13px;
		font-weight: 500;
		color: #ffffff80;
		line-height: 1.5;
	}

	/* Sits beside the pencil: a small, low-contrast chip so it never outranks it. */
	.avatar-remove-btn {
		position: absolute;
		top: -2px;
		right: -2px;
		z-index: 20;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 16px;
		height: 16px;
		padding: 0;
		font-size: 12px;
		line-height: 1;
		color: #d4d4d8;
		background: var(--card, #121318);
		border: 1px solid rgb(255 255 255 / 0.14);
		border-radius: 50%;
		cursor: pointer;
		transition:
			color 0.2s ease,
			border-color 0.2s ease;
	}
	.avatar-remove-btn:hover {
		color: #f87171;
		border-color: rgb(248 113 113 / 0.5);
	}

	.settings-main input:not([type='file']):not([type='checkbox']):not([type='radio']),
	.settings-main textarea,
	.settings-main select {
		background: rgba(255, 255, 255, 0.03);
		border: 1px solid rgba(255, 255, 255, 0.08);
		border-radius: 8px;
		padding: 10px 14px;
		font-size: 14px;
		color: var(--foreground);
		outline: none;
		font-family: inherit;
		transition:
			border-color 0.2s ease,
			box-shadow 0.2s ease;
	}
	.settings-main input:not([type='file']):not([type='checkbox']):not([type='radio']),
	.settings-main select {
		height: 46px;
	}
	.settings-main textarea {
		resize: none;
	}
	.settings-main input::placeholder,
	.settings-main textarea::placeholder {
		color: #fff3;
	}

	/* Additions for controls that had no behaviour in the original markup. */
	:global(.sync-service-menu) {
		position: absolute;
		right: 0;
		top: calc(100% + 6px);
		z-index: 40;
		display: grid;
		gap: 2px;
		min-width: 180px;
		padding: 6px;
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 12px;
		background: #141419;
		box-shadow: 0 18px 40px rgba(0, 0, 0, 0.5);
	}
	:global(.sync-service-menu) button {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 8px 10px;
		border: 0;
		border-radius: 8px;
		background: transparent;
		color: var(--foreground);
		font-size: 13px;
		font-weight: 600;
		cursor: pointer;
		text-align: left;
	}
	:global(.sync-service-menu) button:hover,
	:global(.sync-service-menu) button:focus-visible {
		background: rgba(255, 255, 255, 0.07);
	}
	:global(.sync-service-menu) img {
		width: 16px;
		height: 16px;
	}
	:global(.overrides-panel) {
		margin-top: 10px;
		padding: 12px;
		border: 1px solid rgba(255, 255, 255, 0.08);
		border-radius: 12px;
		background: rgba(255, 255, 255, 0.03);
	}
	:global(.overrides-panel) p {
		margin: 6px 0 0;
		font-size: 12px;
		color: rgba(255, 255, 255, 0.55);
	}
	:global(.override-row) {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 6px 0;
		font-size: 12px;
		color: rgba(255, 255, 255, 0.8);
	}
	:global(.override-row) span:first-child {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	:global(.override-row) button {
		padding: 4px 10px;
		border: 1px solid rgba(255, 255, 255, 0.12);
		border-radius: 8px;
		background: transparent;
		color: var(--foreground);
		font-size: 11px;
		font-weight: 600;
		cursor: pointer;
	}
	:global(.override-row) button:hover {
		border-color: var(--primary);
		color: var(--primary);
	}

	.settings-main {
		position: relative;
	}
	/* The lock is carried by the four scopes themselves. Blurring every other child of
	   the pane caught the section tabs with it, so a guest saw a soft, dead tab bar
	   above readable sections; the reference never blurs the pane. */
	.settings-lock {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 6;
	}
	.settings-lock-inner {
		display: grid;
		justify-items: center;
		gap: 6px;
		text-align: center;
	}
	.settings-lock-icon {
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		margin-bottom: 10px;
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.06);
		border: 1px solid rgba(255, 255, 255, 0.12);
		color: #e5e7eb;
	}
	.settings-lock-icon svg {
		width: 18px;
		height: 18px;
	}
	.settings-lock-title {
		font-size: 18px;
		font-weight: 700;
		color: #fff;
	}
	.settings-lock-sub {
		font-size: 13px;
		color: #a1a1aa;
	}
	.settings-lock-btn {
		justify-self: center;
		margin-top: 8px;
		padding: 9px 22px;
		min-height: 44px;
		min-width: 44px;
		border-radius: 8px;
		background: var(--primary);
		color: #0b0c0f;
		font-size: 13px;
		font-weight: 700;
	}

	/* Visual pass: centred reading column, grouped setting cards, clearer nav.
	   Scoped overrides appended last so they win over the vendored sheet's rules
	   for the same classes without touching the behaviour wired to them. */
	.settings-shell .section-inner {
		max-width: 880px;
		margin-inline: auto;
		padding: 40px 48px 96px;
	}
	@media (max-width: 1023px) {
		.settings-shell .section-inner {
			padding: 24px 20px 64px;
		}
	}
	.settings-shell .section-heading {
		font-size: 30px;
		font-weight: 800;
		letter-spacing: -0.02em;
		line-height: 1.15;
		margin: 0 0 8px;
		color: var(--foreground);
	}
	.settings-shell .section-subheading {
		font-size: 14px;
		font-weight: 600;
		color: var(--foreground);
		margin: 28px 0 12px;
	}
	.settings-shell .pref-group-title {
		font-size: 12px;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--muted-foreground);
		margin: 32px 0 12px;
	}
	.settings-shell .pref-item {
		background: rgba(255, 255, 255, 0.03);
		border: 1px solid rgba(255, 255, 255, 0.07);
		border-radius: 14px;
		padding: 16px 18px;
		margin-bottom: 10px;
		transition:
			border-color 0.18s ease,
			background-color 0.18s ease;
	}
	.settings-shell .pref-item:hover {
		border-color: rgba(255, 255, 255, 0.14);
		background: rgba(255, 255, 255, 0.045);
	}
	.settings-shell .sidebar-nav-item {
		padding: 10px 12px;
		border-radius: 10px;
	}
	.settings-shell .sidebar-nav-item:hover {
		transform: translateX(2px);
	}
	.settings-shell .sidebar-nav-item.active {
		box-shadow: inset 2px 0 0 var(--primary);
	}
	.settings-main input:not([type='file']):not([type='checkbox']):not([type='radio']):focus,
	.settings-main textarea:focus,
	.settings-main select:focus {
		border-color: var(--primary);
		box-shadow: 0 0 0 3px color-mix(in oklch, var(--primary) 22%, transparent);
	}
	.settings-shell :focus-visible {
		outline: 2px solid color-mix(in oklch, var(--primary) 70%, transparent);
		outline-offset: 2px;
	}
</style>
