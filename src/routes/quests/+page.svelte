<script lang="ts">
	import { page } from '$app/state';
	import { post } from '$lib/api';
	import { session } from '$lib/stores/session.svelte';
	import { toasts } from '$lib/stores/app.svelte';

	const data = $derived(page.data as any);
	let daily: any = $state(data.daily);
	let claimed = $state<string[]>([]);

	const claimState: any = $derived(daily?.state ?? daily ?? {});
	const streak = $derived(claimState.day ?? 1);

	async function claimDaily() {
		if (!session.user) return toasts.push('Sign in', 'Sign in to claim rewards.', 'error');
		try {
			const res = await post<any>('/api/v1/card/claim', {});
			daily = res;
			toasts.push(
				res.success === false ? 'Daily' : 'Claimed',
				res.message ?? 'Daily reward claimed.',
				res.success === false ? 'error' : 'success'
			);
		} catch {
			toasts.push('Daily', 'Could not claim right now.', 'error');
		}
	}

	async function claim(id: string) {
		claimed = [...claimed, id];
		try {
			await post('/api/v1/quests/claim', { id });
			await session.refresh();
			toasts.push('Quest', 'Reward claimed.', 'success');
		} catch {
			toasts.push('Quest', 'That quest is not finished yet.', 'error');
		}
	}
</script>

<svelte:head>
	<meta name="robots" content="noindex" />
	<title>Quests &amp; Rewards — CloudHub</title>
</svelte:head>

<div class="mx-auto max-w-3xl px-4 pt-20 pb-10">
	<h1 class="text-2xl font-black text-white">Quests &amp; Rewards</h1>

	<section class="mt-5 rounded-xl border border-white/5 bg-white/[0.02] p-4">
		<div class="mb-3 flex items-center justify-between">
			<h2 class="text-sm font-bold text-white">Daily check-in</h2>
			<span class="text-[11px] font-bold tracking-widest text-primary uppercase"
				>Streak {streak} / 7</span
			>
		</div>
		<div class="grid grid-cols-7 gap-1.5">
			{#each Array(7) as _, i}
				<div
					class="flex flex-col items-center rounded-lg border py-2 {i + 1 <= streak
						? 'border-primary/50 bg-primary/10 text-primary'
						: 'border-white/10 text-zinc-500'}"
				>
					<span class="text-[9px] font-bold tracking-widest uppercase">Day {i + 1}</span>
					<span class="text-xs font-black">◆ {[5, 10, 15, 20, 25, 35, 50][i]}</span>
				</div>
			{/each}
		</div>
		<button
			class="mt-3 w-full rounded-lg bg-primary py-2 text-xs font-bold text-black transition hover:brightness-110 disabled:opacity-50"
			disabled={claimState.claimed}
			onclick={claimDaily}
		>
			{claimState.claimed ? 'Already claimed today' : 'Claim today’s reward'}
		</button>
	</section>

	<section class="mt-6">
		<h2 class="mb-3 flex items-center gap-2 text-sm font-bold text-white">
			<span class="h-4 w-1 rounded-full bg-primary"></span> Quests
		</h2>
		<ul class="space-y-2">
			{#each data.quests?.quests ?? [] as quest, __key (quest.id + ':' + __key)}
				<li class="rounded-xl border border-white/5 bg-white/[0.02] p-3">
					<div class="flex items-center gap-2">
						<p class="flex-1 text-sm font-semibold text-zinc-200">{quest.title}</p>
						<span class="text-[11px] font-bold text-primary">◆ {quest.reward}</span>
					</div>
					<p class="mt-0.5 text-[11px] text-zinc-500">{quest.description}</p>
					<div class="mt-2 flex items-center gap-2">
						<div class="h-1.5 flex-1 overflow-hidden rounded bg-white/10">
							<div
								class="h-full bg-primary"
								style="width:{Math.min(100, ((quest.progress ?? 0) / (quest.goal || 1)) * 100)}%"
							></div>
						</div>
						<span class="text-[10px] tabular-nums text-zinc-500"
							>{quest.progress ?? 0}/{quest.goal}</span
						>
						<button
							class="rounded px-2 py-0.5 text-[11px] font-bold {quest.claimable &&
							!claimed.includes(quest.id)
								? 'bg-primary text-black'
								: 'border border-white/10 text-zinc-500'}"
							disabled={!quest.claimable || claimed.includes(quest.id)}
							class:cursor-not-allowed={!quest.claimable || claimed.includes(quest.id)}
							onclick={() => claim(quest.id)}
							>{claimed.includes(quest.id) ? 'Claimed' : 'Claim'}</button
						>
					</div>
				</li>
			{:else}
				<li class="py-12 text-center text-sm text-zinc-500">No quests today.</li>
			{/each}
		</ul>
	</section>
</div>
