<script lang="ts">
	import { page } from '$app/state';
	import { goto, invalidateAll } from '$app/navigation';
	import { post } from '$lib/api';
	import { session } from '$lib/stores/session.svelte';
	import { toasts } from '$lib/stores/app.svelte';
	import { platePhase } from '$lib/nameplates';
	import '$lib/vendor/RankedName.BGe71cyZ.css';
	import '$lib/vendor/reanime-plates.css';
	import '$lib/vendor/AvatarFrame.BkaCuedQ.css';
	import '$lib/vendor/ProfileEffectPreview.DSvP6Cyx.css';
	import '$lib/vendor/shop-page.css';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
	import ProfileEffect from '$lib/components/ProfileEffect.svelte';
	import CreditIcon from '$lib/components/CreditIcon.svelte';

	type Item = {
		type: 'frame' | 'nameplate' | 'profile_effect' | 'boost';
		id: string;
		name: string;
		description: string;
		price: number;
		rarity?: string;
		claims?: number;
		seasonId?: string;
		brand?: string;
		front?: boolean;
		image?: string | null;
	};
	type Category = {
		type: string;
		seasonId?: string;
		name: string;
		description: string;
		badge: string;
		items: Item[];
	};

	const data = $derived(page.data as any);
	const payload = $derived(data.shop ?? { categories: [], seasons: [] });
	const categories = $derived<Category[]>((payload.categories ?? []) as Category[]);
	const all = $derived<Item[]>(
		categories
			.flatMap((c) => c.items)
			.filter(
				(i) => i.rarity !== 'limited' || ((payload.owned ?? []) as any[]).some((o) => o.id === i.id)
			)
	);
	const owned = $derived<string[]>(((payload.owned ?? []) as any[]).map((o) => o.id));
	const wallet = $derived<any>(payload.wallet ?? null);
	// Wearing something should feel instant. The server answer is the truth, but a
	// click that waits for a round-trip before the pill flips reads as broken, so a
	// local override sits on top and is rolled back if the write fails.
	let optimisticEquip = $state<Record<string, string>>({});
	const equipped = $derived<Record<string, string>>({
		...(payload.equipped ?? {}),
		...optimisticEquip
	});

	let filter = $state('all');
	let hovered = $state('');
	let query = $state('');
	let now = $state(Date.now());

	// The reference's preview draws the member's own name, sized to it and phased
	// from it, so the shop shows the plate the way the feed will.
	const previewName = $derived(session.user?.username ?? 'Your name');
	const previewPhase = $derived(platePhase(previewName));

	$effect(() => {
		const id = setInterval(() => (now = Date.now()), 60_000);
		return () => clearInterval(id);
	});

	const TYPE_LABEL: Record<string, string> = {
		frame: 'Frames',
		nameplate: 'Nameplates',
		profile_effect: 'Effects',
		boost: 'Boosts'
	};

	const tabs = $derived([
		{ id: 'all', label: 'All Items', count: all.length, seasonId: '', type: '' },
		...categories.map((c) => ({
			id: `${c.seasonId ?? c.type}:${c.type}`,
			label:
				c.seasonId && c.seasonId !== c.type && c.seasonId !== 'v1'
					? `${categoryLabel(c)} ${TYPE_LABEL[c.type] ?? c.type}`
					: (TYPE_LABEL[c.type] ?? c.name),
			count: c.items.length,
			seasonId: c.seasonId ?? c.type,
			type: c.type
		}))
	]);

	const activeTab = $derived(tabs.find((t) => t.id === filter));
	const items = $derived(
		all.filter(
			(i) =>
				(filter === 'all' || (i.seasonId === activeTab?.seasonId && i.type === activeTab?.type)) &&
				(!query || `${i.name} ${i.description}`.toLowerCase().includes(query.toLowerCase()))
		)
	);

	const countdownTo = (endIso: string) => {
		const ms = Math.max(0, Date.parse(endIso) - now);
		const d = Math.floor(ms / 86_400_000);
		const h = Math.floor((ms % 86_400_000) / 3_600_000);
		const m = Math.floor((ms % 3_600_000) / 60_000);
		return `${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
	};

	const liveSeasons = $derived(
		((payload.seasons ?? []) as any[]).filter(
			(s) => (s.status === 'live' || s.status === 'active') && s.endsAt
		)
	);

	// The reference names a shelf after the season it belongs to ("Christmas 2026")
	// and leaves the rest at their type name, which the slugs reproduce.
	const categoryLabel = (c: {
		type: string;
		seasonId?: string;
		name: string;
		items: { seasonId?: string }[];
	}) => {
		const slugs = new Set(
			c.items.map((i) => i.seasonId ?? c.seasonId).filter((s): s is string => Boolean(s))
		);
		const slug = slugs.size === 1 ? [...slugs][0] : undefined;
		if (!slug || slug === 'v1' || slug.replace(/-/g, '_') === c.type) return c.name;
		return slug
			.split('-')
			.map((word) => (/^\d+$/.test(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)))
			.join(' ');
	};

	const RARITY: Record<string, { label: string } & Record<string, string>> = {
		ultra_mythic: {
			label: 'ULTRA MYTHIC',
			glow: 'rgba(244, 63, 94, 0.45)',
			halo: 'radial-gradient(circle at 50% 50%, rgba(244, 63, 94, 0.3) 0%, rgba(245, 158, 11, 0.12) 48%, transparent 72%)',
			rimHover: 'rgba(251, 113, 133, 0.8)',
			badgeBg: 'linear-gradient(135deg, #ffe4e6 0%, #f43f5e 50%, #f59e0b 100%)',
			badgeText: '#1a0407',
			badgeBorder: 'rgba(255, 228, 230, 0.75)',
			badgeShadow: '0 2px 12px rgba(244, 63, 94, 0.45)',
			buttonBg: 'linear-gradient(135deg, #fb7185, #f59e0b)',
			buttonHover: 'linear-gradient(135deg, #f43f5e, #d97706)',
			buttonText: '#1a0407',
			buttonShadow: '0 4px 14px rgba(244, 63, 94, 0.4)'
		},
		mythic: {
			label: 'MYTHIC',
			glow: 'rgba(251, 191, 36, 0.4)',
			halo: 'radial-gradient(circle at 50% 50%, rgba(251, 191, 36, 0.28) 0%, rgba(245, 158, 11, 0.1) 48%, transparent 72%)',
			rimHover: 'rgba(251, 191, 36, 0.75)',
			badgeBg: 'linear-gradient(135deg, #fef08a 0%, #f59e0b 55%, #b45309 100%)',
			badgeText: '#181002',
			badgeBorder: 'rgba(254, 240, 138, 0.7)',
			badgeShadow: '0 2px 10px rgba(245, 158, 11, 0.4)',
			buttonBg: 'linear-gradient(135deg, #fbbf24, #f59e0b)',
			buttonHover: 'linear-gradient(135deg, #f59e0b, #d97706)',
			buttonText: '#181002',
			buttonShadow: '0 4px 14px rgba(245, 158, 11, 0.35)'
		},
		legendary: {
			label: 'LEGENDARY',
			glow: 'rgba(168, 85, 247, 0.4)',
			halo: 'radial-gradient(circle at 50% 50%, rgba(168, 85, 247, 0.28) 0%, rgba(139, 92, 246, 0.1) 48%, transparent 72%)',
			rimHover: 'rgba(192, 132, 252, 0.75)',
			badgeBg: 'linear-gradient(135deg, #e9d5ff 0%, #a855f7 55%, #6b21a8 100%)',
			badgeText: '#ffffff',
			badgeBorder: 'rgba(233, 213, 255, 0.55)',
			badgeShadow: '0 2px 10px rgba(168, 85, 247, 0.4)',
			buttonBg: 'linear-gradient(135deg, #a855f7, #8b5cf6)',
			buttonHover: 'linear-gradient(135deg, #8b5cf6, #7c3aed)',
			buttonText: '#ffffff',
			buttonShadow: '0 4px 14px rgba(168, 85, 247, 0.35)'
		},
		rare: {
			label: 'RARE',
			glow: 'rgba(59, 130, 246, 0.35)',
			halo: 'radial-gradient(circle at 50% 50%, rgba(59, 130, 246, 0.25) 0%, rgba(37, 99, 235, 0.1) 48%, transparent 72%)',
			rimHover: 'rgba(96, 165, 250, 0.7)',
			badgeBg: 'linear-gradient(135deg, #bae6fd 0%, #3b82f6 55%, #1d4ed8 100%)',
			badgeText: '#ffffff',
			badgeBorder: 'rgba(186, 230, 253, 0.55)',
			badgeShadow: '0 2px 10px rgba(59, 130, 246, 0.35)',
			buttonBg: 'linear-gradient(135deg, #3b82f6, #2563eb)',
			buttonHover: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
			buttonText: '#ffffff',
			buttonShadow: '0 4px 14px rgba(59, 130, 246, 0.3)'
		},
		limited: {
			label: 'LIMITED',
			glow: 'rgba(251, 191, 36, 0.35)',
			halo: 'radial-gradient(circle at 50% 50%, rgba(251, 191, 36, 0.25) 0%, rgba(168, 85, 247, 0.12) 48%, transparent 72%)',
			rimHover: 'rgba(251, 191, 36, 0.75)',
			badgeBg: 'linear-gradient(135deg, #fef3c7 0%, #fbbf24 50%, #a855f7 100%)',
			badgeText: '#1a0b02',
			badgeBorder: 'rgba(254, 243, 199, 0.7)',
			badgeShadow: '0 2px 10px rgba(251, 191, 36, 0.45)',
			buttonBg: 'linear-gradient(135deg, #fbbf24, #a855f7)',
			buttonHover: 'linear-gradient(135deg, #f59e0b, #8b5cf6)',
			buttonText: '#1a0b02',
			buttonShadow: '0 4px 14px rgba(168, 85, 247, 0.35)'
		},
		common: {
			label: 'COMMON',
			glow: 'rgba(255, 255, 255, 0.08)',
			halo: 'radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.06) 0%, transparent 68%)',
			rimHover: 'rgba(255, 255, 255, 0.3)',
			badgeBg: 'rgba(255, 255, 255, 0.1)',
			badgeText: '#9ca3af',
			badgeBorder: 'rgba(255, 255, 255, 0.15)',
			badgeShadow: 'none',
			buttonBg: 'rgba(255, 255, 255, 0.92)',
			buttonHover: '#ffffff',
			buttonText: '#0f172a',
			buttonShadow: '0 4px 12px rgba(0, 0, 0, 0.4)'
		}
	};

	const themeOf = (item: Item) => RARITY[(item.rarity ?? 'common').toLowerCase()] ?? RARITY.common;
	const varsOf = (item: Item) => {
		const t = themeOf(item);
		return `--glow: ${t.glow}; --halo: ${t.halo}; --rim-hover: ${t.rimHover}; --badge-bg: ${t.badgeBg}; --badge-text: ${t.badgeText}; --badge-border: ${t.badgeBorder}; --badge-shadow: ${t.badgeShadow}; --btn-bg: ${t.buttonBg}; --btn-hover: ${t.buttonHover}; --btn-text: ${t.buttonText}; --btn-shadow: ${t.buttonShadow};`;
	};

	const shopImage = (src: string | null | undefined) =>
		src?.includes('/shop-frames/')
			? src.replace('/shop-frames/', '/shop-frames/thumbs/').replace(/\.(png|gif)$/i, '.webp')
			: src;

	const compact = (n: number) =>
		n >= 1e6
			? `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M`
			: n >= 1e3
				? `${(n / 1e3).toFixed(1).replace(/\.0$/, '')}K`
				: String(n);

	const slotOf = (t: Item['type']) =>
		t === 'nameplate'
			? 'nameplate'
			: t === 'profile_effect'
				? 'effect'
				: t === 'frame'
					? 'frame'
					: '';
	const isOwned = (item: Item) => owned.includes(item.id);
	const isEquipped = (item: Item) => {
		const slot = slotOf(item.type);
		return slot ? (equipped as any)[slot] === item.id : false;
	};
	const collectionOf = (item: Item) => {
		const category = categories.find((c) => c.items.some((i) => i.id === item.id));
		return category ? categoryLabel(category) : '';
	};
	const equipLabel = (item: Item) =>
		item.type === 'nameplate'
			? 'Equip Nameplate'
			: item.type === 'profile_effect'
				? 'Equip Effect'
				: 'Equip Frame';

	const actionLabel = (item: Item) =>
		isEquipped(item)
			? 'Currently Wearing'
			: isOwned(item)
				? equipLabel(item)
				: session.user
					? `Claim · ${compact(item.price)} Credits`
					: 'Sign in to claim';

	const pillLabel = (item: Item) =>
		isEquipped(item)
			? 'Currently Wearing'
			: isOwned(item)
				? equipLabel(item)
				: item.price <= 0
					? 'Limited edition'
					: `Claim • ${compact(item.price)} Credits`;

	let busy = $state<string | null>(null);

	async function buy(item: Item) {
		if (!session.user) return toasts.push('Sign in to claim', 'error');
		if (item.price <= 0 && !isOwned(item)) {
			return toasts.push('Limited item', 'This item is not purchasable.', 'error');
		}
		if (isOwned(item)) {
			const field =
				item.type === 'nameplate'
					? 'nameplate'
					: item.type === 'profile_effect'
						? 'profileEffect'
						: 'avatarFrame';
			const slot = slotOf(item.type);
			const previous = slot ? equipped[slot] : undefined;
			if (slot) optimisticEquip[slot] = item.id;
			const res = await fetch('/api/v1/user', {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ [field]: item.id })
			}).catch(() => null);
			// A failed request and no request at all are the same failure here: the
			// cosmetic is not on the account, so the pill must go back.
			if (!res || !res.ok) {
				if (slot) {
					if (previous) optimisticEquip[slot] = previous;
					else delete optimisticEquip[slot];
				}
				toasts.push('Could not equip that item', 'error');
				return;
			}
			await invalidateAll();
			toasts.push(`Now wearing ${item.name}`, 'success');
			return;
		}
		busy = item.id;
		const res = await post<{ success?: boolean; message?: string }>('/api/v1/user/shop/claim', {
			type: item.type,
			id: item.id
		}).catch(() => null);
		busy = null;
		if (res?.success) {
			toasts.push(`${item.name} claimed`, 'success');
			await invalidateAll();
		} else {
			toasts.push(res?.message ?? 'Could not claim that item', 'error');
		}
	}

	// A paid claim asks first; equipping something already owned does not.
	let previewItem = $state<Item | null>(null);
	let confirmItem = $state<Item | null>(null);
	let confirmOpen = $state(false);

	function claim(item: Item) {
		if (!session.user) return toasts.push('Sign in to claim', 'error');
		if (isOwned(item)) return void buy(item);
		confirmItem = item;
		confirmOpen = true;
	}
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && (previewItem = null)} />

<svelte:head>
	<title>Shop | Re:ANIME</title>
</svelte:head>

<ConfirmDialog
	open={confirmOpen}
	title={confirmItem ? `Buy ${confirmItem.name}` : 'Buy item'}
	message={confirmItem
		? `This costs ${compact(confirmItem.price)} Credits. You have ${compact(wallet?.available ?? 0)}.`
		: ''}
	confirmLabel="Buy"
	onconfirm={() => {
		const item = confirmItem;
		confirmOpen = false;
		confirmItem = null;
		if (item) void buy(item);
	}}
	oncancel={() => {
		confirmOpen = false;
		confirmItem = null;
	}}
/>

<div class="relative sb-bleed-bg min-h-screen bg-[#070707] text-white">
	<div
		class="relative sb-bleed sb-bleed-bg -mt-16 h-56 w-full overflow-hidden border-b border-white/5 bg-[#0a0a0a] pt-16 sm:h-68"
	>
		<div class="sb-bleed-layer pointer-events-none absolute inset-0 z-0">
			<div
				class="hero-blur-layer absolute c-1qlqogc"
				style="background-image: url(/rover-blur.webp); opacity: 0.22;"
			></div>
			<div
				class="absolute inset-0 bg-gradient-to-t from-[#070707] via-[#070707]/60 to-transparent"
			></div>
		</div>
		<div
			class="animate-fade-in-up absolute inset-x-0 bottom-0 z-10 mx-auto flex max-w-7xl items-end justify-center p-4 sm:p-6 md:px-8"
			style="animation-delay: 100ms;"
		>
			<div class="text-center">
				<h1
					class="mb-1 text-3xl font-extrabold tracking-tight text-white drop-shadow-md sm:text-4xl"
				>
					Shop
				</h1>
				<p class="text-xs font-medium text-gray-400 sm:text-sm">
					Spend your Credits on exclusive avatar frames, collectibles and more
				</p>
			</div>
		</div>
	</div>

	<div
		class="animate-fade-in relative z-20 border-b border-white/5 bg-[#0a0a0a]/30 py-4"
		style="animation-delay: 200ms;"
	>
		<div
			class="mx-auto flex max-w-7xl flex-col gap-4 px-4 sm:px-6 md:px-8 lg:flex-row lg:items-center lg:justify-between"
		>
			<div class="relative w-full lg:w-[280px]">
				<div class="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3">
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
						class="lucide-icon lucide lucide-search h-4 w-4 text-gray-400"
						><path d="m21 21-4.34-4.34" /><circle cx="11" cy="11" r="8" /></svg
					>
				</div>
				<input
					class="block w-full rounded-md border border-white/10 bg-[#141414] px-4 py-2 ps-9 pe-9 text-sm font-medium text-gray-200 placeholder-gray-500 shadow-sm transition-colors hover:border-white/20 focus:border-white/25 focus:ring-0 focus:outline-none"
					placeholder="Search the shop..."
					autocomplete="off"
					type="search"
					bind:value={query}
				/>
			</div>
			<div class="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:gap-3 lg:contents">
				<div
					role="tablist"
					aria-label="Categories"
					class="no-scrollbar flex min-w-0 flex-1 touch-pan-y items-center gap-1.5 overflow-x-auto py-1 select-none lg:flex-none"
					style="cursor: grab;"
				>
					{#each tabs as tab}
						<button
							type="button"
							role="tab"
							aria-selected={filter === tab.id}
							class="rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors {filter ===
							tab.id
								? 'border border-white/10 bg-white/15 text-white shadow-sm'
								: 'border border-white/5 bg-[#141414] text-gray-400 hover:bg-white/5 hover:text-white'}"
							onclick={() => (filter = tab.id)}
						>
							{tab.label}
							<span class="ml-1 text-[10px] opacity-80">({tab.count})</span>
						</button>
					{/each}
				</div>
				<div class="flex shrink-0 items-center justify-end gap-2">
					<a
						href="/xp"
						class="flex items-center gap-2.5 rounded-md border border-white/10 bg-[#141414] px-3.5 py-1.5 text-xs font-medium text-gray-300 transition-colors hover:border-white/20 hover:text-white"
						title="View your XP and Credits earnings"
					>
						<div
							class="flex items-center justify-center rounded-full bg-amber-400/10 p-1 text-amber-400"
						>
							<CreditIcon size={14} />
						</div>
						<div class="flex items-center gap-1.5">
							<span class="text-gray-400">Balance:</span>
							{#if session.user}
								<span class="font-bold text-primary">{compact(wallet?.available ?? 0)}</span>
							{:else}
								<button
									type="button"
									class="-my-1 inline-flex min-h-6 items-center font-bold text-primary hover:underline"
									onclick={() => goto('/?auth=login')}>Sign in</button
								>
							{/if}
						</div>
					</a>
					<a
						href="/guides/credits"
						class="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/10 bg-[#141414] text-gray-400 transition-colors select-none hover:border-white/20 hover:text-white"
						title="What is Credits?"
						aria-label="What is Credits?"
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
							class="lucide-icon lucide lucide-circle-question-mark h-4 w-4"
							><circle cx="12" cy="12" r="10" /><path
								d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"
							/><path d="M12 17h.01" /></svg
						>
					</a>
				</div>
			</div>
		</div>
	</div>

	<div class="mx-auto min-h-screen max-w-7xl px-4 py-8 sm:px-6 md:px-8">
		<div class="mb-5 flex items-center justify-between text-xs text-gray-400">
			<div>
				<span class="font-semibold text-white">{items.length}</span>
				<span>items available</span>
				{#if filter !== 'all'}
					<span>in</span>
					<span class="font-semibold text-primary capitalize"
						>{tabs.find((t) => t.id === filter)?.label ?? ''}</span
					>
				{/if}
			</div>
			<div class="flex items-center gap-3 text-right">
				{#if filter !== 'all' || query}
					<button
						type="button"
						class="text-xs text-primary transition-colors hover:underline"
						onclick={() => {
							filter = 'all';
							query = '';
						}}>Reset filters</button
					>
				{/if}

				<span></span>
				<span></span>
			</div>
		</div>

		<h2 class="sr-only">{tabs.find((t) => t.id === filter)?.label ?? 'All items'}</h2>

		<div
			class="grid grid-cols-2 gap-3.5 sm:grid-cols-[repeat(auto-fill,minmax(145px,1fr))] sm:gap-4 md:grid-cols-[repeat(auto-fill,minmax(160px,1fr))] xl:grid-cols-[repeat(auto-fill,minmax(175px,1fr))]"
		>
			{#each items as item, __key (`${item.type}:${item.id}` + ':' + __key)}
				<div class="shop-card-wrapper relative c-1day7zy" style={varsOf(item)}>
					<div
						class="shop-card group c-1day7zy"
						tabindex="0"
						role="button"
						onmouseenter={() => (hovered = item.id)}
						onmouseleave={() => (hovered = '')}
						onclick={() => claim(item)}
						onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && claim(item)}
					>
						<div class="image-container c-1day7zy" aria-hidden="true">
							{#if item.image}<img
									src={shopImage(item.image)}
									alt=""
									class="absolute inset-0 size-full object-contain p-2"
									onerror={(e) =>
										((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')}
								/>{/if}
							<div class="glass-bg c-1day7zy"></div>
							<div class="rarity-halo c-1day7zy" aria-hidden="true"></div>
							<div class="specular-line c-1day7zy" aria-hidden="true"></div>
							{#if item.price > 0}
								<div class="price-pill c-1day7zy">
									<CreditIcon size={14} />
									<span class="price-num c-1day7zy">{compact(item.price)}</span>
								</div>
							{/if}
							{#if item.rarity && item.rarity !== 'common'}
								<div class="rarity-badge c-1day7zy">{themeOf(item).label}</div>
							{/if}
							<div class="preview-stage c-1day7zy">
								{#if item.type === 'nameplate'}
									<div
										class="plate-preview c-1day7zy"
										style={`--len: ${Math.max(previewName.length, 4)};`}
									>
										<span
											class="rn rn-th rn-th-{item.id.replace(/^plate_/, '')} c-xiyvjy"
											data-name={previewName}
											style={`--rn-color: #cbd5e1; --rn-delay: ${previewPhase};`}
										>
											<span class="rn-bg c-xiyvjy" data-name={previewName} aria-hidden="true"
											></span>
											<span class="rn-t c-xiyvjy" data-name={previewName}
												><span class="rn-f c-xiyvjy" data-name={previewName} aria-hidden="true"
												></span>{previewName}</span
											>
										</span>
									</div>
								{:else if item.type === 'profile_effect'}
									<div class="effect-preview c-1day7zy">
										<ProfileEffect
											id={item.id.replace(/^fx_/, '')}
											layer="banner"
											paused={hovered !== item.id}
										/>
									</div>
								{:else}
									<div class="frame-preview c-1day7zy">
										<img
											src="/rover.jpg"
											alt=""
											class="frame-preview-pfp c-1day7zy"
											loading="eager"
										/>
										{#if item.type === 'frame' && item.image}
											<!-- Boosts are consumables and have no artwork, so only frames ask
											     the CDN for an avatar decoration. -->
											<img
												alt=""
												draggable="false"
												loading="eager"
												src={shopImage(item.image) || `/shop-frames/${item.id}.png`}
												onerror={(e) =>
													((e.currentTarget as HTMLImageElement).style.visibility = 'hidden')}
												class="avatar-frame-overlay c-sp3d7k"
												style="z-index: 0;"
											/>
										{/if}
									</div>
								{/if}
							</div>
							{#if isEquipped(item)}
								<div class="state-pill is-equipped c-1day7zy">
									<span>Wearing</span>
								</div>
							{:else if isOwned(item)}
								<div class="state-pill is-owned c-1day7zy">
									<span>Owned</span>
								</div>
							{:else if item.claims}
								<div class="state-pill is-claims c-1day7zy">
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
										class="lucide-icon lucide lucide-users badge-icon"
										><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><path
											d="M16 3.128a4 4 0 0 1 0 7.744"
										/><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><circle cx="9" cy="7" r="4" /></svg
									>
									<span>{compact(item.claims)}</span>
								</div>
							{/if}
							<div class="hover-overlay c-1day7zy">
								<div
									class="action-pill c-1day7zy"
									class:is-equipped={isEquipped(item)}
									class:is-owned={isOwned(item)}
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
										class="lucide-icon lucide lucide-shopping-cart pill-icon"
										><circle cx="8" cy="21" r="1" /><circle cx="19" cy="21" r="1" /><path
											d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"
										/></svg
									>
									<span>{pillLabel(item)}</span>
								</div>
							</div>
						</div>
						<div class="content-section c-1day7zy">
							<h3 class="title c-1day7zy" title={item.description}>{item.name}</h3>
							<span class="sr-only">{actionLabel(item)}</span>
							<div class="metadata-row c-1day7zy" aria-hidden="true">
								<span class="metadata-item c-1day7zy">{compact(item.price)} Credits</span>
								<span class="metadata-sep c-1day7zy">•</span>
								<span class="metadata-item capitalize c-1day7zy">{collectionOf(item)}</span>
							</div>
						</div>
					</div>
				</div>
			{:else}
				<p
					class="col-span-full rounded-lg border border-white/[0.08] bg-white/[0.02] px-4 py-10 text-center text-sm text-zinc-500"
				>
					{query || filter !== 'all'
						? 'Nothing on the shelves matches that filter.'
						: 'The store is empty. An admin can stock it from the admin page.'}
				</p>
			{/each}
		</div>
	</div>

	{#if previewItem}
		<div
			class="fixed inset-0 z-[9999] grid place-items-center bg-black/80 p-4 backdrop-blur-md"
			role="presentation"
			onclick={(e) => e.target === e.currentTarget && (previewItem = null)}
		>
			<div
				class="relative w-full max-w-5xl overflow-hidden rounded-2xl border border-white/15 bg-[#0b0b0d] p-5 shadow-2xl"
				role="dialog"
				aria-modal="true"
				aria-label={previewItem.name}
			>
				<button
					type="button"
					class="absolute right-3 top-3 z-10 grid h-8 w-8 place-items-center rounded-full bg-black/70 text-white"
					aria-label="Close preview"
					onclick={() => (previewItem = null)}>×</button
				>
				<div
					class="relative grid min-h-[280px] place-items-center overflow-hidden rounded-xl border border-white/10 bg-[#111] p-6"
				>
					{#if previewItem.type === 'frame' && previewItem.image}
						<img
							src={shopImage(previewItem.image)}
							alt={previewItem.name}
							class="max-h-[420px] w-auto max-w-full object-contain"
						/>
					{:else if previewItem.type === 'nameplate'}
						<span
							class="rn rn-th rn-th-{previewItem.id.replace(
								/^plate_/,
								''
							)} text-5xl font-black uppercase"
							style="--rn-color:#fbbf24">{previewItem.name}</span
						>
					{:else if previewItem.type === 'profile_effect'}
						<div
							class="relative h-[300px] w-full max-w-xl overflow-hidden rounded-xl border border-white/10 bg-black"
						>
							<ProfileEffect id={previewItem.id} layer="banner" paused />
							<div class="absolute inset-0 grid place-items-center text-center">
								<span class="rounded-full bg-black/60 px-4 py-2 text-sm font-bold text-white"
									>{previewItem.name}</span
								>
							</div>
						</div>
					{:else}
						<span class="text-lg font-bold text-white">{previewItem.name}</span>
					{/if}
				</div>
				<div class="mt-4 flex flex-wrap items-end justify-between gap-3">
					<div>
						<h2 class="text-xl font-black text-white">{previewItem.name}</h2>
						<p class="mt-1 max-w-xl text-sm text-zinc-400">{previewItem.description}</p>
						<p class="mt-2 text-xs font-bold uppercase tracking-wider text-primary">
							{themeOf(previewItem).label}{previewItem.price > 0
								? ` · ${compact(previewItem.price)} Credits`
								: ''}
						</p>
					</div>
					<button
						type="button"
						class="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-black"
						onclick={() => {
							const item = previewItem;
							previewItem = null;
							if (item) claim(item);
						}}>{actionLabel(previewItem)}</button
					>
				</div>
			</div>
		</div>
	{/if}
</div>
