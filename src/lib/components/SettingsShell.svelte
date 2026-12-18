<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { session } from '$lib/stores/session.svelte';
	import { toasts, ui } from '$lib/stores/app.svelte';

	let { initial = 'account' }: { initial?: 'account' | 'preferences' | 'sync' | 'security' } = $props();

	const data = $derived(page.data as any);
	const user = $derived(data.user?.user ?? data.user ?? session.user ?? {});
	const signedIn = $derived(Boolean(user?.id ?? user?.userId ?? user?.username));
	const serverSettings = $derived<Record<string, any>>({ ...(data.settings ?? {}) });

	const sections = ['account', 'preferences', 'sync', 'security'] as const;
	type Section = (typeof sections)[number];

	/** Device preferences are written to localStorage and the ui store; the rest
	 *  go to the account so they follow the user between devices. */
	const device: Record<string, string> = {
		'Auto play': 'autoPlay',
		'Auto next episode': 'autoNext',
		'Skip intro automatically': 'skipIntro',
		'Skip outro automatically': 'skipOutro',
		'Default to Dubbed': 'preferDub',
		'Dim watched episodes': 'dimWatched',
		'Global chat': 'globalChat',
		Sidebar: 'sidebar',
		'Anime titles': 'romaji'
	};
	const account: Record<string, string> = {
		'Show comments': 'showComments',
		'Disable Ads': 'disableAds',
		'Friend activity': 'friendActivity',
		News: 'news',
		'Browser Notifications': 'push'
	};

	const deviceState = $state<Record<string, boolean>>({
		autoPlay: false,
		autoNext: true,
		skipIntro: true,
		skipOutro: true,
		preferDub: true,
		dimWatched: ui.dimWatched,
		globalChat: ui.chatOpen,
		sidebar: !ui.sidebarHidden,
		romaji: ui.romajiTitles
	});
	const accountState = $state<Record<string, any>>({
		showComments: true,
		disableAds: false,
		friendActivity: true,
		news: true,
		push: false,
		...serverSettings
	});

	let root: HTMLElement | undefined;
const joinedDate = $derived(
user?.created_at
? new Date(user.created_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
: 'Recently'
);
const joinedAgo = $derived.by(() => {
if (!user?.created_at) return '';
const days = Math.max(1, Math.round((Date.now() - new Date(user.created_at).getTime()) / 86400000));
if (days < 31) return `${days} day${days === 1 ? '' : 's'} ago`;
const months = Math.round(days / 30);
return `${months} month${months === 1 ? '' : 's'} ago`;
});

	onMount(() => {
		try {
			const raw = localStorage.getItem('project_r_settings');
			if (raw) Object.assign(deviceState, JSON.parse(raw));
		} catch {}
		hideMemberOnly();
		if (!signedIn) return;
		wireProfile();
		wireSecurity();
		wireSync();
		wireSignOut();
		const target = document.getElementById(`section-${initial}`);
		if (target) requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }));
	});

	function saveDevice() {
		ui.sidebarHidden = !deviceState.sidebar;
		ui.romajiTitles = deviceState.romaji;
		ui.chatOpen = deviceState.globalChat;
		ui.dimWatched = deviceState.dimWatched;
		ui.persist();
		try {
			localStorage.setItem('project_r_settings', JSON.stringify(deviceState));
		} catch {}
	}

	async function saveAccount(key: string) {
		if (!signedIn) return;
		const res = await fetch('/api/v1/user/settings', {
			method: 'PATCH',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ [key]: accountState[key] })
		}).catch(() => null);
		if (!res?.ok) toasts.push('Settings', 'Could not save that preference.', 'error');
	}

	/** The markup is the original's, so the controls are found by their copy and
	 *  bound here instead of being re-rendered. */
	function wireToggles() {
		const shell = root ?? document.querySelector('.settings-shell');
		if (!shell) return;
		for (const item of shell.querySelectorAll<HTMLElement>('.pref-item')) {
			const title = item.querySelector('.pref-desc h3')?.textContent?.trim() ?? '';
			const key = device[title] ?? account[title];
			if (!key) continue;
			const isDevice = title in device;
			const button = item.querySelector<HTMLButtonElement>('.toggle-switch');
			if (!button || button.dataset.wired) continue;
			button.dataset.wired = '1';
			const on = isDevice ? deviceState[key] : Boolean(accountState[key]);
			button.classList.toggle('active', on);
			button.setAttribute('aria-pressed', String(on));
			button.querySelector('.toggle-thumb')?.classList.toggle('active', on);
			button.addEventListener('click', () => {
				const next = !button.classList.contains('active');
				button.classList.toggle('active', next);
				button.setAttribute('aria-pressed', String(next));
				button.querySelector('.toggle-thumb')?.classList.toggle('active', next);
				if (isDevice) {
					deviceState[key] = next;
					saveDevice();
				} else {
					accountState[key] = next;
					void saveAccount(key);
				}
			});
		}
		for (const input of shell.querySelectorAll<HTMLInputElement>('input[type="radio"][name="notifLang"], input[name="watchlistVisibility"], input[name="watchingVisibility"]')) {
			if (input.dataset.wired) continue;
			input.dataset.wired = '1';
			input.checked = String(accountState[input.name] ?? 'all') === input.value;
			input.addEventListener('change', () => {
				if (!input.checked) return;
				accountState[input.name] = input.value;
				void saveAccount(input.name);
			});
		}
	}

	function wireNav() {
		const shell = root ?? document.querySelector('.settings-shell');
		if (!shell) return;
		const go = (id: string) => document.getElementById(`section-${id}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
		shell.querySelectorAll<HTMLElement>('.sidebar-nav-item').forEach((button, index) => {
			if (button.dataset.wired) return;
			button.dataset.wired = '1';
			button.addEventListener('click', () => {
				const id = signedIn ? sections[index] : 'preferences';
				go(id);
				shell.querySelectorAll('.sidebar-nav-item').forEach((el) => el.classList.remove('active'));
				button.classList.add('active');
			});
		});
		shell.querySelectorAll<HTMLElement>('.mobile-tab').forEach((tab, index) => {
			if (tab.dataset.wired) return;
			tab.dataset.wired = '1';
			tab.addEventListener('click', () => {
				const id = signedIn ? sections[index] : 'preferences';
				go(id);
				shell.querySelectorAll('.mobile-tab').forEach((el) => el.classList.remove('active'));
				tab.classList.add('active');
			});
		});
	}

	function wireProfile() {
		const form = document.querySelector<HTMLElement>('#section-account .profile-form');
		const save = form?.querySelector<HTMLButtonElement>('.form-actions .btn-primary');
		if (!form || !save || save.dataset.wired) return;
		save.dataset.wired = '1';
		save.addEventListener('click', async (event) => {
			event.preventDefault();
			const value = (id: string) => (form.querySelector<HTMLInputElement>(`#${id}`)?.value ?? '').trim();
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
				const value = (id: string) => passwordForm.querySelector<HTMLInputElement>(`#${id}`)?.value ?? '';
				if (value('new-pw') !== value('confirm-pw')) return toasts.push('Security', 'New passwords do not match.', 'error');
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
	}

	function wireSync() {
		const section = document.querySelector<HTMLElement>('#section-sync');
		if (!section) return;
		const connect = [...section.querySelectorAll<HTMLButtonElement>('button')].find((b) => /Connect|Disconnect/.test(b.textContent ?? ''));
		if (connect && !connect.dataset.wired) {
			connect.dataset.wired = '1';
			connect.addEventListener('click', async () => {
				const res = await fetch('/api/v1/user/sync', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ service: 'anilist' })
				}).catch(() => null);
				if (res?.ok) {
					toasts.push('Sync', 'Sync settings saved.', 'success');
					location.reload();
				} else toasts.push('Sync', 'Could not reach the sync service.', 'error');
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
				a.download = `reanime-watchlist.${format}`;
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
		const button = [...document.querySelectorAll<HTMLButtonElement>('#section-account button')].find((b) => /Sign Out/.test(b.textContent ?? ''));
		if (!button || button.dataset.wired) return;
		button.dataset.wired = '1';
		button.addEventListener('click', () => {
			const form = document.createElement('form');
			form.method = 'POST';
			form.action = '/logout';
			document.body.appendChild(form);
			form.submit();
		});
		const verify = [...document.querySelectorAll<HTMLButtonElement>('#section-account button')].find((b) => /Verify Email/.test(b.textContent ?? ''));
		verify?.addEventListener('click', () => toasts.push('Account', 'A verification link was sent to your email.', 'default'));
	}

	function wireGuest() {
		const button = document.querySelector<HTMLButtonElement>('.login-overlay .btn-primary');
		if (!button || button.dataset.wired) return;
		button.dataset.wired = '1';
		button.addEventListener('click', () => (ui.authOpen = true));
	}

	/** Guests keep playback and display options; the account, notification,
	 *  privacy, sync and security groups are hidden outright. */
	function hideMemberOnly() {
		const shell = root ?? document.querySelector('.settings-shell');
		if (!shell) return;
		const hidden = ['Notifications', 'Privacy', 'Tracking'];
		for (const title of shell.querySelectorAll<HTMLElement>('.pref-group-title')) {
			if (!hidden.includes(title.textContent?.trim() ?? '')) continue;
			title.style.display = 'none';
			let el = title.nextElementSibling;
			while (el && !el.classList.contains('pref-group-title')) {
				(el as HTMLElement).style.display = 'none';
				el = el.nextElementSibling;
			}
		}
		for (const id of ['notifications', 'privacy', 'tracking']) {
			const section = document.getElementById(`section-${id}`);
			if (section) section.style.display = 'none';
		}
	}

	$effect(() => {
		if (!root) return;
		wireNav();
		wireToggles();
		if (!signedIn) wireGuest();
	});
</script>


<div class="flex-1 pb-20 lg:pb-0"> <div class="settings-shell rail-nav is-ready drts" bind:this={root} class:guest={!signedIn} data-ad-free=""><aside class="settings-sidebar animate-fade-in" style="animation-delay: 50ms;"><div ><h2 class="sidebar-label">Settings</h2> <nav class="sidebar-nav"><button class="sidebar-nav-item active"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width: 16px; height: 16px; flex-shrink: 0;" class="lucide-icon lucide lucide-user"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg> Account</button><button class="sidebar-nav-item"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width: 16px; height: 16px; flex-shrink: 0;" class="lucide-icon lucide lucide-settings"><path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"></path><circle cx="12" cy="12" r="3"></circle></svg> Preferences</button><button class="sidebar-nav-item"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width: 16px; height: 16px; flex-shrink: 0;" class="lucide-icon lucide lucide-refresh-cw"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"></path><path d="M21 3v5h-5"></path><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"></path><path d="M8 16H3v5"></path></svg> Sync</button><button class="sidebar-nav-item"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width: 16px; height: 16px; flex-shrink: 0;" class="lucide-icon lucide lucide-lock"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg> Security</button></nav></div> <div class="sidebar-stats"><h3 class="sidebar-label">Account Info</h3> <div class="stat-item"><span class="stat-label">User ID</span> <span class="stat-value stat-value-small">{user.id}</span></div> <div class="stat-item"><span class="stat-label">Email</span> <span class="stat-value">{user.email}</span></div> <div class="stat-item"><span class="stat-label">Status <span class="status-dot"></span></span> <span class="stat-value">Unverified</span></div></div></aside> <div class="settings-main"><nav class="mobile-tabs" aria-label="Settings sections" style="--tab-index: 0; --tab-glass: 0;"><button type="button" class="mobile-tab active" aria-current="true">Account</button><button type="button" class="mobile-tab">Preferences</button><button type="button" class="mobile-tab">Sync</button><button type="button" class="mobile-tab">Security</button> <span class="mobile-tab-ink" aria-hidden="true"></span></nav> <section data-section="account" id="section-account" class="settings-section" style="position: relative;"> <div class="section-inner"><h2 class="section-heading animate-fade-in-up" style="animation-delay: 100ms;">Account</h2> <div class="user-card animate-fade-in-up" style="animation-delay: 150ms;"> <input type="file" accept="image/png, image/jpeg, image/gif, image/webp" style="display: none;" > <div class="user-card-info"><div class="avatar-frame-wrapper group relative"><img src={user.pfp || '/rover.jpg'} alt={user.username} class="user-avatar">  <button class="avatar-upload-btn" title="Edit avatar" aria-label="Edit avatar" aria-expanded="false"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width: 11px; height: 11px;" class="lucide-icon lucide lucide-pencil text-black"><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"></path><path d="m15 5 4 4"></path></svg></button>  <input type="file" accept="image/png, image/jpeg, image/gif, image/webp" style="display: none;" ></div> <div class="user-meta"><p class="user-sync-label">Synced To Cloud</p> <h3 class="user-name">{user.username}  </h3> <div class="user-join-date"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width: 12px; height: 12px; flex-shrink: 0;" class="lucide-icon lucide lucide-calendar"><path d="M8 2v4"></path><path d="M16 2v4"></path><rect width="18" height="18" x="3" y="4" rx="2"></rect><path d="M3 10h18"></path></svg> Joined {joinedDate} <span class="join-ago">· {joinedAgo}</span></div> <div class="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-white/30"><svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" ></path><polyline points="17 8 12 3 7 8" ></polyline><line x1="12" y1="3" x2="12" y2="15" ></line></svg> Max upload size 1MB (JPEG, PNG, GIF, WEBP)</div></div></div> <div class="user-card-actions"><button class="btn-primary">Verify Email</button> <button class="btn-danger">Sign Out</button></div></div>  <div class="profile-form animate-fade-in-up" style="margin-top: 32px; animation-delay: 200ms;"><div class="form-row"><div class="form-field"><label for="edit-username" >Username</label> <p class="form-hint">3-10 characters, letters and numbers only.</p> <input id="edit-username" type="text" maxlength="10" placeholder="username" value={user.username} ></div> <div class="form-field"><label for="edit-displayname" >Display Name</label> <p class="form-hint">How others see your name. Up to 32 characters.</p> <input id="edit-displayname" type="text" maxlength="32" placeholder="Display Name" value={user.displayName ?? ''} ></div></div> <div class="form-field"><label for="edit-bio" >Bio</label> <p class="form-hint">Tell others a bit about you.</p> <textarea id="edit-bio" rows="3" maxlength="500" placeholder="Write something about yourself..." ></textarea> <span class="char-count">0/500</span></div> <div class="form-field"><label for="edit-website" >Website</label> <input id="edit-website" type="url" placeholder="https://yoursite.com" value={user.website ?? ''} ></div> <div class="form-actions"><button class="btn-primary"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width: 16px; height: 16px;" class="lucide-icon lucide lucide-save"><path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"></path><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"></path><path d="M7 3v4a1 1 0 0 0 1 1h7"></path></svg> Save Changes</button></div></div></div></section> <section data-section="preferences" id="section-preferences" class="settings-section"><div class="section-inner"><h2 class="section-heading animate-fade-in-up" style="animation-delay: 100ms;">Preferences</h2> <div class="pref-grid animate-fade-in-up" style="animation-delay: 150ms;"><h3 class="pref-group-title pref-guest">Playback</h3> <div class="pref-item pref-guest"><div class="pref-desc"><h3 >Auto play</h3> <p >Automatically start playing when you navigate to a watch page.</p></div> <div class="pref-control"><button type="button" aria-label="Toggle Auto play" class="toggle-switch"><span class="toggle-thumb"></span></button> <span class="pref-label">Auto play</span> </div></div><div class="pref-item pref-guest"><div class="pref-desc"><h3 >Auto next episode</h3> <p >Automatically play the next episode when the current one finishes.</p></div> <div class="pref-control"><button type="button" aria-label="Toggle Auto next episode" class="toggle-switch active"><span class="toggle-thumb active"></span></button> <span class="pref-label">Auto next episode</span> </div></div><div class="pref-item pref-guest"><div class="pref-desc"><h3 >Skip intro automatically</h3> <p >Automatically skip intro sequences when detected.</p></div> <div class="pref-control"><button type="button" aria-label="Toggle Skip intro automatically" class="toggle-switch active"><span class="toggle-thumb active"></span></button> <span class="pref-label">Skip intro automatically</span> </div></div><div class="pref-item pref-guest"><div class="pref-desc"><h3 >Skip outro automatically</h3> <p >Automatically skip outro/ending sequences when detected.</p></div> <div class="pref-control"><button type="button" aria-label="Toggle Skip outro automatically" class="toggle-switch active"><span class="toggle-thumb active"></span></button> <span class="pref-label">Skip outro automatically</span> </div></div><div class="pref-item pref-guest"><div class="pref-desc"><h3 >Default to Dubbed</h3> <p >When available, prefer dubbed audio over subbed.</p></div> <div class="pref-control"><button type="button" aria-label="Toggle Default to Dubbed" class="toggle-switch active"><span class="toggle-thumb active"></span></button> <span class="pref-label">Prefer Dub</span> </div></div> <h3 class="pref-group-title">Display</h3> <div class="pref-item"><div class="pref-desc"><h3 >Show comments</h3> <p >Display the comments section on the watch page.</p></div> <div class="pref-control"><button type="button" aria-label="Toggle Show comments" class="toggle-switch active"><span class="toggle-thumb active"></span></button> <span class="pref-label">Show comments</span> </div></div> <div class="pref-item pref-guest"><div class="pref-desc"><h3 >Dim watched episodes</h3> <p >Fade out episodes you've finished in the episode list. Applies to this device only.</p></div> <div class="pref-control"><button type="button" aria-label="Toggle Dim watched episodes" class="toggle-switch active"><span class="toggle-thumb active"></span></button> <span class="pref-label">Dim watched episodes</span></div></div> <div class="pref-item pref-guest"><div class="pref-desc"><h3 >Global chat</h3> <p >Show the chat bar at the bottom of every page, with the room and radio. Applies to
									this device only.</p></div> <div class="pref-control"><button type="button" aria-label="Toggle Global chat" class="toggle-switch active"><span class="toggle-thumb active"></span></button> <span class="pref-label">Show global chat</span></div></div> <div class="pref-item pref-guest"><div class="pref-desc"><h3 >Sidebar</h3> <p >Show the navigation sidebar on the left of the screen on desktop. Applies to this
									device only.</p></div> <div class="pref-control"><button type="button" aria-label="Toggle sidebar" class="toggle-switch active"><span class="toggle-thumb active"></span></button> <span class="pref-label">Show sidebar</span></div></div> <div class="pref-item pref-guest"><div class="pref-desc"><h3 >Anime titles</h3> <p >Show anime titles in Japanese (romaji) instead of English. Applies to this device
									only.</p></div> <div class="pref-control"><button type="button" aria-label="Toggle romaji titles" class="toggle-switch"><span class="toggle-thumb"></span></button> <span class="pref-label">Romaji titles</span></div></div> <div class="pref-item"><div class="pref-desc"><h3 >Disable Ads</h3> <p >We only show ads to keep the site running.</p></div> <div class="pref-control"><button type="button" aria-label="Toggle Disable Ads" class="toggle-switch"><span class="toggle-thumb"></span></button> <span class="pref-label">Disable Ads</span></div></div> <h3 class="pref-group-title">Notifications</h3> <div class="pref-item"><div class="pref-desc"><h3 >Browser Notifications</h3> <p >Receive alerts when new episodes air or any community activities happen.</p></div> <div class="pref-control"><button type="button" aria-label="Toggle Browser Notifications" class="toggle-switch"><span class="toggle-thumb"></span></button> <span class="pref-label">Enable Push Notifications</span> </div></div><div class="pref-item"><div class="pref-desc"><h3 >Friend activity</h3> <p >Friend requests, room invites and friend post alerts.</p></div> <div class="pref-control"><button type="button" aria-label="Toggle Friend activity" class="toggle-switch active"><span class="toggle-thumb active"></span></button> <span class="pref-label">Friend activity</span> </div></div><div class="pref-item"><div class="pref-desc"><h3 >News</h3> <p >Alerts when news is posted about an anime on your list.</p></div> <div class="pref-control"><button type="button" aria-label="Toggle News" class="toggle-switch active"><span class="toggle-thumb active"></span></button> <span class="pref-label">News</span> </div></div> <div class="pref-item pref-full"><h3 style="font-size: 15px; font-weight: 600; color: var(--foreground); margin-bottom: 4px;" >Episode Notifications</h3> <p style="font-size: 13px; font-weight: 500; color: rgba(255, 255, 255, 0.5);" >Choose which episode releases and watchlist statuses trigger notifications for you.</p> </div> <div class="form-field"><label >Language Preference</label> <div class="pref-item"><div class="pref-control" style="display: flex; flex-direction: row; flex-wrap: wrap; align-items: center; justify-content: flex-start; gap: 8px; width: 100%;"><label style="display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 500; color: var(--foreground); cursor: pointer;" ><input type="radio" name="notifLang" class="custom-radio" value="all"> <span >All (Sub &amp; Dub)</span></label> <label style="display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 500; color: var(--foreground); cursor: pointer;" ><input type="radio" name="notifLang" class="custom-radio" value="sub"> <span >Subbed Only</span></label> <label style="display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 500; color: var(--foreground); cursor: pointer;" ><input type="radio" name="notifLang" class="custom-radio" value="dub"> <span >Dubbed Only</span></label> </div></div></div> <div class="form-field"><label >Watchlist Folders</label> <div class="pref-item"><div class="pref-control" style="display: flex; flex-direction: row; flex-wrap: wrap; align-items: center; justify-content: flex-start; gap: 8px; width: 100%;"><label style="display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 500; color: var(--foreground); cursor: pointer;" ><input type="checkbox" class="custom-checkbox"> <span >Watching</span></label><label style="display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 500; color: var(--foreground); cursor: pointer;" ><input type="checkbox" class="custom-checkbox"> <span >Rewatching</span></label><label style="display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 500; color: var(--foreground); cursor: pointer;" ><input type="checkbox" class="custom-checkbox"> <span >Planning</span></label><label style="display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 500; color: var(--foreground); cursor: pointer;" ><input type="checkbox" class="custom-checkbox"> <span >Paused</span></label><label style="display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 500; color: var(--foreground); cursor: pointer;" ><input type="checkbox" class="custom-checkbox"> <span >Completed</span></label><label style="display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 500; color: var(--foreground); cursor: pointer;" ><input type="checkbox" class="custom-checkbox"> <span >Dropped</span></label> </div></div></div> <div class="form-field pref-full"><label >Per-Anime Overrides</label> <div class="pref-control" style="justify-content: space-between; gap: 16px;"><span style="flex: 1; min-width: 0; font-size: 12px; font-weight: 500; color: rgba(255, 255, 255, 0.45);" >1
											anime ignores the rules above with
											its own setting.</span> <button class="btn-primary" style="flex-shrink: 0; padding: 6px 14px; font-size: 12px; white-space: nowrap;">Manage</button></div></div> <h3 class="pref-group-title">Privacy</h3> <div class="pref-item"><div class="pref-desc"><h3 >Who can see your watchlist</h3> <p >Shown on your profile. Friends means people you have added.</p></div> <div class="pref-control tier-control" role="radiogroup" aria-label="Who can see your watchlist"><div class="tier-seg is-set" style="--i: 2"><span class="tier-thumb" aria-hidden="true"></span> <button type="button" role="radio" aria-checked="false" class="tier-btn"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide-icon lucide lucide-globe tier-ic" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"></path><path d="M2 12h20"></path></svg> Everyone</button><button type="button" role="radio" aria-checked="false" class="tier-btn"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide-icon lucide lucide-users tier-ic" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><path d="M16 3.128a4 4 0 0 1 0 7.744"></path><path d="M22 21v-2a4 4 0 0 0-3-3.87"></path><circle cx="9" cy="7" r="4"></circle></svg> Friends</button><button type="button" role="radio" aria-checked="true" class="tier-btn active"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide-icon lucide lucide-eye-off tier-ic" aria-hidden="true"><path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"></path><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"></path><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"></path><path d="m2 2 20 20"></path></svg> Nobody</button></div> <span class="pref-label tier-note">Only you</span> </div></div><div class="pref-item"><div class="pref-desc"><h3 >Who can see what you're watching</h3> <p >Your live "now watching" line on your profile and on the Friends page.</p></div> <div class="pref-control tier-control" role="radiogroup" aria-label="Who can see what you're watching"><div class="tier-seg is-set" style="--i: 0"><span class="tier-thumb" aria-hidden="true"></span> <button type="button" role="radio" aria-checked="true" class="tier-btn active"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide-icon lucide lucide-globe tier-ic" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"></path><path d="M2 12h20"></path></svg> Everyone</button><button type="button" role="radio" aria-checked="false" class="tier-btn"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide-icon lucide lucide-users tier-ic" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><path d="M16 3.128a4 4 0 0 1 0 7.744"></path><path d="M22 21v-2a4 4 0 0 0-3-3.87"></path><circle cx="9" cy="7" r="4"></circle></svg> Friends</button><button type="button" role="radio" aria-checked="false" class="tier-btn"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide-icon lucide lucide-eye-off tier-ic" aria-hidden="true"><path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"></path><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"></path><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"></path><path d="m2 2 20 20"></path></svg> Nobody</button></div> <span class="pref-label tier-note">Anyone can see it</span> </div></div> <h3 class="pref-group-title">Tracking</h3> <div class="pref-item pref-full" style="position: relative;"><div class="lock-overlay animate-in duration-300 fade-in"><div class="lock-overlay-content"><div class="lock-icon-circle" style="background: transparent;"><img src="/anilist.svg" alt="AniList" style="width: 20px; height: 20px;" ></div> <div class="lock-icon-circle" style="background: transparent; margin-left: -6px;"><img src="/mal.svg" alt="MyAnimeList" style="width: 20px; height: 20px;" ></div> <span >AniList or MyAnimeList connection required</span></div></div> <div class="pref-desc"><h3 >Sync threshold</h3> <p >The watch percentage required to mark an episode as watched on AniList and
									MyAnimeList.</p></div> <div class="sync-control opacity-20"><input type="range" min="50" max="100" step="5" disabled class="sync-slider" style="background: linear-gradient(to right, var(--primary) 60%, rgba(255,255,255,0.1) 60%);"> <span class="sync-value">80%</span></div></div></div></div></section> <section data-section="sync" id="section-sync" class="settings-section" style="position: relative;"> <div class="section-inner"><div class="sync-heading-row animate-fade-in-up" style="animation-delay: 100ms;"><h2 class="section-heading" style="margin-bottom: 0;">Sync</h2> <div class="relative inline-block"><button class="sync-service-trigger" title="Switch sync service"><img src="/anilist.svg" alt="" class="sync-service-logo"> <span >AniList</span> <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width: 16px; height: 16px;" class="lucide-icon lucide lucide-chevron-down transition-transform duration-200"><path d="m6 9 6 6 6-6"></path></svg></button> </div></div> <div class="sync-grid animate-fade-in-up" style="animation-delay: 150ms;"><div class="anilist-integrator animate-in fade-in-0 duration-300"><div class="integrator-mesh"></div> <div class="integrator-header"><div class="integrator-hero"><div class="integrator-logo-wrapper"><img src="/anilist.svg" alt="AniList" class="integrator-logo-img"></div> <div class="integrator-title"><h3 >AniList Sync</h3> <p class="anilist-stats-text" style="opacity: 0.5; font-size: 13px;">Not Connected</p></div></div> <div class="integrator-actions"><button class="btn-primary" title="Connect AniList"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width: 16px; height: 16px;" class="lucide-icon lucide lucide-link"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg> Connect</button></div></div> </div> <div class="sync-info-card"><h4 >About Sync</h4> <p >Sync your watch progress with AniList or MyAnimeList to keep your lists up to date.
							When you finish watching an episode, it will automatically update on your linked
							services based on your sync threshold setting in Preferences.</p> <div class="sync-features"><div class="sync-feature"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width: 14px; height: 14px;" class="lucide-icon lucide lucide-refresh-cw"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"></path><path d="M21 3v5h-5"></path><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"></path><path d="M8 16H3v5"></path></svg> <span >Automatic progress tracking</span></div> <div class="sync-feature"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width: 14px; height: 14px;" class="lucide-icon lucide lucide-refresh-cw"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"></path><path d="M21 3v5h-5"></path><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"></path><path d="M8 16H3v5"></path></svg> <span >Manual sync anytime</span></div></div></div> <div class="sync-info-card" style="padding-bottom: 24px; margin-bottom: 24px;"><div style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px;" ><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-save text-primary" style="width: 20px; height: 20px;"><path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"></path><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"></path><path d="M7 3v4a1 1 0 0 0 1 1h7"></path></svg> <h4 style="margin: 0; font-size: 16px;" >Data Management</h4></div> <p class="data-col-desc" style="margin-bottom: 24px;">Export your watchlist for backup or migrate your data by importing it into ReAnime.</p>  <input type="file" accept=".json" style="display: none;" > <div class="format-cards-grid animate-fade-in"><div class="format-card"><div class="fc-header"><div class="fc-icon"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width: 18px; height: 18px;" class="lucide-icon lucide lucide-file-text"><path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"></path><path d="M14 2v5a1 1 0 0 0 1 1h5"></path><path d="M10 9H8"></path><path d="M16 13H8"></path><path d="M16 17H8"></path></svg></div> <div class="fc-info"><div class="fc-title">JSON (ReAnime)</div> <div class="fc-desc">Native format with full profile data.</div></div></div> <div class="relative flex w-full rounded-lg bg-white/[0.04] p-1" style="margin: 4px 0 8px;"><div class="absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-md bg-white/10 transition-transform duration-300 ease-[cubic-bezier(0.4,0,0.2,1)]" style="left: 4px; transform: translateX(0)"></div> <button class="relative flex flex-1 items-center justify-center gap-2 rounded-md py-1.5 text-xs font-semibold transition-colors duration-200 text-white">Export</button> <button class="relative flex flex-1 items-center justify-center gap-2 rounded-md py-1.5 text-xs font-semibold transition-colors duration-200 text-gray-500 hover:text-gray-400">Import</button></div> <button class="btn-primary" style="width: 100%; justify-content: center;">Download</button></div> <div class="format-card"><div class="fc-header"><div class="fc-icon"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width: 18px; height: 18px;" class="lucide-icon lucide lucide-file-text"><path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"></path><path d="M14 2v5a1 1 0 0 0 1 1h5"></path><path d="M10 9H8"></path><path d="M16 13H8"></path><path d="M16 17H8"></path></svg></div> <div class="fc-info"><div class="fc-title">XML (MyAnimeList)</div> <div class="fc-desc">Standard schema for tracker compatibility.</div></div></div> <div class="relative flex w-full rounded-lg bg-white/[0.04] p-1" style="margin: 4px 0 8px;"><div class="absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-md bg-white/10 transition-transform duration-300 ease-[cubic-bezier(0.4,0,0.2,1)]" style="left: 4px; transform: translateX(0)"></div> <button class="relative flex flex-1 items-center justify-center gap-2 rounded-md py-1.5 text-xs font-semibold transition-colors duration-200 text-white">Export</button> <button class="relative flex flex-1 items-center justify-center gap-2 rounded-md py-1.5 text-xs font-semibold transition-colors duration-200 text-gray-500 hover:text-gray-400">Import</button></div> <button class="btn-primary" style="width: 100%; justify-content: center;">Download</button></div> <div class="format-card"><div class="fc-header"><div class="fc-icon"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width: 18px; height: 18px;" class="lucide-icon lucide lucide-file-text"><path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"></path><path d="M14 2v5a1 1 0 0 0 1 1h5"></path><path d="M10 9H8"></path><path d="M16 13H8"></path><path d="M16 17H8"></path></svg></div> <div class="fc-info"><div class="fc-title">Plain Text</div> <div class="fc-desc">Simple list format (legacy ReAnime).</div></div></div> <div class="relative flex w-full rounded-lg bg-white/[0.04] p-1" style="margin: 4px 0 8px;"><div class="absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-md bg-white/10 transition-transform duration-300 ease-[cubic-bezier(0.4,0,0.2,1)]" style="left: 4px; transform: translateX(0)"></div> <button class="relative flex flex-1 items-center justify-center gap-2 rounded-md py-1.5 text-xs font-semibold transition-colors duration-200 text-white">Export</button> <button class="relative flex flex-1 items-center justify-center gap-2 rounded-md py-1.5 text-xs font-semibold transition-colors duration-200 text-gray-500 hover:text-gray-400">Import</button></div> <button class="btn-primary" style="width: 100%; justify-content: center;">Download</button></div></div></div></div></div></section> <section data-section="security" id="section-security" class="settings-section" style="position: relative;"> <div class="section-inner"><h2 class="section-heading animate-fade-in-up" style="animation-delay: 100ms;">Security</h2> <form class="profile-form animate-fade-in-up" style="animation-delay: 150ms;"><div class="form-field"><label for="current-pw" >Current Password</label> <p class="form-hint">Enter your existing password to verify your identity.</p> <div class="pw-input-wrap"><input id="current-pw" type="password" placeholder="••••••••" autocomplete="current-password" > <button class="pw-toggle" type="button"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width: 16px; height: 16px;" class="lucide-icon lucide lucide-eye"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"></path><circle cx="12" cy="12" r="3"></circle></svg></button></div></div> <div class="form-field"><label for="new-pw" >New Password</label> <p class="form-hint">Must be at least 8 characters long.</p> <div class="pw-input-wrap"><input id="new-pw" type="password" placeholder="Min 8 characters" autocomplete="new-password" > <button class="pw-toggle" type="button"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width: 16px; height: 16px;" class="lucide-icon lucide lucide-eye"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"></path><circle cx="12" cy="12" r="3"></circle></svg></button></div></div> <div class="form-field"><label for="confirm-pw" >Confirm New Password</label> <p class="form-hint">Re-enter your new password to confirm.</p> <input id="confirm-pw" type="password" placeholder="••••••••" autocomplete="new-password" > </div> <div class="form-actions"><button type="submit" disabled class="btn-primary" style="width: 100%;"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width: 16px; height: 16px;" class="lucide-icon lucide lucide-shield"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"></path></svg> Change Password</button></div></form> <form class="profile-form animate-fade-in-up email-change-section" style="animation-delay: 150ms; margin-top: 40px; border-top: 1px solid rgba(255, 255, 255, 0.05); padding-top: 30px;"><h3 class="section-subheading" style="font-size: 14px; font-weight: 700; color: #fff; margin-bottom: 8px; display: flex; align-items: center; gap: 8px;"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width: 16px; height: 16px; color: var(--primary);" class="lucide-icon lucide lucide-mail"><path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7"></path><rect x="2" y="4" width="20" height="16" rx="2"></rect></svg> Change Email Address</h3> <p class="form-hint" style="margin-bottom: 16px;">Update the email address associated with your account. You will need to verify the new
						email address.</p> <div class="form-field"><label for="change-email-new" >New Email Address</label> <input id="change-email-new" type="email" placeholder="new-email@example.com" autocomplete="email" ></div> <div class="form-field"><label for="change-email-pw" >Verify Password</label> <p class="form-hint">Enter your current password to authorize this email change.</p> <div class="pw-input-wrap"><input id="change-email-pw" type="password" placeholder="••••••••" autocomplete="current-password" > <button class="pw-toggle" type="button"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width: 16px; height: 16px;" class="lucide-icon lucide lucide-eye"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"></path><circle cx="12" cy="12" r="3"></circle></svg></button></div></div> <div class="form-actions"><button type="submit" disabled class="btn-primary" style="width: 100%;"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width: 16px; height: 16px;" class="lucide-icon lucide lucide-mail"><path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7"></path><rect x="2" y="4" width="20" height="16" rx="2"></rect></svg> Update Email</button></div></form></div></section> <div style="height: 80px;" ></div></div></div>      </div>

<style>
.settings-shell { display: flex; width: 100%; height: calc(100dvh / var(--vz) - 4rem); overflow: hidden; }
.settings-loader { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: calc(60vh / var(--vz)); gap: 16px; color: var(--muted-foreground); font-size: 14px; }
.loader-icon { color: var(--primary); animation: 1s linear 0s infinite normal none running -spin; width: 32px !important; height: 32px !important; }
.lock-icon-wrap { width: 64px; height: 64px; border-radius: 50%; background: rgba(255, 255, 255, 0.04); display: flex; align-items: center; justify-content: center; }
.login-overlay-wrap { position: absolute; inset: 0px; z-index: 20; display: flex; align-items: center; justify-content: center; background: rgba(10, 10, 10, 0.2); backdrop-filter: blur(8px); border-radius: 16px; }
.login-overlay { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; color: var(--foreground); text-align: center; }
.login-overlay .lock-icon-container { width: 48px; height: 48px; border-radius: 50%; background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.08); display: flex; align-items: center; justify-content: center; margin-bottom: 8px; }
.login-overlay h3 { font-size: 24px; font-weight: 700; letter-spacing: -0.02em; }
.login-overlay p { font-size: 14px; color: var(--muted-foreground); margin-bottom: 8px; }
.blur-content { opacity: 0.4; pointer-events: none; user-select: none; }
.blur-content button { background: rgba(0, 0, 0, 0.5) !important; border-color: rgba(255, 255, 255, 0.05) !important; color: rgba(255, 255, 255, 0.3) !important; }
.settings-sidebar { display: none; width: 240px; min-width: 240px; height: calc(100dvh / var(--vz) - 4rem); position: sticky; top: 0px; flex-direction: column; justify-content: space-between; border-right: 1px solid rgba(255, 255, 255, 0.06); padding: 24px 20px; overflow-y: auto; }
@media (min-width: 1024px) {
  .settings-sidebar { display: flex; }
  .settings-shell.rail-nav .settings-sidebar { display: none; }
}
.sidebar-label { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted-foreground); margin-bottom: 12px; padding-left: 12px; }
.sidebar-nav { display: flex; flex-direction: column; gap: 2px; }
.sidebar-nav-item { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-radius: 8px; font-size: 14px; font-weight: 500; color: var(--muted-foreground); transition: background 0.15s, color 0.15s; cursor: pointer; background: none; border-width: medium; border-style: none; border-color: currentcolor; border-image: none; width: 100%; text-align: left; }
.sidebar-nav-item:hover { background: rgba(255, 255, 255, 0.04); color: var(--foreground); }
.sidebar-nav-item.active { background: color-mix(in oklch,var(--primary) 12%,transparent); color: var(--primary); }
.sidebar-stats { padding-top: 24px; border-top: 1px solid rgba(255, 255, 255, 0.06); margin-top: 24px; }
.stat-item { margin-bottom: 8px; }
.stat-label { display: flex; align-items: center; gap: 4px; font-size: 11px; font-weight: 600; color: var(--muted-foreground); }
.stat-value { display: block; font-family: monospace; font-size: 12px; font-weight: 500; color: rgba(255, 255, 255, 0.65); word-break: break-all; }
.stat-value-small { font-size: 10px; }
.status-dot { display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: rgb(245, 158, 11); }
.status-dot.verified { background: rgb(34, 197, 94); }
.settings-shell.guest [data-section="account"],
.settings-shell.guest [data-section="sync"],
.settings-shell.guest [data-section="security"],
.settings-shell.guest .sidebar-stats { display: none; }
.settings-shell.guest .sidebar-nav .sidebar-nav-item:nth-child(1),
.settings-shell.guest .sidebar-nav .sidebar-nav-item:nth-child(3),
.settings-shell.guest .sidebar-nav .sidebar-nav-item:nth-child(4) { display: none; }
.settings-shell.guest .mobile-tabs { grid-template-columns: repeat(1, minmax(0px, 1fr)); }
.settings-shell.guest .mobile-tabs .mobile-tab:not(:nth-child(2)) { display: none; }
.mobile-tabs { display: none; position: sticky; top: 4rem; z-index: 30; grid-template-columns: repeat(4, minmax(0px, 1fr)); height: 44px; }
.mobile-tabs::before { content: ""; position: absolute; inset: 0px; z-index: -1; background: rgba(0, 0, 0, 0.8); backdrop-filter: blur(40px); border-bottom: 1px solid rgba(255, 255, 255, 0.05); opacity: var(--tab-glass, 1); }
@media (max-width: 1023px) {
  .mobile-tabs { display: grid; }
  body.has-settings-tabs header.fixed.top-0 { border-bottom-color: transparent !important; }
}
.mobile-tab { position: relative; z-index: 1; display: block; min-width: 0px; padding: 0px 6px; line-height: 44px; font-size: 13px; font-weight: 600; letter-spacing: 0.01em; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: var(--muted-foreground); background: none; border-width: medium; border-style: none; border-color: currentcolor; border-image: none; cursor: pointer; -webkit-tap-highlight-color: transparent; transition: color 0.15s; }
.mobile-tab.active { color: var(--foreground); }
.mobile-tab-ink { position: absolute; left: 0px; bottom: -1px; width: 25%; height: 2px; background: var(--primary); transform: translate(calc(var(--tab-index, 0) * 100%)); transition: transform 0.28s cubic-bezier(0.22, 0.9, 0.25, 1); pointer-events: none; }
@media (prefers-reduced-motion: reduce) {
  .mobile-tab-ink { transition: none; }
}
.settings-main { position: relative; flex: 1 1 0%; overflow-y: auto; scroll-snap-type: y mandatory; scrollbar-width: none; }
.settings-main::-webkit-scrollbar { display: none; }
.settings-section { min-height: calc(80vh / var(--vz)); scroll-snap-align: start; display: flex; justify-content: center; padding: 32px 16px 48px; }
@media (min-width: 640px) {
  .settings-section { padding: 48px 32px 64px; }
}
@media (max-width: 1023px) {
  .settings-shell { display: block; height: auto; overflow: visible; }
  .settings-main { overflow: visible; scroll-snap-type: none; }
  .settings-section { min-height: 0px; scroll-snap-align: none; scroll-margin-top: calc(52px + 4rem); }
}
.section-inner { width: 100%; max-width: 960px; }
.section-heading { font-size: clamp(2rem, 6vw, 3.5rem); font-weight: 700; color: var(--foreground); margin-bottom: 32px; }
.user-card { position: relative; display: flex; flex-direction: column; gap: 16px; padding: 24px; border-radius: 12px; background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.06); }
.user-card.menu-raised { z-index: 30; }
@media (min-width: 640px) {
  .user-card { flex-direction: row; align-items: center; justify-content: space-between; padding: 28px 32px; }
}
.user-card-info { display: flex; align-items: center; gap: 16px; }
.user-avatar { width: 64px; height: 64px; border-radius: 50%; object-fit: cover; border: 2px solid color-mix(in oklch,var(--primary) 30%,transparent); flex-shrink: 0; }
.avatar-upload-btn { position: absolute; bottom: -2px; right: -2px; width: 22px; height: 22px; border-radius: 50%; background: var(--primary); display: flex; align-items: center; justify-content: center; border: 2px solid var(--card); cursor: pointer; z-index: 20; transition: background-color 0.2s; padding: 0px; }
.avatar-upload-btn:hover:not(:disabled) { background: color-mix(in oklch,var(--primary) 85%,white); }
.avatar-upload-btn:disabled { opacity: 0.7; cursor: not-allowed; transform: none; }
.avatar-frame-wrapper { flex-shrink: 0; }
.avatar-edit-menu { position: absolute; top: calc(100% + 10px); left: 0px; min-width: 172px; background: rgb(10, 10, 10); border: 1px solid rgba(255, 255, 255, 0.09); border-radius: 10px; padding: 4px; display: flex; flex-direction: column; gap: 2px; z-index: 50; box-shadow: rgba(0, 0, 0, 0.75) 0px 14px 36px; }
.avatar-edit-item { display: flex; align-items: center; gap: 9px; padding: 9px 11px; border-radius: 7px; background: transparent; border-width: medium; border-style: none; border-color: currentcolor; border-image: none; color: rgba(255, 255, 255, 0.88); font-size: 13px; font-weight: 600; cursor: pointer; text-align: left; white-space: nowrap; transition: none; }
.avatar-edit-item:hover { background: rgba(255, 255, 255, 0.07); }
.avatar-edit-item svg { color: var(--primary); flex-shrink: 0; }
.user-card { isolation: isolate; }
.user-card > .user-card-info, .user-card > .user-card-actions { position: relative; }
.user-card-bg { position: absolute; inset: 0px; z-index: 0; border-radius: inherit; overflow: hidden; pointer-events: none; }
.user-card-bg img { display: block; width: 100%; height: 100%; object-fit: cover; }
.user-card-bg::after { content: ""; position: absolute; inset: 0px; background: linear-gradient(rgba(10, 10, 10, 0.3), rgba(10, 10, 10, 0.42) 28%, rgba(10, 10, 10, 0.86) 50%, rgb(10, 10, 10) 64%, rgb(10, 10, 10) 100%), linear-gradient(90deg, rgba(10, 10, 10, 0.6) 0%, rgba(10, 10, 10, 0.2) 45%, transparent 100%); }
@media (min-width: 640px) {
  .user-avatar { width: 72px; height: 72px; }
  .avatar-upload-btn { width: 24px; height: 24px; bottom: -3px; right: -3px; }
}
.user-meta { min-width: 0px; }
.user-sync-label { font-size: 13px; color: var(--muted-foreground); }
.user-name { font-size: 20px; font-weight: 600; color: var(--foreground); display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
@media (min-width: 640px) {
  .user-name { font-size: 24px; }
}
.verified-icon { width: 18px; height: 18px; color: var(--primary); flex-shrink: 0; }
.role-badge { display: inline-flex; align-items: center; border-radius: 999px; padding: 1px 8px; font-size: 10px; font-weight: 600; }
.role-admin { background: rgba(245, 158, 11, 0.15); color: rgb(251, 191, 36); border: 1px solid rgba(245, 158, 11, 0.25); }
.role-mod { background: rgba(34, 197, 94, 0.15); color: rgb(74, 222, 128); border: 1px solid rgba(34, 197, 94, 0.25); }
.user-join-date { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--muted-foreground); margin-top: 4px; }
.join-ago { color: rgba(255, 255, 255, 0.25); }
.user-card-actions { display: flex; gap: 8px; flex-shrink: 0; }
.user-card-actions button { flex: 1 1 0%; justify-content: center; white-space: nowrap; }
@media (min-width: 640px) {
  .user-card-actions button { flex: 0 0 auto; width: auto; }
}
.info-card { border-radius: 12px; background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.06); padding: 16px 20px; }
.info-card-label { font-size: 13px; font-weight: 500; color: var(--muted-foreground); margin-bottom: 6px; }
.info-card-text { font-size: 14px; line-height: 1.6; color: rgba(255, 255, 255, 0.7); }
.info-card-row { display: flex; align-items: center; gap: 8px; }
.info-link { font-size: 14px; color: var(--primary); text-decoration: none; }
.info-link:hover { text-decoration: underline; }
.pref-grid { display: grid; grid-template-columns: 1fr; gap: 0px 48px; }
@media (min-width: 640px) {
  .pref-grid { grid-template-columns: 1fr 1fr; }
}
.pref-item { padding: 16px 0px; }
.pref-full { grid-column: 1 / -1; }
.pref-guest { position: relative; z-index: 11; }
.pref-group-title { grid-column: 1 / -1; margin-top: 24px; padding-top: 32px; border-top: 1px solid rgba(255, 255, 255, 0.06); font-size: 18px; font-weight: 600; color: var(--foreground); }
.pref-group-title:first-of-type { margin-top: 0px; padding-top: 0px; border-top: 0px; }
.pref-desc h3 { font-size: 14px; font-weight: 600; color: var(--foreground); margin-bottom: 4px; }
.pref-desc p { font-size: 13px; font-weight: 500; color: rgba(255, 255, 255, 0.5); line-height: 1.5; }
.pref-control { display: flex; align-items: center; gap: 10px; margin-top: 12px; padding: 10px 14px; border-radius: 8px; background: rgba(255, 255, 255, 0.03); transition: background 0.15s; }
.pref-control:hover { background: rgba(255, 255, 255, 0.05); }
.pref-label { font-size: 13px; font-weight: 600; color: var(--foreground); }
.toggle-switch { position: relative; display: inline-flex; align-items: center; width: 32px; height: 18px; border-radius: 999px; border: 1px solid transparent; background: var(--input); cursor: pointer; transition: background 0.2s; flex-shrink: 0; padding: 0px; }
.toggle-switch.active { background: var(--primary); }
.toggle-thumb { display: block; width: 14px; height: 14px; border-radius: 50%; background: var(--foreground); transition: transform 0.2s; }
.toggle-thumb.active { transform: translate(14px); background: var(--primary-foreground); }
.tier-control { flex-wrap: wrap; row-gap: 8px; }
.tier-seg { position: relative; display: inline-grid; grid-template-columns: repeat(3, 1fr); padding: 3px; border-radius: 7px; background: rgba(0, 0, 0, 0.45); box-shadow: rgba(0, 0, 0, 0.6) 0px 1px 2px inset, rgba(255, 255, 255, 0.06) 0px 0px 0px 1px inset; }
.tier-thumb { position: absolute; top: 3px; bottom: 3px; left: 3px; width: calc(33.3333% - 2px); border-radius: 5px; background: var(--primary); box-shadow: rgba(255, 255, 255, 0.35) 0px 1px inset, rgba(0, 0, 0, 0.5) 0px 1px 3px; opacity: 0; transform: translate(calc(var(--i) * 100%)); transition: transform 0.28s cubic-bezier(0.2, 0.8, 0.2, 1), opacity 0.15s; }
.tier-seg.is-set .tier-thumb { opacity: 1; }
.tier-btn { position: relative; z-index: 1; display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 6px 14px; border: 0px; border-radius: 5px; background: transparent; color: rgba(255, 255, 255, 0.55); font-size: 12px; font-weight: 600; white-space: nowrap; cursor: pointer; transition: color 0.18s; }
.tier-btn .tier-ic { width: 13px; height: 13px; flex: 0 0 auto; }
.tier-btn:hover:not(:disabled):not(.active) { color: rgba(255, 255, 255, 0.9); }
.tier-btn.active { color: var(--primary-foreground); }
.tier-btn:focus-visible { outline: 2px solid color-mix(in oklch,var(--primary) 70%,white); outline-offset: 1px; }
.tier-btn:disabled { cursor: default; }
.tier-seg:has(.tier-btn:disabled) { opacity: 0.7; }
.tier-note { color: rgba(255, 255, 255, 0.5); font-weight: 500; }
@media (prefers-reduced-motion: reduce) {
  .tier-thumb { transition: none; }
}
.custom-radio { appearance: none; width: 16px; height: 16px; border-radius: 50%; border: 1px solid rgba(255, 255, 255, 0.2); background: rgba(0, 0, 0, 0.2); cursor: pointer; position: relative; margin: 0px; transition: background 0.2s, border-color 0.2s; }
.custom-radio:checked { background: var(--primary); border-color: var(--primary); }
.custom-radio:checked::after { content: ""; position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 6px; height: 6px; border-radius: 50%; background: var(--primary-foreground, #000); }
.custom-checkbox { appearance: none; width: 16px; height: 16px; border-radius: 4px; border: 1px solid rgba(255, 255, 255, 0.2); background: rgba(0, 0, 0, 0.2); cursor: pointer; position: relative; margin: 0px; transition: background 0.2s, border-color 0.2s; }
.custom-checkbox:checked { background: var(--primary); border-color: var(--primary); }
.custom-checkbox:checked::after { content: ""; position: absolute; top: 45%; left: 50%; transform: translate(-50%, -50%) rotate(45deg); width: 4px; height: 8px; border-width: 0px 2px 2px 0px; }
.sync-control { display: flex; align-items: center; gap: 12px; margin-top: 12px; }
.sync-slider { appearance: none; flex: 1 1 0%; height: 8px; border-radius: 4px; background: rgba(255, 255, 255, 0.1); outline: none; cursor: pointer; }
.sync-slider::-webkit-slider-thumb { appearance: none; width: 20px; height: 20px; border-radius: 50%; background: var(--primary); border: 2px solid var(--primary); cursor: pointer; box-shadow: 0 0 6px color-mix(in oklch,var(--primary) 40%,transparent); }
.sync-value { width: 64px; text-align: center; font-family: monospace; font-size: 15px; font-weight: 600; color: var(--foreground); background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 6px; padding: 4px 0px; }
.profile-form { display: flex; flex-direction: column; gap: 24px; }
.form-row { display: grid; grid-template-columns: 1fr; gap: 24px; }
@media (min-width: 768px) {
  .form-row { grid-template-columns: 1fr 1fr; }
}
.form-field { display: flex; flex-direction: column; gap: 6px; }
.form-field label { font-size: 13px; font-weight: 500; color: var(--muted-foreground); }
.form-hint { font-size: 13px; font-weight: 500; color: rgba(255, 255, 255, 0.45); margin: 0px; }
.form-field input:not([type="radio"]):not([type="checkbox"]), .form-field textarea { width: 100%; border-radius: 8px; border: 1px solid rgba(255, 255, 255, 0.08); background: rgba(255, 255, 255, 0.03); padding: 10px 14px; font-size: 14px; color: var(--foreground); outline: none; font-family: inherit; transition: border-color 0.2s, box-shadow 0.2s; resize: none; }
.form-field input::placeholder, .form-field textarea::placeholder { color: rgba(255, 255, 255, 0.2); }
.form-field input:focus, .form-field textarea:focus { border-color: var(--primary); box-shadow: 0 0 0 2px color-mix(in oklch,var(--primary) 15%,transparent); }
.char-count { align-self: flex-end; font-size: 11px; color: rgba(255, 255, 255, 0.3); }
.lock-overlay { position: absolute; inset: 0px; z-index: 10; background: rgba(10, 10, 10, 0.4); backdrop-filter: blur(4px); display: flex; align-items: center; justify-content: center; border-radius: 12px; }
.lock-overlay-content { display: flex; align-items: center; gap: 10px; color: rgb(255, 255, 255); font-size: 13px; font-weight: 600; letter-spacing: -0.01em; background: rgba(255, 255, 255, 0.05); padding: 8px 16px; border-radius: 100px; border: 1px solid rgba(255, 255, 255, 0.08); box-shadow: rgba(0, 0, 0, 0.4) 0px 4px 20px; }
.lock-icon-circle { width: 24px; height: 24px; border-radius: 50%; background: var(--primary); color: var(--primary-foreground); display: flex; align-items: center; justify-content: center; }
.opacity-20 { opacity: 0.2; }
.form-actions { display: flex; justify-content: flex-end; }
.pw-input-wrap { width: 100%; position: relative; }
.pw-input-wrap input { width: 100%; border-radius: 8px; border: 1px solid rgba(255, 255, 255, 0.08); background: rgba(255, 255, 255, 0.03); padding: 10px 40px 10px 14px; font-size: 14px; color: var(--foreground); outline: none; font-family: inherit; transition: border-color 0.2s, box-shadow 0.2s; }
.pw-input-wrap input::placeholder { color: rgba(255, 255, 255, 0.2); }
.pw-input-wrap input:focus { border-color: var(--primary); box-shadow: 0 0 0 2px color-mix(in oklch,var(--primary) 15%,transparent); }
.pw-toggle { position: absolute; top: 50%; right: 12px; transform: translateY(-50%); background: none; border-width: medium; border-style: none; border-color: currentcolor; border-image: none; color: var(--muted-foreground); cursor: pointer; padding: 0px; display: flex; }
.pw-toggle:hover { color: var(--foreground); }
.pw-mismatch { font-size: 12px; color: rgb(239, 68, 68); margin: 0px; }
.btn-primary { display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 10px 24px; border-radius: 8px; font-size: 14px; font-weight: 500; background: var(--primary); color: var(--primary-foreground); border-width: medium; border-style: none; border-color: currentcolor; border-image: none; cursor: pointer; transition: opacity 0.15s; }
.btn-primary:hover { opacity: 0.9; }
.btn-primary:disabled { opacity: 0.4; cursor: not-allowed; }
.btn-outline { display: inline-flex; align-items: center; gap: 6px; padding: 8px 16px; border-radius: 8px; font-size: 14px; font-weight: 500; background: rgba(255, 255, 255, 0.04); color: rgba(255, 255, 255, 0.7); border: 1px solid rgba(255, 255, 255, 0.1); cursor: pointer; transition: background 0.15s, color 0.15s; }
.btn-outline:hover { background: rgba(255, 255, 255, 0.08); color: var(--foreground); }
.btn-danger { display: inline-flex; align-items: center; gap: 6px; padding: 8px 16px; border-radius: 8px; font-size: 14px; font-weight: 500; background: rgb(239, 68, 68); color: rgb(255, 255, 255); border-width: medium; border-style: none; border-color: currentcolor; border-image: none; cursor: pointer; transition: background 0.15s, opacity 0.15s; }
.btn-danger:hover { background: rgb(220, 38, 38); }
.btn-danger:disabled { opacity: 0.5; cursor: not-allowed; }
@keyframes -spin { 
  100% { transform: rotate(360deg); }
}
@keyframes -fadeInUp { 
  0% { opacity: 0; transform: translateY(40px); }
  100% { opacity: 1; transform: translateY(0px); }
}
@keyframes -fadeIn { 
  0% { opacity: 0; }
  100% { opacity: 1; }
}
.is-hidden { opacity: 0 !important; pointer-events: none; }
.settings-shell.is-ready .animate-fade-in-up { animation: 1s cubic-bezier(0.19, 1, 0.22, 1) 0s 1 normal both running -fadeInUp; }
.settings-shell.is-ready .animate-fade-in { animation: 1s cubic-bezier(0.19, 1, 0.22, 1) 0s 1 normal both running -fadeIn; }
.sync-grid { display: flex; flex-direction: column; gap: 24px; width: 100%; }
.sync-heading-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; margin-bottom: 32px; position: relative; z-index: 40; }
.sync-service-trigger { display: flex; align-items: center; gap: 10px; padding: 10px 14px; background-color: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 10px; color: var(--foreground); font-size: 14px; font-weight: 600; cursor: pointer; transition: border-color 0.2s, background-color 0.2s; }
.sync-service-trigger:hover, .sync-service-trigger.is-open { border-color: color-mix(in oklch,var(--primary) 40%,transparent); background-color: rgba(255, 255, 255, 0.06); }
.sync-service-logo { width: 18px; height: 18px; border-radius: 4px; object-fit: cover; flex-shrink: 0; }
.sync-connected-dot { width: 7px; height: 7px; border-radius: 50%; background: rgb(34, 197, 94); box-shadow: rgba(34, 197, 94, 0.8) 0px 0px 6px; flex-shrink: 0; }
.anilist-integrator { position: relative; background: rgba(15, 15, 20, 0.6); backdrop-filter: blur(20px); border: 1px solid rgba(255, 255, 255, 0.05); border-radius: 16px; transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.3s, border-color 0.3s; overflow: hidden; }
.integrator-mesh { position: absolute; top: 0px; left: 0px; right: 0px; height: 120px; background: radial-gradient(circle at 10% 0%,rgba(2,169,255,.15) 0%,transparent 70%),radial-gradient(circle at 90% -20%,color-mix(in oklch,var(--primary) 5%,transparent) 0%,transparent 60%); opacity: 0.8; pointer-events: none; transition: background 0.5s; }
.anilist-integrator.is-connected .integrator-mesh { background: radial-gradient(circle at 10% 0%,color-mix(in oklch,var(--primary) 15%,transparent) 0%,transparent 70%),radial-gradient(circle at 90% -20%,rgba(2,169,255,.05) 0%,transparent 60%); }
.integrator-banner { position: absolute; top: 0px; left: 0px; right: 0px; height: 120px; overflow: hidden; pointer-events: none; mask-image: linear-gradient(black 60%, transparent 100%); }
.integrator-banner img { width: 100%; height: 100%; object-fit: cover; filter: blur(12px) brightness(0.6); transform: scale(1.15); }
.integrator-banner::after { content: ""; position: absolute; inset: 0px; background: linear-gradient(rgba(15, 15, 20, 0.1), rgba(15, 15, 20, 0.7)); }
.integrator-header { display: flex; align-items: center; justify-content: space-between; padding: 24px; position: relative; z-index: 2; flex-wrap: wrap; gap: 16px; }
.integrator-hero { display: flex; align-items: center; gap: 20px; }
.integrator-avatar-wrapper, .integrator-logo-wrapper { position: relative; width: 64px; height: 64px; border-radius: 16px; display: flex; justify-content: center; align-items: center; }
.integrator-logo-wrapper { background: linear-gradient(135deg, rgb(43, 45, 66), rgb(26, 27, 38)); box-shadow: rgba(2, 169, 255, 0.2) 0px 8px 24px; border: 1px solid rgba(2, 169, 255, 0.3); }
.integrator-logo-img { width: 32px; height: 32px; }
.integrator-avatar { width: 100%; height: 100%; object-fit: cover; border-radius: 16px; z-index: 2; border: 2px solid rgba(255, 255, 255, 0.1); }
.integrator-pulse-ring { position: absolute; inset: -4px; border-radius: 20px; background: var(--primary); opacity: 0.3; z-index: 1; animation: 3s cubic-bezier(0.4, 0, 0.6, 1) 0s infinite normal none running -pulseRing; }
@keyframes -pulseRing { 
  0%, 100% { opacity: 0.3; transform: scale(1); }
  50% { opacity: 0.5; transform: scale(1.05); }
}
.integrator-badge { position: absolute; bottom: -6px; right: -6px; width: 24px; height: 24px; background: var(--primary); border-radius: 50%; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 12px color-mix(in oklch,var(--primary) 40%,transparent); border: 3px solid rgb(20, 20, 25); z-index: 3; }
.anilist-check { width: 14px; height: 14px; color: rgb(255, 255, 255); }
.integrator-title h3 { margin: 0px 0px 6px; font-size: 20px; font-weight: 700; background: linear-gradient(to right, rgb(255, 255, 255), rgba(255, 255, 255, 0.7)) text; color: transparent; }
.anilist-stats-text { margin: 0px; font-size: 13px; color: rgba(255, 255, 255, 0.5); font-weight: 500; }
.status-pill { display: inline-flex; align-items: center; gap: 8px; padding: 4px 12px; border-radius: 20px; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; }
.status-pill.connected { background: color-mix(in oklch,var(--primary) 10%,transparent); color: var(--primary); border: 1px solid color-mix(in oklch,var(--primary) 20%,transparent); }
.status-pill.disconnected { background: rgba(255, 255, 255, 0.05); color: rgba(255, 255, 255, 0.5); border: 1px solid rgba(255, 255, 255, 0.1); }
.live-dot { flex-shrink: 0; width: 6px; height: 6px; border-radius: 50%; background: var(--primary); box-shadow: 0 0 4px var(--primary); animation: 2s ease 0s infinite normal none running -blinkDot; }
@keyframes -blinkDot { 
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}
.integrator-stats { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 16px; padding: 20px 24px; background: rgba(0, 0, 0, 0.15); border-top: 1px solid rgba(255, 255, 255, 0.04); position: relative; z-index: 2; }
.istat-box { display: flex; flex-direction: column; gap: 4px; }
.istat-label { font-size: 11px; font-weight: 600; text-transform: uppercase; color: rgba(255, 255, 255, 0.4); letter-spacing: 0.5px; }
.istat-val { font-size: 14px; font-weight: 500; color: rgb(255, 255, 255); }
.istat-val.text-green { color: var(--primary); text-shadow: 0 0 10px color-mix(in oklch,var(--primary) 30%,transparent); }
.btn-ghost-danger { display: inline-flex; align-items: center; gap: 6px; padding: 8px 16px; border-radius: 8px; background: transparent; color: rgba(239, 68, 68, 0.7); border: 1px solid transparent; font-weight: 500; font-size: 13px; cursor: pointer; transition: opacity 0.2s; }
.btn-ghost-danger:disabled { opacity: 0.5; cursor: not-allowed; }
@media (max-width: 600px) {
  .integrator-header, .integrator-stats, .sync-progress-container { padding: 16px; }
  .import-progress-container { padding: 16px 20px; background: rgba(0, 0, 0, 0.3); border: 1px solid rgba(255, 255, 255, 0.06); border-radius: 12px; display: flex; flex-direction: column; gap: 12px; }
  .integrator-actions, .integrator-actions button { width: 100%; justify-content: center; }
  .istat-btn { width: 100%; }
}
.sync-progress-container { padding: 16px 24px; background: rgba(0, 0, 0, 0.25); border-top: 1px solid rgba(255, 255, 255, 0.04); display: flex; flex-direction: column; gap: 12px; position: relative; z-index: 2; }
.import-progress-container { padding: 16px 20px; background: rgba(0, 0, 0, 0.3); border: 1px solid rgba(255, 255, 255, 0.06); border-radius: 12px; display: flex; flex-direction: column; gap: 12px; }
.sync-progress-header { display: flex; align-items: center; gap: 8px; color: var(--foreground); font-size: 13px; font-weight: 500; }
.sync-phase-label { flex: 1 1 0%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sync-progress-stats { display: flex; align-items: center; justify-content: space-between; font-size: 12px; color: rgba(255, 255, 255, 0.5); font-variant-numeric: tabular-nums; }
.sync-details { color: rgba(255, 255, 255, 0.4); }
.sync-info-card { background: rgba(255, 255, 255, 0.02); border: 1px solid rgba(255, 255, 255, 0.04); border-radius: 12px; padding: 20px; }
.sync-info-card h4 { font-size: 14px; font-weight: 600; color: var(--foreground); margin: 0px 0px 12px; }
.sync-info-card p { font-size: 13px; color: var(--muted-foreground); line-height: 1.6; margin: 0px 0px 16px; }
.sync-features { display: flex; flex-direction: column; gap: 8px; }
.sync-feature { display: flex; align-items: center; gap: 8px; font-size: 13px; color: rgba(255, 255, 255, 0.6); }
.export-menu { position: absolute; top: calc(100% + 8px); left: 0px; width: 100%; background: rgba(20, 20, 20, 0.95); backdrop-filter: blur(12px); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 12px; padding: 8px; display: flex; flex-direction: column; gap: 4px; z-index: 50; box-shadow: rgba(0, 0, 0, 0.5) 0px 10px 40px; }
.export-menu-item { display: flex; flex-direction: column; align-items: flex-start; padding: 10px 12px; border-radius: 8px; background: transparent; border-width: medium; border-style: none; border-color: currentcolor; border-image: none; color: rgba(255, 255, 255, 0.9); cursor: pointer; transition: background 0.2s; text-align: left; }
.export-menu-item:hover { background: rgba(255, 255, 255, 0.08); }
.data-col-desc { font-size: 13px; color: rgba(255, 255, 255, 0.6); margin: 0px; line-height: 1.5; }
.format-cards-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
.format-card { background: rgba(255, 255, 255, 0.02); border: 1px solid rgba(255, 255, 255, 0.05); border-radius: 12px; padding: 16px; display: flex; flex-direction: column; justify-content: space-between; gap: 16px; transition: border-color 0.2s; }
.format-card:hover { border-color: rgba(255, 255, 255, 0.1); }
.fc-header { display: flex; align-items: flex-start; gap: 12px; }
.fc-icon { background: rgba(255, 255, 255, 0.05); border-radius: 8px; padding: 10px; color: rgba(255, 255, 255, 0.6); display: flex; align-items: center; justify-content: center; }
.fc-info { display: flex; flex-direction: column; gap: 4px; }
.fc-title { font-size: 14px; font-weight: 600; color: rgba(255, 255, 255, 0.9); }
.fc-desc { font-size: 12px; color: rgba(255, 255, 255, 0.5); line-height: 1.4; }
@media (max-width: 900px) {
  .format-cards-grid { grid-template-columns: 1fr 1fr; }
}
@media (max-width: 600px) {
  .format-cards-grid { grid-template-columns: 1fr; }
}
.custom-modal-overlay { position: fixed; top: 0px; left: 0px; width: calc(100vw / var(--vz)); height: calc(100vh / var(--vz)); background: rgba(0, 0, 0, 0.75); backdrop-filter: blur(4px); display: flex; align-items: center; justify-content: center; z-index: 100; }
.custom-modal-content { background: rgb(10, 10, 10); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 12px; padding: 24px; width: 100%; max-width: 400px; box-shadow: rgba(0, 0, 0, 0.5) 0px 20px 25px -5px, rgba(0, 0, 0, 0.5) 0px 10px 10px -5px; }
.modal-header { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
.modal-header h3 { font-size: 18px; font-weight: 600; margin: 0px; color: rgb(255, 255, 255); }
.modal-desc { font-size: 14px; color: rgba(255, 255, 255, 0.6); margin-bottom: 20px; line-height: 1.5; }
@keyframes fadeInUp { 
  0% { opacity: 0; transform: translateY(40px); }
  100% { opacity: 1; transform: translateY(0px); }
}
</style>
