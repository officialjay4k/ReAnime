<script lang="ts">
import { page } from '$app/state';

const status = $derived(page.status);
const message = $derived(
status === 404
? "We couldn't find the page you're looking for., please try again later."
: (page.error?.message ?? 'Something went wrong, please try again later.')
);
</script>

<svelte:head>
<title>{status} — Error | Re:ANIME</title>
</svelte:head>

<div class="flex min-h-[70vh] items-center justify-center px-6 text-white">
<div class="flex items-center gap-6">
<span class="tabular-nums text-2xl font-normal text-zinc-300">{status}</span>
<span class="h-10 w-px bg-white/20" aria-hidden="true"></span>
<p class="max-w-xl text-base font-bold">{message}</p>
</div>
</div>
