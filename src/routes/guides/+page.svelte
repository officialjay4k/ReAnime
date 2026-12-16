<script lang="ts">
	const groups = [
		{
			title: 'Getting started',
			items: [
				{ name: 'Creating an account', body: 'Sign up with an email address, pick a username, and confirm the address. Accounts keep your watch history, lists and level.' },
				{ name: 'Finding something to watch', body: 'Use the search bar with the S shortcut, or browse the seasonal rows on home. Filters cover genre, year, format, status, studio and audio.' },
				{ name: 'Subtitles and dubs', body: 'Every episode carries a sub and, where a dub exists, a dub track. Switch inside the player with the subtitle button or the C shortcut.' }
			]
		},
		{
			title: 'Player',
			items: [
				{ name: 'Keyboard shortcuts', body: 'Space or K play/pause, J/L seek 5s, arrows seek and change volume, F fullscreen, M mute, C captions, P picture-in-picture.' },
				{ name: 'Quality and servers', body: 'The gear menu lists the renditions the stream offers and Auto follows your bandwidth. If a server is slow, switch server under the player.' },
				{ name: 'Continue watching', body: 'Progress saves every few seconds. The home row and /continue-watching pick up where you stopped, across devices.' }
			]
		},
		{
			title: 'Community',
			items: [
				{ name: 'Comments and spoilers', body: 'Comment on episodes, anime and news. Mark a comment as a spoiler and it stays blurred until a reader opts in.' },
				{ name: 'Friends and messages', body: 'Add friends by username, see who is online and message them directly. Privacy can be locked down in preferences.' },
				{ name: 'Watch2Gether', body: 'Open a room, share the link, and playback stays in sync for everyone in it.' }
			]
		},
		{
			title: 'Progress',
			items: [
				{ name: 'XP and levels', body: 'Watching, commenting and daily check-ins grant XP. Levels unlock titles, frames and nameplates.' },
				{ name: 'Selenite', body: 'Selenite is the cosmetic currency. Claim daily, finish quests, or win chess tables to earn more.' },
				{ name: 'Quests', body: 'Daily quests reset at midnight UTC. Claim rewards from /quests once a quest completes.' }
			]
		}
	];
</script>

<svelte:head>
	<title>Guides — Re:ANIME</title>
</svelte:head>

<div class="mx-auto max-w-3xl px-4 pt-20 pb-10">
	<h1 class="text-3xl font-black tracking-tight text-white">Guides</h1>
	<p class="mt-1 text-sm text-zinc-500">Short answers to the things people ask most</p>

	<div class="mt-6 space-y-6">
		{#each groups as group}
			<section>
				<h2 class="mb-2 flex items-center gap-2 text-sm font-bold text-white">
					<span class="h-4 w-1 rounded-full bg-primary"></span> {group.title}
				</h2>
				<div class="space-y-1.5">
					{#each group.items as item}
						<details class="group rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2">
							<summary class="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-zinc-200">
								{item.name}
								<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="size-4 text-zinc-600 transition-transform group-open:rotate-180" aria-hidden="true"><use href="#pr-icon-chevron-right"></use></svg>
							</summary>
							<p class="mt-2 text-xs leading-relaxed text-zinc-400">{item.body}</p>
						</details>
					{/each}
				</div>
			</section>
		{/each}
	</div>
</div>
