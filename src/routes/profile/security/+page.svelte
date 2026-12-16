<script lang="ts">
	import { toasts } from '$lib/stores/app.svelte';
import SettingsShell from '$lib/components/SettingsShell.svelte';

	let current = $state('');
	let next = $state('');
	let confirm = $state('');
	let saving = $state(false);

	async function submit(event: SubmitEvent) {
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
</script>

<svelte:head>
	<title>Security - Re:ANIME</title>
</svelte:head>

<SettingsShell active="security">
<section class="settings-section c-vqvdfg" data-section="security" id="section-security">
	<div class="section-inner c-vqvdfg">
		<h2 class="section-heading animate-fade-in-up c-vqvdfg" style="animation-delay:100ms">Security</h2>

		<div class="profile-form animate-fade-in-up c-vqvdfg">
			<form onsubmit={submit}>
				<div class="form-field c-vqvdfg">
					<label for="current-password" class="c-vqvdfg">Current password</label>
					<p class="form-hint c-vqvdfg">Confirm it is really you before changing anything.</p>
					<input id="current-password" type="password" autocomplete="current-password" class="c-vqvdfg" bind:value={current} />
				</div>
				<div class="form-row c-vqvdfg">
					<div class="form-field c-vqvdfg">
						<label for="new-password" class="c-vqvdfg">New password</label>
						<p class="form-hint c-vqvdfg">At least 8 characters.</p>
						<input id="new-password" type="password" autocomplete="new-password" class="c-vqvdfg" bind:value={next} />
					</div>
					<div class="form-field c-vqvdfg">
						<label for="confirm-password" class="c-vqvdfg">Confirm new password</label>
						<p class="form-hint c-vqvdfg">Repeat the new password.</p>
						<input id="confirm-password" type="password" autocomplete="new-password" class="c-vqvdfg" bind:value={confirm} />
					</div>
				</div>
				<div class="form-actions c-vqvdfg">
					<button class="btn-primary c-vqvdfg" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Update password'}</button>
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
</SettingsShell>
