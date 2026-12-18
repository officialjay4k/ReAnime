<script lang="ts">
	let { days = [] }: { days: any[] } = $props();

	const now = new Date();
	const todayIndex = (now.getUTCDay() + 6) % 7;
	let selected = $state(todayIndex);
	let expanded = $state(false);
	let modalDay = $state<number | null>(null);

	function rowsFor(index: number): Row[] {
		const list = (days[index]?.episodes ?? []) as any[];
		const seen = new Map<string, Row>();
		for (const e of list) {
			const dub = e.air_type === 'dub';
			const key = `${e.anime_id}:${e.episode_number}:${dub ? 'dub' : 'sub'}`;
			const prev = seen.get(key);
			if (prev) {
				if (e.air_type === 'raw') continue;
				if (prev.at && e.air_type !== 'sub') continue;
			}
			seen.set(key, {
				key,
				anime_id: e.anime_id,
				title: e.title,
				format: e.format ?? 'TV',
				episode_number: e.episode_number,
				at: e.episode_date ?? '',
				dub,
				delayed: isDelayed(e)
			});
		}
		return [...seen.values()].sort((a, b) => (Date.parse(a.at) || 0) - (Date.parse(b.at) || 0));
	}

	const modalRows = $derived(modalDay === null ? [] : rowsFor(modalDay));

	const labels = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
	const day = $derived(days[selected]);

	const at = (offset: number) => {
		const d = new Date(now);
		d.setUTCDate(d.getUTCDate() + offset);
		return d.getUTCDate();
	};

	const tileDate = (i: number) => at(i - todayIndex);
	const dayWindow = $derived(
		[selected - 1, selected, selected + 1].filter((i) => i >= 0 && i <= 6)
	);
	type Row = {
		key: string;
		anime_id: string;
		title: any;
		format: string;
		episode_number: number;
		at: string;
		dub: boolean;
		delayed: boolean;
	};

	const isDelayed = (e: any) => {
		const until = e.delayed_until ?? '';
		return (
			Boolean(until) && !until.startsWith('0001-01-01') && new Date(until).getTime() > Date.now()
		);
	};

	const allRows = $derived.by(() => {
		const seen = new Map<string, Row>();
		for (const e of (day?.episodes ?? []) as any[]) {
			const dub = e.air_type === 'dub';
			const key = `${e.anime_id}:${e.episode_number}:${dub ? 'dub' : 'sub'}`;
			const prev = seen.get(key);
			if (prev) {
				if (e.air_type === 'raw') continue;
				if (prev.at && e.air_type !== 'sub') continue;
			}
			seen.set(key, {
				key,
				anime_id: e.anime_id,
				title: e.title,
				format: e.format ?? 'TV',
				episode_number: e.episode_number,
				at: e.episode_date ?? '',
				dub,
				delayed: isDelayed(e)
			});
		}
		return [...seen.values()].sort((a, b) => {
			const ta = Date.parse(a.at) || 0;
			const tb = Date.parse(b.at) || 0;
			if (ta !== tb) return ta - tb;
			return Number(a.dub) - Number(b.dub);
		});
	});

	const clock = (iso: string) => {
		if (!iso) return '13:01';
		const d = new Date(iso);
		return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
	};

	const rows = $derived(allRows.slice(0, expanded ? 40 : 9));
	const stamp = $derived(
		`${now.toISOString().slice(0, 10).replace(/-/g, '/')} ${now.toTimeString().slice(0, 8)}`
	);
</script>

<svelte:window
	onkeydown={(event) => {
		if (event.key === 'Escape') modalDay = null;
	}}
/>

<div class="hud-panel c-1asbupe">
	<span class="hud-corner hud-corner-tl c-1asbupe" aria-hidden="true"></span>
	<span class="hud-corner hud-corner-br c-1asbupe" aria-hidden="true"></span>
	<span class="hud-vents c-1asbupe" aria-hidden="true"></span>

	<div class="relative z-[1]">
		<div class="w-full text-white">
			<div class="sched-head mb-4 flex items-center justify-between pb-4 c-1146xe6">
				<button
					class="bg-zinc-850 day-tile flex size-9 min-w-6 cursor-pointer items-center justify-center text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white disabled:pointer-events-none disabled:opacity-30 c-1146xe6"
					aria-label="Previous day"
					disabled={selected === 0}
					onclick={() => (selected = Math.max(0, selected - 1))}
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
						class="lucide-icon lucide lucide-chevron-left size-5"
						><path d="m15 18-6-6 6-6"></path></svg
					>
				</button>

				<div class="flex items-center gap-1.5 2xl:gap-4">
					{#each dayWindow as i (i)}
						<button
							class="group flex cursor-pointer flex-col items-center gap-1.5 focus:outline-none"
							aria-label="{labels[i]} {tileDate(i)}"
							aria-pressed={i === selected}
							onclick={() => {
								selected = i;
								modalDay = i;
							}}
						>
							<span
								class="text-[10px] font-bold tracking-wider uppercase transition-colors {i ===
								selected
									? 'text-primary'
									: 'text-zinc-500 group-hover:text-zinc-300'}">{labels[i]}</span
							>
							<span
								class="h-badge day-tile flex w-14 items-center justify-center text-sm font-black transition duration-200 2xl:w-16 c-1146xe6 {i ===
								selected
									? 'scale-105 bg-primary text-zinc-950'
									: 'bg-zinc-800 text-zinc-300 group-hover:bg-zinc-700'}">{tileDate(i)}</span
							>
						</button>
					{/each}
				</div>

				<button
					class="bg-zinc-850 day-tile flex size-9 min-w-6 cursor-pointer items-center justify-center text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white disabled:pointer-events-none disabled:opacity-30 c-1146xe6"
					aria-label="Next day"
					disabled={selected === 6}
					onclick={() => (selected = Math.min(6, selected + 1))}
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
						class="lucide-icon lucide lucide-chevron-right size-5"
						><path d="m9 18 6-6-6-6"></path></svg
					>
				</button>
			</div>

			<div class="space-y-2">
				{#each rows as row (row.key)}
					<a
						href="/anime/{row.anime_id}"
						class="group sched-row relative mx-2 flex h-[40px] items-center justify-between px-2 transition duration-300 c-1146xe6 {row.delayed
							? 'is-delayed'
							: ''}"
					>
						{#if row.delayed}
							<div
								class="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-xl bg-black/60"
							>
								<span
									class="rotate-[-2deg] rounded border border-red-500/40 bg-black px-3 py-0.5 text-[10px] font-black tracking-[0.2em] text-red-500 uppercase shadow-lg drop-shadow-md"
									>Delayed</span
								>
							</div>
						{/if}
						<div
							class="flex h-full min-w-0 flex-1 items-center gap-0 {row.delayed
								? 'opacity-60'
								: ''}"
						>
							<span
								class="w-12 shrink-0 text-right font-mono text-[12.5px] font-medium transition-colors duration-300 {row.delayed
									? 'text-red-400 line-through decoration-red-500/50'
									: 'text-zinc-600 group-hover:text-primary/80'}">{clock(row.at)}</span
							>
							<div class="relative flex h-full w-8 shrink-0 items-center justify-center">
								<div
									class="absolute top-0 bottom-0 left-1/2 -ml-[0.5px] w-[1px] {row.delayed
										? 'bg-white/10'
										: 'bg-primary/40'}"
								></div>
								<div
									class="absolute top-1/2 left-1/2 -mt-[0.5px] -ml-[6px] h-[1px] w-[12px] scale-x-[0.42] transition duration-300 group-hover:scale-x-100 z-10 {row.delayed
										? 'bg-red-500/30 shadow-red-500 group-hover:bg-red-500 group-hover:shadow-[0_0_8px]'
										: 'bg-primary/60 shadow-primary group-hover:bg-primary group-hover:shadow-[0_0_8px]'}"
								></div>
							</div>
							<span
								data-anime-title=""
								class="truncate text-[13.5px] font-medium transition duration-300 group-hover:translate-x-1 {row.delayed
									? 'text-red-400 line-through decoration-red-500/50'
									: 'text-zinc-500 group-hover:text-zinc-300'}"
								>{row.title?.user_preferred ??
									row.title?.romaji ??
									row.title?.english ??
									row.title}</span
							>
						</div>
						<div
							class="ml-4 flex shrink-0 items-center gap-2 transition-opacity duration-300 opacity-50 group-hover:opacity-100"
						>
							{#if row.dub}
								<span
									class="rounded-md bg-white/5 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-zinc-400 uppercase transition-colors duration-300 group-hover:text-zinc-300"
									>DUB</span
								>
							{/if}
							<span
								class="rounded-md bg-white/5 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-zinc-400 uppercase transition-colors duration-300 group-hover:text-zinc-300"
								>{row.format ?? 'TV'}</span
							>
							<div
								class="flex items-center gap-1.5 text-zinc-500 transition-colors duration-300 group-hover:text-primary"
							>
								<span class="font-mono text-[11px] font-medium">EP {row.episode_number}</span>
								<svg
									class="size-3 -translate-x-2 fill-current opacity-0 transition duration-300 group-hover:translate-x-0 group-hover:opacity-100"
									viewBox="0 0 24 24"><path d="M8 5v14l11-7z"></path></svg
								>
							</div>
						</div>
					</a>
				{:else}
					<p class="py-6 text-center text-xs text-zinc-500">Nothing scheduled.</p>
				{/each}
			</div>

			<div class="mt-3 flex items-center justify-between border-t border-white/5 pt-3">
				<span class="font-mono text-xs text-zinc-500">{stamp}</span>
				<button
					class="flex cursor-pointer items-center gap-0.5 text-xs font-semibold tracking-wider text-zinc-400 uppercase transition-colors hover:text-primary"
					aria-expanded={expanded}
					onclick={() => (expanded = !expanded)}
				>
					<span>More</span>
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
						class="lucide-icon lucide lucide-chevron-down size-3.5 transition-transform duration-300 {expanded
							? 'rotate-180'
							: ''}"><path d="m6 9 6 6 6-6"></path></svg
					>
				</button>
			</div>
		</div>
	</div>
</div>

{#if modalDay !== null}
	<div
		class="fixed inset-0 z-[120] flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-6"
		role="presentation"
		onclick={(event) => {
			if (event.target === event.currentTarget) modalDay = null;
		}}
	>
		<div
			class="max-h-[80vh] w-full max-w-lg overflow-hidden rounded-t-2xl border border-white/10 bg-[#0b0b0b] shadow-2xl sm:rounded-2xl"
			role="dialog"
			aria-modal="true"
			aria-labelledby="sched-modal-title"
		>
			<div class="flex items-center justify-between border-b border-white/10 px-4 py-3">
				<div>
					<h2 id="sched-modal-title" class="text-sm font-bold tracking-wide text-white uppercase">
						{labels[modalDay]}
						{tileDate(modalDay)}
					</h2>
					<p class="text-[11px] text-zinc-500">{modalRows.length} releases</p>
				</div>
				<button
					type="button"
					class="rounded-md p-1.5 text-zinc-400 transition hover:bg-white/5 hover:text-white"
					aria-label="Close schedule"
					onclick={() => (modalDay = null)}
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						width="18"
						height="18"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg
					>
				</button>
			</div>
			<ul class="max-h-[64vh] overflow-y-auto px-2 py-2">
				{#each modalRows as row (row.key)}
					<li>
						<a
							href="/anime/{row.anime_id}"
							class="flex items-center justify-between gap-3 rounded-lg px-2 py-2 transition hover:bg-white/5"
						>
							<span class="w-11 shrink-0 font-mono text-[12px] text-zinc-500">{clock(row.at)}</span>
							<span class="min-w-0 flex-1 truncate text-sm text-white"
								>{row.title?.user_preferred ?? row.title?.english ?? row.title?.romaji}</span
							>
							<span
								class="shrink-0 rounded bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-400"
							>
								{row.dub ? 'DUB' : 'SUB'} · EP {row.episode_number}
							</span>
						</a>
					</li>
				{:else}
					<li class="px-2 py-6 text-center text-sm text-zinc-500">No releases scheduled.</li>
				{/each}
			</ul>
		</div>
	</div>
{/if}
