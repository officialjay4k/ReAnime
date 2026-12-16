<script lang="ts">
	import { page } from '$app/state';

	const data = $derived(page.data as any);
	const sections = $derived(data.guidelines?.sections ?? data.guidelines?.guidelines ?? []);
</script>

<svelte:head>
	<title>Community Guidelines — Re:ANIME</title>
</svelte:head>

<div class="mx-auto max-w-3xl px-4 pt-20 pb-10">
	<h1 class="text-3xl font-black tracking-tight text-white">Community Guidelines</h1>
	<p class="mt-1 text-sm text-zinc-500">The short version: be decent, tag spoilers, no piracy links.</p>

	<div class="mt-6 space-y-4">
		{#each sections as section, i}
			<section class="rounded-xl border border-white/5 bg-white/[0.02] p-4">
				<h2 class="mb-2 flex items-center gap-2 text-sm font-bold text-white">
					<span class="grid size-5 place-items-center rounded bg-primary/15 text-[10px] font-black text-primary">{i + 1}</span>
					{section.title}
				</h2>
				{#if section.body}
					<p class="text-xs leading-relaxed text-zinc-400">{section.body}</p>
				{/if}
				{#if section.items}
					<ul class="mt-2 space-y-1 text-xs leading-relaxed text-zinc-400">
						{#each section.items as item}
							<li class="flex gap-2"><span class="text-primary">·</span>{item}</li>
						{/each}
					</ul>
				{/if}
			</section>
		{:else}
			<section class="rounded-xl border border-white/5 bg-white/[0.02] p-4 text-xs leading-relaxed text-zinc-400">
				<p class="mb-3">These rules apply to comments, threads, party chat and private messages.</p>
				<ul class="list-disc space-y-1.5 pl-4">
					<li>No harassment, hate speech, or personal attacks.</li>
					<li>Tag spoilers. Untagged spoilers are removed.</li>
					<li>No links to unlicensed streams or downloads.</li>
					<li>No spam, self-promotion or referral links.</li>
					<li>Keep criticism of a show about the show, not its fans.</li>
					<li>Report instead of escalating. Moderators can see reports.</li>
				</ul>
			</section>
		{/each}
	</div>
</div>
