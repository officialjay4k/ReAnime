<script lang="ts">
	import { signOut } from '$lib/signout';

	import { page } from '$app/state';
	import { xmas } from '$lib/stores/xmas.svelte';
	import { menuGlass, searchGlass } from '$lib/glass';
	import SnowCap from '$lib/components/SnowCap.svelte';
	import { ui, inbox } from '$lib/stores/app.svelte';
	import { icons } from '$lib/icons';
	import NotificationsMenu from '$lib/components/NotificationsMenu.svelte';
	import ProfileEffect from '$lib/components/ProfileEffect.svelte';
	import { popover } from '$lib/popover.svelte';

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
				{ href: '/status', label: 'Status', icon: 'activity' }
			]
		}
	];

	let {
		user = null,
		unread = 0,
		onsearch
	}: { user: any; unread?: number; onsearch?: () => void } = $props();

	// The reference ramps the bar over the first 150px of scroll instead of flipping
	// a switch: the black layer fades in, the two side gradients fade out, and the
	// hairline reaches 5% white.
	let depth = $state(0);
	// One menu at a time, shared with the comment threads further down the page.
	const menuOpen = $derived(popover.current === 'nav');
	const userMenu = $derived(popover.current === 'user');
	const notifMenu = $derived(popover.current === 'notif');
	let userMenuWrap = $state<HTMLElement | null>(null);
	let userMenuBtn = $state<HTMLButtonElement | null>(null);
	let navWrap = $state<HTMLElement | null>(null);
	let navBtn = $state<HTMLButtonElement | null>(null);
	let notifBtn = $state<HTMLButtonElement | null>(null);

	/** The reference unmounts the panel, so every exit closes it: outside click,
	 *  Escape, and the navigation that the panel's own items trigger. */
	function closeUserMenu(refocus = false) {
		if (popover.current === 'user') popover.close();
		if (refocus) userMenuBtn?.focus();
	}

	// Closing has to watch the path alone: reading the registry here would make every
	// menu click a dependency change and shut the menu the click just opened.
	let lastPath = page.url.pathname;
	$effect(() => {
		const here = page.url.pathname;
		if (here === lastPath) return;
		lastPath = here;
		popover.close();
	});

	$effect(() => {
		const onDown = (e: PointerEvent) => {
			const t = e.target as Node;
			if (userMenu && userMenuWrap && !userMenuWrap.contains(t)) popover.close();
			if (menuOpen && navWrap && !navWrap.contains(t)) popover.close();
			// The bell sits outside the panel, so it has to be excluded here or the
			// pointerdown closes the menu and the click that follows reopens it.
			if (notifMenu && !(t as Element).closest('.nm-panel') && !notifBtn?.contains(t as Node))
				popover.close();
		};
		const onKey = (e: KeyboardEvent) => {
			if (e.key !== 'Escape' || !popover.current) return;
			// Escape shuts whichever menu is up, bell included, and returns focus to
			// the button that opened it.
			const open = popover.current;
			popover.close();
			if (open === 'user') userMenuBtn?.focus();
			if (open === 'nav') navBtn?.focus();
			if (open === 'notif') notifBtn?.focus();
		};
		document.addEventListener('pointerdown', onDown, true);
		document.addEventListener('keydown', onKey);
		return () => {
			document.removeEventListener('pointerdown', onDown, true);
			document.removeEventListener('keydown', onKey);
		};
	});

	/** The dropdown greets with "Joined 4 months ago", so the shell does the maths. */
	function joinedAgo(iso?: string) {
		if (!iso) return 'recently';
		const days = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 86400000));
		if (days < 1) return 'today';
		if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;
		const months = Math.round(days / 30);
		if (months < 12) return `${months} month${months === 1 ? '' : 's'} ago`;
		const years = Math.max(1, Math.round(months / 12));
		return `${years} year${years === 1 ? '' : 's'} ago`;
	}

	$effect(() => {
		const onScroll = () => (depth = Math.min(1, Math.max(0, window.scrollY) / 150));
		onScroll();
		window.addEventListener('scroll', onScroll, { passive: true });
		return () => window.removeEventListener('scroll', onScroll);
	});

	const toggleRomaji = () => {
		ui.romajiTitles = !ui.romajiTitles;
		ui.persist();
	};
	let xmasOrigin = $state<{ x: number; y: number } | undefined>(undefined);
	let popOpen = $state(false);
	let popLeft = $state(0);
	let popWidth = $state(272);
	let tipOpen = $state(false);
	// The hint floats over the page's bottom margin, and at the foot of a page that margin
	// is the footer's link row. It steps aside there rather than sitting on top of it.
	let footerNear = $state(false);
	$effect(() => {
		const footer = document.querySelector('footer');
		if (!footer) return;
		const io = new IntersectionObserver(
			([entry]) => (footerNear = entry?.isIntersecting ?? false),
			{
				rootMargin: '0px 0px -35% 0px'
			}
		);
		io.observe(footer);
		return () => io.disconnect();
	});
	let tipTimer: ReturnType<typeof setTimeout> | undefined;
	let xmasBtn: HTMLButtonElement | undefined;

	const neverChose = () => {
		try {
			return (
				!/(?:^|;\s*)xmasTheme=[01]/.test(document.cookie) &&
				localStorage.getItem('project_r_xmas_theme') === null &&
				localStorage.getItem('project_r_xmas_hint') === null
			);
		} catch {
			return false;
		}
	};

	$effect(() => {
		const path = page.url.pathname;
		clearTimeout(tipTimer);
		if (xmas.enabled || xmas.hintSeen) return;
		if (/^\/(?:watch|watch2gether)(?:\/|$)/.test(path)) return;
		tipTimer = setTimeout(() => {
			if (!xmas.enabled && !xmas.hintSeen && neverChose() && xmasBtn?.getClientRects().length) {
				xmas.markHintSeen();
				tipOpen = true;
				// A hint that outlives its welcome ends up sitting on top of a filter or a
				// carousel arrow, so it closes itself.
				tipTimer = setTimeout(() => (tipOpen = false), 9000);
			}
		}, 2500);
		return () => clearTimeout(tipTimer);
	});

	const placePopover = () => {
		const box = xmasBtn?.getBoundingClientRect();
		if (!box) return;
		const vw = document.documentElement.clientWidth;
		popWidth = Math.min(272, vw - 16);
		popLeft = Math.max(8, Math.min(box.right - popWidth + 8, vw - popWidth - 8)) - box.left;
	};

	$effect(() => {
		if (!popOpen && !tipOpen) return;
		const inside = (t: EventTarget | null) => xmasBtn?.closest('.xt-wrap')?.contains(t as Node);
		const onDown = (e: PointerEvent) => {
			if (!inside(e.target)) {
				popOpen = false;
				tipOpen = false;
			}
		};
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') {
				const hadPop = popOpen;
				popOpen = false;
				tipOpen = false;
				if (hadPop) xmasBtn?.focus();
			}
		};
		document.addEventListener('pointerdown', onDown, true);
		document.addEventListener('keydown', onKey);
		return () => {
			document.removeEventListener('pointerdown', onDown, true);
			document.removeEventListener('keydown', onKey);
		};
	});

	const onXmasClick = (e: MouseEvent) => {
		const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
		xmasOrigin = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
		tipOpen = false;
		if (!xmas.enabled) {
			xmas.setEnabled(true, xmasOrigin);
			ui.xmasTheme = true;
			return;
		}
		if (popOpen) {
			popOpen = false;
		} else {
			placePopover();
			popOpen = true;
		}
	};

	const tryXmas = (e: MouseEvent) => {
		const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
		xmasOrigin = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
		xmas.markHintSeen();
		tipOpen = false;
		xmas.setEnabled(true, xmasOrigin);
		ui.xmasTheme = true;
	};
</script>

<header
	class="hdr fixed top-0 right-0 left-0 z-[10000] rounded-b-[28px] border-0 shadow-[0_10px_40px_rgba(0,0,0,0.25)] c-1xr3cp0 with-rail"
	style="--hdr-line: transparent; --hdr-rail: 4rem; border: 0 !important; border-bottom: 0 !important;"
>
	<!-- A soft scrim that never turns off. The side gradients below fade out at the
                     top of the page, and hero artwork can be bright enough that the menu and
                     search icons disappear into it. -->
	<div
		class="pointer-events-none absolute inset-x-0 top-0 z-[-3] h-[5.5rem] bg-gradient-to-b from-black/60 via-black/20 to-transparent"
	></div>
	<!-- Scroll-driven opacity sits on a wrapper: writing `style` on the glass host
		     would rewrite the attribute and wipe the material's inline styles. -->
	<div class="absolute inset-0 z-[-1]" style="opacity: {depth};">
		<div class="absolute inset-0 bg-black/80 backdrop-blur-2xl c-1xr3cp0"></div>
	</div>
	<div
		class="pointer-events-none absolute inset-y-0 left-0 z-[-2] w-64 bg-gradient-to-r from-black/80 to-transparent md:w-[400px] c-1xr3cp0"
		style="opacity: {depth > 0.04
			? 1 - depth
			: 0}; -webkit-mask-image: linear-gradient(to bottom, black 50%, transparent 100%); mask-image: linear-gradient(to bottom, black 50%, transparent 100%);"
	></div>
	<div
		class="pointer-events-none absolute inset-y-0 right-0 z-[-2] w-48 bg-gradient-to-l from-black/80 to-transparent md:w-64 c-1xr3cp0"
		style="opacity: {depth > 0.04
			? 1 - depth
			: 0}; -webkit-mask-image: linear-gradient(to bottom, black 50%, transparent 100%); mask-image: linear-gradient(to bottom, black 50%, transparent 100%);"
	></div>

	<div
		class="relative z-10 flex w-full items-center justify-between py-3 pr-4 pl-4 sm:pl-6 c-1xr3cp0"
	>
		<div class="flex items-center gap-2 sm:gap-3 lg:gap-3 c-1xr3cp0">
			<div
				bind:this={navWrap}
				class="hdr-menu-slot relative shrink-0 c-1xr3cp0"
				class:is-away={!ui.sidebarHidden}
			>
				<button
					class="hud-menu-btn c-1xr3cp0"
					class:is-open={menuOpen}
					aria-label="Navigation menu"
					aria-expanded={menuOpen}
					onclick={() => popover.toggle('nav')}
				>
					<span class="hud-glyph c-1xr3cp0" class:is-open={menuOpen}
						><span class="c-1xr3cp0"></span> <span class="c-1xr3cp0"></span>
						<span class="c-1xr3cp0"></span></span
					>
				</button>
				{#if menuOpen}
					<div {@attach menuGlass({ radius: 0 })} class="lg-frost hud-menu c-1xr3cp0">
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
										onclick={() => popover.close()}
									>
										<span class="hud-menu-icon c-1xr3cp0">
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
												class="lucide-icon lucide size-4">{@html icons[item.icon]}</svg
											>
										</span>
										<span class="hud-menu-label c-1xr3cp0">{item.label}</span>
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
											class="hud-menu-chev lucide-icon lucide size-3.5"
											>{@html icons['chevron-right']}</svg
										>
									</a>
								{/each}
							</nav>
						{/each}
					</div>
				{/if}
			</div>

			<a
				href="/home"
				aria-label="CloudHub"
				class="logo-anchor-plain group -mr-2 flex shrink-0 items-center lg:-ml-3 c-1xr3cp0"
			>
				<picture class="only-plain c-1xr3cp0">
					<source srcset="/logo-480-c.webp" type="image/webp" class="c-1xr3cp0" />
					<img
						src="/logo-480-c.png"
						alt="Re:ANIME"
						width="480"
						height="174"
						decoding="async"
						class="h-10 w-auto transform-gpu transition-[transform,filter] duration-300 group-hover:scale-102 group-hover:drop-shadow-[0_0_22px_rgba(181,132,224,0.75)] sm:h-12 lg:h-14 c-1xr3cp0"
					/>
				</picture>
			</a><a
				href="/home"
				aria-label="CloudHub"
				class="logo-anchor-xmas group -mr-2 flex shrink-0 items-center lg:-ml-3 c-1xr3cp0"
			>
				<picture class="only-xmas c-1xr3cp0">
					<source srcset="/logo-xmas-480-c.webp" type="image/webp" class="c-1xr3cp0" />
					<img
						src="/logo-xmas-480-c.png"
						alt="Re:ANIME"
						width="480"
						height="174"
						decoding="async"
						class="h-10 w-auto transform-gpu transition-[transform,filter] duration-300 group-hover:scale-102 group-hover:drop-shadow-[0_0_22px_rgba(94,184,255,0.8)] sm:h-12 lg:h-14 c-1xr3cp0"
					/>
				</picture>
			</a>

			<button
				{@attach searchGlass({})}
				class="header-search hidden min-w-[260px] items-center gap-3 rounded-full border border-white/20 bg-black/40 px-4 py-2.5 text-left text-gray-300 backdrop-blur-sm transition-[border-color,color] duration-300 hover:border-white/40 hover:text-white sm:flex xl:min-w-[320px] c-1xr3cp0"
				onclick={() => onsearch?.()}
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
					class="lucide-icon lucide lucide-search size-5 text-gray-400 transition-colors group-hover:text-primary"
					><path d="m21 21-4.34-4.34"></path><circle cx="11" cy="11" r="8"></circle></svg
				>
				<span class="text-base font-medium c-1xr3cp0">Search anime...</span>
				<div class="ml-auto flex items-center gap-1 text-xs text-gray-500 c-1xr3cp0">
					<kbd
						class="rounded border border-white/20 bg-white/10 px-2 py-1 text-xs font-medium c-1xr3cp0"
						>⌘</kbd
					>
					<kbd
						class="rounded border border-white/20 bg-white/10 px-2 py-1 text-xs font-medium c-1xr3cp0"
						>S</kbd
					>
				</div>
			</button>
		</div>

		<div class="flex items-center gap-1 c-1xr3cp0">
			<button
				class="group p-2 text-gray-400 transition-colors duration-300 hover:text-primary sm:hidden c-1xr3cp0"
				aria-label="Search"
				onclick={() => onsearch?.()}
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
					class="lucide-icon lucide lucide-search size-5 transition-transform duration-300 group-hover:scale-110"
					><path d="m21 21-4.34-4.34"></path><circle cx="11" cy="11" r="8"></circle></svg
				>
			</button>

			<button
				type="button"
				class="title-lang mr-1 c-1xr3cp0"
				aria-pressed={ui.romajiTitles}
				aria-label="EN JP: anime titles in English. Switch to Japanese (romaji)"
				title={ui.romajiTitles ? 'Titles: Japanese (romaji)' : 'Titles: English'}
				onclick={toggleRomaji}
			>
				<span class="title-lang-thumb c-1xr3cp0" class:is-jp={ui.romajiTitles} aria-hidden="true"
				></span>
				<span class="title-lang-opt c-1xr3cp0" class:on={!ui.romajiTitles}>EN</span>
				<span class="title-lang-opt c-1xr3cp0" class:on={ui.romajiTitles}>JP</span>
			</button>

			<span class="xt-wrap c-hqtvcl" class:tipping={tipOpen}>
				<button
					type="button"
					class="xt c-hqtvcl"
					class:on={xmas.enabled}
					bind:this={xmasBtn}
					aria-pressed={xmas.enabled}
					aria-haspopup={xmas.enabled ? 'dialog' : undefined}
					aria-expanded={xmas.enabled ? popOpen : undefined}
					aria-label={xmas.enabled
						? 'Christmas look is on. Open its options'
						: 'Switch the Christmas look on'}
					title={xmas.enabled ? 'Christmas look: options' : 'Christmas look: off'}
					onclick={onXmasClick}
				>
					<span class="xt-halo c-hqtvcl" aria-hidden="true"></span>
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
						class="lucide-icon lucide lucide-snowflake xt-flake size-5"
						><path d="m10 20-1.25-2.5L6 18"></path><path d="M10 4 8.75 6.5 6 6"></path><path
							d="m14 20 1.25-2.5L18 18"
						></path><path d="m14 4 1.25 2.5L18 6"></path><path d="m17 21-3-6h-4"></path><path
							d="m17 3-3 6 1.5 3"
						></path><path d="M2 12h6.5L10 9"></path><path d="m20 10-1.5 2 1.5 2"></path><path
							d="M22 12h-6.5L14 15"
						></path><path d="m4 10 1.5 2L4 14"></path><path d="m7 21 3-6-1.5-3"></path><path
							d="m7 3 3 6h4"
						></path></svg
					>
				</button>

				{#if xmas.enabled && popOpen}
					<div
						{@attach menuGlass({ radius: 12 })}
						class="lg-frost xt-pop c-hqtvcl"
						role="dialog"
						aria-label="Christmas look"
						style="left: {popLeft}px; width: {popWidth}px;"
					>
						<span class="xt-pop-bar c-hqtvcl" aria-hidden="true"></span>
						<p class="xt-pop-title c-hqtvcl">Christmas look</p>
						<label class="xt-field c-hqtvcl">
							<span class="xt-row c-hqtvcl"
								><span>Snowfall</span>
								<span class="xt-val c-hqtvcl"
									>{xmas.amount <= 0
										? 'Off'
										: xmas.amount >= 100
											? 'Full'
											: `${xmas.amount}%`}</span
								></span
							>
							<input
								class="xt-range c-hqtvcl"
								type="range"
								min="0"
								max="100"
								step="5"
								value={xmas.amount}
								style="--xt-fill: {xmas.amount}%"
								aria-label="Snowfall"
								oninput={(e) => xmas.setAmount(Number((e.currentTarget as HTMLInputElement).value))}
							/>
						</label>
						<p class="xt-hint c-hqtvcl">
							Below Full it snows in showers, with rests in between. Lower is lighter on a phone.
						</p>
						<button
							type="button"
							class="xt-off c-hqtvcl relative"
							onclick={() => {
								popOpen = false;
								xmas.setEnabled(false, xmasOrigin);
							}}>Switch the look off<SnowCap /></button
						>
					</div>
				{/if}
				{#if tipOpen && !footerNear}
					<div
						class="xt-tip c-hqtvcl is-docked"
						role="dialog"
						aria-label="Christmas look"
						style="--xt-shift: -14px;"
					>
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
									class="lucide-icon lucide lucide-chevron-right xt-tip-ic"
									><path d="m9 18 6-6-6-6"></path></svg
								>
							</button>
							<button
								type="button"
								class="xt-tip-shut c-hqtvcl"
								aria-label="Close"
								onclick={() => {
									tipOpen = false;
									xmas.markHintSeen();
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
									class="lucide-icon lucide lucide-x xt-tip-ic"
									><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg
								>
							</button>
							<p class="c-hqtvcl">Freeze the page and let it snow.</p>
						</div>
					</div>
				{/if}
			</span>

			{#if user}
				<div class="relative mr-2 flex items-center c-1xr3cp0">
					<button
						bind:this={notifBtn}
						type="button"
						onclick={() => popover.toggle('notif')}
						onmouseenter={() => void inbox.loadList()}
						onfocus={() => void inbox.loadList()}
						aria-expanded={notifMenu}
						class="group relative p-2 text-gray-400 transition-colors duration-300 outline-none hover:text-primary c-1xr3cp0"
						aria-label={`${unread > 0 ? `${unread} unread ` : ''}Notifications alt+T`}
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
							class="lucide-icon lucide lucide-bell size-5 transition-transform duration-300 group-hover:scale-110"
							><path d="M10.268 21a2 2 0 0 0 3.464 0"></path><path
								d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"
							></path></svg
						>
						{#if unread > 0}
							<span
								class="absolute top-0 right-0 inline-flex translate-x-1/4 -translate-y-1/4 transform items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-[10px] leading-none font-bold text-white shadow-sm ring-2 ring-black c-1xr3cp0"
								>{unread}</span
							>
						{/if}
					</button>
					{#if notifMenu}
						<NotificationsMenu
							open={notifMenu}
							onClose={() => popover.current === 'notif' && popover.close()}
						/>
					{/if}
				</div>

				<div bind:this={userMenuWrap} class="relative c-1xr3cp0 drts">
					<button
						class="flex items-center gap-2 px-1 py-1 transition-opacity duration-200 hover:opacity-80 c-1xr3cp0"
						aria-label="User Menu"
						aria-expanded={userMenu}
						onclick={() => popover.toggle('user')}
					>
						<span class="relative block size-7 shrink-0 c-1xr3cp0">
							<img
								src={user.pfp || '/rover.jpg'}
								alt={user.username}
								class="size-7 rounded-full object-cover ring-1 ring-white/15 c-1xr3cp0"
							/>
						</span>
					</button>
					{#if userMenu}
						<div class="user-menu"
							role="menu"
							aria-label="Account"
						>
							<div class="user-menu-accent" aria-hidden="true"></div>
							<div class="user-menu-inner">
								<div class="user-menu-head">
									<div class="user-menu-glow" aria-hidden="true"></div>
									<span class="user-menu-avatar-wrap">
										<img
											src={user.pfp || '/rover.jpg'}
											alt={user.username}
											class="user-menu-avatar"
										/>
									</span>
									<div class="user-menu-id">
										<span
											class="rn user-menu-name {user.rn_class ?? ''}"
											data-name={user.name || user.username}>{user.name || user.username}</span
										>
										<span class="user-menu-email">{user.email ?? ''}</span>
										<span class="user-menu-joined">
											<svg
												viewBox="0 0 24 24"
												fill="none"
												stroke="currentColor"
												stroke-width="2"
												stroke-linecap="round"
												stroke-linejoin="round"
												aria-hidden="true"
												><rect width="18" height="18" x="3" y="4" rx="2" /><path
													d="M8 2v4M16 2v4M3 10h18"
												/></svg
											>
											Joined {joinedAgo(user.joinDate)}
										</span>
									</div>
								</div>
								<div class="user-menu-sep"></div>
								<div class="user-menu-list">
									<a class="user-menu-item" href="/profile" onclick={() => closeUserMenu()}>
										<svg
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											stroke-linecap="round"
											stroke-linejoin="round"
											aria-hidden="true"
											><path
												d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"
											/></svg
										>
										<span>Profile</span>
									</a>
									<a
										class="user-menu-item"
										href="/@{user.username}"
										onclick={() => closeUserMenu()}
									>
										<svg
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											stroke-linecap="round"
											stroke-linejoin="round"
											aria-hidden="true"
											><path
												d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"
											/></svg
										>
										<span>Public Profile</span>
									</a>
									<a class="user-menu-item" href="/collection" onclick={() => closeUserMenu()}>
										<svg
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											aria-hidden="true"
											><path d="M20 7 12 3 4 7l8 4 8-4Z" /><path
												d="m4 12 8 4 8-4M4 17l8 4 8-4"
											/></svg
										>
										<span>Collection</span>
									</a>
									<a class="user-menu-item" href="/watchlist" onclick={() => closeUserMenu()}>
										<svg
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											stroke-linecap="round"
											stroke-linejoin="round"
											aria-hidden="true"
											><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" /></svg
										>
										<span>Watchlist</span>
									</a>
									<a class="user-menu-item" href="/lists" onclick={() => closeUserMenu()}>
										<svg
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											stroke-linecap="round"
											stroke-linejoin="round"
											aria-hidden="true"
											><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /></svg
										>
										<span>My Lists</span>
									</a>
									<a class="user-menu-item" href="/shop" onclick={() => closeUserMenu()}>
										<svg
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											stroke-linecap="round"
											stroke-linejoin="round"
											aria-hidden="true"
											><path
												d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0"
											/></svg
										>
										<span>Shop</span>
									</a>
									<a class="user-menu-item" href="/friends" onclick={() => closeUserMenu()}>
										<svg
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											stroke-linecap="round"
											stroke-linejoin="round"
											aria-hidden="true"
											><path
												d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 7a4 4 0 1 0 0 8 4 4 0 0 0 0-8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"
											/></svg
										>
										<span>Friends</span>
									</a>
									<a
										class="user-menu-item"
										href="/continue-watching"
										onclick={() => closeUserMenu()}
									>
										<svg
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											stroke-linecap="round"
											stroke-linejoin="round"
											aria-hidden="true"
											><path
												d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"
											/></svg
										>
										<span>Continue Watching</span>
									</a>
									<a
										class="user-menu-item"
										href="/notifications"
										data-sveltekit-preload-data="hover"
										onclick={() => closeUserMenu()}
									>
										<svg
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											stroke-linecap="round"
											stroke-linejoin="round"
											aria-hidden="true"
											><path
												d="M10.268 21a2 2 0 0 0 3.464 0M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"
											/></svg
										>
										<span>Notifications</span>
									</a>
								</div>
								<div class="user-menu-sep"></div>
								<button class="user-menu-item is-danger" type="button" onclick={signOut}>
									<svg
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"
										><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" /></svg
									>
									<span>Sign Out</span>
								</button>
							</div>
						</div>
					{/if}
				</div>
			{:else}
				<button
					class="header-cta c-1xr3cp0 drts whitespace-nowrap"
					data-ad-free=""
					onclick={() => (ui.authOpen = true)}>Sign In</button
				>
			{/if}
		</div>
	</div>
</header>

<style>
	/* The hint used to hang straight under the snowflake button, where it covered a
	   filter dropdown on search and the carousel arrows on home. Docked bottom-right
	   it floats over empty page margin instead, clear of every control. */
	.xt-tip.is-docked {
		position: fixed;
		right: 1rem;
		bottom: calc(3.75rem + env(safe-area-inset-bottom, 0px));
		/* Clear of the chat bar: 44px tall, 67px up the phone layout. */
		top: auto;
		left: auto;
		max-width: min(20rem, calc(100vw - 2rem));
		z-index: 10210;
	}
	.xt-tip.is-docked .xt-tip-pointer {
		display: none;
	}

	@media (max-width: 1023px) {
		.xt-tip.is-docked {
			bottom: calc(8rem + env(safe-area-inset-bottom, 0px));
		}
	}

	/* Pill search bar. The shared focus-visible rule resets a control's radius to
	 * 6px, so the radius is pinned here for both resting and focused states. */
	.header-search,
	.header-search:focus-visible {
		border-radius: 9999px;
	}
	/* Reference: a 240px panel under the avatar, 8px below it, offset 16px past the
	 * right edge, with a 4px accent rail, a glow behind the avatar and 1px rules
	 * around the item groups. Values are measured from reanime.cz. */
	.user-menu {
		position: absolute;
		top: calc(100% + 8px);
		right: -16px;
		z-index: 50;
		width: 240px;
		overflow: hidden;
		border: 1px solid rgb(255 255 255 / 0.08);
		border-radius: 0.75rem;
		background: rgb(9 10 14 / 0.92);
		box-shadow:
			inset 0 1px 1px rgb(255 255 255 / 0.08),
			0 25px 50px -12px rgb(0 0 0 / 0.8);
		backdrop-filter: blur(14px) saturate(1.2);
		-webkit-backdrop-filter: blur(14px) saturate(1.2);
		transform-origin: top right;
		animation: user-menu-in 200ms cubic-bezier(0, 0, 0.2, 1);
	}
	@keyframes user-menu-in {
		from {
			opacity: 0;
			transform: scale(0.95);
		}
	}
	.user-menu-accent {
		height: 4px;
		width: 100%;
		background: linear-gradient(90deg, var(--primary) 60%, var(--primary), var(--primary) 60%);
		opacity: 0.9;
	}
	.user-menu-inner {
		padding: 6px;
	}
	.user-menu-head {
		position: relative;
		margin-bottom: 4px;
		overflow: hidden;
		border-radius: 0.5rem;
		padding: 12px;
		display: flex;
		align-items: center;
		gap: 12px;
	}
	.user-menu-glow {
		pointer-events: none;
		position: absolute;
		top: -32px;
		right: -32px;
		height: 96px;
		width: 96px;
		border-radius: 9999px;
		background: radial-gradient(circle at center, var(--primary), transparent 70%);
		opacity: 0.18;
	}
	.user-menu-avatar-wrap {
		position: relative;
		z-index: 10;
		display: block;
		flex: none;
		width: 40px;
		height: 40px;
	}
	.user-menu-avatar {
		width: 40px;
		height: 40px;
		border-radius: 9999px;
		object-fit: cover;
		box-shadow: 0 0 0 2px color-mix(in oklch, var(--primary) 30%, transparent);
	}
	.user-menu-id {
		position: relative;
		z-index: 10;
		display: flex;
		flex-direction: column;
		min-width: 0;
		line-height: 1.3;
	}
	.user-menu-name,
	.user-menu-email {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.user-menu-name {
		font-size: 14px;
		font-weight: 600;
		color: #fff;
		text-shadow: 0 1px 1px rgb(0 0 0 / 0.35);
	}
	.user-menu-email {
		font-size: 11px;
		color: #9ca3af;
	}
	.user-menu-joined {
		margin-top: 2px;
		display: flex;
		align-items: center;
		gap: 4px;
		font-size: 11px;
		font-weight: 500;
		color: color-mix(in oklch, var(--primary) 60%, transparent);
	}
	.user-menu-joined svg {
		width: 12px;
		height: 12px;
		flex: none;
	}
	.user-menu-sep {
		margin: 4px 8px;
		height: 1px;
		background: rgb(255 255 255 / 0.06);
	}
	.user-menu-list {
		margin-top: 4px;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.user-menu-item {
		display: flex;
		align-items: center;
		gap: 10px;
		width: 100%;
		padding: 8px 12px;
		border-radius: 0.375rem;
		font-size: 14px;
		color: #d1d5db;
		text-align: left;
		transition:
			color 90ms ease-out,
			background-color 90ms ease-out;
	}
	.user-menu-item svg {
		width: 16px;
		height: 16px;
		flex: none;
		color: #9ca3af;
		transition:
			color 90ms ease-out,
			transform 90ms ease-out;
	}
	.user-menu-item:hover,
	.user-menu-item:focus-visible {
		background: color-mix(in oklch, var(--primary) 10%, transparent);
		color: var(--primary);
		outline: none;
	}
	.user-menu-item:hover svg,
	.user-menu-item:focus-visible svg {
		color: var(--primary);
		transform: translateX(2px);
	}
	.user-menu-item.is-danger {
		margin-top: 4px;
		color: rgb(248 113 113 / 0.9);
	}
	.user-menu-item.is-danger svg {
		color: inherit;
	}
	.user-menu-item.is-danger:hover,
	.user-menu-item.is-danger:focus-visible {
		background: rgb(239 68 68 / 0.1);
		color: #f87171;
	}
</style>
