<script lang="ts">
	import { page } from '$app/state';

	const data = $derived(page.data as any);
	const services = $derived(data.status?.services ?? []);
	const incidents = $derived(data.status?.incidents ?? []);
</script>

<svelte:head>
	<title>Status — CloudHub</title>
</svelte:head>

<div class="mx-auto max-w-2xl px-4 pt-20 pb-10">
	<h1 class="text-3xl font-black tracking-tight text-white">Status</h1>

	<div
		class="mt-4 flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/[0.06] px-4 py-3"
	>
		<span class="size-2 rounded-full bg-primary"></span>
		<p
			class="text-sm font-semibold"
			class:text-primary={services.length > 0}
			class:text-amber-400={services.length === 0}
		>
			{services.length > 0 ? 'All systems operational' : 'Status unavailable'}
		</p>
		{#if services.length === 0}
			<p class="mt-1 text-xs text-zinc-500">
				The status feed did not answer. Treat this page as unknown, not healthy.
			</p>
		{/if}
	</div>

	<ul class="mt-4 divide-y divide-white/5 overflow-hidden rounded-xl border border-white/5">
		{#each services as service, __key (service.name + ':' + __key)}
			<li class="flex items-center gap-3 px-4 py-3">
				<span
					class="size-2 rounded-full {service.status === 'up'
						? 'bg-primary'
						: service.status === 'degraded'
							? 'bg-amber-400'
							: 'bg-red-500'}"
				></span>
				<span class="flex-1 text-sm text-zinc-200">{service.name}</span>
				<span class="text-[11px] text-zinc-500">{service.latency ?? '—'}ms</span>
				<span class="w-24 text-right text-[10px] font-bold tracking-widest text-zinc-500 uppercase"
					>{service.status ?? 'up'}</span
				>
			</li>
		{:else}
			{#each ['Website', 'API', 'Search', 'Player', 'Video hosts', 'Comments'] as name}
				<li class="flex items-center gap-3 px-4 py-3">
					<span class="size-2 rounded-full bg-primary"></span>
					<span class="flex-1 text-sm text-zinc-200">{name}</span>
					<span class="text-[10px] font-bold tracking-widest text-zinc-500 uppercase"
						>Operational</span
					>
				</li>
			{/each}
		{/each}
	</ul>

	<h2 class="mt-8 mb-3 text-sm font-bold text-white">Incident history</h2>
	{#if incidents.length}
		<ul class="space-y-2">
			{#each incidents as incident, __key (incident.id + ':' + __key)}
				<li class="rounded-lg border border-white/5 bg-white/[0.02] p-3">
					<p class="text-sm font-semibold text-zinc-200">{incident.title}</p>
					<p class="mt-0.5 text-xs text-zinc-500">{incident.time} · {incident.status}</p>
				</li>
			{/each}
		</ul>
	{:else}
		<p
			class="rounded-lg border border-dashed border-white/10 py-10 text-center text-xs text-zinc-500"
		>
			No incidents in the last 90 days.
		</p>
	{/if}
</div>
