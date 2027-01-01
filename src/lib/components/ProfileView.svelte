<script lang="ts">
	import { page } from '$app/state';
	import { post, titleOf } from '$lib/api';
	import { session } from '$lib/stores/session.svelte';
	import { toasts, ui } from '$lib/stores/app.svelte';

	const data = $derived(page.data as any);
	const user = $derived(data.user ?? data.profile);
	const rank = $derived(data.rank);
	const watchlist = $derived(
		(data.watchlist ?? []).map((row: any) => row.anime ?? row).filter(Boolean)
	);
	const badges = $derived(user?.badges ?? []);
	const pct = $derived(
		rank?.next ? Math.min(100, Math.round(((user?.xp ?? 0) / rank.next) * 100)) : 0
	);
	let sent = $state(false);
	const friendState = $derived<'idle' | 'sent' | 'friend'>(
		data.friendState === 'friend' || user?.isFriend
			? 'friend'
			: data.friendState === 'sent' || sent
				? 'sent'
				: 'idle'
	);

	async function addFriend() {
		if (!session.user) {
			toasts.push('Sign in', 'Sign in to add friends.', 'error');
			return;
		}
		try {
			await post('/api/v1/friends/add', { username: user?.username });
			sent = true;
			toasts.push('Request sent', `${user?.username} will see it in Requests.`, 'success');
		} catch (err) {
			toasts.push('Could not send', err instanceof Error ? err.message : 'Try again.', 'error');
		}
	}
</script>

<svelte:head>
	<title>{user?.username ?? 'User'} — CloudHub</title>
</svelte:head>

{#if user}
	<div class="relative h-40 w-full overflow-hidden sm:h-52">
		{#if user.banner}
			<img src={user.banner} alt="" class="h-full w-full object-cover" />
		{:else}
			<div
				class="h-full w-full bg-gradient-to-r from-primary/25 via-primary/5 to-transparent"
			></div>
		{/if}
		<div class="absolute inset-0 bg-gradient-to-t from-black to-transparent"></div>
	</div>

	<div class="mx-auto -mt-12 max-w-4xl px-4 pb-10">
		<div class="flex flex-col items-center gap-4 sm:flex-row sm:items-end">
			<div class="relative">
				<img
					src={user.pfp || '/rover.jpg'}
					alt=""
					class="size-24 rounded-full border-4 border-black bg-zinc-800 object-cover"
				/>
				<span
					class="absolute -right-1 -bottom-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-black text-black"
					>Lv {user.level}</span
				>
			</div>
			<div class="flex-1 text-center sm:text-left">
				<h1 class="text-2xl font-black text-white">{user.username}</h1>
				<p class="text-sm text-zinc-400">{rank?.name ?? user.titleSeen} · joined {user.ago}</p>
			</div>
			<button
				class="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:border-white/30 hover:text-white disabled:opacity-60"
				disabled={friendState !== 'idle'}
				onclick={addFriend}
				>{friendState === 'sent'
					? 'Request sent'
					: friendState === 'friend'
						? 'Friends'
						: 'Add friend'}</button
			>
		</div>

		{#if user.bio}<p class="mt-4 text-sm leading-relaxed text-zinc-300">{user.bio}</p>{/if}

		<div class="mt-4 rounded-xl border border-white/5 bg-white/[0.02] p-4">
			<div class="flex items-center justify-between text-xs text-zinc-400">
				<span class="font-semibold text-zinc-200">Level {user.level}</span>
				<span
					>{(user.xp ?? 0).toLocaleString()} / {(rank?.next ?? user.xp).toLocaleString()} XP</span
				>
			</div>
			<div class="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
				<div class="h-full rounded-full bg-primary" style="width:{pct}%"></div>
			</div>
		</div>

		{#if badges.length}
			<div class="mt-4 flex flex-wrap gap-2">
				{#each badges as badge}
					<span
						class="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-zinc-200"
						>{badge}</span
					>
				{/each}
			</div>
		{/if}

		{#if watchlist.length}
			<h2 class="mt-8 mb-3 text-sm font-bold text-white">Watchlist</h2>
			<div class="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
				{#each watchlist as anime, __key (anime.anime_id + ':' + __key)}
					<a href="/anime/{anime.anime_id}" class="group">
						<div class="aspect-[2/3] overflow-hidden rounded-lg bg-zinc-900">
							<img
								src={anime.cover_image?.large ?? ''}
								alt=""
								class="h-full w-full object-cover transition-transform group-hover:scale-105"
								loading="eager"
							/>
						</div>
						<p class="mt-1 line-clamp-1 text-xs font-medium text-zinc-200">
							{titleOf(anime, ui.romajiTitles)}
						</p>
					</a>
				{/each}
			</div>
		{/if}
	</div>
{/if}
