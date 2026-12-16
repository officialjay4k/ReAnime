<script lang="ts">
	import { page } from '$app/state';
	import { toasts } from '$lib/stores/app.svelte';
import SettingsShell from '$lib/components/SettingsShell.svelte';

	const data = $derived(page.data as any);
	const sync = $derived(data.sync ?? {});

	const services = [
		{ id: 'anilist', name: 'AniList', hint: 'Import your list, scores and progress.', connected: Boolean(sync.anilist) },
		{ id: 'mal', name: 'MyAnimeList', hint: 'Mirror your watch status to MAL.', connected: Boolean(sync.mal) }
	];

	async function toggle(id: string) {
		const res = await fetch('/api/v1/user/sync', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ service: id })
		}).catch(() => null);
		if (res?.ok) toasts.push('Sync', 'Sync settings saved.', 'success');
		else toasts.push('Sync', 'Could not reach the sync service.', 'error');
	}
</script>

<svelte:head>
	<title>Sync - Re:ANIME</title>
</svelte:head>

<SettingsShell active="sync">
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
						<span class="integrator-badge c-vqvdfg">{service.connected ? 'Connected' : 'Disconnected'}</span>
						<button class="btn-outline c-vqvdfg" onclick={() => toggle(service.id)}>
							{service.connected ? 'Disconnect' : 'Connect'}
						</button>
					</div>
				</div>
			{/each}
		</div>

		<p class="form-hint c-vqvdfg" style="margin-top:24px">
			Sync runs every {sync.interval ?? 30} minutes while you are online. Progress is pushed from your watch history.
		</p>
	</div>
</section>
</SettingsShell>
