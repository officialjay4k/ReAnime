<script lang="ts">
	import { page } from '$app/state';
import SettingsShell from '$lib/components/SettingsShell.svelte';
	import { session } from '$lib/stores/session.svelte';
	import { toasts } from '$lib/stores/app.svelte';

	const data = $derived(page.data as any);
	const user = $derived(data.user?.user);

	let settings = $state<Record<string, any>>({ ...(data.settings ?? {}) });

	let username = $state(user?.username ?? '');
	let displayName = $state(user?.display_name ?? '');
	let bio = $state(user?.bio ?? '');
	let website = $state(user?.website ?? '');

	const playback = [
		{ key: 'autoPlay', title: 'Auto play', hint: 'Automatically start playing when you navigate to a watch page.', label: 'Auto play' },
		{ key: 'autoNext', title: 'Auto next episode', hint: 'Automatically play the next episode when the current one finishes.', label: 'Auto next episode' },
		{ key: 'skipIntro', title: 'Skip intro automatically', hint: 'Automatically skip intro sequences when detected.', label: 'Skip intro automatically' },
		{ key: 'skipOutro', title: 'Skip outro automatically', hint: 'Automatically skip outro/ending sequences when detected.', label: 'Skip outro automatically' },
		{ key: 'defaultLang', title: 'Default to Dubbed', hint: 'When available, prefer dubbed audio over subbed.', label: 'Prefer Dub' }
	];

	const display = [
		{ key: 'showComments', title: 'Show comments', hint: 'Display the comments section on the watch page.', label: 'Show comments' },
		{ key: 'dimWatched', title: 'Dim watched episodes', hint: 'Fade out episodes you’ve finished in the episode list. Applies to this device only.', label: 'Dim watched episodes' }
	];

	async function toggle(key: string) {
		settings[key] = !settings[key];
		const res = await fetch('/api/v1/user/settings', {
			method: 'PATCH',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ [key]: settings[key] })
		}).catch(() => null);
		if (!res?.ok) toasts.push('Preferences', 'Could not save that preference.', 'error');
	}

	async function saveProfile() {
		const res = await fetch('/api/v1/user/profile', {
			method: 'PATCH',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ username, display_name: displayName, bio, website })
		}).catch(() => null);
		if (res?.ok) toasts.push('Account', 'Profile updated.', 'success');
		else toasts.push('Account', 'Could not save your profile.', 'error');
	}
</script>

<svelte:head>
	<title>Preferences - Re:ANIME</title>
</svelte:head>

<SettingsShell active="preferences" user={{ ...user, id: data.user?.user?.id, email: data.user?.user?.email }}>
<section class="settings-section c-vqvdfg" data-section="preferences" id="section-preferences">
	<div class="section-inner c-vqvdfg">
		<h2 class="section-heading animate-fade-in-up c-vqvdfg" style="animation-delay:100ms">Preferences</h2>

		<div class="pref-grid animate-fade-in-up c-vqvdfg" style="animation-delay:150ms">
			<h3 class="pref-group-title c-vqvdfg">Playback</h3>
			{#each playback as pref}
				<div class="pref-item c-vqvdfg">
					<div class="pref-desc c-vqvdfg">
						<h3 class="c-vqvdfg">{pref.title}</h3>
						<p class="c-vqvdfg">{pref.hint}</p>
					</div>
					<div class="pref-control c-vqvdfg">
						<button
							type="button"
							aria-label="Toggle {pref.title}"
							aria-pressed={!!settings[pref.key]}
							class="toggle-switch c-vqvdfg"
							class:active={!!settings[pref.key]}
							onclick={() => toggle(pref.key)}
						>
							<span class="toggle-thumb c-vqvdfg" class:active={!!settings[pref.key]}></span>
						</button>
						<span class="pref-label c-vqvdfg">{pref.label}</span>
					</div>
				</div>
			{/each}

			<h3 class="pref-group-title c-vqvdfg">Display</h3>
			{#each display as pref}
				<div class="pref-item c-vqvdfg">
					<div class="pref-desc c-vqvdfg">
						<h3 class="c-vqvdfg">{pref.title}</h3>
						<p class="c-vqvdfg">{pref.hint}</p>
					</div>
					<div class="pref-control c-vqvdfg">
						<button
							type="button"
							aria-label="Toggle {pref.title}"
							aria-pressed={!!settings[pref.key]}
							class="toggle-switch c-vqvdfg"
							class:active={!!settings[pref.key]}
							onclick={() => toggle(pref.key)}
						>
							<span class="toggle-thumb c-vqvdfg" class:active={!!settings[pref.key]}></span>
						</button>
						<span class="pref-label c-vqvdfg">{pref.label}</span>
					</div>
				</div>
			{/each}
		</div>

		<hr class="dashed-h c-vqvdfg" style="margin:40px 0" />

		<h2 class="section-heading animate-fade-in-up c-vqvdfg">Account</h2>
		<div class="profile-form animate-fade-in-up c-vqvdfg">
			<div class="form-row c-vqvdfg">
				<div class="form-field c-vqvdfg">
					<label for="edit-username" class="c-vqvdfg">Username</label>
					<p class="form-hint c-vqvdfg">3-10 characters, letters and numbers only.</p>
					<input id="edit-username" type="text" maxlength="10" placeholder="username" class="c-vqvdfg" bind:value={username} />
				</div>
				<div class="form-field c-vqvdfg">
					<label for="edit-displayname" class="c-vqvdfg">Display Name</label>
					<p class="form-hint c-vqvdfg">How others see your name. Up to 32 characters.</p>
					<input id="edit-displayname" type="text" maxlength="32" placeholder="Display Name" class="c-vqvdfg" bind:value={displayName} />
				</div>
			</div>
			<div class="form-field c-vqvdfg">
				<label for="edit-bio" class="c-vqvdfg">Bio</label>
				<p class="form-hint c-vqvdfg">Tell others a bit about you.</p>
				<textarea id="edit-bio" rows="3" maxlength="500" placeholder="Write something about yourself..." class="c-vqvdfg" bind:value={bio}></textarea>
				<span class="char-count c-vqvdfg">{bio.length}/500</span>
			</div>
			<div class="form-field c-vqvdfg">
				<label for="edit-website" class="c-vqvdfg">Website</label>
				<input id="edit-website" type="url" placeholder="https://yoursite.com" class="c-vqvdfg" bind:value={website} />
			</div>
			<div class="form-actions c-vqvdfg">
				<button class="btn-primary c-vqvdfg" onclick={saveProfile}>
					<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:16px;height:16px">
						<path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
						<path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7" />
						<path d="M7 3v4a1 1 0 0 0 1 1h7" />
					</svg>
					Save Changes
				</button>
			</div>
		</div>

		{#if !session.user}
			<p class="form-hint c-vqvdfg" style="margin-top:24px">Sign in to sync these preferences to your account.</p>
		{/if}
	</div>
</section>
</SettingsShell>
