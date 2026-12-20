<script lang="ts">
	import { page } from '$app/state';
	import { ui, inbox, toasts } from '$lib/stores/app.svelte';
	import { session } from '$lib/stores/session.svelte';

	// v1's order, limited to routes this build actually serves: a nav entry that
	// 404s would be worse than a shorter list.
	const primary = [
		{ href: '/home', label: 'Home', icon: 'house' },
		{ href: '/search', label: 'Search', icon: 'search' },
		{ href: '/schedule', label: 'Schedule', icon: 'calendar' },
		{ href: '/community', label: 'Community', icon: 'users' },
		{ href: '/watch2gether', label: 'Watch2Gether', icon: 'radio' },
		{ href: '/leaderboard', label: 'Leaderboard', icon: 'trophy' },
		{ href: '/shop', label: 'Shop', icon: 'shopping-bag' },
		{ href: '/friends', label: 'Friends', icon: 'user-plus' },
		{ href: '/messages', label: 'Messages', icon: 'message-circle' },
		{ href: '/notifications', label: 'Notifications', icon: 'bell' }
	];
	const more = [
		{ href: '/random', label: 'Random', icon: 'dices' },
		{ href: '/news', label: 'News', icon: 'newspaper' },
		{ href: '/parties', label: 'Parties', icon: 'party-popper' },
		{ href: '/requests', label: 'Requests', icon: 'inbox' },
		{ href: '/guides', label: 'Guides', icon: 'book-open' },
		{ href: '/support', label: 'Support', icon: 'life-buoy' }
	];

	const settingsNav = [
		{ id: 'account', href: '/profile', label: 'Account', icon: 'user' },
		{ id: 'preferences', href: '/profile/preferences', label: 'Preferences', icon: 'sliders' },
		{ id: 'sync', href: '/profile/sync', label: 'Sync', icon: 'refresh' },
		{ id: 'security', href: '/profile/security', label: 'Security', icon: 'lock' }
	];

	const icons: Record<string, string> = {
		'shopping-bag':
			'<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
		'user-plus':
			'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" x2="19" y1="8" y2="14"/><line x1="22" x2="16" y1="11" y2="11"/>',
		'message-circle': '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
		bell:
			'<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>',
		'party-popper':
			'<path d="M5.8 11.3 2 22l10.7-3.79"/><path d="M4 3h.01"/><path d="M22 8h.01"/><path d="M15 2h.01"/><path d="M22 20h.01"/><path d="m22 2-2.24.75a2.9 2.9 0 0 0-1.96 3.12c.1.86-.57 1.63-1.45 1.63h-.38c-.86 0-1.6.6-1.76 1.44L14 10"/><path d="m22 13-.82-.33c-.86-.34-1.82.2-1.98 1.11c-.11.7-.72 1.22-1.43 1.22H17"/><path d="m11 2 .33.82c.34.86-.2 1.82-1.11 1.98C9.52 4.9 9 5.52 9 6.23V7"/><path d="M11 13c1.93 1.93 2.83 4.17 2 5-.83.83-3.07-.07-5-2-1.93-1.93-2.83-4.17-2-5 .83-.83 3.07.07 5 2Z"/>',
		house:
			'<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
		search: '<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>',
		dices:
			'<rect width="12" height="12" x="2" y="10" rx="2" ry="2"/><path d="m17.92 14 3.5-3.5a2.24 2.24 0 0 0 0-3l-5-4.92a2.24 2.24 0 0 0-3 0L10 6"/><path d="M6 18h.01"/><path d="M10 14h.01"/><path d="M15 6h.01"/><path d="M18 9h.01"/>',
		calendar:
			'<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
		users:
			'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
		newspaper:
			'<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8"/><path d="M15 18h-5"/><path d="M10 6h8v4h-8V6Z"/>',
		radio:
			'<path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.1 19.1 19"/>',
		trophy:
			'<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
		inbox:
			'<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
		'book-open':
			'<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
		'life-buoy':
			'<circle cx="12" cy="12" r="10"/><path d="m4.93 4.93 4.24 4.24"/><path d="m14.83 9.17 4.24-4.24"/><path d="m14.83 14.83 4.24 4.24"/><path d="m9.17 14.83-4.24 4.24"/><circle cx="12" cy="12" r="4"/>',
		settings:
			'<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
		activity:
			'<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
		user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
		sliders:
			'<path d="M4 21v-7"/><path d="M4 10V3"/><path d="M12 21v-9"/><path d="M12 8V3"/><path d="M20 21v-5"/><path d="M20 12V3"/><path d="M1 14h6"/><path d="M9 8h6"/><path d="M17 16h6"/>',
		refresh:
			'<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
		lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
		'chevron-down': '<path d="m6 9 6 6 6-6"/>',
		'chevron-left': '<path d="m15 18-6-6 6-6"/>',
		'chevrons-left': '<path d="m11 17-5-5 5-5"/><path d="m18 17-5-5 5-5"/>',
		'chevrons-right': '<path d="m6 17 5-5-5-5"/><path d="m13 17 5-5-5-5"/>'
	};

	const isActive = (href: string) =>
		page.url.pathname === href ||
		(href === '/home' ? page.url.pathname === '/' : page.url.pathname.startsWith(href + '/'));
	const onSettings = $derived(page.url.pathname.startsWith('/profile'));
	const sectionOf = $derived(page.url.pathname.split('/')[2] || 'account');
	const moreActive = $derived(more.some((item) => isActive(item.href)));
	const moreOpen = $derived(ui.sidebarMore || moreActive);
	const staff = $derived(
		['ADMIN', 'MOD', 'SUPER_MOD', 'MODERATOR'].includes(
			String(session.user?.role ?? '').toUpperCase()
		)
	);
	function copy(label: string, value: string) {
		navigator.clipboard
			?.writeText(value)
			.then(() => toasts.push('Copied', `${label} copied`, 'success'))
			.catch(() => {});
	}

	let mounted = $state(false);
	let bgOpacity = $state(0);

	$effect(() => {
		const onScroll = () => (bgOpacity = Math.min(1, window.scrollY / 150));
		onScroll();
		window.addEventListener('scroll', onScroll, { passive: true });
		return () => window.removeEventListener('scroll', onScroll);
	});
	let sbTop = $state(81);
	let sbVisible = $state(!ui.sidebarHidden);
	let sbEntering = $state(false);
	let sbLeaving = $state(false);
	let tabVisible = $state(ui.sidebarHidden);
	let tabLeaving = $state(false);
	let timers: ReturnType<typeof setTimeout>[] = [];
	const after = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms));
	function hideSidebar() {
		ui.sidebarHidden = true;
		ui.persist();
		sbLeaving = true;
		tabVisible = false;
		after(340, () => {
			sbVisible = false;
			sbLeaving = false;
			tabVisible = true;
		});
	}
	function showSidebar() {
		ui.sidebarHidden = false;
		ui.persist();
		tabLeaving = true;
		sbVisible = true;
		sbEntering = true;
		after(200, () => {
			tabVisible = false;
			tabLeaving = false;
		});
		after(360, () => (sbEntering = false));
	}
	$effect(() => () => timers.forEach(clearTimeout));
	let markerY = $state(0);
	let markerOn = $state(false);
	$effect(() => {
		mounted = true;
		const header = document.querySelector('header');
		if (header) sbTop = header.offsetHeight || 81;
	});
	let markerTracking = $state(false);
	let measureMarker: (() => void) | null = null;

	/**
	 * The rail is vertically centred, so opening "More" re-centres the whole list
	 * and every item slides. Follow the layout for the length of that transition
	 * instead of measuring once.
	 */
	function followMarker() {
		if (!measureMarker) return;
		markerTracking = true;
		const start = performance.now();
		const step = () => {
			measureMarker?.();
			if (performance.now() - start < 620) requestAnimationFrame(step);
			else markerTracking = false;
		};
		requestAnimationFrame(step);
	}

	function trackMarker(node: HTMLElement, _path: string) {
		const measure = () => {
			const active = node.querySelector<HTMLElement>('.sb-item.is-active');
			markerY = active ? active.offsetTop : 0;
			markerOn = Boolean(active);
		};
		measureMarker = measure;
		measure();
		requestAnimationFrame(measure);
		const observer = new ResizeObserver(measure);
		observer.observe(node);
		node.querySelectorAll('.sb-nav').forEach((list) => observer.observe(list));
		return {
			update: (next: string) => {
				void next;
				measure();
			},
			destroy: () => {
				observer.disconnect();
				measureMarker = null;
			}
		};
	}

	$effect(() => {
		void moreOpen;
		void onSettings;
		if (mounted) followMarker();
	});
</script>

{#if sbVisible}
		<aside
			class="sb c-1ivvt36"
			class:is-ready={mounted}
			class:is-entering={sbEntering}
			class:is-leaving={sbLeaving}
			class:is-wide={onSettings}
			class:is-expanded={!onSettings && ui.sidebarExpanded}
			aria-label="Main navigation"
			style="--sb-top: {sbTop}px"
			use:trackMarker={page.url.pathname}
	>
		<div class="sb-bg c-1ivvt36" style="opacity: {bgOpacity}"></div>
		<span
			class="sb-marker c-1ivvt36"
			class:is-on={mounted && markerOn}
			class:is-tracking={markerTracking}
			style="transform: translateY({markerY}px)"
		></span>

		{#if page.url.pathname.startsWith('/profile')}
			<nav
				class="sb-list sb-nav sb-top c-1ivvt36"
				aria-label="Settings sections"
				style="grid-row: 1; grid-column: 1"
			>
				<span class="sb-group-label c-1ivvt36">Settings</span>
				{#each settingsNav as item}
					<a
						class="sb-item c-1ivvt36"
						class:is-active={sectionOf === item.id}
						href={item.href}
						aria-current={sectionOf === item.id ? 'page' : undefined}
						aria-label={item.label}
						data-tip={item.label}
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
							class="lucide-icon lucide size-[18px]">{@html icons[item.icon]}</svg
						>
						<span class="sb-label c-1ivvt36">{item.label}</span>
					</a>
				{/each}
			</nav>
		{/if}

		<nav
			class="sb-list sb-nav c-1ivvt36"
			aria-label="Main navigation"
			style="grid-row: 2; grid-column: 1"
		>
			{#each primary as item}
				<a
					class="sb-item c-1ivvt36"
					class:is-active={isActive(item.href)}
					href={item.href}
					aria-label={item.label}
					aria-current={isActive(item.href) ? 'page' : undefined}
					data-tip={item.label}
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
						class="lucide-icon lucide size-[19px]">{@html icons[item.icon]}</svg
					>
					{#if item.href === '/community' && inbox.unread > 0}
						<span class="sb-badge c-1ivvt36">{inbox.unread > 99 ? '99+' : inbox.unread}</span>
					{/if}
					<span class="sb-label c-1ivvt36">{item.label}</span>
				</a>
			{/each}

			<button
				type="button"
				class="sb-item sb-more-toggle c-1ivvt36"
				class:is-open={moreOpen}
				aria-label={moreOpen ? 'Show less' : 'Show more'}
				aria-controls="sb-more"
				data-tip={moreOpen ? 'Show less' : 'More'}
				aria-expanded={moreOpen}
				disabled={moreActive}
				onclick={() => {
					ui.sidebarMore = !ui.sidebarMore;
					ui.persist();
				}}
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
					class="lucide-icon lucide size-[18px]"
					class:rotate-180={ui.sidebarMore}>{@html icons['chevron-down']}</svg
				>
				<span class="sb-label c-1ivvt36">{moreOpen ? 'Less' : 'More'}</span>
			</button>

			<div class="sb-more c-1ivvt36" id="sb-more" class:is-open={moreOpen} inert={!moreOpen}>
				<div class="sb-more-inner c-1ivvt36">
					{#each more as item, i}
						<a
							class="sb-item c-1ivvt36"
							class:is-active={isActive(item.href)}
							style="--i:{i}"
							href={item.href}
							aria-label={item.label}
							aria-current={isActive(item.href) ? 'page' : undefined}
							data-tip={item.label}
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
								class="lucide-icon lucide size-[18px]">{@html icons[item.icon]}</svg
							>
							<span class="sb-label c-1ivvt36">{item.label}</span>
						</a>
					{/each}
				</div>
			</div>

			<span class="sb-rule c-1ivvt36"></span>
			<button
				type="button"
				class="sb-item c-1ivvt36"
				aria-label={ui.sidebarExpanded ? 'Shrink the sidebar to symbols' : 'Expand the sidebar'}
				data-tip={ui.sidebarExpanded ? 'Shrink' : 'Expand'}
				onclick={() => {
					ui.sidebarExpanded = !ui.sidebarExpanded;
					ui.persist();
				}}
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
					class="lucide-icon lucide size-5"
					>{@html icons[ui.sidebarExpanded ? 'chevrons-left' : 'chevrons-right']}</svg
				>
				<span class="sb-label c-1ivvt36"
					>{ui.sidebarExpanded ? 'Shrink the sidebar to symbols' : 'Expand the sidebar'}</span
				>
			</button>
			<button
				type="button"
				class="sb-item c-1ivvt36"
				aria-label="Hide sidebar"
				data-tip="Hide sidebar"
				onclick={hideSidebar}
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
					class="lucide-icon lucide size-5">{@html icons['chevron-left']}</svg
				>
				<span class="sb-label c-1ivvt36">Hide sidebar</span>
			</button>
		</nav>

		{#if onSettings}
			<div
				class="sb-list sb-foot sb-acct c-1ivvt36"
				aria-label="Account info"
				style="grid-row: 3; grid-column: 1"
			>
				<span class="sb-rule c-1ivvt36" aria-hidden="true"></span>
				<h3 class="sb-group-label c-1ivvt36">Account info</h3>
				<button
					type="button"
					class="sb-acct-row c-1ivvt36"
					onclick={() => copy('User ID', String(session.user?.id ?? ''))}
				>
					<span class="sb-acct-label c-1ivvt36">User ID</span>
					<span class="sb-acct-value is-small c-1ivvt36">{session.user?.id ?? '---'}</span>
				</button>
				<button
					type="button"
					class="sb-acct-row c-1ivvt36"
					onclick={() => copy('Email', String(session.user?.email ?? ''))}
				>
					<span class="sb-acct-label c-1ivvt36">Email</span>
					<span class="sb-acct-value c-1ivvt36">{session.user?.email ?? 'guest@local'}</span>
				</button>
				<div class="sb-acct-row is-static c-1ivvt36">
					<span class="sb-acct-label c-1ivvt36">Status <span aria-hidden="true"></span></span>
					<span class="sb-acct-value c-1ivvt36"
						>{session.user?.verified ? 'Verified' : 'Unverified'}</span
					>
				</div>
			</div>
		{:else}
			<div class="sb-list sb-foot c-1ivvt36">
				<span class="sb-rule c-1ivvt36" aria-hidden="true"></span>
				{#if staff}
					<a
						href="/admin"
						class="sb-item is-mod c-1ivvt36"
						aria-label="Mod Panel"
						data-tip="Mod Panel"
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
							class="lucide-icon lucide size-[18px]"
							><path
								d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"
							/><path d="m9 12 2 2 4-4" /></svg
						>
						<span class="sb-label c-1ivvt36">Mod Panel</span>
					</a>
				{/if}
				<a
					class="sb-item c-1ivvt36"
					href="/profile/preferences"
					aria-label="Settings"
					data-tip="Settings"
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
						class="lucide-icon lucide size-[18px]">{@html icons.settings}</svg
					>
					<span class="sb-label c-1ivvt36">Settings</span>
				</a>
				<a
					class="sb-item c-1ivvt36"
					href="/status"
					target="_blank"
					rel="noopener noreferrer"
					aria-label="Status"
					data-tip="Status"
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
						class="lucide-icon lucide size-[18px]">{@html icons.activity}</svg
					>
					<span class="sb-label c-1ivvt36">Status</span>
				</a>
			</div>
		{/if}
	</aside>
{:else if tabVisible}
	<button
		type="button"
		class="sbt c-n9499g"
		class:is-entering={!tabLeaving}
		class:is-leaving={tabLeaving}
		aria-label="Show sidebar"
		title="Show sidebar"
		onclick={showSidebar}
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
			class="lucide-icon size-5"><path d="m9 18 6-6-6-6"></path></svg
		>
	</button>
{/if}
