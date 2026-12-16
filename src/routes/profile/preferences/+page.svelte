<script lang="ts">
	import { page } from '$app/state';
	import { patch } from '$lib/api';
	import { session } from '$lib/stores/session.svelte';
	import { ui, toasts } from '$lib/stores/app.svelte';

	const data = $derived(page.data as any);
	const user = $derived(data.user?.user);
	const settings = $derived(data.settings?.settings ?? {});

	let bio = $state(user?.bio ?? '');
	let romaji = $state(Boolean(settings.romajiTitles));
	let autoplay = $state(settings.autoplay ?? true);
	let autoplayNext = $state(settings.autoplayNext ?? true);
	let defaultQuality = $state(settings.defaultQuality ?? '1080p');
	let language = $state(settings.language ?? 'en');
	let privateProfile = $state(Boolean(user?.isPrivate));
	let showOnline = $state(user?.showOnlineStatus ?? true);
	let notifyReplies = $state(settings.notifyReplies ?? true);
	let notifyFriends = $state(settings.notifyFriends ?? true);
	let notifyNews = $state(settings.notifyNews ?? false);
	let saving = $state(false);

	async function save() {
		saving = true;
		try {
			await patch('/api/v1/user/settings', {
				bio,
				romajiTitles: romaji,
				autoplay,
				autoplayNext,
				defaultQuality,
				language,
				isPrivate: privateProfile,
				showOnlineStatus: showOnline,
				notifyReplies,
				notifyFriends,
				notifyNews
			});
			ui.romajiTitles = romaji;
			await session.refresh();
			toasts.push('Saved', 'Your preferences were updated.', 'success');
		} catch {
			toasts.push('Settings', 'Could not save your preferences.', 'error');
		} finally {
			saving = false;
		}
	}
</script>

<svelte:head>
	<title>Preferences — Re:ANIME</title>
</svelte:head>

<div class="mx-auto max-w-2xl px-4 pt-20 pb-10">
	<a href="/profile" class="mb-4 inline-flex items-center gap-1 text-xs font-semibold text-zinc-400 hover:text-white">← Profile</a>
	<h1 class="mb-6 text-2xl font-black text-white">Preferences</h1>

	<div class="space-y-4">
		<section class="rounded-xl border border-white/5 bg-white/[0.02] p-4">
			<h2 class="mb-3 text-sm font-bold text-white">Profile</h2>
			<label class="block">
				<span class="mb-1.5 block text-xs font-semibold text-zinc-400">Bio</span>
				<textarea bind:value={bio} rows="3" class="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-primary/60"></textarea>
			</label>
			<div class="mt-3 flex items-center justify-between">
				<span class="text-xs text-zinc-400">Private profile</span>
				<input type="checkbox" bind:checked={privateProfile} class="size-4 accent-primary" />
			</div>
			<div class="mt-2 flex items-center justify-between">
				<span class="text-xs text-zinc-400">Show online status</span>
				<input type="checkbox" bind:checked={showOnline} class="size-4 accent-primary" />
			</div>
		</section>

		<section class="rounded-xl border border-white/5 bg-white/[0.02] p-4">
			<h2 class="mb-3 text-sm font-bold text-white">Playback</h2>
			<div class="flex items-center justify-between">
				<span class="text-xs text-zinc-400">Autoplay</span>
				<input type="checkbox" bind:checked={autoplay} class="size-4 accent-primary" />
			</div>
			<div class="mt-2 flex items-center justify-between">
				<span class="text-xs text-zinc-400">Autoplay next episode</span>
				<input type="checkbox" bind:checked={autoplayNext} class="size-4 accent-primary" />
			</div>
			<label class="mt-3 block">
				<span class="mb-1.5 block text-xs font-semibold text-zinc-400">Default quality</span>
				<select bind:value={defaultQuality} class="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-primary/60">
					{#each ['auto', '1080p', '720p', '480p'] as q}<option value={q}>{q}</option>{/each}
				</select>
			</label>
		</section>

		<section class="rounded-xl border border-white/5 bg-white/[0.02] p-4">
			<h2 class="mb-3 text-sm font-bold text-white">Language &amp; titles</h2>
			<label class="flex items-center justify-between">
				<span class="text-xs text-zinc-400">Use romaji titles</span>
				<input type="checkbox" bind:checked={romaji} class="size-4 accent-primary" />
			</label>
			<label class="mt-3 block">
				<span class="mb-1.5 block text-xs font-semibold text-zinc-400">Interface language</span>
				<select bind:value={language} class="w-full rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-primary/60">
					<option value="en">English</option>
					<option value="ja">日本語</option>
				</select>
			</label>
		</section>

		<section class="rounded-xl border border-white/5 bg-white/[0.02] p-4">
			<h2 class="mb-3 text-sm font-bold text-white">Notifications</h2>
			{#each [['Replies to my comments', notifyReplies], ['Friend requests', notifyFriends], ['News and announcements', notifyNews]] as [label, value], i}
				<label class="flex items-center justify-between py-1">
					<span class="text-xs text-zinc-400">{label}</span>
					<input
						type="checkbox"
						checked={value}
						class="size-4 accent-primary"
						onchange={(e) => {
							const on = e.currentTarget.checked;
							if (i === 0) notifyReplies = on;
							else if (i === 1) notifyFriends = on;
							else notifyNews = on;
						}}
					/>
				</label>
			{/each}
		</section>

		<button class="w-full rounded-lg bg-primary py-2.5 text-sm font-bold text-black transition hover:brightness-110 disabled:opacity-50" disabled={saving} onclick={save}>
			{saving ? 'Saving…' : 'Save changes'}
		</button>
	</div>
</div>
