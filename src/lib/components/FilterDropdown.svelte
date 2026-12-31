<script lang="ts">
	import { onDestroy, onMount, tick } from 'svelte';
	import { menuGlass } from '$lib/glass';

	type MenuKind = 'grid' | 'year' | 'search' | 'search-xl' | 'list';

	let {
		label,
		options = [],
		selected: selectedProp = [],
		excluded: excludedProp = [],
		kind = 'grid',
		placeholder = 'Any',
		searchPlaceholder = 'Search...',
		variant = 'desktop',
		fetcher,
		onchange
	}: {
		label?: string;
		options: string[];
		selected?: string[];
		/** Values the reader blacklisted: an option cycles include, exclude, off. */
		excluded?: string[];
		kind?: MenuKind;
		placeholder?: string;
		searchPlaceholder?: string;
		variant?: 'desktop' | 'mobile';
		/** Loads one page of options from the API, as the original's pickers do. */
		fetcher?: (query: string) => Promise<string[]>;
		onchange: (values: string[], excluded: string[]) => void;
	} = $props();

	let open = $state(false);
	let query = $state('');
	let remote = $state<string[] | null>(null);
	let loadSeq = 0;
	let button = $state<HTMLButtonElement | null>(null);
	let menu = $state<HTMLDivElement | null>(null);
	let pos = $state({ top: 0, left: 0, width: 0 });
	let flipped = $state(false);

	// Multi-select picks apply locally at once and are coalesced into one navigation
	// after a short pause (or immediately on close), so clicking through options
	// never fires a page reload per click. Pending clears once the URL props catch up.
	let pendingSel = $state<string[] | null>(null);
	let pendingExc = $state<string[] | null>(null);
	let flushTimer: ReturnType<typeof setTimeout> | undefined;
	let flushArmed = false;
	const selected = $derived(pendingSel ?? selectedProp);
	const excluded = $derived(pendingExc ?? excludedProp);
	const sameArr = (a: string[], b: string[]) => a.length === b.length && a.every((v, i) => v === b[i]);
	// URL props are the truth. Our own picks clear when the props catch up to
	// them; but if the props move somewhere else first (chip remove, clear-all,
	// undo, back button), the pending pick must not resurrect the removed value
	// on the next flush. Rebase the pending delta onto the new props instead:
	// additions/removals relative to the last-seen props survive, removals made
	// elsewhere stay removed.
	let lastSel = $state<string[]>([...selectedProp]);
	let lastExc = $state<string[]>([...excludedProp]);
	$effect(() => {
		if (sameArr(selectedProp, lastSel) && sameArr(excludedProp, lastExc)) return;
		const prevSel = [...lastSel];
		const prevExc = [...lastExc];
		lastSel = [...selectedProp];
		lastExc = [...excludedProp];
		if (pendingSel === null) return;
		if (sameArr(selectedProp, pendingSel) && sameArr(excludedProp, pendingExc ?? [])) {
			pendingSel = null;
			pendingExc = null;
			clearTimeout(flushTimer);
			flushArmed = false;
			return;
		}
		const curExc = pendingExc ?? [];
		const addedSel = pendingSel.filter((v) => !prevSel.includes(v));
		const removedSel = prevSel.filter((v) => !pendingSel!.includes(v));
		const addedExc = curExc.filter((v) => !prevExc.includes(v));
		const removedExc = prevExc.filter((v) => !curExc.includes(v));
		pendingSel = [
			...selectedProp.filter((v) => !removedSel.includes(v)),
			...addedSel.filter((v) => !selectedProp.includes(v))
		];
		pendingExc = [
			...excludedProp.filter((v) => !removedExc.includes(v)),
			...addedExc.filter((v) => !excludedProp.includes(v))
		];
		if (sameArr(pendingSel, selectedProp) && sameArr(pendingExc, excludedProp)) {
			pendingSel = null;
			pendingExc = null;
			clearTimeout(flushTimer);
			flushArmed = false;
		} else if (!flushArmed) {
			flushPending();
		}
	});
	function flushPending() {
		flushArmed = false;
		clearTimeout(flushTimer);
		if (pendingSel !== null) onchange(pendingSel, pendingExc ?? []);
	}
	function queuePending(sel: string[], exc: string[]) {
		pendingSel = sel;
		pendingExc = exc;
		clearTimeout(flushTimer);
		flushTimer = setTimeout(flushPending, 250);
		flushArmed = true;
	}
	onDestroy(flushPending);

	const multi = $derived(kind === 'grid' || kind === 'search' || kind === 'search-xl');
	const visible = $derived.by(() => {
		const q = query.trim().toLowerCase();
		if (remote) return remote;
		return q ? options.filter((o) => o.toLowerCase().includes(q)) : options;
	});
	const summary = $derived.by(() => {
		if (!selected.length && !excluded.length) return placeholder;
		if (excluded.length && !selected.length) return `Excluded: ${excluded.join(', ')}`;
		if (multi) {
			const labels = selected.map((value) => value);
			return labels.join(', ') + (excluded.length ? ` · Excluded: ${excluded.join(', ')}` : '');
		}
		return selected[0];
	});

	// Every menu in the original shares one panel class; only the body differs.
	const menuClass =
		'w-full overflow-hidden rounded-lg border border-white/[0.08] bg-[#0a0a0a]/98 shadow-2xl backdrop-blur-2xl';

	function place() {
		if (!button) return;
		const r = button.getBoundingClientRect();
		const vw = window.innerWidth;
		const width = Math.min(r.width, vw - 16);
		const left = Math.max(8, Math.min(r.left, vw - width - 8));
		// The panel keeps its own `mt-2`; four more pixels lands it where the original sits.
		let top = r.bottom + 4;
		flipped = false;
		const mh = menu?.offsetHeight ?? 0;
		if (mh > 0 && top + mh + 8 > window.innerHeight && r.top - mh - 8 > 0) {
			top = r.top - mh - 4;
			flipped = true;
		}
		pos = { top, left, width };
	}

	async function load(q: string) {
		if (!fetcher) return;
		const seq = ++loadSeq;
		try {
			const values = await fetcher(q);
			if (seq === loadSeq) remote = values;
		} catch {
			if (seq === loadSeq) remote = [];
		}
	}

	let debounce: ReturnType<typeof setTimeout> | undefined;

	function onQueryInput(value: string) {
		query = value;
		if (!fetcher) return;
		clearTimeout(debounce);
		debounce = setTimeout(() => load(value), 180);
	}

	async function toggle() {
		if (open) flushPending();
		open = !open;
		query = '';
		if (open) {
			if (fetcher) void load('');
			place();
			await tick();
			place();
			if (kind === 'search' || kind === 'search-xl' || kind === 'year') {
				menu?.querySelector<HTMLInputElement>('input[type="text"]')?.focus();
			}
		}
	}

	function pick(value: string) {
		if (multi) {
			// One option, three states: include (check), exclude (dash), off.
			// Applied locally now; the navigation is coalesced by queuePending.
			if (selected.includes(value)) {
				queuePending(
					selected.filter((v) => v !== value),
					[...excluded, value]
				);
			} else if (excluded.includes(value)) {
				queuePending(
					selected,
					excluded.filter((v) => v !== value)
				);
			} else {
				queuePending([...selected, value], excluded);
			}
			return;
		}
		// The single-select menus lead with their "Any ..." row, which clears.
		const isAny = kind === 'list' && value === options[0];
		onchange(isAny || selected.includes(value) ? [] : [value], []);
		flushPending();
			open = false;
	}
	/** The browser paints the excluded bar once `indeterminate` is set. */
	function mixed(node: HTMLInputElement, value: boolean) {
		node.indeterminate = value;
		return {
			update(next: boolean) {
				node.indeterminate = next;
			}
		};
	}

	function onDocumentPointer(event: PointerEvent) {
		if (!open) return;
		const target = event.target as Node;
		if (menu?.contains(target) || button?.contains(target)) return;
		flushPending();
			open = false;
	}

	function onKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && open) {
			flushPending();
			open = false;
			button?.focus();
		}
	}

	const chevron =
		'M104.704 338.752a64 64 0 0 1 90.496 0l316.8 316.8l316.8-316.8a64 64 0 0 1 90.496 90.496L557.248 791.296a64 64 0 0 1-90.496 0L104.704 429.248a64 64 0 0 1 0-90.496';

onMount(() => {
	const onScrollCapture = () => {
		if (open) place();
	};
	window.addEventListener('scroll', onScrollCapture, { capture: true, passive: true });
	return () => window.removeEventListener('scroll', onScrollCapture, true);
});
</script>

<svelte:window
	onpointerdown={onDocumentPointer}
	onkeydown={onKeydown}
	onresize={() => open && place()}
/>

{#if label}
	<div class="c-1lw77zl mb-1 text-lg font-semibold">{label}</div>
{/if}
<button
	bind:this={button}
	type="button"
	class={variant === 'desktop'
		? 'dropdown-button c-1lw77zl flex w-full items-center justify-between rounded-[10px] border border-transparent bg-zinc-900 py-2.5 pr-3 pl-3 text-sm font-medium text-gray-300 transition duration-200 focus:outline-none hover:bg-zinc-800'
		: 'dropdown-button c-1lw77zl flex w-full items-center justify-between rounded-lg border border-white/5 bg-[#141414] px-3 py-2.5 text-sm font-medium text-gray-300 transition-colors focus:outline-none hover:bg-[#1a1a1a]'}
	aria-expanded={open}
	aria-haspopup="true"
	onclick={toggle}
>
	{#if variant === 'desktop'}
		<span class="c-1lw77zl mr-0.5 line-clamp-1">{summary}</span>
		<svg
			xmlns="http://www.w3.org/2000/svg"
			class="c-1lw77zl transition-transform duration-300 {open ? 'rotate-180' : ''}"
			width="1em"
			height="1em"
			viewBox="0 0 1024 1024"
			aria-hidden="true"><path fill="currentColor" d={chevron} class="c-1lw77zl"></path></svg
		>
	{:else}
		<span class="c-1lw77zl line-clamp-1">{summary}</span>
		<div class="c-1lw77zl flex items-center gap-1.5 text-white/50">
			<svg
				xmlns="http://www.w3.org/2000/svg"
				class="c-1lw77zl transition-transform duration-300 {open ? 'rotate-180' : ''}"
				width="1em"
				height="1em"
				viewBox="0 0 1024 1024"
				aria-hidden="true"><path fill="currentColor" d={chevron} class="c-1lw77zl"></path></svg
			>
		</div>
	{/if}
</button>

{#if open}
	<div
		bind:this={menu}
		{@attach menuGlass({ radius: 8 })} class="lg-frost dropdown-menu fd-menu-in c-1lw77zl z-[9999] {kind === 'list' ? '' : 'mt-2'} {menuClass}"
		style="position: fixed; top: {pos.top}px; left: {pos.left}px; width: {pos.width}px; transform-origin: {flipped ? 'bottom left' : 'top left'};"
	>
		<div
			class="c-1lw77zl absolute top-0 right-0 left-0 z-10 h-1 w-full bg-gradient-to-r from-primary/60 via-primary to-primary/60"
		></div>

		{#if kind === 'grid'}
			<div class="c-1lw77zl grid max-h-80 grid-cols-1 gap-3 overflow-y-auto p-4">
				{#each visible as option, __key (option + ':' + __key)}
					<label class="c-1lw77zl group flex cursor-pointer items-center space-x-3">
						<input
							type="checkbox"
							title=""
							checked={selected.includes(option)}
							onchange={() => pick(option)}
							class="custom-checkbox c-1lw77zl size-4 rounded border-gray-600 bg-gray-800 text-primary"
										class:is-excluded={excluded.includes(option)}
										use:mixed={excluded.includes(option)}
						/>
						<span
							class="c-1lw77zl text-sm font-medium text-gray-400 transition-colors group-hover:text-white"
							>{option}</span
						>
					</label>
				{/each}
			</div>
		{:else if kind === 'year'}
			<div class="c-1lw77zl p-4">
				<input
					type="text"
					bind:value={query}
					oninput={(event) => onQueryInput(event.currentTarget.value)}
					placeholder={searchPlaceholder}
					class="search-input c-1lw77zl mb-3 w-full rounded-lg border border-gray-600/50 bg-gray-800/50 px-3 py-2 text-sm text-white placeholder-gray-400 transition-colors duration-200 focus:outline-none"
				/>
				<div class="c-1lw77zl grid max-h-48 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
					{#each visible as option, __key (option + ':' + __key)}
						<button
							type="button"
							onclick={() => pick(option)}
							class="c-1lw77zl rounded-md px-2 py-1.5 text-left text-sm font-medium transition-colors hover:bg-white/10 hover:text-white {selected.includes(
								option
							)
								? 'bg-primary/10 text-primary'
								: 'text-gray-400'}">{option}</button
						>
					{/each}
				</div>
			</div>
		{:else if kind === 'search' || kind === 'search-xl'}
			<div class="c-1lw77zl p-3 pb-0">
				<input
					type="text"
					bind:value={query}
					oninput={(event) => onQueryInput(event.currentTarget.value)}
					placeholder={searchPlaceholder}
					class="search-input c-1lw77zl mb-2 w-full rounded-lg border {kind === 'search-xl'
						? 'border-white/10 bg-white/5 placeholder-gray-500'
						: 'border-gray-600/50 bg-gray-800/50 placeholder-gray-400'} px-3 py-2 text-sm text-white transition-colors duration-200 focus:border-primary/50 focus:outline-none"
				/>
			</div>
			<div class="c-1lw77zl flex max-h-72 flex-col gap-3 overflow-y-auto p-3 pt-1">
				{#each visible as option, __key (option + ':' + __key)}
					<label class="c-1lw77zl group flex cursor-pointer items-center space-x-2">
						<input
							type="checkbox"
							title=""
							checked={selected.includes(option)}
							onchange={() => pick(option)}
							class="custom-checkbox c-1lw77zl rounded border-gray-600 bg-gray-800 text-primary"
							class:is-excluded={excluded.includes(option)}
							use:mixed={excluded.includes(option)}
						/>
						<span
							class="c-1lw77zl text-sm text-gray-300 transition-colors duration-150 group-hover:text-white"
							>{option}</span
						>
					</label>
				{/each}
			</div>
		{:else}
			{#each options as option, __key (option + ':' + __key)}
				<button
					type="button"
					onclick={() => pick(option)}
					class="c-1lw77zl w-full rounded-md px-3 py-2 text-left text-sm font-medium transition-colors hover:bg-white/10 hover:text-white {selected.includes(
						option
					)
						? 'bg-primary/10 text-primary'
						: 'text-gray-400'}">{option}</button
				>
			{/each}
		{/if}
	</div>
{/if}

<style>
	.fd-menu-in {
		animation: fd-in 0.18s cubic-bezier(0.16, 1, 0.3, 1);
	}
	@keyframes fd-in {
		from {
			opacity: 0;
			transform: translateY(-6px) scale(0.98);
		}
		to {
			opacity: 1;
			transform: translateY(0) scale(1);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.fd-menu-in {
			animation: none;
		}
	}
</style>
