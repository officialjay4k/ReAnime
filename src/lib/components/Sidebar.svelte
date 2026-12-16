<script lang="ts">
	import { page } from '$app/state';
	import { ui, inbox } from '$lib/stores/app.svelte';

	const primary = [
		{ href: '/home', label: 'Home', icon: 'house' },
		{ href: '/search', label: 'Search', icon: 'search' },
		{ href: '/random', label: 'Random', icon: 'dices' },
		{ href: '/schedule', label: 'Schedule', icon: 'calendar' },
		{ href: '/community', label: 'Community', icon: 'users' },
		{ href: '/news', label: 'News', icon: 'newspaper' }
	];
	const more = [
		{ href: '/watch2gether', label: 'Watch2gether', icon: 'radio' },
		{ href: '/leaderboard', label: 'Leaderboard', icon: 'trophy' },
		{ href: '/requests', label: 'Requests', icon: 'inbox' },
		{ href: '/guides', label: 'Guides', icon: 'book-open' },
		{ href: '/support', label: 'Support', icon: 'life-buoy' }
	];

	const settingsNav = [
		{ href: '/profile/preferences#account', label: 'Account', icon: 'user' },
		{ href: '/profile/preferences', label: 'Preferences', icon: 'sliders' },
		{ href: '/profile/preferences#sync', label: 'Sync', icon: 'refresh' },
		{ href: '/profile/preferences#security', label: 'Security', icon: 'lock' }
	];

	const icons: Record<string, string> = {
		house: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
		search: '<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>',
		dices: '<rect width="12" height="12" x="2" y="10" rx="2" ry="2"/><path d="m17.92 14 3.5-3.5a2.24 2.24 0 0 0 0-3l-5-4.92a2.24 2.24 0 0 0-3 0L10 6"/><path d="M6 18h.01"/><path d="M10 14h.01"/><path d="M15 6h.01"/><path d="M18 9h.01"/>',
		calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
		users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
		newspaper: '<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8"/><path d="M15 18h-5"/><path d="M10 6h8v4h-8V6Z"/>',
		radio: '<path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.1 19.1 19"/>',
		trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
		inbox: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
		'book-open': '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
		'life-buoy': '<circle cx="12" cy="12" r="10"/><path d="m4.93 4.93 4.24 4.24"/><path d="m14.83 9.17 4.24-4.24"/><path d="m14.83 14.83 4.24 4.24"/><path d="m9.17 14.83-4.24 4.24"/><circle cx="12" cy="12" r="4"/>',
		settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
		activity: '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
		user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
		sliders: '<path d="M4 21v-7"/><path d="M4 10V3"/><path d="M12 21v-9"/><path d="M12 8V3"/><path d="M20 21v-5"/><path d="M20 12V3"/><path d="M1 14h6"/><path d="M9 8h6"/><path d="M17 16h6"/>',
		refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
		lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
		'chevron-down': '<path d="m6 9 6 6 6-6"/>',
		'chevron-left': '<path d="m15 18-6-6 6-6"/>'
	};

	const isActive = (href: string) => page.url.pathname === href;

	let mounted = $state(false);
	let sbTop = $state(81);
	let restoring = $state(false);
	let markerY = $state(0);
	$effect(() => {
		mounted = true;
		const header = document.querySelector('header');
		if (header) sbTop = header.offsetHeight || 81;
	});
	function trackMarker(node: HTMLElement, _path: string) {
		const measure = () => {
			const active = node.querySelector<HTMLElement>('.sb-item.is-active');
			markerY = active ? active.offsetTop : 0;
		};
		measure();
		requestAnimationFrame(measure);
		const observer = new ResizeObserver(measure);
		observer.observe(node);
		return {
			update: (next: string) => {
				void next;
				measure();
			},
			destroy: () => observer.disconnect()
		};
	}
</script>

{#if !ui.sidebarHidden}
	<aside
		class="sb c-1ivvt36"
		class:is-ready={mounted}
		class:is-entering={restoring}
		style="--sb-top: {sbTop}px"
		use:trackMarker={page.url.pathname}
	>
		<div class="sb-bg c-1ivvt36"></div>
		<span class="sb-marker c-1ivvt36" class:is-on={mounted} style="transform: translateY({markerY}px)"></span>

		{#if page.url.pathname.startsWith('/profile')}
			<nav class="sb-list sb-nav c-1ivvt36" aria-label="Settings navigation">
				<span class="sb-group-label c-1ivvt36">Settings</span>
				{#each settingsNav as item}
					<a class="sb-item c-1ivvt36" class:is-active={isActive(item.href)} href={item.href} aria-label={item.label} data-tip={item.label}>
						<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide size-[18px]">{@html icons[item.icon]}</svg>
						<span class="sb-label c-1ivvt36">{item.label}</span>
					</a>
				{/each}
			</nav>
		{/if}


		<nav class="sb-list sb-nav c-1ivvt36" aria-label="Main navigation">
			{#each primary as item}
				<a
					class="sb-item c-1ivvt36"
					class:is-active={isActive(item.href)}
					href={item.href}
					aria-label={item.label}
					aria-current={isActive(item.href) ? 'page' : undefined}
					data-tip={item.label}
				>
					<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide size-[19px]">{@html icons[item.icon]}</svg>
	                                {#if item.href === '/community' && inbox.unread > 0}
	                                        <span class="sb-badge c-1ivvt36">{inbox.unread > 99 ? '99+' : inbox.unread}</span>
	                                {/if}
					<span class="sb-label c-1ivvt36">{item.label}</span>
				</a>
			{/each}

			<button
				type="button"
				class="sb-item sb-more-toggle c-1ivvt36"
				class:is-open={ui.sidebarMore}
				aria-label="Show more"
				aria-controls="sb-more"
				data-tip="More"
				aria-expanded={ui.sidebarMore}
				onclick={() => {
					ui.sidebarMore = !ui.sidebarMore;
					ui.persist();
				}}
			>
				<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide size-[18px]" class:rotate-180={ui.sidebarMore}>{@html icons['chevron-down']}</svg>
				<span class="sb-label c-1ivvt36">More</span>
			</button>

			<div class="sb-more c-1ivvt36" id="sb-more" class:is-open={ui.sidebarMore} inert={!ui.sidebarMore}>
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
							<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide size-[18px]">{@html icons[item.icon]}</svg>
							<span class="sb-label c-1ivvt36">{item.label}</span>
						</a>
					{/each}
				</div>
			</div>

			<span class="sb-rule c-1ivvt36"></span>
			<button
				type="button"
				class="sb-item c-1ivvt36"
				aria-label="Hide sidebar"
				data-tip="Hide sidebar"
				onclick={() => {
					ui.sidebarHidden = true;
					ui.persist();
				}}
			>
				<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide size-5">{@html icons['chevron-left']}</svg>
				<span class="sb-label c-1ivvt36">Hide sidebar</span>
			</button>
		</nav>

		<div class="sb-list sb-foot c-1ivvt36">
			<span class="sb-rule c-1ivvt36"></span>
			<a class="sb-item c-1ivvt36" href="/profile/preferences" aria-label="Settings" data-tip="Settings">
				<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide size-[18px]">{@html icons.settings}</svg>
				<span class="sb-label c-1ivvt36">Settings</span>
			</a>
			<a class="sb-item c-1ivvt36" href="https://restatus.me/" target="_blank" rel="noopener noreferrer" aria-label="Status" data-tip="Status">
				<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide size-[18px]">{@html icons.activity}</svg>
				<span class="sb-label c-1ivvt36">Status</span>
			</a>
		</div>
	</aside>
{:else}
	<button
		type="button"
		class="sbt c-n9499g is-entering"
		aria-label="Show sidebar"
		title="Show sidebar"
		onclick={() => {
			ui.sidebarHidden = false;
			ui.persist();
		}}
	>
		<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon size-5"><path d="m9 18 6-6-6-6"></path></svg>
	</button>
{/if}

