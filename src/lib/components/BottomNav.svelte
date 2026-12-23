<script lang="ts">
	import { page } from '$app/state';
	import { inbox } from '$lib/stores/app.svelte';
	import { bottomNavGlass } from '$lib/glass';

	const items = [
		{ href: '/home', label: 'Home', icon: 'home' },
		{ href: '/search', label: 'Search', icon: 'search' },
		{ href: '/schedule', label: 'Schedule', icon: 'calendar' },
		{ href: '/community', label: 'Community', icon: 'users' },
		{ href: '/profile', label: 'Settings', icon: 'settings' }
	];

	const icons: Record<string, string> = {
		home: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
		search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
		calendar:
			'<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
		users:
			'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
		settings:
			'<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>'
	};

	const isActive = (href: string) =>
		href === '/home'
			? page.url.pathname === '/' || page.url.pathname === '/home'
			: page.url.pathname.startsWith(href);
</script>

<nav {@attach bottomNavGlass({})} class="bn c-1hpruo1 lg:hidden" aria-label="Mobile navigation">
	<div class="bn-row c-1hpruo1">
		{#each items as item}
			<a
				class="bn-item c-1hpruo1"
				class:is-active={isActive(item.href)}
				href={item.href}
				aria-current={isActive(item.href) ? 'page' : undefined}
			>
				<span class="bn-icon c-1hpruo1">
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
						class="lucide-icon lucide size-[20px]">{@html icons[item.icon]}</svg
					>
					{#if item.href === '/community' && inbox.unread > 0}
						<span class="bn-badge c-1hpruo1">{inbox.unread > 99 ? '99+' : inbox.unread}</span>
					{/if}
				</span>
				<span class="bn-label c-1hpruo1">{item.label}</span>
			</a>
		{/each}
	</div>
</nav>
