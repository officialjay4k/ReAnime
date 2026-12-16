<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		active: 'account' | 'preferences' | 'sync' | 'security';
		user?: { id?: string; email?: string; username?: string; verified?: boolean } | null;
		/** `sections` keeps every settings section on one page and turns the tabs into anchors. */
		mode?: 'pages' | 'sections';
		children: Snippet;
	}

	let { active, user = null, mode = 'pages', children }: Props = $props();

	const items = $derived(
		mode === 'sections'
			? [
					{ id: 'account', label: 'Account', href: '#account' },
					{ id: 'preferences', label: 'Preferences', href: '#preferences' },
					{ id: 'sync', label: 'Sync', href: '#sync' },
					{ id: 'security', label: 'Security', href: '#security' }
				]
			: [
					{ id: 'account', label: 'Account', href: '/profile' },
					{ id: 'preferences', label: 'Preferences', href: '/profile/preferences' },
					{ id: 'sync', label: 'Sync', href: '/profile/sync' },
					{ id: 'security', label: 'Security', href: '/profile/security' }
				]
	);

	const tabIndex = $derived(Math.max(0, items.findIndex((item) => item.id === active)));
</script>

<div class="settings-shell c-vqvdfg rail-nav is-ready">
	<aside class="settings-sidebar animate-fade-in c-vqvdfg" style="animation-delay:50ms">
		<div class="c-vqvdfg">
			<h2 class="sidebar-label c-vqvdfg">Settings</h2>
			<nav class="sidebar-nav c-vqvdfg">
				{#each items as item}
					<a class="sidebar-nav-item c-vqvdfg" class:active={item.id === active} href={item.href} aria-current={item.id === active ? 'page' : undefined}>
						{item.label}
					</a>
				{/each}
			</nav>
		</div>
		<div class="sidebar-stats c-vqvdfg">
			<h3 class="sidebar-label c-vqvdfg">Account Info</h3>
			<div class="stat-item c-vqvdfg">
				<span class="stat-label c-vqvdfg">User ID</span>
				<span class="stat-value stat-value-small c-vqvdfg">{user?.id ?? '—'}</span>
			</div>
			<div class="stat-item c-vqvdfg">
				<span class="stat-label c-vqvdfg">Email</span>
				<span class="stat-value c-vqvdfg">{user?.email ?? '—'}</span>
			</div>
			<div class="stat-item c-vqvdfg">
				<span class="stat-label c-vqvdfg">Status <span class="status-dot c-vqvdfg"></span></span>
				<span class="stat-value c-vqvdfg">{user?.verified ? 'Verified' : 'Unverified'}</span>
			</div>
		</div>
	</aside>

	<main class="settings-main c-vqvdfg">
		<nav class="mobile-tabs c-vqvdfg" aria-label="Settings sections" style="--tab-index:{tabIndex};--tab-glass:0;">
			{#each items as item}
				<a class="mobile-tab c-vqvdfg" class:active={item.id === active} aria-current={item.id === active ? 'page' : undefined} href={item.href}>
					{item.label}
				</a>
			{/each}
			<span class="mobile-tab-ink c-vqvdfg" aria-hidden="true"></span>
		</nav>
		{@render children()}
	</main>
</div>
