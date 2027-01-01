<script lang="ts">
	import { page } from '$app/state';
	import { inbox, toasts } from '$lib/stores/app.svelte';
	import { session } from '$lib/stores/session.svelte';
	import { dragScroll } from '$lib/actions/drag-scroll';
	import ProfileEffect from '$lib/components/ProfileEffect.svelte';

	const data = $derived(page.data as any);
	let items = $state<any[]>([]);
	let folder = $state<'community' | 'anime' | 'system'>('community');
	let selecting = $state(false);
	let selected = $state<Record<string, boolean>>({});

	$effect(() => {
		items = (data.notifications ?? []).map((n: any) => ({ ...n }));
	});

	const tabs = [
		{ id: 'community', label: 'Community' },
		{ id: 'anime', label: 'Anime' },
		{ id: 'system', label: 'System' }
	] as const;

	/** Activities arrive in one payload, so paging is client-side; the footer
	 *  button appends the next window and disappears once nothing is left. */
	const PAGE = 10;
	let shown = $state(PAGE);
	$effect(() => {
		folder;
		shown = PAGE;
	});
	/** Friend activity is its own folder in the payload, but the tab set is the
	 *  three the design has, so those rows land in System rather than nowhere. */
	const inFolder = $derived(
		items.filter((n) => (n.folder === 'friends' ? folder === 'system' : n.folder === folder))
	);
	/** Consecutive notices from the same person with the same title and link
	 *  (a run of replies while you were away) fold into one row with a count,
	 *  instead of repeating identical rows down the page. */
	const folded = $derived.by(() => {
		const out: any[] = [];
		for (const n of inFolder) {
			const prev = out[out.length - 1];
			if (
				prev &&
				prev.actor_id &&
				prev.actor_id === n.actor_id &&
				prev.title === n.title &&
				prev.href === n.href
			) {
				prev.count += 1;
				prev.ids.push(n.id);
				prev.read = prev.read && n.read;
				prev.unreadCount += n.read ? 0 : 1;
			} else {
				out.push({ ...n, count: 1, ids: [n.id], unreadCount: n.read ? 0 : 1 });
			}
		}
		return out;
	});
	const visible = $derived(folded.slice(0, shown));
	const hasMore = $derived(folded.length > shown);
	const unread = $derived(visible.reduce((sum, n) => sum + n.unreadCount, 0));
	const anyUnread = $derived(items.some((n) => !n.read));
	const heroImage = $derived(
		visible.find((n) => n.cover_image)?.cover_image ??
			items.find((n) => n.cover_image)?.cover_image ??
			''
	);
	const selectedCount = $derived(Object.values(selected).filter(Boolean).length);

	async function markAll() {
		await inbox.markAllRead();
		items = items.map((n) => ({ ...n, read: true }));
		toasts.push('Notifications', 'All marked as read.', 'success');
	}

	async function open(n: any) {
		const ids: string[] = n.ids ?? [n.id];
		if (selecting) {
			const allOn = ids.every((id) => selected[id]);
			ids.forEach((id) => (selected[id] = !allOn));
			return;
		}
		if (ids.some((id) => !items.find((x) => x.id === id)?.read)) {
			// Opening one notice reads that notice; a folded group reads together.
			ids.forEach((id) => void inbox.markRead(id));
			items = items.map((x) => (ids.includes(x.id) ? { ...x, read: true } : x));
		}
		if (n.href) location.assign(n.href);
	}
</script>

<svelte:head>
	<meta name="robots" content="noindex" />
	<title>Notifications | Re:ANIME</title>
</svelte:head>

<div class="flex flex-col bg-[#070707] text-white">
	<div
		class="relative -mt-16 h-56 w-full overflow-hidden border-b border-white/5 bg-[#0a0a0a] pt-16 sm:h-68"
	>
		<div class="pointer-events-none absolute inset-0 z-0">
			{#if heroImage}
				<div
					class="hero-blur-layer absolute"
					style="background-image: url('{heroImage}'); opacity: 0.2;"
				></div>
			{/if}
			<div
				class="absolute inset-0 bg-gradient-to-t from-[#070707] via-[#070707]/60 to-transparent"
			></div>
		</div>
		<div
			class="animate-fade-in-up absolute inset-x-0 bottom-0 z-10 mx-auto flex max-w-7xl items-end justify-center p-4 sm:p-6 md:px-8"
			style="animation-delay:100ms"
		>
			<div class="text-center">
				<h1
					class="mb-1 text-3xl font-extrabold tracking-tight text-white drop-shadow-md sm:text-4xl"
				>
					Notifications
				</h1>
				<p class="text-xs font-medium text-gray-400 sm:text-sm">
					Stay updated with your community and anime activity
				</p>
			</div>
		</div>
	</div>

	<div class="mx-auto flex w-full max-w-7xl flex-col items-center px-4 pt-8 pb-12 sm:px-6 md:px-8">
		<div class="flex w-full flex-col gap-6">
			<div class="animate-fade-in-up w-full" style="animation-delay: 150ms">
				<div
					class="no-scrollbar relative flex w-full items-center gap-1.5 overflow-x-auto rounded-xl border border-white/5 bg-[#0a0a0a] p-1.5"
					use:dragScroll
				>
					<div
						class="tab-rail pointer-events-none absolute inset-x-1.5 bottom-1.5 h-0.5"
						style="--n: 3; --from: 0; --to: {tabs.findIndex((t) => t.id === folder)}"
					>
						<div class="tab-line"></div>
					</div>
					{#each tabs as tab}
						<button
							class="relative flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-center text-xs whitespace-nowrap transition-colors duration-200 sm:text-sm {folder ===
							tab.id
								? 'font-bold text-primary'
								: 'font-medium text-gray-400 hover:bg-white/[0.03] hover:text-white'}"
							onclick={() => (folder = tab.id)}
						>
							{#if tab.id === 'community'}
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
									class="relative z-10 h-4 w-4 shrink-0 sm:h-4.5 sm:w-4.5"
									><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><path
										d="M16 3.128a4 4 0 0 1 0 7.744"
									/><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><circle cx="9" cy="7" r="4" /></svg
								>
							{:else if tab.id === 'anime'}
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
									class="relative z-10 h-4 w-4 shrink-0 sm:h-4.5 sm:w-4.5"
									><path d="m17 2-5 5-5-5" /><rect width="20" height="15" x="2" y="7" rx="2" /></svg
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
									class="relative z-10 h-4 w-4 shrink-0 sm:h-4.5 sm:w-4.5"
									><path
										d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"
									/><circle cx="12" cy="12" r="3" /></svg
								>
							{/if}
							<span class="relative z-10">{tab.label}</span>
						</button>
					{/each}
				</div>
			</div>

			<div
				class="animate-fade-in-up flex w-full items-center justify-between gap-2"
				style="animation-delay: 200ms"
			>
				<div class="flex items-center gap-3">
					<div
						class="flex min-w-0 shrink items-center gap-2 rounded-md border border-white/5 bg-white/5 px-3 py-1 whitespace-nowrap"
					>
						<span
							class="hidden text-[10px] font-bold tracking-wider text-gray-400 uppercase sm:inline sm:text-xs"
							>{folder}</span
						>
						<span class="text-[10px] font-bold text-gray-500 sm:hidden">All read</span>
						{#if unread}
							<div class="hidden h-1 w-1 bg-primary sm:block"></div>
							<span class="text-[10px] font-bold whitespace-nowrap text-primary sm:text-xs"
								>{unread} New</span
							>
						{/if}
					</div>
				</div>
				{#if session.user}
					<div class="flex items-center gap-1">
						<button
							aria-label="Mark all read"
							class="flex cursor-pointer items-center gap-1.5 rounded-lg border border-transparent px-2.5 py-2 text-[10px] font-bold tracking-wider whitespace-nowrap text-gray-400 uppercase transition hover:border-white/5 hover:bg-white/5 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40 sm:text-xs"
							disabled={!anyUnread}
							onclick={markAll}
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
								class="h-3.5 w-3.5"
								><path d="M18 6 7 17l-5-5" /><path d="m22 10-7.5 7.5L13 16" /></svg
							>
							Mark all read
						</button>
						<button
							class="flex cursor-pointer items-center gap-1.5 rounded-lg border border-transparent px-2.5 py-2 text-[10px] font-bold tracking-wider whitespace-nowrap text-gray-400 uppercase transition hover:border-white/5 hover:bg-white/5 hover:text-primary sm:text-xs {selecting
								? 'text-primary'
								: ''}"
							onclick={() => {
								selecting = !selecting;
								selected = {};
							}}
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
								class="h-3.5 w-3.5"><path d="M3 3h18v18H3z" /><path d="m9 12 2 2 4-4" /></svg
							>
							{selecting ? `Done (${selectedCount})` : 'Select'}
						</button>
					</div>
				{/if}
			</div>

			<div
				class="notif-board w-full overflow-hidden rounded-2xl border border-white/5 bg-[#0a0a0a] shadow-xl"
			>
				{#each visible as n, i (n.id)}
					<button
						title=""
						class="notif-flap notif-row group {n.read ? 'is-read' : 'is-unread'} {n.ids.every(
							(id: string) => selected[id]
						)
							? 'is-selected'
							: ''}"
						style="--i: {i}"
						onclick={() => open(n)}
					>
						<span class="notif-row-dots" aria-hidden="true"></span>
						{#if selecting}
							<span
								class="notif-check {n.ids.every((id: string) => selected[id]) ? 'is-on' : ''}"
								aria-hidden="true"
							>
								{#if n.ids.every((id: string) => selected[id])}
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
										class="h-3 w-3"><path d="M20 6 9 17l-5-5" /></svg
									>
								{/if}
							</span>
						{/if}
						<div class="notif-media" class:is-person={n.is_person}>
							{#if n.is_person && n.actor_effect}<ProfileEffect
									id={n.actor_effect}
									layer="behind"
								/>{/if}
							{#if n.is_person && n.avatar}
								<img src={n.avatar} alt="" loading="eager" />
							{:else if n.cover_image}
								<img src={n.cover_image} alt="" loading="eager" />
							{:else}
								<svg
									xmlns="http://www.w3.org/2000/svg"
									width="24"
									height="24"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									class="h-5 w-5"
									><circle cx="12" cy="12" r="10" /><path d="M12 8v4" /><path d="M12 16h.01" /></svg
								>
							{/if}
						</div>
						<div class="notif-body">
							<div class="notif-head">
								<span class="notif-kind {n.folder === 'anime' ? 'is-primary' : ''}"
									>{n.label ?? n.kind}</span
								>
								<span class="notif-time is-head" title={n.clock}>{n.time}</span>
							</div>
							<p class="notif-msg">
								<strong>{n.title}</strong>{#if n.count > 1}<span class="notif-count"
										>×{n.count}</span
									>{/if}
							</p>
							{#if n.body && n.body !== n.title}<p class="notif-sub">{n.body}</p>{/if}
						</div>
						<div class="notif-side">
							<span class="notif-time is-side" title={n.clock}>{n.time}</span>
							<span class="notif-action"
								>{n.folder === 'anime' ? 'Watch' : 'View'}
								<span class="notif-action-arrow">→</span></span
							>
						</div>
					</button>
				{:else}
					{#if !session.user}
						<div
							class="notif-board-state flex min-h-[400px] w-full flex-col items-center justify-center rounded-2xl border border-white/5 bg-[#0a0a0a] p-8 text-center shadow-xl"
						>
							<div class="relative mb-6 h-20 w-20">
								<div
									class="from-primary/20 to-primary/5 absolute inset-0 rotate-6 rounded-xl bg-gradient-to-tr"
								></div>
								<div
									class="absolute inset-0 flex -rotate-3 items-center justify-center rounded-xl border border-white/10 bg-[#141414] shadow-lg"
								>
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
										class="lucide-icon lucide lucide-bell text-primary h-8 w-8"
										><path d="M10.268 21a2 2 0 0 0 3.464 0"></path><path
											d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"
										></path></svg
									>
								</div>
							</div>
							<h2 class="mb-2 text-xl font-black tracking-tight text-white">Sign in Required</h2>
							<p class="max-w-xs text-sm leading-relaxed font-medium text-gray-400">
								Log in to your account to see your latest updates and activity alerts.
							</p>
						</div>
					{:else}
						<p class="py-16 text-center text-sm text-zinc-500">You are all caught up.</p>
					{/if}
				{/each}
			</div>

			{#if session.user && hasMore}
				<div class="flex justify-center">
					<button
						class="flex items-center gap-2 px-4 py-2 text-[10px] font-black tracking-widest text-zinc-500 uppercase transition-colors hover:text-white"
						onclick={() => (shown += PAGE)}
					>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							width="24"
							height="24"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							class="h-3.5 w-3.5"><path d="m6 9 6 6 6-6" /></svg
						>
						Load More Activity
					</button>
				</div>
			{/if}
		</div>
	</div>
</div>

<style>
	.notif-row {
		position: relative;
		display: flex;
		width: 100%;
		align-items: center;
		gap: 1rem;
		padding: 1rem 1.25rem;
		text-align: left;
		border-bottom: 1px solid rgba(255, 255, 255, 0.05);
		cursor: pointer;
		transition: background-color 0.2s;
	}
	.notif-row:last-child {
		border-bottom: 0;
	}
	.notif-row:hover:not(:disabled) {
		background-color: rgba(255, 255, 255, 0.03);
	}
	.notif-row:disabled {
		cursor: default;
	}
	.notif-row.is-unread {
		background-color: color-mix(in oklch, var(--primary) 3%, transparent);
		box-shadow: inset 3px 0 0 var(--primary);
	}
	.notif-row.is-unread:hover:not(:disabled) {
		background-color: color-mix(in oklch, var(--primary) 6%, transparent);
	}
	.notif-row.is-selected,
	.notif-row.is-selected:hover:not(:disabled) {
		background-color: color-mix(in oklch, var(--primary) 9%, transparent);
		box-shadow: inset 3px 0 0 var(--primary);
	}
	.notif-row-dots {
		position: absolute;
		right: 0.6rem;
		top: 0.4rem;
		width: 46px;
		height: 22px;
		pointer-events: none;
		background-image: radial-gradient(circle, rgba(255, 255, 255, 0.32) 1px, transparent 1.5px);
		background-size: 6px 6px;
		mask-image: linear-gradient(225deg, #000 15%, transparent 78%);
		opacity: 0;
	}
	.notif-row.is-unread .notif-row-dots {
		opacity: 0.45;
	}
	.notif-media {
		position: relative;
		flex-shrink: 0;
		width: 3.25rem;
		aspect-ratio: 2 / 3;
		display: flex;
		align-items: center;
		justify-content: center;
		overflow: hidden;
		border-radius: 7px;
		background: #101219;
		border: 1px solid rgba(255, 255, 255, 0.08);
		box-shadow: 0 6px 16px rgba(0, 0, 0, 0.5);
		color: #9ca3af;
	}
	.notif-media.is-person {
		aspect-ratio: 1;
		border-radius: 50%;
	}
	.notif-media img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.notif-row.is-read .notif-media img {
		filter: saturate(0.55);
		opacity: 0.8;
	}
	.notif-count {
		margin-left: 0.45rem;
		padding: 0.05rem 0.4rem;
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.08);
		color: #d4d4d8;
		font-size: 0.65rem;
		font-weight: 700;
		vertical-align: middle;
	}
	.notif-sub {
		margin: 0;
		font-size: 0.75rem;
		color: #9ca3af;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.notif-body {
		min-width: 0;
		flex: 1 1 0%;
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}
	.notif-head {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
	}
	.notif-kind {
		display: inline-flex;
		align-items: center;
		padding: 0.18rem 0.55rem;
		clip-path: polygon(5px 0, 100% 0, 100% calc(100% - 5px), calc(100% - 5px) 100%, 0 100%, 0 5px);
		font-size: 0.6rem;
		font-weight: 800;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		background: #3f3f46;
		color: #d4d4d8;
	}
	.notif-row.is-unread .notif-kind.is-primary {
		background: var(--primary);
		color: #04140a;
	}
	.notif-time {
		flex-shrink: 0;
		font-size: 0.68rem;
		font-weight: 600;
		color: #7d8595;
		white-space: nowrap;
	}
	.notif-time.is-head {
		display: none;
		margin-left: auto;
	}
	.notif-side {
		flex-shrink: 0;
		align-self: center;
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 0.4rem;
		min-width: 5.5rem;
	}
	.notif-msg {
		font-size: 0.9rem;
		line-height: 1.35;
		font-weight: 500;
		color: #b4b9c3;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.notif-msg strong {
		font-weight: 800;
		color: #fff;
	}
	.notif-row.is-read .notif-msg {
		color: #8b929e;
	}
	.notif-row.is-read .notif-msg strong {
		color: #c7cbd3;
		font-weight: 700;
	}
	.notif-action {
		flex-shrink: 0;
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		padding: 0.4rem 0.7rem;
		border-radius: 8px;
		border: 1px solid rgba(255, 255, 255, 0.08);
		font-size: 0.72rem;
		font-weight: 700;
		color: #8b929e;
		transition:
			color 0.2s,
			border-color 0.2s;
	}
	.notif-row:hover:not(:disabled) .notif-action {
		color: var(--primary);
		border-color: color-mix(in oklch, var(--primary) 45%, transparent);
	}
	.notif-action-arrow {
		display: inline-block;
	}
	.notif-check {
		flex-shrink: 0;
		width: 1.15rem;
		height: 1.15rem;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border-radius: 5px;
		border: 1px solid rgba(255, 255, 255, 0.2);
		background: rgba(255, 255, 255, 0.04);
		color: #04140a;
		animation: checkPop 0.25s cubic-bezier(0.19, 1, 0.22, 1) both;
	}
	.notif-check.is-on {
		border-color: var(--primary);
		background: var(--primary);
	}
	.notif-board {
		perspective: 1100px;
	}
	.notif-flap {
		transform-origin: center top;
		backface-visibility: hidden;
		animation: notifFlap 0.55s cubic-bezier(0.2, 0.9, 0.3, 1.15) calc(60ms + var(--i, 0) * 45ms)
			both;
	}
	.tab-rail {
		--gap: 0.375rem;
		--w: calc((100% - (var(--n) - 1) * var(--gap)) / var(--n));
		--x-to: calc(var(--to) * (var(--w) + var(--gap)));
	}
	.tab-line {
		position: absolute;
		top: 0;
		bottom: 0;
		left: calc(var(--x-to) + var(--w) * 0.25);
		width: calc(var(--w) * 0.5);
		background: var(--primary);
		box-shadow: 0 0 8px color-mix(in oklch, var(--primary) 55%, transparent);
		transform-origin: center;
		transition: left 0.32s cubic-bezier(0.34, 1.56, 0.64, 1);
	}
	.hero-blur-layer {
		top: 45%;
		left: 45%;
		width: 10%;
		height: 10%;
		background-size: cover;
		background-position: center;
		filter: blur(6px) saturate(2);
		transform: scale(11);
		will-change: opacity;
		transition: opacity 1s ease-in-out;
	}
	.animate-fade-in-up {
		animation: fadeInUp 1s cubic-bezier(0.19, 1, 0.22, 1) both;
	}
	@media (max-width: 640px) {
		.notif-row {
			gap: 0.75rem;
			padding: 0.8rem 0.9rem;
		}
		.notif-side,
		.notif-row-dots {
			display: none;
		}
		.notif-time.is-head {
			display: inline;
		}
		.notif-media {
			width: 2.75rem;
		}
		.notif-msg {
			font-size: 0.85rem;
		}
	}
	@keyframes fadeInUp {
		0% {
			opacity: 0;
			transform: translateY(40px);
		}
		100% {
			opacity: 1;
			transform: translateY(0);
		}
	}
	@keyframes checkPop {
		0% {
			opacity: 0;
			transform: scale(0.6);
		}
		100% {
			opacity: 1;
			transform: scale(1);
		}
	}
	@keyframes notifFlap {
		0% {
			opacity: 0;
			transform: rotateX(-88deg);
		}
		55% {
			opacity: 1;
			filter: brightness(1.35);
		}
		100% {
			opacity: 1;
			transform: rotateX(0deg);
			filter: brightness(1);
		}
	}
</style>
