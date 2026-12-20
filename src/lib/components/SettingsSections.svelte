<script lang="ts" module>
	export type SectionId = 'account' | 'preferences' | 'sync' | 'security';
</script>

<script lang="ts">
	import { page } from '$app/state';
	import { session } from '$lib/stores/session.svelte';
	import { toasts } from '$lib/stores/app.svelte';
	import { etDate } from '$lib/time';

	let { active, onchange }: { active: SectionId; onchange: (id: SectionId) => void } = $props();

	const data = $derived(page.data as any);
	const user = $derived(data.user?.user ?? session.user);
	const settingsData = $derived<Record<string, any>>({ ...(data.settings ?? {}) });
	const sync = $derived(data.sync ?? {});

	let settings = $state<Record<string, any>>({ ...settingsData });
	$effect(() => {
		settings = { ...settingsData };
	});

	let username = $state('');
	let displayName = $state('');
	let bio = $state('');
	let website = $state('');
	let formKey = '';
	$effect(() => {
		const key = `${user?.id ?? ''}:${user?.username ?? ''}:${user?.display_name ?? ''}`;
		if (key === formKey) return;
		formKey = key;
		username = user?.username ?? '';
		displayName = user?.display_name ?? '';
		bio = user?.bio ?? '';
		website = user?.website ?? '';
	});

	const playback = [
		{
			key: 'autoPlay',
			title: 'Auto play',
			hint: 'Automatically start playing when you navigate to a watch page.',
			label: 'Auto play'
		},
		{
			key: 'autoNext',
			title: 'Auto next episode',
			hint: 'Automatically play the next episode when the current one finishes.',
			label: 'Auto next episode'
		},
		{
			key: 'skipIntro',
			title: 'Skip intro automatically',
			hint: 'Automatically skip intro sequences when detected.',
			label: 'Skip intro automatically'
		},
		{
			key: 'skipOutro',
			title: 'Skip outro automatically',
			hint: 'Automatically skip outro/ending sequences when detected.',
			label: 'Skip outro automatically'
		},
		{
			key: 'preferDub',
			title: 'Default to Dubbed',
			hint: 'When available, prefer dubbed audio over subbed.',
			label: 'Prefer Dub'
		}
	];

	const display = [
		{
			key: 'showComments',
			title: 'Show comments',
			hint: 'Display the comments section on the watch page.',
			label: 'Show comments'
		},
		{
			key: 'dimWatched',
			title: 'Dim watched episodes',
			hint: 'Fade out episodes you’ve finished in the episode list. Applies to this device only.',
			label: 'Dim watched episodes'
		}
	];

	const services = [
		{
			id: 'anilist',
			name: 'AniList',
			hint: 'Import your list, scores and progress.',
			connected: Boolean(sync.anilist)
		},
		{
			id: 'mal',
			name: 'MyAnimeList',
			hint: 'Mirror your watch status to MAL.',
			connected: Boolean(sync.mal)
		}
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
		if (res?.ok) {
			toasts.push('Account', 'Profile updated.', 'success');
			await session.refresh();
		} else toasts.push('Account', 'Could not save your profile.', 'error');
	}

	async function toggleSync(id: string) {
		const res = await fetch('/api/v1/user/sync', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ service: id })
		}).catch(() => null);
		if (res?.ok) toasts.push('Sync', 'Sync settings saved.', 'success');
		else toasts.push('Sync', 'Could not reach the sync service.', 'error');
	}

	let current = $state('');
	let next = $state('');
	let confirm = $state('');
	let saving = $state(false);

	async function changePassword(event: SubmitEvent) {
		event.preventDefault();
		if (next !== confirm) return toasts.push('Security', 'New passwords do not match.', 'error');
		saving = true;
		const res = await fetch('/api/v1/user/password', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ current, next })
		}).catch(() => null);
		saving = false;
		const body = res && res.ok ? await res.json() : null;
		if (body?.success) {
			current = next = confirm = '';
			toasts.push('Security', 'Password updated.', 'success');
		} else {
			toasts.push('Security', body?.message ?? 'Could not update your password.', 'error');
		}
	}

	const joined = $derived(
		(user?.joinDate ?? user?.created_at) ? etDate(user.created_at) : 'Recently'
	);
	const joinedAgo = $derived.by(() => {
		const joinedAt = user?.joinDate ?? user?.created_at;
		if (!joinedAt) return '';
		const days = Math.max(1, Math.round((Date.now() - new Date(joinedAt).getTime()) / 86400000));
		if (days < 31) return `${days} day${days === 1 ? '' : 's'} ago`;
		const months = Math.round(days / 30);
		return `${months} month${months === 1 ? '' : 's'} ago`;
	});

	let observed: HTMLElement[] = [];
	$effect(() => {
		observed = (['account', 'preferences', 'sync', 'security'] as SectionId[])
			.map((id) => document.getElementById(`section-${id}`))
			.filter((el): el is HTMLElement => Boolean(el));
		const io = new IntersectionObserver(
			(entries) => {
				const visible = entries
					.filter((entry) => entry.isIntersecting)
					.sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
				const id = visible?.target.id.replace('section-', '') as SectionId | undefined;
				if (id && id !== active) onchange(id);
			},
			{ rootMargin: '-96px 0px -45% 0px', threshold: [0.05, 0.25, 0.5] }
		);
		observed.forEach((el) => io.observe(el));
		return () => io.disconnect();
	});
</script>

<section class="settings-section c-vqvdfg" data-section="account" id="section-account">
	<div class="section-inner c-vqvdfg">
		<h2 class="section-heading animate-fade-in-up c-vqvdfg" style="animation-delay:80ms">
			Account
		</h2>

		<div class="account-card animate-fade-in-up c-vqvdfg" style="animation-delay:120ms">
			<div class="account-avatar-wrap c-vqvdfg">
				<div class="account-avatar c-vqvdfg">
					{#if user?.pfp}
						<img src={user.pfp || '/rover.jpg'} alt="" />
					{:else}
						<span class="account-avatar-initial c-vqvdfg"
							>{(user?.username ?? '?').slice(0, 2).toUpperCase()}</span
						>
					{/if}
				</div>
				<span class="account-avatar-badge c-vqvdfg" title="Change avatar">±</span>
			</div>
			<div class="account-body c-vqvdfg">
				<span class="account-sync c-vqvdfg"
					><span class="account-sync-dot c-vqvdfg"></span> Synced To Cloud</span
				>
				<h3 class="account-username c-vqvdfg">{user?.username ?? 'Guest'}</h3>
				<div class="account-meta c-vqvdfg">
					<span class="account-meta-item c-vqvdfg">
						<svg
							xmlns="http://www.w3.org/2000/svg"
							width="14"
							height="14"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
							><path d="M8 2v4" /><path d="M16 2v4" /><rect
								width="18"
								height="18"
								x="3"
								y="4"
								rx="2"
							/><path d="M3 10h18" /></svg
						>
						Joined {joined}
					</span>
					<span class="account-meta-item c-vqvdfg">· {joinedAgo}</span>
				</div>
				<p class="account-hint c-vqvdfg">Max upload size 1MB (JPEG, PNG, GIF, WEBP)</p>
				<div class="account-actions c-vqvdfg">
					<button
						class="btn-primary btn-verify c-vqvdfg"
						type="button"
						onclick={() => toasts.push('Account', 'Verification email sent.', 'success')}
						>Verify Email</button
					>
					<button
						class="btn-danger c-vqvdfg"
						type="button"
						onclick={() => (window.location.href = '/logout')}>Sign Out</button
					>
				</div>
			</div>
		</div>

		<div class="profile-form animate-fade-in-up c-vqvdfg">
			<div class="form-field c-vqvdfg">
				<label for="edit-username" class="c-vqvdfg">Username</label>
				<p class="form-hint c-vqvdfg">3-10 characters, letters and numbers only.</p>
				<input
					id="edit-username"
					type="text"
					maxlength="10"
					placeholder="username"
					class="c-vqvdfg"
					bind:value={username}
				/>
			</div>
			<div class="form-field c-vqvdfg">
				<label for="edit-displayname" class="c-vqvdfg">Display Name</label>
				<p class="form-hint c-vqvdfg">How others see your name. Up to 32 characters.</p>
				<input
					id="edit-displayname"
					type="text"
					maxlength="32"
					placeholder="Display Name"
					class="c-vqvdfg"
					bind:value={displayName}
				/>
			</div>
			<div class="form-field c-vqvdfg">
				<label for="edit-bio" class="c-vqvdfg">Bio</label>
				<p class="form-hint c-vqvdfg">Tell others a bit about you.</p>
				<textarea
					id="edit-bio"
					rows="3"
					maxlength="500"
					placeholder="Write something about yourself..."
					class="c-vqvdfg"
					bind:value={bio}
				></textarea>
				<span class="char-count c-vqvdfg">{bio.length}/500</span>
			</div>
			<div class="form-field c-vqvdfg">
				<label for="edit-website" class="c-vqvdfg">Website</label>
				<input
					id="edit-website"
					type="url"
					placeholder="https://yoursite.com"
					class="c-vqvdfg"
					bind:value={website}
				/>
			</div>
			<div class="form-actions c-vqvdfg">
				<button class="btn-primary c-vqvdfg" onclick={saveProfile}>Save Changes</button>
			</div>
		</div>
	</div>
</section>

<section class="settings-section c-vqvdfg" data-section="preferences" id="section-preferences">
	<div class="section-inner c-vqvdfg">
		<h2 class="section-heading animate-fade-in-up c-vqvdfg" style="animation-delay:100ms">
			Preferences
		</h2>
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
	</div>
</section>

<section class="settings-section c-vqvdfg" data-section="sync" id="section-sync">
	<div class="section-inner c-vqvdfg">
		<h2 class="section-heading animate-fade-in-up c-vqvdfg" style="animation-delay:100ms">Sync</h2>
		<div class="format-cards-grid animate-fade-in-up c-vqvdfg">
			{#each services as service}
				<div class="format-card c-vqvdfg" class:is-selected={service.connected}>
					<div class="fc-header c-vqvdfg">
						<div class="fc-icon c-vqvdfg">{service.name.slice(0, 1)}</div>
						<div>
							<h3 class="fc-title c-vqvdfg">{service.name}</h3>
							<p class="fc-desc c-vqvdfg">{service.hint}</p>
						</div>
					</div>
					<div class="integrator-actions c-vqvdfg">
						<span class="sync-state c-vqvdfg" class:is-on={service.connected}
							>{service.connected ? 'Connected' : 'Not connected'}</span
						>
						<button class="btn-outline c-vqvdfg" onclick={() => toggleSync(service.id)}
							>{service.connected ? 'Disconnect' : 'Connect'}</button
						>
					</div>
				</div>
			{/each}
		</div>
		<p class="form-hint c-vqvdfg" style="margin-top:24px">
			Sync runs every {sync.interval ?? 30} minutes while you are online. Progress is pushed from your
			watch history.
		</p>
	</div>
</section>

<section class="settings-section c-vqvdfg" data-section="security" id="section-security">
	<div class="section-inner c-vqvdfg">
		<h2 class="section-heading animate-fade-in-up c-vqvdfg" style="animation-delay:100ms">
			Security
		</h2>
		<div class="profile-form animate-fade-in-up c-vqvdfg">
			<form onsubmit={changePassword}>
				<div class="form-field c-vqvdfg">
					<label for="current-password" class="c-vqvdfg">Current password</label>
					<p class="form-hint c-vqvdfg">Confirm it is really you before changing anything.</p>
					<input
						id="current-password"
						type="password"
						autocomplete="current-password"
						class="c-vqvdfg"
						bind:value={current}
					/>
				</div>
				<div class="form-row c-vqvdfg">
					<div class="form-field c-vqvdfg">
						<label for="new-password" class="c-vqvdfg">New password</label>
						<p class="form-hint c-vqvdfg">At least 8 characters.</p>
						<input
							id="new-password"
							type="password"
							autocomplete="new-password"
							class="c-vqvdfg"
							bind:value={next}
						/>
					</div>
					<div class="form-field c-vqvdfg">
						<label for="confirm-password" class="c-vqvdfg">Confirm new password</label>
						<p class="form-hint c-vqvdfg">Repeat the new password.</p>
						<input
							id="confirm-password"
							type="password"
							autocomplete="new-password"
							class="c-vqvdfg"
							bind:value={confirm}
						/>
					</div>
				</div>
				<div class="form-actions c-vqvdfg">
					<button class="btn-primary c-vqvdfg" type="submit" disabled={saving}
						>{saving ? 'Saving…' : 'Update password'}</button
					>
				</div>
			</form>
		</div>

		<div class="info-card c-vqvdfg" style="margin-top:32px">
			<div class="info-card-row c-vqvdfg">
				<span class="info-card-label c-vqvdfg">Two-factor authentication</span>
				<span class="info-card-text c-vqvdfg">Not configured on this account.</span>
			</div>
			<div class="info-card-row c-vqvdfg">
				<span class="info-card-label c-vqvdfg">Active sessions</span>
				<span class="info-card-text c-vqvdfg">1 device signed in.</span>
			</div>
		</div>
	</div>
</section>

<style>
	section {
		scroll-margin-top: 88px;
	}
	section + section {
		border-top: 1px dashed rgba(255, 255, 255, 0.08);
	}
</style>
