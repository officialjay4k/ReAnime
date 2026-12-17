<script lang="ts">
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { post } from '$lib/api';
	import { session } from '$lib/stores/session.svelte';
	import { toasts } from '$lib/stores/app.svelte';
	import { rarityTheme, rarityVars } from '$lib/shop-rarity';
	import '$lib/vendor/RankedName.BGe71cyZ.css';
	import '$lib/vendor/AvatarFrame.BkaCuedQ.css';
	import '$lib/vendor/shop.css';

	const data = $derived(page.data as any);
	const user = $derived(data.user?.user);
	const owned = $derived<string[]>((user?.shopOwned ?? []) as string[]);
	const balance = $derived<number>(user?.selenite ?? 0);

	const all = $derived((data.items ?? []) as any[]);
	const EVENT_END = Date.parse('2027-01-01T00:00:00Z');

	let filter = $state('all');
	let query = $state('');
	let now = $state(Date.now());
	$effect(() => {
		const id = setInterval(() => (now = Date.now()), 60_000);
		return () => clearInterval(id);
	});

	const filters = $derived([
		{ id: 'all', label: 'All Items', count: all.length },
		{
			id: 'Christmas 2026',
			label: 'Christmas 2026',
			count: all.filter((i) => i.collection === 'Christmas 2026').length
		},
		{ id: 'nameplate', label: 'Nameplates', count: all.filter((i) => i.slot === 'nameplate').length },
		{ id: 'effect', label: 'Profile Effects', count: all.filter((i) => i.slot === 'effect').length },
		{ id: 'boost', label: 'Boosts', count: 1 }
	]);

	const items = $derived(
		all.filter(
			(i) =>
				(filter === 'all' || i.slot === filter || i.collection === filter) &&
				(!query || i.name.toLowerCase().includes(query.toLowerCase()))
		)
	);

	const remaining = $derived.by(() => {
		const ms = Math.max(0, EVENT_END - now);
		const d = Math.floor(ms / 86_400_000);
		const h = Math.floor((ms % 86_400_000) / 3_600_000);
		const m = Math.floor((ms % 3_600_000) / 60_000);
		return `${d}d ${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m`;
	});

	const isOwned = (item: any) => owned.includes(item.id);
	const equippedOf = (item: any) =>
		item.slot === 'nameplate'
			? user?.nameplate === item.id
			: item.slot === 'effect'
				? user?.profileEffect === item.id
				: user?.avatarFrame === item.id;

	async function claim(item: any) {
		if (!session.user) {
			toasts.push('Sign in to claim', 'error');
			return;
		}
		const res = await post<{ success?: boolean; error?: string }>('/api/v1/user/shop/claim', { item_id: item.id }).catch(() => null);
		if (res?.success) {
			toasts.push(`${item.name} claimed`, 'success');
			await session.refresh();
		} else {
			toasts.push(res?.error ?? 'Could not claim that item', 'error');
		}
	}
</script>

<svelte:head>
	<title>Shop - Re:ANIME</title>
	<meta name="description" content="Spend your Selenite on exclusive avatar frames, collectibles and more." />
</svelte:head>

<div class="relative sb-bleed-bg min-h-screen bg-[#070707] text-white">
		<div
			class="relative sb-bleed sb-bleed-bg -mt-16 h-56 w-full overflow-hidden border-b border-white/5 bg-[#0a0a0a] pt-16 sm:h-68"
		>
			<div class="sb-bleed-layer pointer-events-none absolute inset-0 z-0">
				<div
					class="hero-blur-layer absolute"
					style="background-image: url(/shop/rover-blur.webp); opacity: 0.22;"
				></div>
				<div class="absolute inset-0 bg-gradient-to-t from-[#070707] via-[#070707]/60 to-transparent"></div>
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
						Spend your Selenite on exclusive avatar frames, collectibles and more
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
							class="h-4 w-4 text-gray-400"
						>
							<path d="m21 21-4.34-4.34"></path>
							<circle cx="11" cy="11" r="8"></circle>
						</svg>
					</div>
					<input
						class="block w-full rounded-md border border-white/10 bg-[#141414] px-4 py-2 ps-9 pe-9 text-sm font-medium text-gray-200 placeholder-gray-500 shadow-sm transition-colors hover:border-white/20 focus:border-white/25 focus:ring-0 focus:outline-none"
						placeholder="Search the shop..."
						autocomplete="off"
						type="search"
						bind:value={query}
					/>
				</div>
				<div class="flex min-w-0 items-center gap-3 lg:contents">
					<div
						role="tablist"
						aria-label="Categories"
						class="no-scrollbar flex min-w-0 flex-1 touch-pan-y items-center gap-1.5 overflow-x-auto py-1 select-none lg:flex-none"
					>
						{#each filters as f}
							<button
								type="button"
								role="tab"
								aria-selected={filter === f.id}
								class={filter === f.id
									? 'rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors border border-white/10 bg-white/15 text-white shadow-sm'
									: 'rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors border border-white/5 bg-[#141414] text-gray-400 hover:bg-white/5 hover:text-white'}
								onclick={() => (filter = f.id)}
							>
								{f.label}
								<span class="ml-1 text-[10px] opacity-80">({f.count})</span>
							</button>
						{/each}
					</div>
					<div class="flex shrink-0 items-center justify-end gap-2">
						<a
							href="/xp"
							class="flex items-center gap-2.5 rounded-md border border-white/10 bg-[#141414] px-3.5 py-1.5 text-xs font-medium text-gray-300 transition-colors hover:border-white/20 hover:text-white"
							title="View your XP and Selenite earnings"
						>
							<div class="flex items-center justify-center rounded-full bg-amber-400/10 p-1 text-amber-400">
								<svg viewBox="0 0 16 16" class="h-3.5 w-3.5" aria-hidden="true">
									<path
										d="M9.6 1.8a6.2 6.2 0 1 0 4.6 10.6A5.1 5.1 0 0 1 9.6 1.8Z"
										fill="currentColor"
									></path>
									<path
										d="M12.4 1.6l.55 1.45 1.45.55-1.45.55-.55 1.45-.55-1.45-1.45-.55 1.45-.55Z"
										fill="currentColor"
										opacity="0.9"
									></path>
								</svg>
							</div>
							<div class="flex items-center gap-1.5">
								<span class="text-gray-400">Balance:</span>
								{#if session.user}
									<span class="font-bold text-primary tabular-nums">{balance.toLocaleString('en-US')}</span>
								{:else}
									<button
										type="button"
										class="-my-1 inline-flex min-h-6 items-center font-bold text-primary hover:underline"
										onclick={(e) => {
											e.preventDefault();
											e.stopPropagation();
											goto('/login');
										}}>Sign in</button
									>
								{/if}
							</div>
						</a>
						<a
							href="/guides/selenite"
							class="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/10 bg-[#141414] text-gray-400 transition-colors select-none hover:border-white/20 hover:text-white"
							title="What is Selenite?"
							aria-label="What is Selenite?"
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
								class="h-4 w-4"
							>
								<circle cx="12" cy="12" r="10"></circle>
								<path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path>
								<path d="M12 17h.01"></path>
							</svg>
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
				</div>
				<div class="flex items-center gap-3 text-right">
					<span>
						Ends in <span class="text-gray-300 tabular-nums">
							<span class="cd-inline">{remaining}</span>
						</span>
					</span>
					<span>
						Ends in <span class="text-gray-300 tabular-nums">
							<span class="cd-inline">{remaining}</span>
						</span>
					</span>
				</div>
			</div>

			<h2 class="sr-only">All items</h2>
			<div
				class="grid grid-cols-2 gap-3.5 sm:grid-cols-[repeat(auto-fill,minmax(145px,1fr))] sm:gap-4 md:grid-cols-[repeat(auto-fill,minmax(160px,1fr))] xl:grid-cols-[repeat(auto-fill,minmax(175px,1fr))]"
			>
				{#each items as item (item.id)}
					{@const theme = rarityTheme(item.rarity)}
					{@const equipped = equippedOf(item)}
					{@const owns = isOwned(item)}
					<div class="shop-card-wrapper relative" style={rarityVars(theme)}>
						<div
							class="shop-card group"
							class:is-equipped={equipped}
							tabindex="0"
							role="button"
							onclick={() => claim(item)}
							onkeydown={(e) => {
								if (e.key === 'Enter' || e.key === ' ') {
									e.preventDefault();
									claim(item);
								}
							}}
						>
							<div class="image-container" aria-hidden="true">
								<div class="glass-bg"></div>
								<div class="rarity-halo" aria-hidden="true"></div>
								<div class="specular-line" aria-hidden="true"></div>
								<div class="price-pill">
									<svg viewBox="0 0 16 16" class="coin-icon" aria-hidden="true">
										<path
											d="M9.6 1.8a6.2 6.2 0 1 0 4.6 10.6A5.1 5.1 0 0 1 9.6 1.8Z"
											fill="currentColor"
										></path>
										<path
											d="M12.4 1.6l.55 1.45 1.45.55-1.45.55-.55 1.45-.55-1.45-1.45-.55 1.45-.55Z"
											fill="currentColor"
											opacity="0.9"
										></path>
									</svg>
									<span class="price-num">{item.price}</span>
								</div>
								{#if item.rarity && item.rarity !== 'common'}
									<div class="rarity-badge">{theme.label}</div>
								{/if}
								<div class="preview-stage">
									{#if item.slot === 'nameplate'}
										<div class="plate-preview" style={`--len: ${Math.max('Your name'.length, 4)};`}>
											<span
												class="rn rn-th rn-th-{item.plateTheme}"
												data-name="Your name"
												style={`--rn-color: ${item.plateColor ?? '#e5e7eb'}; --rn-delay: -1400ms;`}
											>
												<span class="rn-bg" data-name="Your name" aria-hidden="true"></span>
												<span class="rn-t" data-name="Your name">
													<span class="rn-f" data-name="Your name" aria-hidden="true"></span>Your name</span
												>
											</span>
										</div>
									{:else if item.slot === 'effect'}
										<div class="frame-preview">
											{#if item.effectBack}
												<img src={item.effectBack} alt="" class="frame-preview-pfp" loading="lazy" />
											{/if}
											<img src="/shop/rover.jpg" alt="" class="frame-preview-pfp" loading="lazy" />
											{#if item.effectFront}
												<img
													src={item.effectFront}
													alt=""
													class="avatar-frame-overlay"
													loading="lazy"
													style="z-index: 0;"
												/>
											{/if}
										</div>
									{:else}
										<div class="frame-preview">
											<img src="/shop/rover.jpg" alt="" class="frame-preview-pfp" loading="lazy" />
											{#if item.image}
												<img
													src={item.image}
													alt=""
													draggable="false"
													loading="lazy"
													class="avatar-frame-overlay"
													style="z-index: 0;"
												/>
											{/if}
										</div>
									{/if}
								</div>
								{#if equipped}
									<div class="state-pill is-equipped">
										<svg
											xmlns="http://www.w3.org/2000/svg"
											width="24"
											height="24"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="3"
											stroke-linecap="round"
											stroke-linejoin="round"
											aria-hidden="true"
											class="badge-icon"
										>
											<path d="M20 6 9 17l-5-5"></path>
										</svg>
										<span>Equipped</span>
									</div>
								{:else if owns}
									<div class="state-pill is-owned">
										<svg
											xmlns="http://www.w3.org/2000/svg"
											width="24"
											height="24"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2.5"
											stroke-linecap="round"
											stroke-linejoin="round"
											aria-hidden="true"
											class="badge-icon"
										>
											<path d="M20 6 9 17l-5-5"></path>
										</svg>
										<span>Owned</span>
									</div>
								{:else if item.claims > 0}
									<div class="state-pill is-claims">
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
											class="badge-icon"
										>
											<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path>
											<path d="M16 3.128a4 4 0 0 1 0 7.744"></path>
											<path d="M22 21v-2a4 4 0 0 0-3-3.87"></path>
											<circle cx="9" cy="7" r="4"></circle>
										</svg>
										<span>{item.claims.toLocaleString('en-US')}</span>
									</div>
								{/if}
								<div class="hover-overlay">
									<div class="action-pill" class:is-equipped={equipped} class:is-owned={owns}>
										{#if equipped}
											<svg
												xmlns="http://www.w3.org/2000/svg"
												width="24"
												height="24"
												viewBox="0 0 24 24"
												fill="none"
												stroke="currentColor"
												stroke-width="2.5"
												stroke-linecap="round"
												stroke-linejoin="round"
												aria-hidden="true"
												class="pill-icon"
											>
												<path d="M20 6 9 17l-5-5"></path>
											</svg>
											<span>Currently Wearing</span>
										{:else if owns}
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
												class="pill-icon"
											>
												<path d="M12 7v14"></path>
												<path d="M20 11v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8"></path>
												<path
													d="M7.5 7a1 1 0 0 1 0-5A4.8 8 0 0 1 12 7a4.8 8 0 0 1 4.5-5 1 1 0 0 1 0 5"
												></path>
												<rect x="3" y="7" width="18" height="4" rx="1"></rect>
											</svg>
											<span
												>{item.slot === 'nameplate'
													? 'Equip Nameplate'
													: item.slot === 'effect'
														? 'Equip Effect'
														: 'Equip Frame'}</span
											>
										{:else}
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
												class="pill-icon"
											>
												<circle cx="8" cy="21" r="1"></circle>
												<circle cx="19" cy="21" r="1"></circle>
												<path
													d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"
												></path>
											</svg>
											<span>Claim • {item.price} Selenite</span>
										{/if}
									</div>
								</div>
							</div>
							<div class="content-section">
								<h3 class="title" title={item.description}>{item.name}</h3>
								<span class="sr-only">
									{equipped ? 'Currently Wearing' : owns ? 'Owned' : session.user ? `Claim for ${item.price} Selenite` : 'Sign in to claim'}
								</span>
								<div class="metadata-row" aria-hidden="true">
									<span class="metadata-item">{item.price} Selenite</span>
									<span class="metadata-sep">•</span>
									<span class="metadata-item capitalize">{item.collection}</span>
								</div>
							</div>
						</div>
					</div>
				{/each}
			</div>
		</div>
	</div>
