<script lang="ts">
	import '$lib/vendor/bundle.css';
	import '$lib/vendor/bundle-2026-12.css';
	import '../app.css';
	import '$lib/vendor/app-extras.css';
	import '$lib/vendor/Dropdown.B-kJgfE-.css';
	import '$lib/styles/search.css';
	import { page } from '$app/state';
	import Header from '$lib/components/Header.svelte';
	import Sidebar from '$lib/components/Sidebar.svelte';
	import XmasSnow from '$lib/components/XmasSnow.svelte';
	import XmasArrival from '$lib/components/XmasArrival.svelte';
	import { xmas } from '$lib/stores/xmas.svelte';
	import ToastHost from '$lib/components/ToastHost.svelte';
	import RouteProgress from '$lib/components/RouteProgress.svelte';
	import BottomNav from '$lib/components/BottomNav.svelte';
	import Footer from '$lib/components/Footer.svelte';
	import IconSprite from '$lib/components/IconSprite.svelte';
	import { ui, inbox } from '$lib/stores/app.svelte';
	import { session } from '$lib/stores/session.svelte';
	import { bindGuestProbe, bindGuestRecovery } from '$lib/api';
	import { initAppearance } from '$lib/appearance';
	import type { Snippet } from 'svelte';
	import { onMount } from 'svelte';
	import { popover } from '$lib/popover.svelte';

	let { data, children }: { data: any; children: Snippet } = $props();

	let shifting = $state(false);
	let authTab = $state<'login' | 'register' | null>(null);
	// Chat dock, search palette and auth dialog are overlay-only; splitting them
	// keeps their code off the critical path of every page.
	let overlays = $state(false);
	onMount(() => {
		document.body.setAttribute('data-sveltekit-preload-data', 'hover');
		overlays = true;
		initAppearance();
	});

	$effect(() => {
		const requested = page.url.searchParams.get('auth');
		if (!requested) return;
		authTab = requested === 'register' || requested === 'signup' ? 'register' : 'login';
		ui.authOpen = true;
	});
	$effect(() => {
		void ui.sidebarHidden;
		shifting = true;
		// The rail's own transform runs 340ms (cubic-bezier(.22,.9,.25,1)); the wrapper
		// keeps the `.has-sb` gutter for exactly that long so the content never jumps back.
		const id = setTimeout(() => (shifting = false), 340);
		return () => clearTimeout(id);
	});

	let paletteOpen = $state(false);

	// Called during setup, not from an effect: an effect runs after the first paint,
	// which is exactly the moment the look used to appear over the normal one.
	xmas.init(data.xmas);

	// The loader paints the signed-in state; the client then re-reads it so a
	// sign-in or sign-out in a dialog applies immediately. A guest has nothing to
	// re-read, and the dialog that signs them in calls refresh() itself.
	session.hydrate(data.user);
	// A known guest is answered locally; otherwise every card that wants account
	// state costs a 401 and a red console line on each page.
	bindGuestProbe(() => session.ready && !session.user);
	// The probe is an answer, not a fact: a failed refresh or a sign-in made in
	// another tab leaves it stale. When it blocks a call, ask the server once more.
	bindGuestRecovery(() => void session.refresh());
	$effect(() => {
		// Signed out, `refresh()` can only ever return 401; the loader already said
		// so. Signed in, it keeps XP and level counters current.
		if (data.user) void session.refresh();
	});
	const user = $derived(session.ready ? session.user : data.user);
	// The bell badge and the chat dock read the same counters the store loads.
	const unread = $derived(inbox.bell);

	$effect(() => {
		if (!user) return;
		void inbox.load();
		// Preload the full list at page load so the bell opens instantly.
		void inbox.loadList();
		// A member who leaves the tab open still hears about new replies.
		const id = setInterval(() => {
			if (document.visibilityState === 'visible') {
				void inbox.load();
				void inbox.loadList();
			}
		}, 60_000);
		const onFocus = () => {
			void inbox.load();
			void inbox.loadList();
		};
		window.addEventListener('focus', onFocus);
		return () => {
			clearInterval(id);
			window.removeEventListener('focus', onFocus);
		};
	});

	$effect(() => {
		// Background-refresh the preloaded list on navigation when stale (TTL-guarded).
		void page.url.pathname;
		if (user) void inbox.loadList();
	});

	$effect(() => {
		const onKey = (e: KeyboardEvent) => {
			const mod = e.metaKey || e.ctrlKey;
			if (mod && e.key.toLowerCase() === 's') {
				e.preventDefault();
				paletteOpen = true;
			}
			if (mod && e.key.toLowerCase() === 't') {
				e.preventDefault();
				location.href = '/notifications';
			}
			if (e.key === 'Escape') paletteOpen = false;
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	});

	$effect(() => {
		const zoom = Number(ui.zoom ?? 1);
		document.documentElement.style.setProperty(
			'--vz',
			String(Number.isFinite(zoom) && zoom > 0 ? zoom : 1)
		);
	});

	const landing = $derived(page.url.pathname === '/');
	const errorView = $derived(page.status >= 400);
	// Detail, watch and settings pages carry the extra pane padding the reference puts on main.
	// Settings owns the whole viewport: it ships its own sidebar and the global rail is hidden.
	const settingsView = $derived(
		page.url.pathname === '/profile' || page.url.pathname.startsWith('/profile/')
	);
</script>

<svelte:head>
	<meta name="theme-color" content="#000000" />
</svelte:head>

<svelte:window
	onpointerdown={(e) => {
		const t = e.target as Element | null;
		if (!t?.closest('.lg-frost, .user-menu, [role="dialog"], .hdr, .bn')) popover.close();
	}}
/>

<RouteProgress />

<a class="skip-link" href="#main">Skip to content</a>

<IconSprite />

{#if landing}
	<main id="main" class="flex-1">
		{#key page.url.pathname}<div class="route-enter">{@render children()}</div>{/key}
	</main>
{:else}
	<div
		class="flex min-h-[calc(100dvh_/_var(--vz))] flex-col c-1fpe2v8 {ui.sidebarHidden && !shifting
			? ''
			: 'has-sb'} {ui.sidebarHidden
			? ''
			: settingsView
				? 'sb-open lg:pl-60'
				: 'sb-open lg:pl-16'} sb-shift"
	>
		<Header {user} {unread} onsearch={() => (paletteOpen = true)} />
		{#if !errorView}<Sidebar />{/if}
		<main id="main" class="flex-1 pt-16 c-1fpe2v8 pb-28 lg:pb-12">
			{#key page.url.pathname}<div class="route-enter">{@render children()}</div>{/key}
		</main>
		{#if !errorView && overlays}
			{#await import('$lib/components/ChatDock.svelte') then Chat}
				<Chat.default user={data.user} />
			{/await}
			{#if !settingsView}<Footer />{/if}{/if}
		<BottomNav />
	</div>
{/if}

<XmasSnow />
<XmasArrival />
{#if overlays}
	{#await import('$lib/components/SearchPalette.svelte') then Palette}
		<Palette.default bind:open={paletteOpen} />
	{/await}
	{#await import('$lib/components/AuthDialog.svelte') then Auth}
		<Auth.default
			bind:open={ui.authOpen}
			signedIn={Boolean(user)}
			tabRequest={ui.authTab === 'register' ? 'register' : 'login'}
		/>
	{/await}
{/if}
<ToastHost />
