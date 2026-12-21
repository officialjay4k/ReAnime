<script lang="ts">
	import { toasts } from '$lib/stores/app.svelte';
</script>

<div
	class="toast-host pointer-events-none fixed right-4 bottom-4 z-[10120] flex w-[min(92vw,22rem)] flex-col gap-2"
		data-toasts=""
>
	{#each toasts.items as toast, __key (toast.id + ':' + __key)}
		<div
			class="toast pointer-events-auto flex items-start gap-3 rounded-xl border border-white/10 bg-[#0b0b0d]/95 px-4 py-3 shadow-2xl shadow-black/70 backdrop-blur-xl"
			role="status"
			style="animation: hud-menu-in .18s cubic-bezier(.4,0,.2,1)"
		>
			<span
				class="mt-1 size-1.5 shrink-0 rounded-full"
				style="background:{toast.tone === 'error'
					? '#f87171'
					: toast.tone === 'success'
						? 'var(--primary)'
						: '#a1a1aa'}"
			></span>
			<div class="min-w-0 flex-1">
				<p class="text-sm font-semibold text-white">{toast.title}</p>
				{#if toast.body}<p class="mt-0.5 text-xs text-zinc-400">{toast.body}</p>{/if}
			</div>
			<button
				class="text-zinc-500 transition-colors hover:text-white"
				aria-label="Dismiss"
				onclick={() => toasts.dismiss(toast.id)}
			>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					width="16"
					height="16"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					class="size-3.5"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg
				>
			</button>
		</div>
	{/each}
</div>
