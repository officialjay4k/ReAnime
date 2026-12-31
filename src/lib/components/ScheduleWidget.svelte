<script lang="ts">
	import { onMount } from 'svelte';
	import { ui } from '$lib/stores/app.svelte';
	import { localDayKey, localHour, utcHour } from '$lib/time';

	let { days = [], expanded = $bindable(false) }: { days: any[]; expanded?: boolean } = $props();

	const titleText = (title: any) => {
		const t = title ?? {};
		return (
			(ui.romajiTitles
				? t.romaji || t.english
				: t.english || t.romaji || t.native || t.user_preferred) || 'Untitled'
		);
	};

	const now = new Date();
	const weekdayOf = (key: string) => (new Date(`${key}T12:00:00Z`).getUTCDay() + 6) % 7;
	let selected = $state(weekdayOf(now.toISOString().slice(0, 10)));

	function rowsFor(index: number): Row[] {
		const list = (bucketFor(index)?.episodes ?? []) as any[];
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
				delayed: isDelayed(e),
				past: (Date.parse(e.episode_date ?? '') || 0) < Date.now()
			});
		}
		return [...seen.values()].sort((a, b) => (Date.parse(a.at) || 0) - (Date.parse(b.at) || 0));
	}

	const labels = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

	/** Rows regrouped onto the calendar day the header is counting from. */
	const bucketFor = (index: number) => {
		const key = `${dayKey}`;
		const date = new Date(`${key}T12:00:00Z`);
		date.setUTCDate(date.getUTCDate() + index - weekdayOf(key));
		const target = date.toISOString().slice(0, 10);
		const episodes = (days as any[])
			.flatMap((group) => group?.episodes ?? [])
			.filter((row) => localDayKey(row.airing_at ?? row.episode_date) === target);
		return { date: target, episodes };
	};
	const day = $derived(bucketFor(selected));

	// Server markup counts from the stored UTC day; the browser recounts from the
	// viewer's day, which is the pair the reference renders.
	let hydrated = $state(false);
	const utcKey = now.toISOString().slice(0, 10);
	const dayKey = $derived(hydrated ? localDayKey(now) : utcKey);
	const at = (offset: number) => {
		const d = new Date(`${dayKey}T12:00:00Z`);
		d.setUTCDate(d.getUTCDate() + offset);
		return d.getUTCDate();
	};

	const tileDate = (i: number) => at(i - weekdayOf(dayKey));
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
		past: boolean;
	};

	// `delayed-air` is the flag the reference banners; `unaired` is just a future slot.
	const isDelayed = (e: any) => e.airing_status === 'delayed-air';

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
				delayed: isDelayed(e),
				past: (Date.parse(e.episode_date ?? '') || 0) < Date.now()
			});
		}
		return [...seen.values()].sort((a, b) => {
			const ta = Date.parse(a.at) || 0;
			const tb = Date.parse(b.at) || 0;
			if (ta !== tb) return ta - tb;
			return Number(a.dub) - Number(b.dub);
		});
	});

	// The reference writes the stored clock into the server markup and swaps to the
	// viewer's zone after hydration, exactly as the schedule page does.
	onMount(() => {
		hydrated = true;
		selected = weekdayOf(localDayKey(new Date()));
	});
	const clock = (iso: string) => {
		if (!iso) return '13:01';
		const date = new Date(iso);
		if (Number.isNaN(date.getTime())) return '--:--';
		return new Intl.DateTimeFormat('en-GB', {
			hour: '2-digit',
			minute: '2-digit',
			hour12: false,
			timeZone: hydrated ? undefined : 'UTC'
		}).format(date);
	};

	// Upstream renders the first nine releases with the usual 8px rhythm and appends
	// the rest in a `space-y-0` block, so the expanded list is denser.
	const visibleRows = $derived(allRows.slice(0, 9));
	const extraRows = $derived(expanded ? allRows.slice(9) : []);
	const stamp = $derived(
		`${now.toISOString().slice(0, 10).replace(/-/g, '/')} ${now.toTimeString().slice(0, 8)}`
	);
</script>

{#snippet rowLink(row: Row)}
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
		<div class="flex h-full min-w-0 flex-1 items-center gap-0 {row.delayed ? 'opacity-60' : ''}">
			<span
				class="w-12 shrink-0 text-right font-mono text-[12.5px] font-medium transition-colors duration-300 {row.delayed
					? 'text-red-400 line-through decoration-red-500/50'
					: row.past
						? 'text-zinc-600 group-hover:text-primary/80'
						: 'text-zinc-500 group-hover:text-primary'}">{clock(row.at)}</span
			>
			<div class="relative flex h-full w-8 shrink-0 items-center justify-center">
				<div
					class="absolute top-0 bottom-0 left-1/2 -ml-[0.5px] w-[1px] {row.delayed
						? 'bg-white/10'
						: row.past
							? 'bg-primary/40'
							: 'bg-white/10'}"
				></div>
				<div
					class="absolute top-1/2 left-1/2 -mt-[0.5px] -ml-[6px] h-[1px] w-[12px] scale-x-[0.42] transition duration-300 group-hover:scale-x-100 z-10 {row.delayed
						? 'bg-red-500/30 shadow-red-500 group-hover:bg-red-500 group-hover:shadow-[0_0_8px]'
						: row.past
							? 'bg-primary/60 shadow-primary group-hover:bg-primary group-hover:shadow-[0_0_8px]'
							: 'bg-white/20 shadow-primary group-hover:bg-primary group-hover:shadow-[0_0_8px]'}"
				></div>
			</div>
			<span
				data-anime-title=""
				class="truncate text-[13.5px] font-medium transition duration-300 group-hover:translate-x-1 {row.delayed
					? 'text-red-400 line-through decoration-red-500/50'
					: row.past
						? 'text-zinc-500 group-hover:text-zinc-300'
						: 'text-zinc-200 group-hover:text-white'}">{titleText(row.title)}</span
			>
		</div>
		<div class="ml-4 flex shrink-0 items-center gap-2 transition-opacity duration-300">
			{#if row.dub}
				<span
					class="rounded-md bg-sky-400/10 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-sky-300 uppercase"
					>Dub</span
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
{/snippet}

<div
	class="hud-panel c-1asbupe rounded-3xl border border-white/10 bg-white/[0.04] p-4 shadow-2xl backdrop-blur-xl"
>
	<span class="hud-corner hud-corner-tl c-1asbupe" aria-hidden="true" style="display:none"></span>
	<span class="hud-corner hud-corner-br c-1asbupe" aria-hidden="true" style="display:none"></span>
	<span class="hud-vents c-1asbupe" aria-hidden="true" style="display:none"></span>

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
					{#each dayWindow as i, __key (i + ':' + __key)}
						<button
							class="group flex cursor-pointer flex-col items-center gap-1.5 focus:outline-none"
							aria-label="{labels[i]} {tileDate(i)}"
							aria-pressed={i === selected}
							onclick={() => (selected = i)}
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

			<div class="relative min-h-[50px]">
				<div class="space-y-2">
					{#each visibleRows as row, __key (row.key + ':' + __key)}
						{@render rowLink(row)}
					{:else}
						<p class="py-6 text-center text-xs text-zinc-500">Nothing scheduled.</p>
					{/each}
				</div>
				{#if extraRows.length}
					<div class="mt-2 space-y-0">
						{#each extraRows as row, __key (row.key + ':' + __key)}{@render rowLink(row)}{/each}
					</div>
				{/if}
			</div>

			<div class="mt-3 flex items-center justify-between border-t border-white/5 pt-3">
				<span class="font-mono text-xs text-zinc-500">{stamp}</span>
				<button
					class="flex cursor-pointer items-center gap-0.5 text-xs font-semibold tracking-wider text-zinc-400 uppercase transition-colors hover:text-primary"
					aria-expanded={expanded}
					onclick={() => (expanded = !expanded)}
				>
					<span>{expanded ? 'Less' : 'More'}</span>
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
