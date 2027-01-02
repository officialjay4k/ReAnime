<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { post } from '$lib/api';
	import { toasts } from '$lib/stores/app.svelte';
	import { session } from '$lib/stores/session.svelte';
	import { etHour, etDay } from '$lib/time';

	const data = $derived(page.data as any);
	let friends = $state<any[]>(data.friends ?? []);
	let requests = $state<any[]>(data.requests ?? []);
	let blocked = $state<any[]>(data.blocked ?? []);
	let notifications = $state<any[]>(data.notifications ?? []);
	let query = $state('');
	// The lists start from the load and follow it afterwards: accepting a request
	// calls invalidateAll(), and a $state() copy seeded once would keep showing the
	// old rows after the fresh data arrived.
	$effect(() => {
		friends = data.friends ?? [];
		requests = data.requests ?? [];
		blocked = data.blocked ?? [];
		notifications = data.notifications ?? [];
	});
	let tab = $state<'friends' | 'requests' | 'notifications' | 'blocked'>('friends');

	const tabs = $derived([
		{ key: 'friends' as const, label: 'Friends', count: friends.length },
		{ key: 'requests' as const, label: 'Requests', count: requests.length },
		{ key: 'notifications' as const, label: 'Notifications', count: notifications.length },
		{ key: 'blocked' as const, label: 'Blocked', count: blocked.length }
	]);

	const visible = $derived(
		friends.filter((f) => f.username.toLowerCase().includes(query.trim().toLowerCase()))
	);

	async function unblock(row: any) {
		try {
			await post('/api/v1/friends/unblock', { username: row.username });
			blocked = blocked.filter((b) => (b.id ?? b.username) !== (row.id ?? row.username));
			toasts.push('Unblocked', `${row.username} can reach you again.`, 'success');
		} catch {
			toasts.push('Could not unblock', 'Try again in a moment.', 'error');
		}
	}

	async function accept(row: { id?: string; from?: string; username?: string }) {
		const username = row.from ?? row.username ?? '';
		try {
			await post('/api/v1/friends/accept', { id: row.id, username });
			requests = requests.filter((r) => r.id !== row.id);
			toasts.push('Friends', `${username} added.`, 'success');
			await invalidateAll();
		} catch {
			toasts.push('Friends', 'Could not accept that request.', 'error');
		}
	}

	async function remove(row: { username: string }) {
		try {
			await post('/api/v1/friends/remove', { username: row.username });
			friends = friends.filter((f) => f.username !== row.username);
			toasts.push('Removed', `${row.username} is no longer a friend.`, 'success');
		} catch {
			toasts.push('Could not remove', 'Try again in a moment.', 'error');
		}
	}

	async function add() {
		const name = query.trim();
		if (!name) return;
		try {
			await post('/api/v1/friends/add', { username: name });
			toasts.push('Friend request', `Sent to ${name}.`, 'success');
			query = '';
		} catch {
			toasts.push('Friends', 'No user with that name.', 'error');
		}
	}
</script>

<svelte:head>
	<meta name="robots" content="noindex" />
	<title>Friends · Re:ANIME</title>
	<meta name="description" content="Manage your Re:ANIME friends, requests and blocked accounts." />
</svelte:head>

<div class="relative sb-bleed-bg min-h-screen bg-[#06070a] text-gray-100">
	<div
		class="relative sb-bleed sb-bleed-bg -mt-16 h-52 w-full overflow-hidden bg-[#0a0b10] pt-16 sm:h-60"
	>
		<div class="sb-bleed-layer pointer-events-none absolute inset-0 z-0">
			<div class="hero-hatch absolute inset-0 c-17lu7j0"></div>
			<div
				class="absolute inset-0 bg-gradient-to-t from-[#06070a] via-[#06070a]/70 to-[#06070a]/30"
			></div>
		</div>
		<div
			class="absolute inset-x-0 bottom-0 z-10 mx-auto flex max-w-7xl items-end justify-center px-4 pb-6 sm:px-6 md:px-8"
		>
			<div class="text-center">
				<h1
					class="flex items-center justify-center gap-2.5 text-3xl font-extrabold tracking-tight text-white drop-shadow-md sm:text-4xl"
				>
					Friends
				</h1>
				<p class="mt-1 text-xs font-medium text-gray-400 sm:text-sm">
					{session.user
						? `${friends.length} of 200 friends`
						: 'See who is online and what they are watching'}
				</p>
			</div>
		</div>
	</div>
	<div class="mx-auto max-w-[520px] px-4 pt-6 pb-12">
		<nav
			class="mt-5 flex items-center justify-center gap-6 border-b border-white/[0.06]"
			class:hidden={!session.user}
			aria-label="Friend sections"
		>
			{#each tabs as t}
				<button
					class="-mb-px border-b-2 pb-2 text-[12px] font-semibold transition-colors {tab === t.key
						? 'border-primary text-white'
						: 'border-transparent text-zinc-500 hover:text-zinc-200'}"
					aria-pressed={tab === t.key}
					onclick={() => (tab = t.key)}>{t.label}{t.count ? ` (${t.count})` : ''}</button
				>
			{/each}
		</nav>

		<div class="mt-5" class:hidden={!session.user}>
			<div class="flex items-center gap-2">
				<input
					bind:value={query}
					onkeydown={(e) => e.key === 'Enter' && add()}
					placeholder="Add by username"
					aria-label="Add by username"
					class="min-w-0 flex-1 rounded-lg border border-white/[0.09] bg-white/[0.03] px-3 py-2 text-[12px] text-white outline-none placeholder:text-zinc-500 focus:border-primary/60"
				/>
				<button
					class="rounded-lg bg-primary px-4 py-2 text-[12px] font-bold text-black transition hover:brightness-110"
					onclick={add}>Add</button
				>
			</div>
			<p class="mt-1.5 px-1 text-[11px] text-zinc-500">
				Type a username and press Enter or click add
			</p>
		</div>

		<div>
			{#if tab === 'friends'}
				{#if visible.length}
					<ul class="space-y-2">
						{#each visible as friend, __key (friend.username + ':' + __key)}
							<li
								class="flex items-center gap-3 rounded-xl border border-white/5 bg-white/[0.02] p-3"
							>
								<div class="relative">
									<img
										src={friend.pfp || '/rover.jpg'}
										alt=""
										class="size-9 rounded-full bg-zinc-800 object-cover"
									/>
									{#if friend.online}
										<span
											class="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-[#0a0a0a] bg-primary"
										></span>
									{/if}
								</div>
								<div class="min-w-0 flex-1">
									<a
										href="/@{friend.username}"
										class="block truncate text-sm font-semibold text-zinc-200 hover:text-primary"
										>{friend.username}</a
									>
									<p class="truncate text-[11px] text-zinc-500">
										{friend.online
											? (friend.activity ?? 'Online')
											: friend.last_seen
												? `Last online ${etDay(friend.last_seen)} at ${etHour(friend.last_seen)}`
												: 'Offline'}
									</p>
								</div>
								<a
									href="/profile/messages?to={friend.username}"
									class="row-action rounded border border-white/10 px-2 py-1 text-[11px] font-semibold text-zinc-400 hover:text-white"
									>Message</a
								>
								<button
									class="row-action rounded border border-white/10 px-2 py-1 text-[11px] font-semibold text-zinc-500 transition-colors hover:border-red-500/40 hover:text-red-300"
									aria-label="Remove {friend.username} from friends"
									onclick={() => remove(friend)}>Remove</button
								>
							</li>
						{/each}
					</ul>
				{:else if !session.user}
					<div class="flex flex-col items-center py-14 text-center">
						<svg
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="1.6"
							class="size-6 text-zinc-500"
							aria-hidden="true"
							><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle
								cx="9"
								cy="7"
								r="4"
							></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path
								d="M16 3.13a4 4 0 0 1 0 7.75"
							></path></svg
						>
						<p class="mt-4 text-[13px] font-bold text-zinc-200">Sign in to see your friends</p>
						<a
							href="/?auth=login"
							class="mt-4 rounded-lg bg-primary px-4 py-2 text-xs font-bold text-black transition hover:brightness-110"
							>Sign in</a
						>
					</div>
				{:else}
					<div class="flex flex-col items-center py-14 text-center">
						<svg
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="1.6"
							class="size-6 text-zinc-500"
							aria-hidden="true"
							><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path><circle
								cx="9"
								cy="7"
								r="4"
							></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path
								d="M16 3.13a4 4 0 0 1 0 7.75"
							></path></svg
						>
						<p class="mt-4 text-[13px] font-bold text-zinc-200">Aww, look who has no friends.</p>
						<p class="mt-1 max-w-[320px] text-[11px] leading-relaxed text-zinc-500">
							Not a single one. Add someone in the username field above, we won't tell anyone.
						</p>
					</div>
				{/if}
			{:else if tab === 'requests'}
				<ul class="space-y-2">
					{#each requests as r, __key (r.id ?? r.from ?? r.username + ':' + __key)}
						<li
							class="flex items-center gap-3 rounded-xl border border-white/5 bg-white/[0.02] p-3"
						>
							<img
								src={r.pfp || '/rover.jpg'}
								alt=""
								class="size-9 rounded-full bg-zinc-800 object-cover"
							/>
							<div class="flex-1">
								<p class="text-sm font-semibold text-zinc-200">{r.from ?? r.username}</p>
								<p class="text-[11px] text-zinc-500">wants to be friends</p>
							</div>
							<button
								class="row-action rounded bg-primary px-3 py-1 text-xs font-bold text-black"
								onclick={() => accept(r)}>Accept</button
							>
						</li>
					{:else}
						<li class="py-16 text-center text-[12px] text-zinc-500">No pending requests.</li>
					{/each}
				</ul>
			{:else if tab === 'notifications'}
				<ul class="space-y-2">
					{#each notifications as n, __key (n.id + ':' + __key)}
						<li
							class="rounded-xl border border-white/5 bg-white/[0.02] p-3 text-[12px] text-zinc-300"
						>
							{n.text ?? n.message}
						</li>
					{:else}
						<li class="py-16 text-center text-[12px] text-zinc-500">
							No friend notifications yet.
						</li>
					{/each}
				</ul>
			{:else}
				<ul class="space-y-2">
					{#each blocked as b, __key (b.id ?? b.username + ':' + __key)}
						<li
							class="flex items-center gap-3 rounded-xl border border-white/5 bg-white/[0.02] p-3"
						>
							<span
								class="grid size-9 place-items-center rounded-full bg-white/5 text-[12px] font-bold text-zinc-400"
								>{(b.username ?? '?').slice(0, 1).toUpperCase()}</span
							>
							<span class="flex-1 text-sm text-zinc-300">{b.username}</span>
							<button
								class="rounded border border-white/10 px-2 py-1 text-[11px] font-semibold text-zinc-400 hover:text-white"
								onclick={() => unblock(b)}>Unblock</button
							>
						</li>
					{:else}
						<li class="py-16 text-center text-[12px] text-zinc-500">Nobody blocked.</li>
					{/each}
				</ul>
			{/if}
		</div>
	</div>
</div>
