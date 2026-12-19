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

	type Notice = {
		enabled: boolean;
		dismissible: boolean;
		eyebrow: string;
		text: string;
		href: string;
		ctaLabel: string;
		ctaHref: string;
	};
	const emptyNotice: Notice = {
		enabled: false,
		dismissible: true,
		eyebrow: '',
		text: '',
		href: '',
		ctaLabel: '',
		ctaHref: ''
	};
	let notice = $state<Notice>({ ...emptyNotice, ...(data.notice ?? {}) });
	let savingNotice = $state(false);
	let regMode = $state<'open' | 'invite'>('open');
	let regCode = $state('');
	let savingReg = $state(false);
	let regLoaded = $state(false);

	async function loadRegistration() {
		try {
			const res = await fetch('/api/v1/admin/site', { credentials: 'include' });
			if (!res.ok) return;
			const body = await res.json();
			const reg = body?.site?.registration;
			regMode = reg?.mode === 'invite' ? 'invite' : 'open';
			regCode = reg?.code ?? '';
		} finally {
			regLoaded = true;
		}
	}

	async function saveRegistration() {
		savingReg = true;
		try {
			const res = await fetch('/api/v1/admin/registration', {
				method: 'PUT',
				credentials: 'include',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ mode: regMode, code: regCode })
			});
			const body = await res.json().catch(() => ({}));
			if (!res.ok) {
				alert(body?.message ?? 'Could not save');
				return;
			}
			regMode = body.registration?.mode ?? regMode;
			alert(regMode === 'open' ? 'Registration is open to everyone.' : 'Registration now needs the invite code.');
		} finally {
			savingReg = false;
		}
	}

	$effect(() => {
		if (!regLoaded) void loadRegistration();
	});

	type Member = { id: string; username: string; role: string; level: number };
	let members = $state<Member[]>([]);
	let resetting = $state('');
	let lastPassword = $state('');
	let lastUser = $state('');

	async function loadMembers() {
		const res = await fetch('/api/v1/admin/users');
		if (res.ok) members = ((await res.json()).users ?? []) as Member[];
	}
	loadMembers();

	async function resetPassword(member: Member) {
		resetting = member.id;
		try {
			const res = await fetch(`/api/v1/admin/users/${member.id}/password`, { method: 'POST' });
			const body = await res.json().catch(() => ({}));
			if (!res.ok) {
				toasts.push('Admin', body.message ?? 'Could not reset that password', 'error');
				return;
			}
			lastUser = body.username ?? member.username;
			lastPassword = body.password ?? '';
			toasts.push('Admin', `Password reset for ${lastUser}`, 'success');
		} finally {
			resetting = '';
		}
	}

	function downloadBackup() {
		location.href = '/api/v1/admin/backup';
	}

	async function saveNotice() {
		savingNotice = true;
		const res = await fetch('/api/v1/admin/site', {
			method: 'PUT',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ notice })
		}).catch(() => null);
		savingNotice = false;
		if (!res?.ok) {
			toasts.push('Admin', 'Could not save the notice.', 'error');
			return;
		}
		const payload = await res.json().catch(() => null);
		if (payload?.site?.notice) notice = payload.site.notice;
		toasts.push('Admin', notice.enabled ? 'Notice published.' : 'Notice hidden.', 'success');
	}

	type ShopItem = {
		id: string;
		type: 'frame' | 'nameplate' | 'profile_effect' | 'boost';
		name: string;
		description: string;
		price: number;
		rarity: 'common' | 'rare' | 'legendary' | 'mythic' | 'ultra_mythic';
	};
	let shop = $state<ShopItem[]>(
		(data.shop ?? []).map((item: ShopItem) => ({
			...item,
			rarity: item.rarity ?? 'common'
		}))
	);
	let savingShop = $state(false);

	function addShopItem() {
		shop = [
			...shop,
			{
				id: '',
				type: 'frame',
				name: '',
				description: '',
				price: 100,
				rarity: 'common'
			}
		];
	}

	function dropShopItem(index: number) {
		shop = shop.filter((_, i) => i !== index);
	}

	async function saveShop() {
		savingShop = true;
		const res = await fetch('/api/v1/admin/shop', {
			method: 'PUT',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ items: shop })
		}).catch(() => null);
		savingShop = false;
		if (!res?.ok) {
			toasts.push('Admin', 'Could not save the store.', 'error');
			return;
		}
		const payload = await res.json().catch(() => null);
		if (payload?.items) shop = payload.items;
		toasts.push('Admin', 'Store saved.', 'success');
	}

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
		a.download = `export-${new Date().toISOString().slice(0, 10)}.json`;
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

	<div class="mt-8 rounded-xl border border-white/[0.08] bg-white/[0.02]">
		<div class="flex items-center justify-between gap-3 border-b border-white/[0.06] px-4 py-3">
			<div>
				<h2 class="text-sm font-bold text-white">Home notice</h2>
				<p class="mt-0.5 text-xs text-zinc-500">
					The announcement strip on the home page. Hidden until it has text and is enabled.
				</p>
			</div>
			<div class="flex items-center gap-3">
				<label class="flex items-center gap-2 text-xs text-zinc-400">
					<input type="checkbox" bind:checked={notice.enabled} class="size-3.5 accent-primary" />
					Visible
				</label>
				<button
					type="button"
					class="rounded-md bg-primary px-3 py-1.5 text-xs font-bold text-black disabled:opacity-50"
					onclick={saveNotice}
					disabled={savingNotice}>{savingNotice ? 'Saving…' : 'Save'}</button
				>
			</div>
		</div>
		<div class="grid gap-3 p-4 sm:grid-cols-2">
			<label class="text-[10px] uppercase tracking-wider text-zinc-500 sm:col-span-2"
				>Text
				<input
					class="mt-1 w-full rounded-md border border-white/10 bg-black/40 px-2 py-1.5 text-sm text-white"
					bind:value={notice.text}
					maxlength="240"
					placeholder="Short announcement members see on the home page"
				/>
			</label>
			<label class="text-[10px] uppercase tracking-wider text-zinc-500"
				>Eyebrow
				<input
					class="mt-1 w-full rounded-md border border-white/10 bg-black/40 px-2 py-1.5 text-sm text-white"
					bind:value={notice.eyebrow}
					maxlength="48"
					placeholder="Optional label"
				/>
			</label>
			<label class="text-[10px] uppercase tracking-wider text-zinc-500"
				>Link
				<input
					class="mt-1 w-full rounded-md border border-white/10 bg-black/40 px-2 py-1.5 text-sm text-white"
					bind:value={notice.href}
					placeholder="/path or https://…"
				/>
			</label>
			<label class="text-[10px] uppercase tracking-wider text-zinc-500"
				>Button label
				<input
					class="mt-1 w-full rounded-md border border-white/10 bg-black/40 px-2 py-1.5 text-sm text-white"
					bind:value={notice.ctaLabel}
					maxlength="32"
					placeholder="Optional"
				/>
			</label>
			<label class="text-[10px] uppercase tracking-wider text-zinc-500"
				>Button link
				<input
					class="mt-1 w-full rounded-md border border-white/10 bg-black/40 px-2 py-1.5 text-sm text-white"
					bind:value={notice.ctaHref}
					placeholder="/path or https://…"
				/>
			</label>
			<label class="flex items-center gap-2 text-xs text-zinc-400 sm:col-span-2">
				<input type="checkbox" bind:checked={notice.dismissible} class="size-3.5 accent-primary" />
				Members can dismiss it
			</label>
		</div>
	</div>

	<div class="mt-8 rounded-xl border border-white/[0.08] bg-white/[0.02]">
		<div class="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
			<div>
				<h2 class="text-sm font-bold text-white">Who can register</h2>
				<p class="mt-0.5 text-xs text-zinc-500">
					Stored here, not in the deployment's environment, so it can be changed without a redeploy.
				</p>
			</div>
			<button
				type="button"
				class="rounded-md bg-primary px-3 py-1.5 text-xs font-bold text-black disabled:opacity-50"
				onclick={saveRegistration}
				disabled={savingReg}>{savingReg ? 'Saving…' : 'Save'}</button
			>
		</div>
		<div class="grid gap-3 p-4 sm:grid-cols-2">
			<label class="text-[10px] uppercase tracking-wider text-zinc-500"
				>Mode
				<select
					class="mt-1 w-full rounded-md border border-white/10 bg-black/40 px-2 py-1.5 text-sm text-white"
					bind:value={regMode}
				>
					<option value="open">Open — anyone can create an account</option>
					<option value="invite">Invite only — needs a code</option>
				</select>
			</label>
			<label class="text-[10px] uppercase tracking-wider text-zinc-500"
				>Invite code
				<input
					class="mt-1 w-full rounded-md border border-white/10 bg-black/40 px-2 py-1.5 text-sm text-white disabled:opacity-40"
					bind:value={regCode}
					maxlength="64"
					disabled={regMode === 'open'}
					placeholder="At least 3 characters"
				/>
			</label>
			<p class="text-xs text-zinc-500 sm:col-span-2">
				{regMode === 'open'
					? 'The first account on an empty site becomes Admin; everyone after that is a member.'
					: 'Share the code with the people you want in. The dialog asks for it automatically.'}
			</p>
		</div>
	</div>

	<div class="mt-8 rounded-xl border border-white/[0.08] bg-white/[0.02]">
		<div class="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
			<div>
				<h2 class="text-sm font-bold text-white">Shop stock</h2>
				<p class="mt-0.5 text-xs text-zinc-500">
					What members can buy. An empty list means an empty storefront.
				</p>
			</div>
			<div class="flex gap-2">
				<button
					type="button"
					class="rounded-md border border-white/10 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-white/[0.06]"
					onclick={addShopItem}>+ Item</button
				>
				<button
					type="button"
					class="rounded-md bg-primary px-3 py-1.5 text-xs font-bold text-black disabled:opacity-50"
					onclick={saveShop}
					disabled={savingShop}>{savingShop ? 'Saving…' : 'Save'}</button
				>
			</div>
		</div>
		{#if shop.length}
			<ul class="divide-y divide-white/[0.05]">
				{#each shop as item, index (index)}
					<li class="grid gap-2 p-4 sm:grid-cols-[1fr_9rem_4.5rem_8rem_2rem] sm:items-center">
						<div class="grid gap-1.5">
							<input
								class="rounded-md border border-white/10 bg-black/40 px-2 py-1.5 text-sm text-white"
								bind:value={item.name}
								placeholder="Name"
							/>
							<input
								class="rounded-md border border-white/10 bg-black/40 px-2 py-1.5 text-xs text-zinc-300"
								bind:value={item.description}
								placeholder="Description"
							/>
						</div>
						<label class="text-[10px] uppercase tracking-wider text-zinc-500"
							>Type
							<select
								class="mt-1 w-full rounded-md border border-white/10 bg-black/40 px-2 py-1.5 text-sm text-white"
								bind:value={item.type}
							>
								<option value="frame">frame</option>
								<option value="nameplate">nameplate</option>
								<option value="profile_effect">effect</option>
								<option value="boost">boost</option>
							</select>
						</label>
						<label class="text-[10px] uppercase tracking-wider text-zinc-500"
							>Price
							<input
								type="number"
								min="0"
								class="mt-1 w-full rounded-md border border-white/10 bg-black/40 px-2 py-1.5 text-sm text-white"
								bind:value={item.price}
							/>
						</label>
						<label class="text-[10px] uppercase tracking-wider text-zinc-500"
							>Rarity
							<select
								class="mt-1 w-full rounded-md border border-white/10 bg-black/40 px-2 py-1.5 text-sm text-white"
								bind:value={item.rarity}
							>
								<option value="common">common</option>
								<option value="rare">rare</option>
								<option value="legendary">legendary</option>
								<option value="mythic">mythic</option>
								<option value="ultra_mythic">ultra mythic</option>
							</select>
						</label>
						<button
							type="button"
							class="text-xs text-zinc-500 hover:text-red-400"
							onclick={() => dropShopItem(index)}
							aria-label="Remove item">✕</button
						>
					</li>
				{/each}
			</ul>
		{:else}
			<p class="px-4 py-8 text-center text-xs text-zinc-500">
				No stock yet. The shop page shows an empty state until you add an item.
			</p>
		{/if}
	</div>

	<div class="mt-8 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
		<h2 class="text-sm font-bold text-white">Members</h2>
		<p class="mt-1 text-xs text-zinc-500">
			There is no mailer here, so this is the only way back in for someone who forgets a password. A
			reset signs them out everywhere and shows the new password once.
		</p>
		<ul class="mt-3 divide-y divide-white/[0.06]">
			{#each members as member (member.id)}
				<li class="flex items-center justify-between gap-3 py-2">
					<span class="min-w-0 truncate text-xs text-zinc-300">
						{member.username}
						<span class="ml-1 text-[10px] tracking-wider text-zinc-600 uppercase">{member.role}</span>
					</span>
					<button
						type="button"
						class="shrink-0 rounded-md border border-white/10 px-2.5 py-1 text-[11px] font-semibold text-zinc-300 hover:bg-white/[0.06] disabled:opacity-50"
						onclick={() => resetPassword(member)}
						disabled={resetting === member.id}
						>{resetting === member.id ? 'Resetting…' : 'Reset password'}</button
					>
				</li>
			{:else}
				<li class="py-2 text-xs text-zinc-500">No members yet.</li>
			{/each}
		</ul>
		{#if lastPassword}
			<p class="mt-3 rounded-md border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
				New password for {lastUser}: <code class="font-mono">{lastPassword}</code> — copy it now, it is
				not shown again.
			</p>
		{/if}
		<div class="mt-4 flex flex-wrap gap-2">
			<button
				type="button"
				class="rounded-md border border-white/10 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-white/[0.06]"
				onclick={downloadBackup}>Download snapshot</button
			>
			<button
				type="button"
				class="rounded-md border border-white/10 px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-white/[0.06]"
				onclick={loadMembers}>Refresh</button
			>
		</div>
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
