<script lang="ts">
	interface Props {
		open: boolean;
		title: string;
		message: string;
		confirmLabel?: string;
		cancelLabel?: string;
		onconfirm: () => void;
		oncancel: () => void;
	}

	let {
		open,
		title,
		message,
		confirmLabel = 'Remove',
		cancelLabel = 'Cancel',
		onconfirm,
		oncancel
	}: Props = $props();

	let confirmButton: HTMLButtonElement | undefined = $state();

	$effect(() => {
		if (!open) return;
		const id = setTimeout(() => confirmButton?.focus(), 30);
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') oncancel();
		};
		window.addEventListener('keydown', onKey);
		return () => {
			clearTimeout(id);
			window.removeEventListener('keydown', onKey);
		};
	});
</script>

{#if open}
	<div
		class="fixed inset-0 z-[10001] bg-black/80 animate-in fade-in-0 duration-200"
		role="presentation"
		onclick={oncancel}
	></div>
	<div
		class="fixed top-[50%] left-[50%] z-[10002] w-full max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] overflow-hidden rounded-lg border border-white/[0.08] bg-[#0a0a0a] text-white shadow-2xl shadow-black/60 animate-in fade-in-0 zoom-in-95 sm:max-w-[420px]"
		role="alertdialog"
		aria-modal="true"
		aria-labelledby="confirm-title"
		aria-describedby="confirm-message"
	>
		<div class="h-1 w-full bg-gradient-to-r from-primary/60 via-primary to-primary/60"></div>
		<div class="px-6 pt-6 pb-2">
			<h2 id="confirm-title" class="text-lg font-bold">{title}</h2>
			<p id="confirm-message" class="mt-2 text-sm leading-relaxed text-gray-400">{message}</p>
		</div>
		<div class="xmas-caps flex items-center justify-end gap-2 px-6 pt-4 pb-6">
			<button
				type="button"
				class="rounded border border-white/10 px-4 py-2 text-sm font-medium text-gray-300 transition-colors hover:bg-white/5 hover:text-white"
				onclick={oncancel}
			>
				{cancelLabel}
			</button>
			<button
				type="button"
				bind:this={confirmButton}
				class="rounded bg-primary px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary/90"
				onclick={onconfirm}
			>
				{confirmLabel}
			</button>
		</div>
	</div>
{/if}
