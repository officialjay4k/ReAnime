<script lang="ts">
	import { page } from '$app/state';

	const data = $derived(page.data as any);
	const services = $derived(data.status?.services ?? []);
	const incidents = $derived(data.status?.incidents ?? []);
	// The banner follows the worst service, never the mere presence of a
	// feed: one degraded subsystem must not read as "all operational".
	const worst = $derived(
		services.some((s: any) => s.status === 'down')
			? 'down'
			: services.some((s: any) => s.status === 'degraded')
				? 'degraded'
				: services.length > 0
					? 'up'
					: 'unknown'
	);
	const bannerText = $derived(
		worst === 'up'
			? 'All systems operational'
			: worst === 'degraded'
				? 'Some systems are degraded'
				: worst === 'down'
					? 'Some systems are down'
					: 'Status unavailable'
	);
</script>

<svelte:head>
	<title>Status — CloudHub</title>
</svelte:head>

<div class="mx-auto max-w-2xl px-4 pt-20 pb-10">
	<h1 class="text-3xl font-black tracking-tight text-white">Status</h1>

	<div
		class="mt-4 flex items-center gap-2 rounded-xl border px-4 py-3 {worst === 'down'
			? 'border-red-500/40 bg-red-500/[0.06]'
			: worst === 'degraded'
				? 'border-amber-400/40 bg-amber-400/[0.06]'
				: 'border-primary/30 bg-primary/[0.06]'}"
	>
		<span
			class="size-2 rounded-full {worst === 'down'
				? 'bg-red-500'
				: worst === 'degraded'
					? 'bg-amber-400'
					: worst === 'up'
						? 'bg-primary'
						: 'bg-zinc-500'}"
		></span>
		<p
			class="text-sm font-semibold {worst === 'down'
				? 'text-red-400'
				: worst === 'degraded'
					? 'text-amber-400'
					: worst === 'up'
						? 'text-primary'
						: 'text-zinc-400'}"
		>
			{bannerText}
		</p>
		{#if services.length === 0}
			<p class="text-xs text-zinc-500">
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
				<span class="flex-1 text-sm text-zinc-200"
					>{service.name}{#if service.detail}<span class="ml-2 text-xs text-zinc-500"
							>{service.detail}</span
						>{/if}</span
				>
				{#if typeof service.latency === 'number'}
					<span class="text-[11px] text-zinc-500">{service.latency}ms</span>
				{/if}
				<span class="w-24 text-right text-[10px] font-bold tracking-widest text-zinc-500 uppercase"
					>{service.status ?? 'up'}</span
				>
			</li>
		{:else}
			<li class="px-4 py-3 text-sm text-zinc-500">
				No status data — the feed did not answer, so nothing here is being claimed as healthy.
			</li>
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
			No incidents recorded.
		</p>
	{/if}
</div>
