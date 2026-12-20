<script lang="ts">
	import '$lib/vendor/bundle.css';
	import '../app.css';
	import '$lib/vendor/app-extras.css';
	import '$lib/styles/search.css';
	import '$lib/styles/xmas.css';
	import '$lib/vendor/XmasSnow.CE40TLT0.css';
	import '$lib/vendor/XmasSwitchOverlay.CQ8gEXe-.css';
	import { page } from '$app/state';
	import Header from '$lib/components/Header.svelte';
	import Sidebar from '$lib/components/Sidebar.svelte';
	import ChatDock from '$lib/components/ChatDock.svelte';
	import XmasSnow from '$lib/components/XmasSnow.svelte';
	import XmasArrival from '$lib/components/XmasArrival.svelte';
	import { xmas } from '$lib/stores/xmas.svelte';
	import { watchSnowCaps, removeSnowCaps } from '$lib/xmas-caps';
	import ToastHost from '$lib/components/ToastHost.svelte';
	import RouteProgress from '$lib/components/RouteProgress.svelte';
	import SearchPalette from '$lib/components/SearchPalette.svelte';
	import AuthDialog from '$lib/components/AuthDialog.svelte';
	import BottomNav from '$lib/components/BottomNav.svelte';
	import Footer from '$lib/components/Footer.svelte';
	import IconSprite from '$lib/components/IconSprite.svelte';
	import { ui, inbox } from '$lib/stores/app.svelte';
	import { session } from '$lib/stores/session.svelte';
	import { get } from '$lib/api';
	import { initAppearance } from '$lib/appearance';
	import type { Snippet } from 'svelte';
	import { onMount } from 'svelte';

	let { data, children }: { data: any; children: Snippet } = $props();

	let shifting = $state(false);
	let authTab = $state<'login' | 'register' | null>(null);
	// Chat dock, search palette and auth dialog are overlay-only; splitting them
	// keeps their code off the critical path of every page.
	let overlays = $state(false);
	onMount(() => {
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
		const id = setTimeout(() => (shifting = false), 380);
		return () => clearTimeout(id);
	});

	let paletteOpen = $state(false);

	$effect(() => {
		xmas.init();
	});

	$effect(() => {
		if (!xmas.enabled || !xmas.caps) {
			removeSnowCaps();
			return;
		}
		return watchSnowCaps();
	});

	// The loader paints the signed-in state; the client then re-reads it so a
	// sign-in or sign-out in a dialog applies immediately. A guest has nothing to
	// re-read, and the dialog that signs them in calls refresh() itself.
	session.hydrate(data.user);
	$effect(() => {
		if (data.user) void session.refresh();
	});
	const user = $derived(session.ready ? session.user : data.user);
		let unread = $state(0);

	$effect(() => {
		if (!user) return;
		get<{ total: number }>('/api/v1/notifications/count')
			.then((r) => (unread = r.total))
			.catch(() => {});
			void inbox.load();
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
			document.documentElement.style.setProperty('--vz', String(Number.isFinite(zoom) && zoom > 0 ? zoom : 1));
	});

	const landing = $derived(page.url.pathname === '/');
	const errorView = $derived(page.status >= 400);
// Settings owns the whole viewport: it ships its own sidebar and the global rail is hidden.
const settingsView = $derived(page.url.pathname === '/profile' || page.url.pathname.startsWith('/profile/'));
</script>

<svelte:head>
	<meta name="theme-color" content="#000000" />
</svelte:head>

<RouteProgress />

<a class="skip-link" href="#main">Skip to content</a>

<IconSprite />

{#if landing}
	<Header {user} {unread} onsearch={() => (paletteOpen = true)} />
	<main id="main" class="flex-1">
		{@render children()}
	</main>
{:else}
	<div
                class="flex min-h-[calc(100dvh_/_var(--vz))] flex-col c-1fpe2v8 {ui.sidebarHidden && !shifting ? '' : 'has-sb'} {ui.sidebarHidden
                        ? ''
                        : settingsView
                                ? 'sb-open lg:pl-60'
                                : ui.sidebarExpanded
                                        ? 'sb-open lg:pl-56'
                                        : 'sb-open lg:pl-16'} sb-shift"
        >
		<Header {user} {unread} onsearch={() => (paletteOpen = true)} />
		{#if !errorView}<Sidebar />{/if}
		<main id="main" class="flex-1 pt-16 pb-20 lg:pb-0 c-1fpe2v8">
			{@render children()}
		</main>
                {#if !errorView && overlays}
                        {#await import('$lib/components/ChatDock.svelte') then Chat}
                                <Chat.default user={data.user} />
                        {/await}
		{#if !settingsView}<Footer />{/if}{/if}
                {#if !errorView}<BottomNav />{/if}
	</div>
{/if}

<XmasSnow />
<XmasArrival />
{#if overlays}
        {#await import('$lib/components/SearchPalette.svelte') then Palette}
                <Palette.default bind:open={paletteOpen} />
        {/await}
        {#await import('$lib/components/AuthDialog.svelte') then Auth}
                <Auth.default bind:open={ui.authOpen} signedIn={Boolean(user)} tabRequest={authTab} />
        {/await}
{/if}
<ToastHost />
