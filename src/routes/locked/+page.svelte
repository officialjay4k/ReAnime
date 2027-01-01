<svelte:head>
	<meta name="robots" content="noindex" />
	<title>Locked | CloudHub</title>
</svelte:head>

<div class="flex min-h-[70vh] items-center justify-center px-6 text-center text-white">
	<div
		class="max-w-md rounded-3xl border border-white/10 bg-white/[0.04] p-8 shadow-2xl backdrop-blur-xl"
	>
		<div
			class="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-full bg-primary/15 text-primary"
		>
			<svg
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="1.75"
				stroke-linecap="round"
				stroke-linejoin="round"
				class="h-6 w-6"
				aria-hidden="true"
			>
				<rect x="4" y="10" width="16" height="11" rx="2" />
				<path d="M8 10V7a4 4 0 0 1 8 0v3" />
			</svg>
		</div>
		<h1 class="text-2xl font-black tracking-tight">This page is locked</h1>
		<p class="mt-3 text-sm leading-relaxed text-zinc-400">
			It’s currently being worked on and improved. Check back soon — the rest of CloudHub is still
			open.
		</p>
		<a
			href="/home"
			class="mt-6 inline-flex rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-black transition hover:opacity-90"
			>Back home</a
		>
	</div>
</div>
