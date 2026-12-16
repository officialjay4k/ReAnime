<script lang="ts">
	import { page } from '$app/state';
	import { toasts } from '$lib/stores/app.svelte';

	const data = $derived(page.data as any);
	let items = $state<any[]>([]);
	let folder = $state<'community' | 'anime' | 'system'>('anime');
	let loaded = $state(false);

	$effect(() => {
		if (!loaded) {
			items = (data.notifications ?? []).map((n: any) => ({ ...n }));
			loaded = true;
		}
	});

	const tabs = [
		{ id: 'community', label: 'Community' },
		{ id: 'anime', label: 'Anime' },
		{ id: 'system', label: 'System' }
	] as const;

	const visible = $derived(items.filter((n) => n.folder === folder));
	const unread = $derived(visible.filter((n) => !n.read).length);

	const tone = (kind: string) =>
		kind === 'episode'
			? 'bg-primary/15 text-primary'
			: kind === 'reply'
				? 'bg-sky-500/15 text-sky-300'
				: 'bg-zinc-500/15 text-zinc-300';

	async function markAll() {
		const res = await fetch('/api/v1/notifications/mark-all-read', { method: 'POST' }).catch(() => null);
		if (res?.ok) {
			items = items.map((n) => ({ ...n, read: true }));
			toasts.push('Notifications', 'All marked as read.', 'success');
		}
	}

	async function open(n: any) {
		if (!n.read) {
			await fetch('/api/v1/notifications/mark-all-read', { method: 'POST' }).catch(() => null);
			n.read = true;
			items = items.map((x) => (x.id === n.id ? { ...x, read: true } : x));
		}
	}
</script>

<svelte:head>
	<title>Notifications - Re:ANIME</title>
</svelte:head>

<div class="relative min-h-screen">
	<div class="pointer-events-none absolute inset-x-0 top-0 h-72 overflow-hidden">
		<div class="absolute -top-24 left-1/2 h-72 w-[900px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(168,85,247,0.18),transparent_65%)]"></div>
		<div class="absolute -top-16 left-1/3 h-56 w-[700px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(163,230,53,0.12),transparent_65%)]"></div>
	</div>

	<div class="relative mx-auto max-w-5xl px-4 pt-24 pb-16">
		<header class="mb-8 text-center">
			<h1 class="text-3xl font-extrabold tracking-tight text-white drop-shadow md:text-4xl">Notifications</h1>
			<p class="mt-1 text-sm font-medium text-gray-400">Stay updated with your community and anime activity</p>
		</header>

		<div class="mb-4 grid grid-cols-3 overflow-hidden rounded-xl border border-white/10 bg-white/[0.02]">
			{#each tabs as tab}
				<button
					class="relative flex items-center justify-center gap-2 py-3 text-sm font-bold transition-colors {folder === tab.id
						? 'text-primary'
						: 'text-zinc-400 hover:text-white'}"
					onclick={() => (folder = tab.id)}
				>
					{#if tab.id === 'community'}
						<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
					{:else if tab.id === 'anime'}
						<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4"><path d="M2 7h20v14H2z" /><path d="m8 3 4 4 4-4" /></svg>
					{:else}
						<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="size-4"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>
					{/if}
					{tab.label}
					{#if folder === tab.id}
						<span class="absolute inset-x-4 bottom-0 h-0.5 rounded-full bg-primary"></span>
					{/if}
				</button>
			{/each}
		</div>

		<div class="mb-3 flex items-center justify-between">
			<div class="flex items-center gap-2">
				<span class="rounded bg-white/[0.06] px-2 py-0.5 text-[10px] font-black tracking-widest text-zinc-300 uppercase">{folder}</span>
				{#if unread}<span class="text-[10px] font-black tracking-widest text-primary uppercase">• {unread} New</span>{/if}
			</div>
			<div class="flex items-center gap-4 text-[10px] font-black tracking-widest text-zinc-400 uppercase">
				<button class="flex items-center gap-1.5 transition-colors hover:text-primary" onclick={markAll}>
					<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-3.5"><path d="M20 6 9 17l-5-5" /></svg>
					Mark all read
				</button>
				<button class="flex items-center gap-1.5 transition-colors hover:text-primary">
					<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-3.5"><rect x="3" y="3" width="18" height="18" rx="2" /><path d="m9 12 2 2 4-4" /></svg>
					Select
				</button>
			</div>
		</div>

		<div class="overflow-hidden rounded-xl border border-white/10 bg-card">
			{#each visible as n (n.id)}
				<a
					href={n.href ?? '#'}
					class="group relative flex items-center gap-4 border-b border-white/5 px-4 py-3 transition-colors last:border-0 hover:bg-white/[0.03]"
					onclick={() => open(n)}
				>
					{#if !n.read}<span class="absolute inset-y-2 left-0 w-0.5 rounded-full bg-primary"></span>{/if}
					<div class="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-zinc-900 ring-1 ring-white/10">
						{#if n.cover_image}
							<img src={n.cover_image} alt="" class="h-full w-full object-cover" loading="lazy" />
						{:else}
							<div class="grid h-full w-full place-items-center text-zinc-600">
								<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-5"><circle cx="12" cy="12" r="10" /><path d="M12 8v4" /><path d="M12 16h.01" /></svg>
							</div>
						{/if}
					</div>
					<div class="min-w-0 flex-1">
						<span class="mb-1 inline-flex rounded px-1.5 py-0.5 text-[9px] font-black tracking-widest uppercase {tone(n.kind)}">{n.label}</span>
						<p class="truncate text-sm leading-snug font-semibold {n.read ? 'text-zinc-300' : 'text-white'}">{n.title}</p>
						{#if n.body}<p class="mt-0.5 truncate text-[11px] text-zinc-500">{n.body}</p>{/if}
					</div>
					<div class="flex shrink-0 flex-col items-end gap-1.5">
						<span class="text-[10px] font-bold text-zinc-500">{n.time}</span>
						<span class="rounded-md border border-white/10 px-2.5 py-1 text-[10px] font-black tracking-widest text-zinc-300 uppercase transition-colors group-hover:border-primary/50 group-hover:text-primary">
							{n.kind === 'episode' ? 'Watch' : n.kind === 'reply' ? 'View' : 'Open'} →
						</span>
					</div>
				</a>
			{:else}
				<p class="py-16 text-center text-sm text-zinc-500">You are all caught up.</p>
			{/each}
		</div>

		<div class="mt-6 flex justify-center">
			<button class="flex items-center gap-2 px-4 py-2 text-[10px] font-black tracking-widest text-zinc-500 uppercase transition-colors hover:text-white">
				<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-3.5"><path d="m6 9 6 6 6-6" /></svg>
				Load more activity
			</button>
		</div>
	</div>
</div>
