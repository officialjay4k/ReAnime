<script lang="ts">
	import { inbox, toasts } from '$lib/stores/app.svelte';
	import { openingFolder, rowsIn, type Folder, type Row } from '$lib/notifications';
	import { menuGlass } from '$lib/glass';

	let { open = false, onClose }: { open?: boolean; onClose?: () => void } = $props();

	const tabs = [
		{ id: 'community', label: 'Community', icon: 'users' },
		{ id: 'anime', label: 'Anime', icon: 'tv' },
		{ id: 'system', label: 'System', icon: 'settings' }
	] as const;

	let folder = $state<Folder>('community');
	let items = $state<Row[]>([]);
	let loading = $state(false);

	async function load() {
		loading = true;
		try {
			const res = await fetch('/api/v1/notifications').catch(() => null);
			const body = res?.ok ? await res.json() : null;
			items = (body?.notifications ?? []).map((n: Row) => ({ ...n }));
			folder = openingFolder(
				items,
				folder,
				tabs.map((t) => t.id)
			);
		} finally {
			loading = false;
		}
	}
	// Opening the menu re-reads the list, so a notice that arrived since the last
	// open is there without a reload.
	$effect(() => {
		if (open) {
			void load();
			void inbox.load();
		}
	});

	const inFolder = $derived(rowsIn(items, folder));
	const preview = $derived(inFolder.slice(0, 4));
	const anyUnread = $derived(items.some((n) => !n.read));

	/** The panel shows "3 days ago" style stamps, not the compact feed format. */
	function ago(iso?: string) {
		if (!iso) return '';
		const seconds = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
		const units: [number, string][] = [
			[31536000, 'year'],
			[2592000, 'month'],
			[604800, 'week'],
			[86400, 'day'],
			[3600, 'hour'],
			[60, 'minute']
		];
		for (const [secs, label] of units) {
			if (seconds >= secs) {
				const n = Math.floor(seconds / secs);
				return `${n} ${label}${n === 1 ? '' : 's'} ago`;
			}
		}
		return 'just now';
	}

	async function markAll() {
		await inbox.markAllRead();
		items = items.map((n) => ({ ...n, read: true }));
		toasts.push('Notifications', 'All marked as read.', 'success');
	}

	function openRow(row: Row) {
		if (!row.read) {
			// Only the row that was opened is read; the rest keep their dots.
			void inbox.markRead(row.id);
			items = items.map((n) => (n.id === row.id ? { ...n, read: true } : n));
		}
		onClose?.();
		if (row.href) location.assign(row.href);
	}

	function icon(name: string) {
		if (name === 'users')
			return 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 7a4 4 0 1 0 0 8 4 4 0 0 0 0-8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75';
		if (name === 'tv')
			return 'M7 21h10M12 21v-4M3 8h18v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM8 3l4 4 4-4';
		return 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.65 1.65 0 0 0 15 19.4a1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6 1.65 1.65 0 0 0 10 3.09V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9c.14.63.66 1.1 1.31 1.1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z';
	}
</script>

{#if open}
	<div
		{@attach menuGlass({ radius: 10 })}
		class="lg-frost nm-panel"
		role="dialog"
		aria-label="Notifications"
	>
		<div class="nm-tabs" role="tablist">
			{#each tabs as t (t.id)}
				<button
					type="button"
					role="tab"
					aria-selected={folder === t.id}
					class:is-on={folder === t.id}
					onclick={() => (folder = t.id)}
				>
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						aria-hidden="true"><path d={icon(t.icon)} /></svg
					>
					<span>{t.label}</span>
				</button>
			{/each}
		</div>

		<div class="nm-toolbar">
			<button type="button" onclick={markAll} disabled={!anyUnread}>Mark all as read</button>
		</div>

		{#if loading}
			<p class="nm-empty">Loading notifications…</p>
		{:else if preview.length}
			<ul class="nm-list">
				{#each preview as row (row.id)}
					<li>
						<button
							type="button"
							class="nm-row"
							class:is-unread={!row.read}
							onclick={() => openRow(row)}
						>
							<span class="nm-thumb">
								{#if row.cover_image}
									<img src={row.cover_image} alt="" loading="eager" />
								{/if}
							</span>
							<span class="nm-body">
								<span class="nm-title">{row.title ?? row.body ?? ''}</span>
								<span class="nm-time">{ago(row.created_at)}</span>
							</span>
							{#if !row.read}<i class="nm-dot" aria-label="Unread"></i>{/if}
						</button>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="nm-empty">No {folder} notifications yet.</p>
		{/if}
	</div>
{/if}

<style>
	.nm-panel {
		position: absolute;
		top: calc(100% + 10px);
		right: 0;
		z-index: 9000;
		width: 300px;
		overflow: hidden;
		background: #0a0a0a;
		border: 1px solid rgb(255 255 255 / 0.1);
		border-radius: 10px;
		box-shadow: 0 24px 60px -18px #000;
	}
	.nm-tabs {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		border-bottom: 1px solid rgb(255 255 255 / 0.07);
	}
	.nm-tabs button {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		height: 40px;
		font-size: 0.78rem;
		color: #8b929e;
		border-top: 2px solid transparent;
		transition:
			color 0.15s ease,
			background-color 0.15s ease;
	}
	.nm-tabs button:hover {
		color: #e5e7eb;
	}
	.nm-tabs button.is-on {
		color: var(--primary);
		background: #101010;
		border-top-color: var(--primary);
	}
	.nm-tabs svg {
		width: 13px;
		height: 13px;
	}
	.nm-toolbar {
		display: flex;
		justify-content: center;
		padding: 8px 0;
	}
	.nm-toolbar button {
		font-size: 0.62rem;
		font-weight: 600;
		letter-spacing: 0.16em;
		text-transform: uppercase;
		color: #8b929e;
	}
	.nm-toolbar button:hover:not(:disabled) {
		color: #fff;
	}
	.nm-toolbar button:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.nm-list {
		display: flex;
		flex-direction: column;
	}
	.nm-list li + li {
		border-top: 1px solid rgb(255 255 255 / 0.05);
	}
	.nm-row {
		display: flex;
		align-items: center;
		gap: 10px;
		width: 100%;
		padding: 10px 12px;
		text-align: left;
		background: transparent;
		transition: background-color 0.15s ease;
	}
	.nm-row:hover {
		background: rgb(255 255 255 / 0.04);
	}
	.nm-thumb {
		flex: none;
		width: 40px;
		height: 54px;
		overflow: hidden;
		background: #15161a;
		border-radius: 5px;
	}
	.nm-thumb img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.nm-body {
		display: flex;
		min-width: 0;
		flex-direction: column;
		gap: 3px;
	}
	.nm-title {
		display: -webkit-box;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		font-size: 0.76rem;
		line-height: 1.35;
		color: #e5e7eb;
	}
	.nm-time {
		font-size: 0.68rem;
		color: var(--primary);
		opacity: 0.8;
	}
	.nm-dot {
		margin-left: auto;
		width: 7px;
		height: 7px;
		flex: none;
		background: var(--primary);
		border-radius: 50%;
	}
	.nm-empty {
		padding: 28px 16px;
		font-size: 0.76rem;
		color: #8b929e;
		text-align: center;
	}
</style>
