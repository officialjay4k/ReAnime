<script lang="ts">
	import { page } from '$app/state';
	import { xmas } from '$lib/stores/xmas.svelte';
	import { ui } from '$lib/stores/app.svelte';
	import { icons } from '$lib/icons';

	const menuGroups = [
		{
			label: 'Browse',
			items: [
				{ href: '/home', label: 'Home', icon: 'house' },
				{ href: '/search', label: 'Search', icon: 'search' },
				{ href: '/random', label: 'Random', icon: 'dices' },
				{ href: '/schedule', label: 'Schedule', icon: 'calendar' },
				{ href: '/community', label: 'Community', icon: 'users' },
				{ href: '/news', label: 'News', icon: 'newspaper' }
			]
		},
		{
			label: 'More',
			items: [
				{ href: '/watch2gether', label: 'Watch2gether', icon: 'radio' },
				{ href: '/leaderboard', label: 'Leaderboard', icon: 'trophy' },
				{ href: '/requests', label: 'Requests', icon: 'inbox' },
				{ href: '/guides', label: 'Guides', icon: 'book-open' },
				{ href: '/support', label: 'Support', icon: 'life-buoy' },
				{ href: 'https://restatus.me/', label: 'Status', icon: 'activity' }
			]
		}
	];

	let { user = null, unread = 0, onsearch }: { user: any; unread?: number; onsearch?: () => void } = $props();

	let scrolled = $state(false);
	let menuOpen = $state(false);
	let userMenu = $state(false);

	$effect(() => {
		const onScroll = () => (scrolled = window.scrollY > 12);
		onScroll();
		window.addEventListener('scroll', onScroll, { passive: true });
		return () => window.removeEventListener('scroll', onScroll);
	});

	const toggleRomaji = () => {
		ui.romajiTitles = !ui.romajiTitles;
		ui.persist();
	};
	let pressTimer: ReturnType<typeof setTimeout> | null = null;
	let longPressed = false;
	const xmasDown = () => {
		longPressed = false;
		pressTimer = setTimeout(() => {
			longPressed = true;
			if (!xmas.enabled) xmas.setEnabled(true);
			popOpen = true;
		}, 480);
	};
	const xmasUp = () => {
		if (pressTimer) clearTimeout(pressTimer);
		pressTimer = null;
	};
	const toggleXmas = (e: MouseEvent) => {
		if (longPressed) {
			longPressed = false;
			return;
		}
		const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
		xmasOrigin = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
		xmas.setEnabled(!xmas.enabled);
		ui.xmasTheme = xmas.enabled;
		popOpen = false;
	};
	let xmasOrigin = $state<{ x: number; y: number } | undefined>(undefined);
	let popOpen = $state(false);

	let tipOpen = $state(false);
	$effect(() => {
		const id = setTimeout(() => {
			tipOpen = !xmas.enabled && !xmas.hintSeen;
		}, 2500);
		return () => clearTimeout(id);
	});
	const dismissTip = () => {
		tipOpen = false;
		xmas.markHintSeen();
	};
	const tryXmas = (e: MouseEvent) => {
		dismissTip();
		if (!xmas.enabled) {
			const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
			xmasOrigin = { x: r.left, y: r.bottom };
			xmas.setEnabled(true);
			ui.xmasTheme = true;
		}
	};
</script>

<header
	class="hdr fixed top-0 right-0 left-0 z-[10000] border-b c-1xr3cp0 with-rail"
	style="--hdr-line: rgba(255, 255, 255, {scrolled ? 0.08 : 0}); --hdr-rail: 4rem;"
>
	<div class="absolute inset-0 z-[-1] bg-black/80 backdrop-blur-2xl c-1xr3cp0" style="opacity: {scrolled ? 1 : 0};"></div>
	<div
		class="pointer-events-none absolute inset-y-0 left-0 z-[-2] w-64 bg-gradient-to-r from-black/80 to-transparent md:w-[400px] c-1xr3cp0"
		style="opacity: {scrolled ? 0 : 1}; -webkit-mask-image: linear-gradient(to bottom, black 50%, transparent 100%); mask-image: linear-gradient(to bottom, black 50%, transparent 100%);"
	></div>
	<div
		class="pointer-events-none absolute inset-y-0 right-0 z-[-2] w-48 bg-gradient-to-l from-black/80 to-transparent md:w-64 c-1xr3cp0"
		style="opacity: {scrolled ? 0 : 1}; -webkit-mask-image: linear-gradient(to bottom, black 50%, transparent 100%); mask-image: linear-gradient(to bottom, black 50%, transparent 100%);"
	></div>

	<div class="relative z-10 flex w-full items-center justify-between py-3 pr-4 pl-4 sm:pl-6 c-1xr3cp0">
		<div class="flex items-center gap-2 sm:gap-3 lg:gap-3 c-1xr3cp0">
			<div class="hdr-menu-slot relative shrink-0 c-1xr3cp0" class:is-away={!ui.sidebarHidden}>
                                <button
                                        class="hud-menu-btn c-1xr3cp0"
                                        class:is-open={menuOpen}
                                        aria-label="Navigation menu"
                                        aria-expanded={menuOpen}
                                        onclick={() => (menuOpen = !menuOpen)}
                                >
                                        <span class="hud-glyph c-1xr3cp0" class:is-open={menuOpen}><span class="c-1xr3cp0"></span> <span class="c-1xr3cp0"></span> <span class="c-1xr3cp0"></span></span>
                                </button>
                                {#if menuOpen}
                                        <div class="hud-menu c-1xr3cp0">
                                                <span class="hud-menu-hatch c-1xr3cp0" aria-hidden="true"></span>
                                                <span class="hud-menu-arc c-1xr3cp0" aria-hidden="true"></span>
                                                {#each menuGroups as group}
                                                        <div class="hud-menu-head c-1xr3cp0">
                                                                <span class="hud-menu-seam c-1xr3cp0" aria-hidden="true"></span>
                                                                <span class="hud-menu-head-text c-1xr3cp0">{group.label}</span>
                                                                <span class="hud-menu-ruler c-1xr3cp0" aria-hidden="true"></span>
                                                        </div>
                                                        <nav class="hud-menu-group c-1xr3cp0" aria-label={group.label}>
                                                                {#each group.items as item}
                                                                        <a
                                                                                href={item.href}
                                                                                class="hud-menu-item c-1xr3cp0"
                                                                                class:is-active={page.url.pathname === item.href}
                                                                                target={item.href.startsWith('http') ? '_blank' : undefined}
                                                                                rel={item.href.startsWith('http') ? 'noopener noreferrer' : undefined}
                                                                                onclick={() => (menuOpen = false)}
                                                                        >
                                                                                <span class="hud-menu-icon c-1xr3cp0">
                                                                                        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide size-4">{@html icons[item.icon]}</svg>
                                                                                </span>
                                                                                <span class="hud-menu-label c-1xr3cp0">{item.label}</span>
                                                                                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="hud-menu-chev lucide-icon lucide size-3.5">{@html icons['chevron-right']}</svg>
                                                                        </a>
                                                                {/each}
                                                        </nav>
                                                {/each}
                                        </div>
                                {/if}
                        </div>

			<a href="/home" class="group -mr-2 flex shrink-0 items-center lg:-ml-3 c-1xr3cp0">
				<picture class="c-1xr3cp0">
					<source srcset={xmas.enabled ? '/logo-xmas-480.webp' : '/logo-480.webp'} type="image/webp" class="c-1xr3cp0" />
					<img
						src={xmas.enabled ? '/logo-xmas-480.png' : '/logo-480.png'}
						alt="Re:ANIME"
						width="480"
						height="174"
						decoding="async"
						class="h-10 w-auto transition-transform duration-300 group-hover:scale-102 sm:h-12 lg:h-14 c-1xr3cp0"
					/>
				</picture>
			</a>

			<button
				class="hidden min-w-[260px] items-center gap-3 rounded-xl border border-white/20 bg-black/40 px-4 py-2.5 text-left text-gray-300 backdrop-blur-sm transition-[border-color,background-color,color] duration-300 hover:border-white/40 hover:bg-black/60 hover:text-white sm:flex xl:min-w-[320px] c-1xr3cp0"
				onclick={() => onsearch?.()}
			>
				<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-search size-5 text-gray-400 transition-colors group-hover:text-primary"><path d="m21 21-4.34-4.34"></path><circle cx="11" cy="11" r="8"></circle></svg>
				<span class="text-base font-medium c-1xr3cp0">Search anime...</span>
				<div class="ml-auto flex items-center gap-1 text-xs text-gray-500 c-1xr3cp0">
					<kbd class="rounded border border-white/20 bg-white/10 px-2 py-1 text-xs font-medium c-1xr3cp0">⌘</kbd>
					<kbd class="rounded border border-white/20 bg-white/10 px-2 py-1 text-xs font-medium c-1xr3cp0">S</kbd>
				</div>
			</button>
		</div>

		<div class="flex items-center gap-1 c-1xr3cp0">
			<button
				class="group p-2 text-gray-400 transition-colors duration-300 hover:text-primary sm:hidden c-1xr3cp0"
				aria-label="Search"
				onclick={() => onsearch?.()}
			>
				<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-search size-5 transition-transform duration-300 group-hover:scale-110"><path d="m21 21-4.34-4.34"></path><circle cx="11" cy="11" r="8"></circle></svg>
			</button>

			<button
				type="button"
				class="title-lang mr-1 c-1xr3cp0"
				aria-pressed={ui.romajiTitles}
				aria-label="EN JP: anime titles in English. Switch to Japanese (romaji)"
				title={ui.romajiTitles ? 'Titles: Japanese (romaji)' : 'Titles: English'}
				onclick={toggleRomaji}
			>
				<span class="title-lang-thumb c-1xr3cp0" aria-hidden="true"></span>
				<span class="title-lang-opt c-1xr3cp0" class:on={!ui.romajiTitles}>EN</span>
				<span class="title-lang-opt c-1xr3cp0" class:on={ui.romajiTitles}>JP</span>
			</button>

			<span class="xt-wrap c-hqtvcl">
				<button
					type="button"
					class="xt c-hqtvcl"
					aria-pressed={xmas.enabled}
					aria-label={xmas.enabled ? 'Switch the Christmas look off' : 'Switch the Christmas look on'}
					title={xmas.enabled ? 'Christmas look: on' : 'Christmas look: off'}
					onclick={toggleXmas}
									onpointerdown={xmasDown}
									onpointerup={xmasUp}
									onpointerleave={xmasUp}
									oncontextmenu={(e) => {
										e.preventDefault();
										if (!xmas.enabled) xmas.setEnabled(true);
										popOpen = true;
									}}
				>
					<span class="xt-halo c-hqtvcl" aria-hidden="true"></span>
					<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-snowflake xt-flake size-5"><path d="m10 20-1.25-2.5L6 18"></path><path d="M10 4 8.75 6.5 6 6"></path><path d="m14 20 1.25-2.5L18 18"></path><path d="m14 4 1.25 2.5L18 6"></path><path d="m17 21-3-6h-4"></path><path d="m17 3-3 6 1.5 3"></path><path d="M2 12h6.5L10 9"></path><path d="m20 10-1.5 2 1.5 2"></path><path d="M22 12h-6.5L14 15"></path><path d="m4 10 1.5 2L4 14"></path><path d="m7 21 3-6-1.5-3"></path><path d="m7 3 3 6h4"></path></svg>
				</button>

				{#if xmas.enabled && popOpen}
					<div class="xt-pop c-hqtvcl" role="dialog" aria-label="Christmas look" style="width: 232px; right: 0;">
						<span class="xt-pop-bar c-hqtvcl" aria-hidden="true"></span>
						<p class="xt-pop-title c-hqtvcl">Christmas look</p>
						<label class="xt-field c-hqtvcl">
							<span class="xt-row c-hqtvcl"><span>Snowfall</span> <span class="xt-val c-hqtvcl">{xmas.amount <= 0 ? 'Off' : xmas.amount >= 100 ? 'Full' : `${xmas.amount}%`}</span></span>
							<input
								class="xt-range c-hqtvcl"
								type="range"
								min="0"
								max="100"
								step="5"
								value={xmas.amount}
								oninput={(e) => xmas.setAmount(Number((e.currentTarget as HTMLInputElement).value))}
							/>
						</label>
						<p class="xt-hint c-hqtvcl">Below Full it snows in showers, with rests in between. Lower is lighter on a phone.</p>
						<button type="button" class="xt-off c-hqtvcl" onclick={() => { popOpen = false; xmas.setEnabled(false, false); }}>Switch the look off</button>
					</div>
				{/if}
				{#if tipOpen}
					<div class="xt-tip c-hqtvcl" role="dialog" aria-label="Christmas look" style="--xt-shift: -14px;">
						<span class="xt-tip-pointer c-hqtvcl" aria-hidden="true"></span>
						<div class="xt-tip-sheet c-hqtvcl">
							<span class="xt-tip-hatch c-hqtvcl" aria-hidden="true"></span>
							<div class="xt-tip-head c-hqtvcl">
								<span class="xt-tip-seam c-hqtvcl" aria-hidden="true"></span>
								<span class="xt-tip-eyebrow c-hqtvcl">Christmas look</span>
								<span class="xt-tip-ruler c-hqtvcl" aria-hidden="true"></span>
							</div>
							<button type="button" class="xt-tip-try c-hqtvcl" onclick={tryXmas}>
								Try it
								<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-chevron-right xt-tip-ic"><path d="m9 18 6-6-6-6"></path></svg>
							</button>
							<button type="button" class="xt-tip-shut c-hqtvcl" aria-label="Close" onclick={dismissTip}>
								<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-x xt-tip-ic"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>
							</button>
							<p class="c-hqtvcl">Freeze the page and let it snow.</p>
						</div>
					</div>
				{/if}
			</span>

			{#if user}
				<div class="relative mr-2 flex items-center c-1xr3cp0">
					<a
						href="/notifications"
						class="group relative p-2 text-gray-400 transition-colors duration-300 outline-none hover:text-primary c-1xr3cp0"
						aria-label="Notifications alt+T"
					>
						<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="lucide-icon lucide lucide-bell size-5 transition-transform duration-300 group-hover:scale-110"><path d="M10.268 21a2 2 0 0 0 3.464 0"></path><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"></path></svg>
						{#if unread > 0}
							<span class="absolute top-0 right-0 inline-flex translate-x-1/4 -translate-y-1/4 transform items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-[10px] leading-none font-bold text-white shadow-sm ring-2 ring-black c-1xr3cp0">{unread}</span>
						{/if}
					</a>
				</div>

				<div class="relative c-1xr3cp0 drts">
					<button
						class="flex items-center gap-2 px-1 py-1 transition-opacity duration-200 hover:opacity-80 c-1xr3cp0"
						aria-label="User Menu"
						aria-expanded={userMenu}
						onclick={() => (userMenu = !userMenu)}
					>
						<span class="relative block size-7 shrink-0 c-1xr3cp0">
							{#if user.pfp}
								<img src={user.pfp} alt={user.username} class="size-7 rounded-full object-cover ring-1 ring-white/15 c-1xr3cp0" />
							{:else}
								<span class="grid size-7 place-items-center rounded-full bg-primary/15 text-[11px] font-bold text-primary ring-1 ring-white/15">
									{user.username.slice(0, 2).toUpperCase()}
								</span>
							{/if}
						</span>
					</button>
					{#if userMenu}
						<div class="user-menu c-1xr3cp0">
							<div class="px-3 py-2">
								<div class="text-sm font-semibold text-white">{user.username}</div>
								<div class="text-[11px] text-gray-500">Level {user.level} · {user.selenite} Selenite</div>
							</div>
							<a class="user-menu-item" href="/profile">Profile</a>
							<a class="user-menu-item" href="/profile/preferences">Settings</a>
							<a class="user-menu-item" href="/friends">Friends</a>
							<a class="user-menu-item" href="/messages">Messages</a>
							<form method="POST" action="/logout"><button class="user-menu-item w-full text-left" type="submit">Sign out</button></form>
						</div>
					{/if}
				</div>
			{:else}
				<button class="header-cta c-1xr3cp0 drts" data-ad-free="" onclick={() => (ui.authOpen = true)}>Sign In</button>
			{/if}
		</div>
	</div>
</header>
