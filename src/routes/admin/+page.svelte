<script lang="ts">
	import { toasts } from '$lib/stores/app.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	type Quest = {
		id: string;
		title: string;
		description: string;
		goal: number;
		reward: number;
		kind: 'daily' | 'weekly';
	};
	let quests = $state<Quest[]>((data.quests ?? []).map((q: Quest) => ({ ...q })));
	let saving = $state(false);
	let busy = $state(false);

	function addQuest() {
		quests = [
			...quests,
			{ id: '', title: '', description: '', goal: 1, reward: 25, kind: 'daily' as const }
		];
	}

	function dropQuest(index: number) {
		quests = quests.filter((_, i) => i !== index);
	}

	async function save() {
		saving = true;
		const res = await fetch('/api/v1/admin/quests', {
			method: 'PUT',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ quests })
		}).catch(() => null);
		saving = false;
		if (!res?.ok) {
			toasts.push('Admin', 'Could not save the quest board.', 'error');
			return;
		}
		const payload = await res.json().catch(() => null);
		if (payload?.quests) quests = payload.quests;
		toasts.push('Admin', 'Quest board saved.', 'success');
	}

	async function exportData() {
		busy = true;
		const res = await fetch('/api/v1/admin/export').catch(() => null);
		busy = false;
		if (!res?.ok) {
			toasts.push('Admin', 'Export failed.', 'error');
			return;
		}
		const blob = await res.blob();
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = `reanime-export-${new Date().toISOString().slice(0, 10)}.json`;
		a.click();
		URL.revokeObjectURL(url);
	}

	async function importData(event: Event) {
		const input = event.target as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		busy = true;
		try {
			const text = await file.text();
			const parsed = JSON.parse(text);
			const res = await fetch('/api/v1/admin/import', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ data: parsed.data ?? parsed })
			});
			toasts.push(
				'Admin',
				res.ok ? 'Import merged.' : 'Import failed.',
				res.ok ? 'success' : 'error'
			);
		} catch {
			toasts.push('Admin', 'That file is not valid JSON.', 'error');
		} finally {
			busy = false;
			input.value = '';
		}
	}
</script>

<svelte:head><title>Admin · Re:ANIME</title></svelte:head>

<section class="mx-auto w-full max-w-4xl px-4 py-10">
	<h1 class="text-2xl font-black tracking-tight text-white">Admin</h1>
	<p class="mt-1 text-sm text-zinc-500">
		The quest board members see, plus a portable copy of everything this instance stores.
	</p>

	<div class="mt-8 rounded-xl border border-white/[0.08] bg-white/[0.02]">
		<div class="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
			<h2 class="text-sm font-bold text-white">Daily quests</h2>
			<div class="flex gap-2">
				<button
					type="button"
					class="rounded-md border border-white/10 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-white/[0.06]"
					onclick={addQuest}>+ Quest</button
				>
				<button
					type="button"
					class="rounded-md bg-primary px-3 py-1.5 text-xs font-bold text-black disabled:opacity-50"
					onclick={save}
					disabled={saving}>{saving ? 'Saving…' : 'Save'}</button
				>
			</div>
		</div>
		<ul class="divide-y divide-white/[0.05]">
			{#each quests as quest, index (index)}
				<li class="grid gap-2 p-4 sm:grid-cols-[1fr_4rem_4rem_6rem_2rem] sm:items-center">
					<div class="grid gap-1.5">
						<input
							class="rounded-md border border-white/10 bg-black/40 px-2 py-1.5 text-sm text-white"
							bind:value={quest.title}
							placeholder="Title"
						/>
						<input
							class="rounded-md border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-zinc-300"
							bind:value={quest.description}
							placeholder="Description"
						/>
					</div>
					<label class="text-[10px] uppercase tracking-wider text-zinc-500"
						>Goal
						<input
							type="number"
							min="1"
							class="mt-1 w-full rounded-md border border-white/10 bg-black/40 px-2 py-1.5 text-sm text-white"
							bind:value={quest.goal}
						/>
					</label>
					<label class="text-[10px] uppercase tracking-wider text-zinc-500"
						>XP
						<input
							type="number"
							min="0"
							class="mt-1 w-full rounded-md border border-white/10 bg-black/40 px-2 py-1.5 text-sm text-white"
							bind:value={quest.reward}
						/>
					</label>
					<label class="text-[10px] uppercase tracking-wider text-zinc-500"
						>Kind
						<select
							class="mt-1 w-full rounded-md border border-white/10 bg-black/40 px-2 py-1.5 text-sm text-white"
							bind:value={quest.kind}
						>
							<option value="daily">daily</option>
							<option value="weekly">weekly</option>
						</select>
					</label>
					<button
						type="button"
						class="text-xs text-zinc-500 hover:text-red-400"
						onclick={() => dropQuest(index)}
						aria-label="Remove quest">✕</button
					>
				</li>
			{/each}
		</ul>
	</div>

	<div class="mt-8 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
		<h2 class="text-sm font-bold text-white">Import / export</h2>
		<p class="mt-1 text-xs text-zinc-500">
			Export writes every collection as JSON. Import merges by id: known rows are replaced, new ones
			appended.
		</p>
		<div class="mt-3 flex flex-wrap gap-2">
			<button
				type="button"
				class="rounded-md border border-white/10 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-white/[0.06] disabled:opacity-50"
				onclick={exportData}
				disabled={busy}>Export JSON</button
			>
			<label
				class="cursor-pointer rounded-md border border-white/10 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-white/[0.06]"
			>
				Import JSON
				<input type="file" accept="application/json" class="hidden" onchange={importData} />
			</label>
		</div>
	</div>
</section>
