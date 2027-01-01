<script lang="ts">
	import EpisodeTags from '$lib/components/EpisodeTags.svelte';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { aboutHtml, cleanText } from '$lib/utils/text';
	import { etDateTime } from '$lib/format/time';
	import AnimeRating from '$lib/components/AnimeRating.svelte';
	import CommentsSection from '$lib/components/CommentsSection.svelte';
	import ReportIssueDialog from '$lib/components/watch/ReportIssueDialog.svelte';
	import CreateRoomDialog from '$lib/components/watch/CreateRoomDialog.svelte';
	import Player from '$lib/components/Player.svelte';
	import PlayerIsland from '$lib/player-v1/PlayerIsland.svelte';
	import {
		createProgressSaver,
		readLocalProgress,
		resumeStart,
		shouldPrefetchNext,
		writeLocalProgress
	} from '$lib/player-v1/progress';
	import { toV1Subtitles, isMp4Source } from '$lib/player-v1/adapt';
	import { mergeServers } from '$lib/server-menu';
	import { titleOf, post, get, del } from '$lib/api';
	import { resolveRetryable } from '$lib/watch-retry';
	import { ui, toasts } from '$lib/stores/app.svelte';
	import { xmas } from '$lib/stores/xmas.svelte';
	import { SNOW_CAP } from '$lib/xmas-snow-cap';
	import { etDateShort } from '$lib/time';
	import { session } from '$lib/stores/session.svelte';
	import { readPlaybackPrefs, writePlaybackPref } from '$lib/settings/device-prefs';
	import { readEpisodePref, writeEpisodePref, audioFilterKey } from '$lib/utils/episode-prefs';
	import { audioMissing as isAudioMissing } from '$lib/utils/episode-audio';
	import {
		dedupeTracks,
		dubIsAvailable,
		expandTracks,
		playlistKey,
		providerOptions,
		publishRows
	} from '$lib/provider-list';

	const data = $derived(page.data as any);
	const anime = $derived(data.anime);
	const title = $derived(anime ? titleOf(anime, ui.romajiTitles) : 'Unknown Title');
	// The loader fills an "Unknown Title" shell for ids the catalogue cannot resolve, so the
	// empty id - not a missing object - is what says there is nothing to resolve.
	const missingTitle = $derived(!anime?.anime_id);
	const episodes = $derived<any[]>(data.episodes ?? []);
	const epNumber = $derived(Number(data.ep) || 1);
	const episode = $derived(episodes.find((e: any) => e.number === epNumber) ?? episodes[0]);
	// Every playback switch starts off for a visitor who has not answered, which is
	// what the reference does; the answer lives in project_r_prefs and is read
	// synchronously so the player knows about it before it mounts.
	const storedPlayback = readPlaybackPrefs();
	const prefs = {
		autoPlay: storedPlayback.autoPlay,
		autoNext: storedPlayback.autoNext,
		skipIntro: storedPlayback.skipIntro,
		skipOutro: storedPlayback.skipOutro,
		preferDub: storedPlayback.defaultLang === 'english'
	};
	const watched = $derived<number[]>((data.watched ?? []) as number[]);
	const dimWatched = (n: number) => ui.dimWatched && watched.includes(n);

	const storedShield = () => readEpisodePref('spoilerMode') === 'true';

	// The server rows swap the source in place, so the pick outranks the URL.
	let pickedLang = $state<string | null>(null);
	let pickedServer = $state<string | null>(null);
	// The source on screen is pinned per episode and track. Providers ship one manifest
	// carrying both audio renditions, so the row already playing a dub usually *is* the dub:
	// a resolved dub row is another button on the card, not a reason to load a second source.
	// Without the pin, a menu filling in after the first frame remounted the player two or
	// three times, and each remount re-buffered from zero.
	let pinnedStream = $state<{ key: string; url: string; row: any } | null>(null);
	// Languages of the renditions the loaded manifest carries, reported by the player.
	let sourceAudioLangs = $state<string[]>([]);
	const server = $derived.by<string>(
		() =>
			pickedServer ??
			(data.serverExplicit ? data.server : (storedPlayback.servers?.[lang] ?? data.server)) ??
			'HD-2'
	);

	// The manifest comes from the server: an operator-configured edge (the Cloudflare
	// worker in workers/stream/) with the in-repo ladder as the fallback.
	// Episode sources are resolved on demand: the page renders at once and the
	// player fills in when a provider answers, or shows why none did.
	let resolvedByKey = $state<{ key: string; servers: any[] }[]>([]);
	// Keys a provider has actually answered for, so a row can say it is empty without the
	// button list having to be emptied first.
	let answeredKeys = $state<string[]>([]);
	// A resolve that never reached the network is not an answer, and the page cannot tell the
	// viewer to pick another server before it has seen a single row. The key lands here so the
	// card stops spinning and offers the retry instead.
	let failedKeys = $state<string[]>([]);
	const resolveRetries = new Map<string, number>();
	const markAnswered = (key: string): void => {
		if (!answeredKeys.includes(key)) answeredKeys = [...answeredKeys, key];
	};
	let pendingKeys = $state<string[]>([]);
	// A title the resolver does not know will not start answering: every further ask is spinner time.
	let unknownTitle = $state(false);
	// An episode link is a navigation, and resolution only starts once the new data lands.
	// Without a flag the player sits on the old frame for a second and reads as dead.
	let booting = $state(false);
	// A dub link for an episode no provider dubs must still play something, and it must say
	// which audio it fell back to instead of leaving a silent player behind.
	let dubFallback = $state(false);
	// The subtitle source can end up playing a dub the viewer asked for and did not get, and by
	// then `lang` already reads 'sub'. What the card says is decided by the request, not by the
	// track that replaced it.
	let dubAsked = $state(false);
	// Set when the source on screen never produced a frame and there was nothing to
	// switch to; an episode that has sources must not read as one that has none.
	let stalledSource = $state(false);
	$effect(() => {
		void epNumber;
		booting = false;
	});
	let dubTrackKey = '';
	$effect(() => {
		const key = `${anime?.anime_id ?? ''}:${epNumber}`;
		if (key === dubTrackKey) return;
		dubTrackKey = key;
		// The answer belongs to one episode: a fallback on episode four says nothing about five.
		dubFallback = false;
		// The request is the evidence: an effect that runs after the fallback already moved
		// `lang` to sub would otherwise conclude no dub was ever asked for and drop the row.
		dubAsked = (data.langExplicit && data.lang === 'dub') || lang === 'dub';
	});
	let failure = $state('');
	const done = new Set<string>();
	/** A dub the badge promises is asked again after a sweep that found nothing. */
	const dubRetries = new Map<string, number>();
	let dubTimer: ReturnType<typeof setTimeout> | null = null;
	$effect(() => () => {
		if (dubTimer) clearTimeout(dubTimer);
	});
	const inflight = new Set<string>();
	// Episodes already warmed in the background, so a click never pays for a sweep.
	const prefetched = new Set<number>();
	// Episode keys whose menu was already filled after playback started.
	const filled = new Set<string>();

	// Resolutions are cached per episode, so the list has to be narrowed to the
	// episode on screen or the previous one keeps winning the lookup.
	// A row that only repeats another track's playlist is not that track's source: the
	// document can carry the sub answer under both keys, and one provider serves one encode
	// for both tracks, so the card would show the same button twice.
	// The document names each provider once and keeps its dub on the same entry, so the card
	// expands it back into the two rows it draws.
	const prefill = $derived(dedupeTracks(expandTracks((data.servers ?? []) as any[] as any[])));
	const servers = $derived(
		dedupeTracks([
			...prefill,
			...resolvedByKey
				.filter((entry) => entry.key.startsWith(`${anime?.anime_id}:${epNumber}:`))
				.flatMap((entry) => entry.servers)
		] as any[])
	);
	const selectedServer = $derived.by(() => {
		const rows = servers.filter((s: any) => s.language === lang);
		const picked = rows.find((s: any) => s.id === server) ?? null;
		// The provider's own player is what the reference site puts on screen first: it
		// plays with the provider's headers, while our relay has to fetch the same bytes
		// itself. A URL that names a server, or a viewer who already chose one, wins.
		if (!data.serverExplicit && !pickedServer) {
			const embed = rows.find((s: any) => s.embed?.url);
			if (embed) return embed;
		}
		return (
			picked ??
			// The default row is the one carrying the seek-preview sheet, the way the
			// reference player's own source does.
			servers
				.filter((s: any) => s.language === lang)
				// The provider's own player is what the reference site puts on screen first:
				// it plays with the provider's headers, while our relay has to fetch the
				// same bytes itself. A row the resolver already fetched comes after it, and
				// a dead first row costs the manifest timeout.
				.sort(
					(a: any, b: any) =>
						Number(Boolean(b.embed?.url)) - Number(Boolean(a.embed?.url)) ||
						Number(Boolean(b.manifest)) - Number(Boolean(a.manifest)) ||
						Number(Boolean(b.thumbnails)) - Number(Boolean(a.thumbnails))
				)[0] ??
			null
		);
	});

	let probedKey = '';
	$effect(() => {
		const key = `${anime?.anime_id ?? ''}:${epNumber}:${lang}`;
		if (probedKey === key || server || !servers.length) return;
		probedKey = key;
		void (async () => {
			for (const entry of servers.filter(
				(row: any) => (row.language ?? 'sub') === lang && row.hls
			)) {
				const id = await probeSource(entry);
				if (id) {
					if (id !== activeServerId) pickSource(lang, id);
					return;
				}
			}
		})();
	});

	// The row the URL (or a click) named is the one that must read as active, even while the
	// resolver is still filling the others: `?server=HD-6` highlights HD-6 the moment that row
	// exists. Only when the named id never appears does the highlight follow the picture, so a
	// title missing its named row still marks what is playing.
	const namedServerId = $derived<string>(server ?? '');
	const activeServerId = $derived<string>(
		(namedServerId &&
		servers.some(
			(s: any) =>
				String(s.id) === namedServerId &&
				((s.language ?? 'sub') === lang || /^h-?sub$/i.test(String(s.label ?? '').trim()))
		)
			? namedServerId
			: '') ||
			selectedServer?.id ||
			server
	);
	// A dub the resolver could not fill must not strand the page, so a failed dub
	// resolution falls back to the sub track.
	// The catalogue's dub flags are stale (One Piece reports none while the resolver
	// fills a dub track), so a resolved dub row is the better signal.
	const dubEntry = $derived(
		resolvedByKey.find((entry) => entry.key === `${anime?.anime_id}:${epNumber}:dub`)
	);
	// Every episode carries its own audio flags in the initial payload, so badges and
	// the DUB row are decided before the first paint and never wait on a resolve.
	const epDub = $derived(Boolean((episode as any)?.dub));
	const dubCount = $derived(episodes.filter((ep: any) => ep.dub).length);
	// Providers answer with their own episode lists, which is the only honest source for
	// "is there a dub here": AniList's series flag says the show has one somewhere, and a
	// resolve that has not finished yet says nothing at all. The row renders from this
	// before any stream is asked for.
	let audioCounts = $state<{ sub: number; dub: number } | null>(null);
	$effect(() => {
		const id = anime?.anime_id;
		if (!id) return;
		let live = true;
		fetch(`/api/v1/stream/availability?anime=${encodeURIComponent(id)}`)
			.then((res) => (res.ok ? res.json() : null))
			.then((body) => {
				if (live && body?.episodes) audioCounts = body.episodes;
			})
			.catch(() => {});
		return () => {
			live = false;
		};
	});
	// A resolve that came back with a dub outranks the flags: that is the evidence the
	// badge is meant to summarise.
	const dubResolved = $derived(
		resolvedByKey.some(
			(entry) =>
				entry.key === `${anime?.anime_id}:${epNumber}:dub` && (entry.servers?.length ?? 0) > 0
		) || servers.some((row: any) => (row.language ?? 'sub') === 'dub' && row.hls)
	);
	const dubAvailable = $derived(
		dubResolved ||
			dubIsAvailable({
				epDub,
				dubEpisodes: dubCount,
				providerDubs: audioCounts?.dub ?? null,
				seriesDubs: Number(anime?.dubbed ?? 0)
			})
	);
	const subCount = $derived(episodes.filter((ep: any) => ep.sub).length);
	const subAvailable = $derived(
		(audioCounts?.sub ?? 0) > 0 || subCount > 0 || Boolean(anime?.subbed)
	);
	let audioFilter = $state<'all' | 'sub' | 'dub'>(
		(() => {
			if (typeof localStorage === 'undefined') return 'all';
			try {
				const stored = localStorage.getItem(audioFilterKey(String(data.anime?.anime_id ?? '')));
				return stored === 'sub' || stored === 'dub' ? stored : 'all';
			} catch {
				return 'all';
			}
		})()
	);
	// The reference filters at series level: a title with any dub keeps every episode
	// on screen under Dub, and one without any shows the empty state.
	const audioMissing = $derived(
		isAudioMissing(audioFilter, { sub: subAvailable, dub: dubAvailable })
	);
	// A dub row reads as empty only once a resolve answered for it, and never while a
	// source that ships dub is on the card.
	const dubEmpty = $derived(
		answeredKeys.includes(`${anime?.anime_id}:${epNumber}:dub`) &&
			(resolvedByKey.find((entry) => entry.key === `${anime?.anime_id}:${epNumber}:dub`)?.servers
				.length ?? 0) === 0 &&
			!servers.some((row: any) => (row.language ?? 'sub') === 'dub' && row.hls)
	);
	// The dub row stays on screen with its answer instead of vanishing: a row that
	// disappears reads like a bug, a row reading DUB UNAVAILABLE under a notice reads
	// like an answer, and the subtitle source is already playing underneath it.
	// A series-level dub count is a filter answer, not an episode one: One Piece is dubbed
	// overall while an episode released last week has no dub anywhere. What this episode's
	// resolver answered decides the row, so the row can say UNAVAILABLE instead of vanishing.
	const dubGone = $derived(dubFallback || (dubEmpty && !dubResolved));
	const lang = $derived<string>(
		pickedLang ??
			(data.langExplicit
				? (data.lang ?? 'sub')
				: prefs.preferDub && epDub && !dubEmpty
					? 'dub'
					: 'sub')
	);

	const resolving = $derived(pendingKeys.includes(`${anime?.anime_id}:${epNumber}:${lang}`));

	// The wait is a few hundred milliseconds of provider answers; a single line that cycles
	// tells the viewer what is happening without a second spinner of its own.
	const RESOLVE_STEPS = ['fetching episode', 'decrypting data', 'loading audio'];
	let resolveStep = $state(RESOLVE_STEPS[0]);
	$effect(() => {
		if (!resolving) {
			resolveStep = RESOLVE_STEPS[0];
			return;
		}
		let step = 0;
		const timer = setInterval(() => {
			step = (step + 1) % RESOLVE_STEPS.length;
			resolveStep = RESOLVE_STEPS[step];
		}, 900);
		return () => clearInterval(timer);
	});

	// Every audio track is resolved once per episode, so the servers card can list
	// SUB and DUB side by side the way the site does.
	// The subtitled row is playable as soon as the document ships it, which is what makes
	// an empty dub row a cosmetic miss rather than a reason to keep asking.
	const subRowReady = (): boolean =>
		(resolvedByKey.find((entry) => entry.key === `${anime?.anime_id}:${epNumber}:sub`)?.servers
			.length ?? 0) > 0 ||
		prefill.some((entry: any) => (entry.language ?? 'sub') === 'sub' && entry.hls);

	async function resolveLang(target: string, slow = false): Promise<void> {
		if (unknownTitle) return;
		const id = anime?.anime_id;
		if (!id) return;
		const key = `${id}:${epNumber}:${target}`;
		if (done.has(key)) {
			// The row is already on screen, but a row is not the menu: the background sweep is
			// what puts every other provider's chip there, and it is idempotent per track.
			void sweepProviders(key, target);
			return;
		}
		if (inflight.has(key)) return;
		if (prefill.some((entry: any) => (entry.language ?? 'sub') === target && entry.hls)) {
			// The document already has a row to play, but a row is not the menu: the sweep is
			// what puts every other provider's chip on the card.
			done.add(key);
			void sweepProviders(key, target);
			return;
		}
		inflight.add(key);
		if (!pendingKeys.includes(key)) pendingKeys = [...pendingKeys, key];
		if (target === 'dub' && lang === 'dub') dubAsked = true;
		if (target === lang) failure = '';
		let rows: any[] = [];
		let reason = '';
		let responded = false;
		try {
			// A provider can miss on the first sweep and land on a retry, so the player
			// asks again instead of giving up on one empty answer.
			// The last dub ask walks every provider instead of the fast one: a slow scraper is the
			// difference between "this episode has no dub" and "the dub was not ready yet".
			const url = slow
				? `/api/v1/stream/resolve?anime=${encodeURIComponent(id)}&ep=${epNumber}&lang=${target}&all=1&slow=1`
				: `/api/v1/stream/resolve?anime=${encodeURIComponent(id)}&ep=${epNumber}&lang=${target}&fast=1`;
			for (let attempt = 0; attempt < (slow ? 1 : 5) && !rows.length; attempt++) {
				if (attempt) await new Promise((r) => setTimeout(r, 400 + attempt * 500));
				// A pin miss must never become a twelve-second wait. Each attempt is bounded, and
				// an attempt that runs out leaves the menu on screen and asks again: a provider that
				// was still scraping when the first attempt gave up is cached by the time the next
				// one lands, so the source arrives without the player hanging.
				try {
					// A cold title pays its host's first scrape, and that scrape lands at
					// roughly two seconds: a tighter first window turns the answer into a
					// retry, and five retries are what the viewer feels as ten seconds.
					const res = await get<any>(url, {
						signal: AbortSignal.timeout(slow ? 24000 : attempt === 0 ? 3400 : 1900)
					});
					// A resolver that answers a dub request with subtitled rows has not answered for
					// the dub: publishing those under the dub key hides the missing track.
					rows = (res?.servers ?? []).filter((row: any) => (row.language ?? 'sub') === target);
					reason = res?.error || '';
					responded = true;
					// The answer already carries the variant playlist, so the player starts on a
					// blob instead of spending two more round trips on playlists before the first
					// segment.
					if (rows.length && typeof res?.manifest === 'string' && res.manifest)
						rows[0] = { ...rows[0], manifest: res.manifest };
				} catch (error) {
					reason =
						(error as { message?: string })?.message || 'The resolver did not answer in time.';
					const status = (error as { status?: number })?.status ?? 0;
					// A 404 is the resolver answering "no such title": retrying it four more times
					// is the twenty-second spinner a missing title used to show.
					if (!resolveRetryable(status)) {
						unknownTitle = true;
						break;
					}
				}

				// Two empty dub answers beside a playable subtitled row mean this episode has
				// no dub, not that a provider is still scraping.
				if (!rows.length && target === 'dub' && attempt >= 1 && subRowReady()) break;
			}
			// An answer may only add buttons: a sweep that comes back shorter than the one before
			// it is a provider still scraping, not a menu that shrank.
			if (rows.length) {
				// The other track's slots are spoken for: a resolve for one language must not hand
				// out a name the card is already showing under the other.
				const reserved = [
					...prefill.map((entry: any) => String(entry.id ?? '')),
					...resolvedByKey.flatMap((entry) =>
						entry.key === key ? [] : entry.servers.map((row) => String(row.id ?? ''))
					)
				].filter(Boolean);
				resolvedByKey = publishRows(resolvedByKey, key, rows, reserved);
				if (target === 'dub') dubFallback = false;
			}
			if (responded) markAnswered(key);
			if (
				target === lang &&
				!(resolvedByKey.find((entry) => entry.key === key)?.servers.length ?? 0)
			)
				failure = reason || 'No provider returned a playable source for this episode.';
		} catch (err) {
			// The buttons already on screen stay: a failed refresh is not evidence that the
			// sources behind them went away.
			if (
				target === lang &&
				!(resolvedByKey.find((entry) => entry.key === key)?.servers.length ?? 0)
			)
				failure = (err as { message?: string })?.message || 'The resolver did not answer.';
		} finally {
			console.debug(
				'[dubdbg]',
				JSON.stringify({
					target,
					lang,
					rows: rows.length,
					retries: dubRetries.get(key) ?? 0,
					subRows:
						resolvedByKey.find((e) => e.key === `${id}:${epNumber}:sub`)?.servers.length ?? -1
				})
			);
			// A failed resolve stays open so the next server pick asks again.
			if (rows.length) {
				done.add(key);
				void sweepProviders(key, target);
			} else if (target === 'dub' && (dubRetries.get(key) ?? 0) < (dubAvailable || epDub ? 3 : 1)) {
				// A sweep that came back empty is a provider still scraping, not a title without a
				// dub, so ask again and let the last ask walk the whole ladder. The subtitled row
				// starts the picture now instead of waiting on that answer.
				if (
					lang === 'dub' &&
					((resolvedByKey.find((entry) => entry.key === `${id}:${epNumber}:sub`)?.servers.length ??
						0) > 0 ||
						prefill.some((entry: any) => (entry.language ?? 'sub') === 'sub'))
				) {
					pickedLang = 'sub';
					// The picture starts on the row that is already on screen: a fallback that waits
					// for the next render pass is a player that sits empty while it has a source.
					const row =
						resolvedByKey.find((entry) => entry.key === `${id}:${epNumber}:sub`)?.servers?.[0] ??
						prefill.find((entry: any) => (entry.language ?? 'sub') === 'sub');
					if (row?.id) pickedServer = String(row.id);
					void resolveLang('sub');
				}
				const next = (dubRetries.get(key) ?? 0) + 1;
				const last = next >= (dubAvailable || epDub ? 3 : 1);
				dubRetries.set(key, next);
				if (dubTimer) clearTimeout(dubTimer);
				dubTimer = setTimeout(() => void resolveLang('dub', last), last ? 4000 : 8000);
			} else if (!responded && !(target === 'dub' && subRowReady())) {
				// Nothing reached the network at all: keep the card out of the spinner and try again
				// on its own, because a flaky provider host is the usual reason for this answer.
				// A dub ask that ran out of time with the subtitled row already playing is an answer
				// of its own: retrying it leaves the viewer on "Resolving…" indefinitely.
				if (!failedKeys.includes(key)) failedKeys = [...failedKeys, key];
				scheduleResolveRetry(key, target);
			} else if (target === 'dub') {
				// The last ask came back empty: play what exists and name the audio on screen.
				dubFallback = true;
				if (lang === 'dub') {
					pickedLang = 'sub';
					void resolveLang('sub');
				}
			}
			inflight.delete(key);
			pendingKeys = pendingKeys.filter((entry) => entry !== key);
		}
	}

	// The fast sweep asks one provider so the picture starts at once. The rest of the ladder —
	// every other provider, and every subtitle track they carry — arrives behind it and is
	// merged in without touching the row that is already playing.
	const swept = new Set<string>();
	async function sweepProviders(key: string, target: string): Promise<void> {
		const id = anime?.anime_id;
		if (!id || swept.has(key)) return;
		swept.add(key);
		try {
			const res = await get<any>(
				`/api/v1/stream/resolve?anime=${encodeURIComponent(id)}&ep=${epNumber}&lang=${target}&all=1`,
				{ signal: AbortSignal.timeout(12_000) }
			);
			const merged = resolvedByKey.find((entry) => entry.key === key);
			const have: any[] =
				merged?.servers ??
				prefill.filter((entry: any) => (entry.language ?? 'sub') === target && entry.hls);
			// The same file comes back with a fresh token and a fresh slot id on every ask, so
			// the playlist decides whether a row is new, not the label it arrived under.
			const seen = new Set(have.map((row: any) => playlistKey(String(row.hls ?? ''))));
			const extra = ((res?.servers ?? []) as any[]).filter(
				(row) => row?.hls && !seen.has(playlistKey(String(row.hls)))
			);
			if (!extra.length) return;
			// The fast ask gave up on a cold provider and the slow sweep found it. The message
			// that says otherwise must not outlive the buttons it contradicts.
			if (target === lang) failure = '';
			markAnswered(key);
			resolvedByKey = merged
				? resolvedByKey.map((entry) =>
						entry.key === key
							? { ...entry, servers: dedupeTracks([...entry.servers, ...extra]) }
							: entry
					)
				: [...resolvedByKey, { key, servers: extra }];
		} catch {
			// The fast ladder is already playing; a slow provider is not an error.
		}
	}

	// Swapping audio or server reuses the already-resolved ladder, so the player
	// only has to load the new source.
	const retrySource = (): void => {
		stallRetries = 0;
		failedServers = [];
		stalledSource = false;
		pinnedStream = null;
		rememberSourceState();
		retryTick += 1;
	};

	const scheduleStallRetry = (): void => {
		if (stallTimer || stallRetries >= 3) return;
		stallTimer = setTimeout(() => {
			stallTimer = null;
			stallRetries += 1;
			failedServers = [];
			// The notice stays up while the retry runs: a message that blinks off every few
			// seconds reads as a flicker, and the viewer needs the button it carries.

			const first = (servers as any[]).find(
				(entry) => (entry?.language ?? 'sub') === lang && entry?.hls
			);
			if (first) {
				pickedLang = lang;
				pickedServer = String(first.id);
				pinnedStream = { key: `${epNumber}:${lang}`, url: String(first.hls), row: first };
				stalledSource = false;
				rememberSourceState();
				retryTick += 1;
			} else {
				void fallbackFromError();
			}
		}, 4000);
	};

	const pickSource = (row: string, nextServer: string, track?: string): void => {
		// The HD row names a second encode of the same episode, not another audio track, so
		// the pick keeps the row's own track and only swaps the source id.
		const nextLang = row === 'hsub' ? (track ?? (lang === 'dub' ? 'dub' : 'sub')) : row;
		if (nextLang === lang && nextServer === activeServerId) return;
		rememberSourceState();
		pickedLang = nextLang;
		pickedServer = nextServer;
		const pinned = (servers as any[]).find(
			(entry) => String(entry.id) === nextServer && (entry.language ?? 'sub') === nextLang
		);
		pinnedStream = pinned?.hls
			? { key: `${epNumber}:${nextLang}`, url: String(pinned.hls), row: pinned }
			: null;
		stalledSource = false;
		playerTrouble = 0;
		if (nextLang === 'dub') dubFallback = false;
		// Signed out, the browser is the profile: the audio and the server stick to it
		// so a fresh link (no ?lang/?server) reopens the way this viewer left it.
		try {
			writePlaybackPref('defaultLang', nextLang === 'dub' ? 'english' : 'japanese');
			writePlaybackPref('servers', {
				...(readPlaybackPrefs().servers ?? {}),
				[nextLang]: nextServer
			});
			if (track) writePlaybackPref('audioTrack', track);
		} catch {
			// Private mode still plays; it just forgets on reload.
		}
		void resolveLang(nextLang);
		const url = link(epNumber, { lang: nextLang, server: nextServer });
		if (typeof history !== 'undefined') history.replaceState(history.state, '', url);
	};

	// A provider that cannot serve this viewer (geo-block, dead host, VPN filtering)
	// should not end playback. Waiting on each source in turn costs the viewer the sum of
	// every dead host's timeout, so every remaining source is probed at once and the first
	// manifest that answers takes over.
	let failedServers = $state<string[]>([]);
	/** A retry remounts the player on the same source, so the key carries it. */
	let retryTick = $state(0);
	/** A source switch remounts the player too, and a remount starts at `initialTime`: the
	 *  playhead is read off the element, so the new source opens where the old one stopped. */
	let switchFrom = $state<{ ep: number; t: number } | null>(null);
	/** Whether the source being replaced was paused. A swap is not a play command: a
	 *  viewer who paused and changed server stays paused on the new one. */
	let switchPaused = $state(true);
	/** The player's own play intent, which survives a swap that pauses an unbuffered
	 *  element; a DOM `paused` read cannot tell those apart. */
	let playerIntentPlaying = $state(true);
	const playerPaused = (): boolean => {
		if (typeof document === 'undefined') return true;
		const el = document.querySelector('video');
		return el ? el.paused : true;
	};
	/** What a remount inherits from the source it replaces: the place, and whether it
	 *  was playing. */
	const rememberSourceState = (): void => {
		rememberPlayhead();
		switchPaused = !playerIntentPlaying;
	};
	const readPlayhead = (): number => {
		if (typeof document === 'undefined') return 0;
		const el = document.querySelector('video');
		return el && Number.isFinite(el.currentTime) && el.currentTime > 0 ? el.currentTime : 0;
	};
	const rememberPlayhead = (): void => {
		const t = readPlayhead();
		if (t > 0) switchFrom = { ep: epNumber, t };
	};
	// A dead CDN is often dead for seconds, not forever, so the card retries the ladder
	// on its own before it asks the viewer to do anything.
	let stallRetries = $state(0);
	let stallTimer: ReturnType<typeof setTimeout> | null = null;
	// Last moment playback actually advanced. Stall/error handling reads this so
	// ordinary rebuffering on a playing video is never reported as a dead server,
	// and the notice clears itself the moment the picture moves again.
	let lastProgressAt = 0;
	let lastProgressT = 0;
	const playbackIsProgressing = (): boolean => {
		if (!playedOnce || !lastProgressAt || Date.now() - lastProgressAt > 3000) return false;
		if (typeof document === 'undefined') return false;
		const el = document.querySelector('video');
		return !!el && el.readyState >= 3 && !el.paused;
	};
	let failingOver = false;
	const probeSource = async (entry: any): Promise<string | null> => {
		const url = String(entry?.hls ?? '');
		if (!url) return null;
		const ctrl = new AbortController();
		const timer = setTimeout(() => ctrl.abort(), 4500);
		try {
			const res = await fetch(url, { signal: ctrl.signal });
			if (!res.ok) return null;
			const body = await res.text();
			return body.trimStart().startsWith('#EXTM3U') ? String(entry.id) : null;
		} catch {
			return null;
		} finally {
			clearTimeout(timer);
		}
	};
	const fallbackFromError = async (): Promise<void> => {
		// One sweep per failure: a player that fires several errors must not fan out into
		// overlapping probes.
		if (failingOver) return;
		if (playbackIsProgressing()) return;
		// Only a viewer who was watching gets the new source started under them.
		// Someone who paused and then hit a dead row must stay paused: the swap
		// is not a play instruction.
		if (playedOnce && !playerPaused()) resumeAfterFailover = true;
		// The source that just failed is the one on screen, which is not always the id the
		// URL named, so both the blacklist and the sweep read the playing row.
		failedServers = [...new Set([...failedServers, activeServerId])];
		const list = (servers as any[]).filter(
			(entry) =>
				(entry?.language ?? 'sub') === lang &&
				entry?.id !== activeServerId &&
				entry?.hls &&
				!failedServers.includes(entry.id)
		);
		if (!list.length) {
			stalledSource = true;
			scheduleStallRetry();
			return;
		}
		failingOver = true;
		try {
			const winner = await Promise.any(
				list.map(async (entry) => {
					const id = await probeSource(entry);
					if (!id) throw new Error('unreachable');
					return id;
				})
			).catch(() => null);
			// Every other row was probed and none answered. Staying on the dead source is a
			// black player whose spinner never resolves, which is what a blocked host looks
			// like; the card has to say so instead.
			if (winner) pickSource(lang, winner);
			else {
				stalledSource = true;
				scheduleStallRetry();
			}
		} finally {
			failingOver = false;
		}
	};

	// A stall on a source that answered its manifest is a different animal: the probe keeps
	// picking the same row because the manifest is fine, so the second stall in a row is the
	// card's cue to say the row is dead instead of probing again.
	let playerTrouble = 0;
	const onPlayerTrouble = (): void => {
		// A stall while the picture is advancing is buffering, not a dead server:
		// count nothing and let the spinner do its job.
		if (playbackIsProgressing()) return;
		playerTrouble += 1;
		if (playerTrouble >= 2) {
			stalledSource = true;
			scheduleStallRetry();
			return;
		}
		void fallbackFromError();
	};

	// The row the page renders with can be one of our own, which carries no markers;
	// the resolved payload for this track does, and it is already in hand.
	// Markers are a property of the episode, not of the server that plays it: only the
	// providers that scrape their own intro/outro carry them, so the playing row is
	// preferred and any row for this episode answers otherwise. Reading only the rows the
	// resolver filled left every server-rendered episode without markers.
	const markers = $derived.by(() => {
		const pick =
			(selectedServer?.intro || selectedServer?.outro ? selectedServer : null) ??
			servers.find((row: any) => row.language === lang && (row.intro || row.outro)) ??
			servers.find((row: any) => row.intro || row.outro);
		return pick ? { intro: pick.intro ?? null, outro: pick.outro ?? null } : null;
	});

	// Intro and outro spans come from the community skip database, keyed by MAL id;
	// an episode nobody marked falls back to the player heuristic.
	let playerDuration = $state(0);
	let skipSpans = $state<{
		intro: { start: number; end: number } | null;
		outro: { start: number; end: number } | null;
	}>({ intro: null, outro: null });
	const skipLength = $derived(
		Math.round(playerDuration) || Number((episode as any)?.duration) || 0
	);
	$effect(() => {
		const mal = (anime as any)?.mal_id;
		const ep = epNumber;
		if (!mal) {
			skipSpans = { intro: null, outro: null };
			return;
		}
		let cancelled = false;
		void (async () => {
			try {
				// The catalogue runtime is rounded to whole minutes; the file the player opened is
				// what the skip database keys its timestamps by, so prefer the measured length.
				const dur = skipLength;
				const res = await get<any>(`/api/v1/skip-times?mal=${mal}&ep=${ep}&dur=${dur}`);
				if (cancelled) return;
				skipSpans = { intro: res?.intro ?? null, outro: res?.outro ?? null };
			} catch {
				if (!cancelled) skipSpans = { intro: null, outro: null };
			}
		})();
		return () => {
			cancelled = true;
		};
	});

	const scheduleResolveRetry = (key: string, target: string): void => {
		if (unknownTitle) return;
		const tries = resolveRetries.get(key) ?? 0;
		if (tries >= 3) return;
		resolveRetries.set(key, tries + 1);
		setTimeout(() => {
			failedKeys = failedKeys.filter((entry) => entry !== key);
			inflight.delete(key);
			void resolveLang(target);
		}, [5000, 12000, 25000][tries]);
	};

	const retry = (): void => {
		const id = anime?.anime_id;
		if (!id) return;
		const key = `${id}:${epNumber}:${lang}`;
		done.delete(key);
		failedKeys = failedKeys.filter((entry) => entry !== key);
		// The buttons stay on screen while the retry runs, so a second attempt does not look
		// like the providers disappeared.
		answeredKeys = answeredKeys.filter((entry) => entry !== key);
		void resolveLang(lang);
	};

	$effect(() => {
		anime?.anime_id;
		epNumber;
		lang;
		void resolveLang(lang);
		// The other track resolves in parallel, so switching audio never waits on a cold
		// provider sweep. A sub-only episode has no dub to find, so its providers are not
		// swept at all.
		const other = lang === 'dub' ? 'sub' : 'dub';
		// A dub the badge promises is always searched for, even when the episode's own flag
		// is missing: the row is what proves the badge true or false, not the other way round.
		// The provider embed list answers both tracks in one fast GET, so the dub is asked on
		// every episode instead of waiting for metadata to promise it.
		if (other === 'sub' || dubAvailable || other === 'dub') void resolveLang(other);
	});
	// The first source request, named here so the document can preload it.
	const resolvePreload = $derived(
		anime?.anime_id && !(data.servers ?? []).length
			? `/api/v1/stream/resolve?anime=${encodeURIComponent(anime.anime_id)}&ep=${epNumber}&lang=${lang}&fast=1`
			: null
	);
	const streamKey = $derived(`${epNumber}:${lang}`);
	const STREAM = $derived(
		(pinnedStream?.key === streamKey ? pinnedStream.url : '') ||
			selectedServer?.hls ||
			data.hls ||
			data.hlsFallback ||
			''
	);
	// Pin the first playable source of this episode and track.
	$effect(() => {
		if (pinnedStream?.key === streamKey) return;
		const url = selectedServer?.hls ?? data.hls ?? data.hlsFallback ?? '';
		if (url) pinnedStream = { key: streamKey, url: String(url), row: selectedServer ?? null };
	});
	// A new source parses its own manifest, so the previous report says nothing about it.
	$effect(() => {
		void STREAM;
		sourceAudioLangs = [];
	});
	// Keep the pinned source only while it can play the requested track: a dub row that
	// resolved later is worth one deliberate swap when the row on screen has no English
	// rendition, and worth nothing when it already does.
	$effect(() => {
		if (lang !== 'dub' || !sourceAudioLangs.length) return;
		if (sourceAudioLangs.some((code) => /^en/i.test(code) || /eng|english|dub/i.test(code))) return;
		const row = (servers as any[])
			.filter((entry) => (entry.language ?? 'sub') === 'dub' && entry.hls)
			.sort((a: any, b: any) => Number(Boolean(b.manifest)) - Number(Boolean(a.manifest)))[0];
		if (!row || pinnedStream?.url === row.hls) return;
		pinnedStream = { key: streamKey, url: String(row.hls), row };
		pickedServer = String(row.id);
	});
	// An empty player is a verdict, and there is no verdict while a provider is still
	// being asked: a cold sweep answers in seconds, and "No streaming servers available"
	// under a card that already lists eight providers is what viewers kept reporting.
	const gatherKey = $derived(`${anime?.anime_id}:${epNumber}:${lang}`);
	const gathering = $derived(
		!STREAM &&
			!missingTitle &&
			!unknownTitle &&
			(resolving ||
				booting ||
				pendingKeys.length > 0 ||
				(!answeredKeys.includes(gatherKey) && !failedKeys.includes(gatherKey)))
	);
	// The playlist of the source that will play is known at render time, so the document
	// names it: the fetch starts while the island is still loading instead of after it
	// mounts, which is most of the gap between first paint and the first frame.
	const manifestPreload = $derived(!resolvePreload && STREAM.startsWith('/api/') ? STREAM : null);

	// Walks the playlist chain the player is about to walk, starting at parse time:
	// master, then the first variant's media playlist, then its key and its opening
	// fragment. The player's own requests for those land in the HTTP cache instead of
	// on the network, which is most of the gap between first paint and first frame.
	const STREAM_BOOT = `function boot(url){
function get(u){return fetch(u,{credentials:'same-origin'}).then(function(r){return r.ok?r.text():'';}).catch(function(){return '';});}
get(url).then(function(master){
if(!master) return;
var lines=master.split('\\n'), variant='';
for(var i=0;i<lines.length;i++){
var line=lines[i].trim();
if(line && line.charAt(0)!=='#' && line.indexOf('/api/')===0){variant=line;break;}
}
if(!variant) return;
return get(variant).then(function(media){
if(!media) return;
var rows=media.split('\\n'), seg='', key='';
for(var j=0;j<rows.length;j++){
var row=rows[j].trim();
if(row.indexOf('#EXT-X-KEY')===0){
var m=row.match(/URI="([^"]+)"/);
if(m) key=m[1];
} else if(row && row.charAt(0)!=='#'){ seg=row; break; }
}
if(key) fetch(key,{credentials:'same-origin'}).catch(function(){});
if(seg) fetch(seg,{credentials:'same-origin'}).catch(function(){});
});
}).catch(function(){});
}`;
	// A resolve answer that carried its playlist needs no fetch at all: the player gets a
	// blob and asks for the first segment on the same tick it mounts. The object URL is
	// revoked with the source it belongs to, so switching servers cannot leak it.
	let blobStream = $state<string | null>(null);
	$effect(() => {
		const text = (selectedServer as { manifest?: string } | null)?.manifest;
		if (!text) {
			blobStream = null;
			return;
		}
		const url = URL.createObjectURL(new Blob([text], { type: 'application/vnd.apple.mpegurl' }));
		blobStream = url;
		return () => URL.revokeObjectURL(url);
	});
	const STREAM_URL = $derived(blobStream ?? STREAM);
	const STREAM_FALLBACK = $derived(data.hlsFallback ?? '');

	// Provider links carry a signature with a short life. When the player dies on a
	// segment the cache is holding a link that has aged out, so ask once more with
	// the cache bypassed and hand back the fresh link for the same server.
	async function refreshStream(): Promise<string | null> {
		const id = anime?.anime_id;
		if (!id) return null;
		const key = `${id}:${epNumber}:${lang}`;
		try {
			const res = await get<any>(
				`/api/v1/stream/resolve?anime=${encodeURIComponent(id)}&ep=${epNumber}&lang=${lang}&fresh=1`
			);
			const rows = (res?.servers ?? []) as any[];
			if (!rows.length) return null;
			// The fresh answer is authoritative for the servers it names, but a provider that
			// answered a moment ago is still a button worth keeping: replacing the list with a
			// shorter one would drop buttons the viewer just saw.
			const before = resolvedByKey.find((entry) => entry.key === key)?.servers ?? [];
			const kept = before.filter(
				(row) =>
					!rows.some((fresh: any) => fresh.label === row.label || fresh.provider === row.provider)
			);
			resolvedByKey = [
				...resolvedByKey.filter((entry) => entry.key !== key),
				{ key, servers: [...rows, ...kept] }
			];
			const same = rows.find((row) => row.id === selectedServer?.id) ?? rows[0];
			const url = same?.hls ?? null;
			return url && url !== STREAM ? url : null;
		} catch {
			return null;
		}
	}
	const embed = data.embed ?? null;
	// A provider row carries its own player page; the official trailer embed is the
	// fallback for a title whose providers returned nothing.
	const activeEmbed = $derived(
		selectedServer?.embed?.url ?? (embed && server === embed.label ? embed.url : null)
	);

	let query = $state('');
	// The panel opens on the box grid unless the viewer left it on the list; the
	// reference keeps both choices in cookies rather than in component state.
	let gridView = $state(readEpisodePref('episodeView') !== 'list');
	let shields = $state(storedShield());
	let theatre = $state(false);
	let autoplay = $state(prefs.autoPlay);
	// A failover swaps the source under a viewer who was already watching; the new
	// player has to start on its own or the swap looks like the video dying.
	let resumeAfterFailover = $state(false);
	// A position inside the last stretch means the episode was finished: drop the playhead at
	// the top instead of replaying the closing seconds and ending on the credits.
	const startAt = $derived(
		resumeStart(
			data.resume?.currentTime != null
				? { currentTime: data.resume.currentTime, duration: data.resume.duration ?? 0 }
				: anime
					? readLocalProgress(anime.anime_id, epNumber)
					: null
		)
	);
	let playedOnce = false;
	let autonext = $state(prefs.autoNext);
	let skipIntroOn = $state(prefs.skipIntro);
	let skipOutroOn = $state(prefs.skipOutro);
	let autoskip = $state(prefs.skipIntro || prefs.skipOutro);
	const pickAudio = (next: 'all' | 'sub' | 'dub') => {
		audioFilter = next;
		try {
			localStorage.setItem(audioFilterKey(String(data.anime?.anime_id ?? '')), next);
		} catch {
			/* private mode */
		}
	};
	let rangeOpen = $state(false);
	let recommendations = $state<any[]>([]);
	// Upstream lists five recs and expands the rest behind a toggle.
	let recExpanded = $state(false);
	const shownRecs = $derived(recommendations.slice(0, recExpanded ? recommendations.length : 5));
	let recsLoaded = $state(false);

	const RANGE = 100;
	let rangeIndex = $state<number | null>(null);
	$effect(() => {
		if (!rangeOpen) return;
		const close = () => (rangeOpen = false);
		const id = setTimeout(() => document.addEventListener('click', close), 0);
		return () => {
			clearTimeout(id);
			document.removeEventListener('click', close);
		};
	});

	const ranges = $derived.by(() => {
		const out: { label: string; from: number; to: number }[] = [];
		for (let from = 1; from <= episodes.length; from += RANGE) {
			const to = Math.min(from + RANGE - 1, episodes.length);
			out.push({ label: `${from}-${to}`, from, to });
		}
		return out;
	});
	// Without a manual pick the window follows the episode being watched.
	const activeRange = $derived(
		rangeIndex ??
			Math.min(ranges.length - 1, Math.max(0, Math.floor((Number(epNumber) - 1) / RANGE)))
	);
	let scrolledFor = '';
	$effect(() => {
		const key = `${activeRange}:${epNumber}`;
		if (scrolledFor === key) return;
		scrolledFor = key;
		queueMicrotask(() => {
			const item = document.querySelector<HTMLElement>(`[data-episode="${Number(epNumber)}"]`);
			const list = item?.closest<HTMLElement>('aside');
			if (!item || !list) return;
			list.scrollTop = Math.max(0, item.offsetTop - list.offsetTop - list.clientHeight / 3);
		});
	});

	let lastEp = $state(Number(epNumber));
	$effect(() => {
		const current = Number(epNumber);
		if (current === lastEp) return;
		lastEp = current;
		if (rangeIndex === null) return;
		const range = ranges[rangeIndex];
		if (range && (current < range.from || current > range.to)) rangeIndex = null;
	});

	const filtered = $derived(
		episodes.filter((ep: any) => {
			if (audioMissing) return false;
			const needle = query.trim().toLowerCase();
			return (
				!needle ||
				String(ep.number).includes(needle) ||
				String(ep.title ?? ep.name ?? '')
					.toLowerCase()
					.includes(needle)
			);
		})
	);
	// A search looks through the whole show; otherwise the list shows one block of
	// a hundred, the way the site breaks long series up.
	const visible = $derived(
		query.trim()
			? filtered.slice(0, 100)
			: filtered.filter((ep: any) => {
					const range = ranges[activeRange];
					return !range || (ep.number >= range.from && ep.number <= range.to);
				})
	);

	const emptyCopy = $derived(
		audioMissing
			? {
					detail: `No ${audioFilter === 'dub' ? 'dubbed' : 'subbed'} episodes yet`,
					action: 'Show all episodes',
					run: () => pickAudio('all')
				}
			: query.trim()
				? {
						detail: 'Try searching with different keywords',
						action: 'Clear search',
						run: () => (query = '')
					}
				: {
						detail: 'Nothing in this block of episodes',
						action: 'Show every episode',
						run: () => (rangeIndex = null)
					}
	);

	const pad2 = (n: number) => String(n).padStart(2, '0');
	const airedLabel = (iso?: string) => {
		if (!iso) return '';
		const d = new Date(iso);
		if (Number.isNaN(d.getTime())) return '';
		return etDateShort(d).toUpperCase();
	};

	const studios = $derived<any[]>(data.studios ?? anime?.studios ?? []);
	// The card lists names, not entries: an empty studio or genre would draw a comma
	// with nothing beside it, which is what the reference never shows.
	const studioNames = $derived(
		studios.map((studio: any) => String(studio?.name ?? '').trim()).filter(Boolean)
	);
	const genreNames = $derived(
		((anime?.genres ?? []) as any[]).map((genre) => String(genre ?? '').trim()).filter(Boolean)
	);
	const aboutHtmlText = $derived(aboutHtml(anime?.description));
	const statusLabel = $derived(
		anime?.status
			? String(anime.status).charAt(0).toUpperCase() + String(anime.status).slice(1).toLowerCase()
			: ''
	);
	const score10 = $derived(anime?.average_score ? (anime.average_score / 10).toFixed(1) : '—');
	const airedYear = $derived(
		data.start_date?.year ?? anime?.start_date?.year ?? anime?.season_year ?? ''
	);
	const nextAiring = $derived<any>(data.next_airing ?? null);
	let clock = $state(Date.now());
	$effect(() => {
		if (!nextAiring) return;
		const timer = setInterval(() => (clock = Date.now()), 1000);
		return () => clearInterval(timer);
	});
	const airDate = $derived(nextAiring ? etDateTime(new Date(nextAiring.airing_at)) : '');
	const airCountdown = $derived.by(() => {
		if (!nextAiring) return '';
		let left = Math.max(0, Math.floor((Date.parse(nextAiring.airing_at) - clock) / 1000));
		const days = Math.floor(left / 86400);
		left %= 86400;
		const hours = Math.floor(left / 3600);
		left %= 3600;
		const minutes = Math.floor(left / 60);
		const seconds = left % 60;
		const unit = (value: number, name: string) => `${value} ${name}${value === 1 ? '' : 's'}`;
		return [
			days ? unit(days, 'day') : '',
			unit(hours, 'hour'),
			unit(minutes, 'minute'),
			unit(seconds, 'second')
		]
			.filter(Boolean)
			.join(', ');
	});

	const link = (nextEp: number, extra: Record<string, string> = {}) => {
		const params = new URLSearchParams({ ep: String(nextEp), lang, server, ...extra });
		return `/watch/${anime?.anime_id ?? data.slug}?${params.toString()}`;
	};

	// The keys dialog lists theater and the neighbour episodes, and the player's own key map
	// stops at playback controls, so these three live here.
	onMount(() => {
		const onKey = (event: KeyboardEvent): void => {
			if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
			const target = event.target as HTMLElement | null;
			if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
			const key = event.key.toLowerCase();
			if (key === 't') {
				event.preventDefault();
				theatre = !theatre;
			} else if (key === 'n' && epNumber < episodes.length) {
				location.href = link(epNumber + 1);
			} else if (key === 'p' && epNumber > 1) {
				location.href = link(epNumber - 1);
			}
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	});

	// A link naming an episode the title does not have still opens the nearest one, so the
	// address bar has to name the episode that is actually playing.
	onMount(() => {
		const asked = new URL(location.href).searchParams.get('ep');
		if (asked && Number(asked) !== epNumber)
			history.replaceState(history.state, '', link(epNumber));
	});

	$effect(() => {
		// Guests count too: the beat carries a random per-tab token and nothing else, so a
		// signed-out viewer is a number in a counter rather than an identity, and the page
		// stops reporting "0 watching" to the person who is watching it.
		if (!anime) return;
		const token =
			sessionStorage.getItem('watch-viewer') ??
			(() => {
				const made = crypto.randomUUID().replace(/-/g, '');
				sessionStorage.setItem('watch-viewer', made);
				return made;
			})();
		const slug = anime.anime_id;
		const ep = epNumber;
		const url = `/api/v1/watch/${slug}/presence?ep=${ep}`;
		const beat = () => {
			if (document.visibilityState !== 'visible') return;
			fetch(url, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ viewer: token, episode: ep })
			})
				.then((res) => (res.ok ? res.json() : null))
				.then((body) => {
					if (typeof body?.watching === 'number') liveWatching = body.watching;
				})
				.catch(() => {});
		};
		beat();
		const timer = setInterval(beat, 25_000);
		const onVisible = () => document.visibilityState === 'visible' && beat();
		document.addEventListener('visibilitychange', onVisible);
		const onLeave = () => {
			navigator.sendBeacon(
				`${url}&leave=1`,
				new Blob([JSON.stringify({ viewer: token, episode: ep })], { type: 'application/json' })
			);
		};
		window.addEventListener('pagehide', onLeave);
		return () => {
			clearInterval(timer);
			document.removeEventListener('visibilitychange', onVisible);
			window.removeEventListener('pagehide', onLeave);
			onLeave();
		};
	});

	$effect(() => {
		if (recsLoaded || !anime) return;
		recsLoaded = true;
		fetch(`/api/v1/anime/${anime.anime_id}/recommendations`)
			.then((res) => (res.ok ? res.json() : null))
			.then((body) => {
				recommendations = (body?.recommendations ?? []).map((rec: any) => ({
					...rec,
					anime_id: rec.id ?? rec.anime_id,
					episodes: rec.episodeCount ?? 0,
					rating: rec.rating ?? '',
					duration: parseInt(String(rec.duration ?? '0'), 10) || 0
				}));
			})
			.catch(() => {});
	});

	// Payouts are decided from this lease, not from the numbers posted below: the
	// server counts the time the player has been open. A failed lease still saves
	// progress, it just does not pay.
	let lease = $state<string | null>(null);
	let leaseFor = '';
	async function ensureLease() {
		if (!anime) return;
		const key = `${anime.anime_id}:${epNumber}`;
		if (lease && leaseFor === key) return;
		try {
			const res = await post<{ lease?: string }>('/api/v1/watch/lease', {
				animeId: anime.anime_id,
				episodeId: epNumber
			});
			lease = res?.lease ?? null;
			leaseFor = key;
		} catch {
			lease = null;
		}
	}
	// The v1 player reports position only; duration arrives through onTimeUpdate.
	const progressSaver = createProgressSaver({
		target: () =>
			anime
				? {
						animeId: anime.anime_id,
						episodeId: epNumber,
						server,
						language: lang as 'sub' | 'dub'
					}
				: null,
		resumeAt: () =>
			data.resume?.currentTime ??
			(anime ? (readLocalProgress(anime.anime_id, epNumber)?.currentTime ?? 0) : 0),
		// Every tick lands here, so a signed-out viewer still resumes where they
		// stopped and a signed-in one keeps the position if the request fails.
		mirror: (row) => writeLocalProgress(row.animeId, row.episodeId, row.currentTime, row.duration),
		// A guest keeps their position on this device only; posting would bounce
		// off the auth guard with a 401 on every tick.
		// The unload flush races the navigation that triggered it, so it needs
		// `keepalive` to survive the page it was sent from.
		send: (row, immediate) =>
			data.user
				? post('/api/v1/watch/progress', row, immediate ? { keepalive: true } : {})
				: Promise.resolve(null)
	});
	// Warming the next episode at resolve time competed with the first episode's own
	// manifest and segments for the viewer's connection, and a scrape that lost that race
	// had nothing to show for it. Halfway through, the viewer is staying and the rest of
	// the episode is plenty of time for the scrape to finish, so the next click lands on a
	// warm edge cache.
	function prefetchNextEpisode(time: number) {
		const id = anime?.anime_id;
		if (!id) return;
		const next = epNumber + 1;
		const hasNext = episodes.some((e: any) => e.number === next);
		const saveData = Boolean(
			(navigator as { connection?: { saveData?: boolean } } | undefined)?.connection?.saveData
		);
		if (!shouldPrefetchNext(time, playerDuration || 0, hasNext, prefetched.has(next), saveData))
			return;
		prefetched.add(next);
		void get(
			`/api/v1/stream/resolve?anime=${encodeURIComponent(id)}&ep=${next}&lang=${lang}`
		).catch(() => {});
	}
	// The race returns the first provider that can play, which on a cold title is one
	// button. Once the episode is actually running, the sweep is asked again for the whole
	// menu: the providers that lost get to finish and their buttons appear behind the video,
	// so nothing about the first frame changes.
	async function fillMenu(): Promise<void> {
		const id = anime?.anime_id;
		if (!id) return;
		const key = `${id}:${epNumber}:${lang}`;
		if (filled.has(key) || !done.has(key)) return;
		filled.add(key);
		try {
			const res = await get<any>(
				`/api/v1/stream/resolve?anime=${encodeURIComponent(id)}&ep=${epNumber}&lang=${lang}`
			);
			const extra = (res?.servers ?? []) as any[];
			if (!extra.length) return;
			resolvedByKey = resolvedByKey.map((entry) =>
				entry.key === key ? { ...entry, servers: mergeServers(entry.servers, extra) } : entry
			);
			void fillSlowMenu();
		} catch {
			// A fill is a bonus; a failure leaves the menu exactly as it was.
		}
	}
	// The hosts that take half a minute (animegg among them) are asked on their own call once
	// the menu is on screen, so their buttons arrive late instead of holding up the ones that
	// answer in seconds.
	const slowFilled = new Set<string>();
	async function fillSlowMenu(): Promise<void> {
		const id = anime?.anime_id;
		if (!id) return;
		const key = `${id}:${epNumber}:${lang}`;
		if (slowFilled.has(key)) return;
		slowFilled.add(key);
		try {
			const res = await get<any>(
				`/api/v1/stream/resolve?anime=${encodeURIComponent(id)}&ep=${epNumber}&lang=${lang}&slow=1`
			);
			const extra = (res?.servers ?? []) as any[];
			if (!extra.length) return;
			resolvedByKey = resolvedByKey.map((entry) =>
				entry.key === key ? { ...entry, servers: mergeServers(entry.servers, extra) } : entry
			);
		} catch {
			// A late button is a bonus, never a requirement.
		}
	}
	// The menu can arrive from the island rather than from `fillMenu`, so the late pass is
	// scheduled from the page: once the row is on screen, ask the hosts that take half a minute.
	$effect(() => {
		const id = anime?.anime_id;
		const key = `${id}:${epNumber}:${lang}`;
		if (!id) return;
		const timer = setTimeout(() => {
			if (resolvedByKey.some((entry) => entry.key === key)) void fillSlowMenu();
		}, 18_000);
		return () => clearTimeout(timer);
	});
	function saveFromPlayer(t: number, immediate?: boolean) {
		progressSaver.save(t, playerDuration || 0, immediate);
		prefetchNextEpisode(t);
		if (t > 0) {
			lastProgressAt = Date.now();
			lastProgressT = t;
			stalledSource = false;
		}
		if (t > 0) void fillMenu();
	}
	// The Svelte player reports duration itself; the v1 island reports it separately.
	function save(t: number, duration: number) {
		progressSaver.save(t, duration || playerDuration || 0);
		// The legacy player reports progress through here, and it needs the same menu fill as
		// the island: without it the page keeps the single button the race returned.
		if (t > 0) void fillMenu();
	}

	// Relations arrive as bare AniList links; ones we have no artwork or title for
	// would render as an empty thumbnail, so they are left out.
	const relations = $derived<any[]>(
		(data.relations ?? anime?.relations ?? []).filter(
			(rel: any) => (rel.cover_image?.large ?? rel.cover_image?.extra_large) && titleOf(rel)
		)
	);
	let showAllRelations = $state(false);
	/* The reference labels an edge with its own season title; we only have the
	   relation type, so hide it when it would just repeat the format beside it. */
	const relationTag = (rel: any) => {
		const label = relationLabel(rel);
		return label.replace(/\s+/g, '_').toUpperCase() === String(rel.format ?? '').toUpperCase()
			? ''
			: label;
	};
	const relationLabel = (rel: any) => {
		const raw = String(rel.relation_type ?? rel.format ?? '').replace(/_/g, ' ');
		if (!raw) return rel.format ?? '';
		if (/^season$/i.test(raw)) return `Season ${rel.season_number ?? 1}`;
		return raw.replace(/\b\w/g, (c: string) => c.toUpperCase());
	};
	const info = $derived.by(() => {
		if (!anime) return [] as [string, string][];
		const rows: [string, string][] = [];
		const add = (label: string, value: string | undefined | null) => {
			if (value && value.trim()) rows.push([label, value]);
		};
		const { year, month, day } = anime.start_date ?? {};
		if (year) {
			const stamp = [year, month, day]
				.filter(Boolean)
				.map((n: number, i: number) => (i ? String(n).padStart(2, '0') : n));
			add('Start Date', stamp.join('.'));
		}
		add('Country', anime.country_of_origin);
		add('Genres', (anime.genres ?? []).join(', '));
		if (anime.season)
			add('Premiered', `${anime.season} ${anime.season_year ?? ''}`.trim().toUpperCase());
		if (anime.duration) add('Duration', `${anime.duration} min`);
		if (anime.average_score) add('Score', (anime.average_score / 10).toFixed(1));
		add(
			'Studios',
			(anime.studios ?? [])
				.map((s: any) => s.name)
				.filter(Boolean)
				.join(', ')
		);
		add('Format', anime.format);
		if (anime.source) add('Source', anime.source.charAt(0) + anime.source.slice(1).toLowerCase());
		return rows;
	});

	const WATCH_STATUSES = ['Watching', 'Rewatching', 'Planning', 'Completed', 'Paused', 'Dropped'];

	let wlStatus = $state<string | null>(null);
	let wlOpen = $state(false);
	let wlBusy = $state(false);

	async function setWatchStatus(status: string) {
		if (!anime) return;
		if (!session.user) {
			// A signed-out visitor gets the sign-in dialog here, the way every other
			// write on the site asks, instead of a failed request reported as an error.
			wlOpen = false;
			window.location.assign('/?auth=login');
			return;
		}
		wlBusy = true;
		try {
			await post('/api/v1/watchlist', { anime_id: anime.anime_id, status });
			wlStatus = status;
			wlOpen = false;
		} catch (err) {
			toasts.push(
				'Watchlist',
				err instanceof Error ? err.message : 'Could not update watchlist',
				'error'
			);
		} finally {
			wlBusy = false;
		}
	}

	async function removeFromWatchlist() {
		if (!anime) return;
		wlBusy = true;
		try {
			await del(`/api/v1/watchlist/${encodeURIComponent(anime.anime_id)}`);
			wlStatus = null;
			wlOpen = false;
		} catch (err) {
			toasts.push(
				'Watchlist',
				err instanceof Error ? err.message : 'Could not update watchlist',
				'error'
			);
		} finally {
			wlBusy = false;
		}
	}

	$effect(() => {
		if (!anime) return;
		// Signed out, the list is always empty; asking only buys a 401 in the console.
		if (!data.user) {
			wlStatus = null;
			return;
		}
		let live = true;
		// Account state: signed out this is a guaranteed 401.
		if (!session.user) return;
		get<{ watchlist: { anime_id: string; status: string }[] }>('/api/v1/watchlist')
			.then((res) => {
				if (!live) return;
				const row = res.watchlist?.find((w) => w.anime_id === anime.anime_id);
				wlStatus = row
					? row.status.charAt(0).toUpperCase() + row.status.slice(1).toLowerCase()
					: null;
			})
			.catch(() => null);
		return () => {
			live = false;
		};
	});

	const SHORTCUTS: { keys: string[]; label: string; sep?: string }[] = [
		{ keys: ['Space', 'K'], label: 'Play / Pause' },
		{ keys: ['←', '→'], label: 'Seek 10s' },
		{ keys: ['J', 'L'], label: 'Seek 10s' },
		{ keys: ['0', '9'], sep: '–', label: 'Jump to 0–90%' },
		{ keys: ['Home', 'End'], label: 'Start / End' },
		{ keys: ['↑', '↓'], label: 'Volume' },
		{ keys: ['M'], label: 'Mute' },
		{ keys: ['C'], label: 'Subtitles on / off' },
		{ keys: ['<', '>'], label: 'Slower / Faster' },
		{ keys: [',', '.'], label: 'Frame step (paused)' },
		{ keys: ['F'], label: 'Fullscreen' },
		{ keys: ['T'], label: 'Theater mode' },
		{ keys: ['N', 'P'], label: 'Next / Previous episode' }
	];

	const tip = (id: string) => {
		if (id === 'theater') return theatre ? 'Disable Theater Mode' : 'Enable Theater Mode';
		if (id === 'w2g') return 'Create Watch2Gether Room';
		if (id === 'autoplay') return autoplay ? 'Disable Auto Play' : 'Enable Auto Play';
		if (id === 'autonext') return autonext ? 'Disable Auto Next' : 'Enable Auto Next';
		if (id === 'autoskip') return autoskip ? 'Disable Auto Skip' : 'Enable Auto Skip';
		return '';
	};

	const toolbar = [
		{ id: 'theater', label: 'Theater', aria: 'Theater Mode', icon: 'M2 6h20v12H2zM7 6v12M17 6v12' },
		{
			id: 'keys',
			label: 'Keys',
			aria: 'Keyboard Shortcuts',
			icon: 'M4 4h16v16H4zM8 8h.01M12 8h.01M16 8h.01M8 12h8M8 16h5'
		},
		{
			id: 'w2g',
			label: 'W2G',
			aria: 'Create Watch2Gether Room',
			icon: 'M16 21v-2a4 4 0 0 0-8 0v2M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8'
		},
		{ id: 'autoplay', label: 'Auto Play', aria: 'Auto Play', icon: 'm6 4 12 8-12 8z' },
		{ id: 'autonext', label: 'Auto Next', aria: 'Auto Next', icon: 'm6 4 12 8-12 8zM18 4v16' },
		{
			id: 'autoskip',
			label: 'Auto Skip',
			aria: 'Auto Skip Intro & Outro',
			icon: 'M5 4v16l10-8zM19 5v14'
		}
	];

	async function createParty(opts?: { title?: string; visibility?: string }) {
		if (!anime) return;
		try {
			const res = await post<{ success: boolean; room?: { slug: string } }>(
				'/api/v1/watch2gether/create',
				{
					anime_id: anime.anime_id,
					name: `${title} E${epNumber}`,
					episode_id: String(epNumber)
				}
			);
			if (res?.room?.slug) location.href = `/watch2gether/${res.room.slug}`;
			else toasts.push('Watch party', 'Could not open a room.', 'error');
		} catch {
			toasts.push('Watch party', 'Sign in to host a party.', 'error');
		}
	}

	// The menu writes through the same module the settings shell uses, so a toggle
	// here and a toggle there land on one key and survive a reload.
	function persistPrefs(patch: {
		autoPlay?: boolean;
		autoNext?: boolean;
		skipIntro?: boolean;
		skipOutro?: boolean;
		preferDub?: boolean;
	}) {
		try {
			for (const key of ['autoPlay', 'autoNext', 'skipIntro', 'skipOutro'] as const) {
				const value = patch[key];
				if (typeof value === 'boolean') writePlaybackPref(key, value);
			}
			if (typeof patch.preferDub === 'boolean') {
				writePlaybackPref('defaultLang', patch.preferDub ? 'english' : 'japanese');
			}
		} catch {
			// Private mode still toggles for this session.
		}
	}

	function toggle(id: string) {
		if (id === 'theater') theatre = !theatre;
		else if (id === 'w2g') roomOpen = true;
		else if (id === 'report') reportOpen = true;
		else if (id === 'watchlist') {
			// The reference asks a signed-out visitor to sign in instead of opening a
			// menu whose every row would fail.
			if (!session.user) ui.authOpen = true;
			else wlOpen = !wlOpen;
		} else if (id === 'autoplay') {
			autoplay = !autoplay;
			persistPrefs({ autoPlay: autoplay });
		} else if (id === 'autonext') {
			autonext = !autonext;
			persistPrefs({ autoNext: autonext });
		} else if (id === 'autoskip') {
			autoskip = !autoskip;
			skipIntroOn = autoskip;
			skipOutroOn = autoskip;
			persistPrefs({ skipIntro: autoskip, skipOutro: autoskip });
		} else toasts.push('CloudHub', 'This control is not wired in the local build.', 'default');
	}

	const active = (id: string) =>
		id === 'theater'
			? theatre
			: id === 'autoplay'
				? autoplay
				: id === 'autonext'
					? autonext
					: id === 'autoskip'
						? autoskip
						: false;

	/** The reference never draws a language chip on an episode: it puts the same
	 *  text in the link's tooltip, so the grid and the list read alike. */
	const audioTitle = (ep: any): string => {
		const langs = [(ep.subbed ?? ep.sub) ? 'Sub' : '', (ep.dubbed ?? ep.dub) ? 'Dub' : ''].filter(
			Boolean
		);
		return langs.length ? langs.join(' • ') : 'Episode';
	};

	// Each button carries one provider's own name, so the row reads as distinct
	// sources rather than anonymous HD slots. The id stays the switch key.
	interface ServerChoice {
		id: string;
		label: string;
		provider: string;
		/** Track the row came from; ids repeat across tracks, so the pick needs it. */
		lang?: string;
	}
	const isHdVariant = (entry: any) => /^h-?sub$/i.test(String(entry?.label ?? '').trim());
	// A row is active when its source is the one on screen. Ids repeat across audio tracks,
	// so the row's track has to match too — except for the HD row, which has no track.
	const isActiveSource = (row: string, id: string, track?: string): boolean =>
		activeServerId === id && (row === 'hsub' ? (track ?? 'sub') === lang : row === lang);
	// The HD encode is a second encode of the same episode, so it is collected across
	// audio tracks and switched by id alone.
	const hdChoices = $derived.by<ServerChoice[]>(() => {
		const picked = new Map<string, ServerChoice>();
		for (const entry of servers as any[]) {
			if (!isHdVariant(entry)) continue;
			const id = String(entry.id ?? entry.label ?? '');
			if (!id) continue;
			const track = String(entry.language ?? 'sub');
			const seen = picked.get(id);
			// One row per id, taken from the track on screen so the pick cannot land on
			// another track's source that happens to share the number.
			if (seen && (seen.lang === lang || track !== lang)) continue;
			picked.set(id, {
				id,
				// Chips read the slot name in every row, the way the reference numbers its
				// servers; the provider behind it is the tooltip.
				label: id,
				provider: String(entry.provider ?? ''),
				lang: track
			});
		}
		return [...picked.values()];
	});

	// The HD variant is its own row rather than a name buried in SUB: it is a different
	// encode of the episode, and the reference card lists it apart from the audio tracks.
	const audioRows = $derived<[string, string][]>(
		hdChoices.length
			? [
					['SUB', 'sub'],
					['DUB', 'dub'],
					// The reference heads this row with the track name it carries, not a
					// quality word: SUB, DUB, H-SUB.
					['H-SUB', 'hsub']
				]
			: [
					['SUB', 'sub'],
					['DUB', 'dub']
				]
	);
	// The reference lists the playing source's own tracks and tells the viewer to switch
	// server when it has none. A source that ships none is common (the hardsub row), and a
	// menu that opens empty is not a menu, so the same language's tracks from the other
	// providers stand in — labelled with the provider that carries them, and only when the
	// playing row is bare, so a source with its own tracks never shows another's.
	const tracksForPlayer = $derived.by(() => {
		const own = (selectedServer?.subtitles ?? []) as any[];
		if (own.length) return own;
		const out: any[] = [];
		const seen = new Set<string>();
		for (const row of servers as any[]) {
			if ((row.language ?? 'sub') !== lang) continue;
			for (const track of (row.subtitles ?? []) as any[]) {
				const url = String(track?.url ?? '');
				if (!url || seen.has(url)) continue;
				seen.add(url);
				out.push({
					...track,
					label: `${track.label ?? track.lang ?? 'Subtitles'} · ${row.provider ?? row.id}`
				});
			}
		}
		return out;
	});

	const namesFor = (audio: string): ServerChoice[] => {
		const seen = new Set<string>();
		const out: ServerChoice[] = [];
		for (const entry of servers as any[]) {
			if ((entry.language ?? 'sub') !== audio) continue;
			if (isHdVariant(entry)) continue;
			const id = String(entry.id ?? entry.label ?? '');
			if (!id || seen.has(id)) continue;
			seen.add(id);
			// The row reads like the site's own list: HD-2, HD-1, HD-3, HD-4… in the order the
			// providers answered, with the provider's name kept in the tooltip.
			out.push({
				id,
				label: /^HD-\d+$/i.test(id) ? id.toUpperCase() : String(entry.label ?? id),
				provider: String(entry.provider ?? '')
			});
		}
		return out;
	};
	// Live viewers come from our own heartbeat; until the first beat lands the
	// server-rendered count is the best guess.
	let liveWatching = $state<number | null>(null);
	let reportOpen = $state(false);
	let roomOpen = $state(false);
	const watchers = $derived(
		(() => {
			// This viewer is watching the page they are reading, so the count never reads
			// zero; the heartbeat only adds everyone else.
			const n = Math.max(1, liveWatching ?? Number(data.watching ?? 0));
			return n >= 1000 ? `${(n / 1000).toFixed(1)}K` : String(n);
		})()
	);
</script>

<svelte:head>
	<title>Watch {title} Episode {epNumber} Online Free | CloudHub</title>
	{#if resolvePreload}
		<link rel="preload" as="fetch" crossorigin="anonymous" href={resolvePreload} />
	{:else if manifestPreload}
		<link rel="preload" as="fetch" href={manifestPreload} />
		{@html `<script>(${STREAM_BOOT})(${JSON.stringify(manifestPreload)})</script>`}
	{/if}
	<meta
		name="description"
		content="Watch {title} episode {epNumber} online in HD, subbed and dubbed, on CloudHub."
	/>
</svelte:head>

<h1 class="sr-only">Watch {title} Episode {epNumber}</h1>

{#snippet serverChip(option: ServerChoice, audio: string)}
	{@const on = isActiveSource(audio, option.id, option.lang)}
	<button
		type="button"
		onclick={() => pickSource(audio, option.id, option.lang)}
		title={option.provider ? `${option.label} (${option.provider})` : option.label}
		class="server-btn-enhanced relative shrink-0 cursor-pointer rounded-md border px-5 py-1.5 text-xs font-semibold tracking-wide whitespace-nowrap transition duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary {on
			? 'border-primary/50 bg-primary text-black shadow-md'
			: 'border-white/[0.05] bg-white/[0.06] text-zinc-400 hover:bg-white/10 hover:text-white'}"
		style={on && xmas.enabled
			? 'clip-path: inset(-16px 0 0 round 0 0 5.76px 5.76px); overflow: visible;'
			: undefined}
		aria-pressed={on}
		aria-label="Switch to {option.label} server"
	>
		{#if on && xmas.enabled}
			<i
				class="xf-cap"
				aria-hidden="true"
				style="top:-8px;height:17px;left:0;right:0;background-image:url('{SNOW_CAP}')"
			></i>
		{/if}
		{option.label}
	</button>
{/snippet}

{#snippet serverRows()}
	{#if dubAsked && (dubFallback || dubGone)}
		<p class="w-full px-1 text-[11px] leading-relaxed font-semibold text-amber-300/90">
			No dub for this episode — playing the subtitled source.
		</p>
	{/if}
	{#each audioRows as [label, audio] (audio)}
		{@const resolved = audio === 'hsub' ? hdChoices : namesFor(audio)}
		{@const options = providerOptions(resolved, { dub: audio === 'dub', dubAvailable })}
		{@const waiting = pendingKeys.includes(`${anime?.anime_id}:${epNumber}:${audio}`)}
		<!-- A track with nothing behind it is not drawn at all, the way the reference
		     drops a row it cannot fill; a track still being asked says so instead of
		     inventing slots that may never exist. -->
		{#if options.length || waiting || (audio === 'dub' && dubGone && dubAsked)}
			<div class="flex w-full flex-row items-center gap-3">
				<span
					class="flex w-[70px] flex-shrink-0 flex-row items-center gap-1.5 text-xs font-bold tracking-wider whitespace-nowrap text-zinc-400"
				>
					{#if audio === 'dub'}
						<svg
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
							class="h-4 w-4"
							><path d="M12 19v3" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><rect
								x="9"
								y="2"
								width="6"
								height="13"
								rx="3"
							/></svg
						>
					{:else}
						<svg
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
							class="h-4 w-4"
							><rect width="18" height="14" x="3" y="5" rx="2" ry="2" /><path
								d="M7 15h4M15 15h2M7 11h2M13 11h4"
							/></svg
						>
					{/if}
					{label}:
				</span>
				<div
					class="no-scrollbar flex w-full min-w-0 flex-1 flex-nowrap items-center gap-2 overflow-x-auto overflow-y-hidden overscroll-x-contain scroll-smooth pb-0.5"
				>
					{#each options as option (option.lang + option.id)}
						{@render serverChip(option, audio)}
					{:else}
						{#if audio === 'dub' && dubGone}
							<span
								class="shrink-0 cursor-not-allowed rounded-md border border-dashed border-white/10 bg-white/[0.02] px-5 py-1.5 text-xs font-semibold tracking-wide whitespace-nowrap text-zinc-600"
								aria-disabled="true"
								title="This episode has no dub on any provider we mirror.">DUB UNAVAILABLE</span
							>
						{:else}
							<span class="px-1 py-1.5 text-xs font-semibold text-zinc-500">Resolving…</span>
						{/if}
					{/each}
				</div>
			</div>
		{/if}
	{/each}
{/snippet}

{#snippet emptyEpisodes()}
	<div class="col-span-full flex flex-col items-center justify-center py-8 text-center">
		<div class="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-zinc-800/30">
			<svg class="h-8 w-8 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
				<path
					stroke-linecap="round"
					stroke-linejoin="round"
					stroke-width="2"
					d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
				/>
			</svg>
		</div>
		<h3 class="mb-2 text-lg font-medium text-white">No episodes found</h3>
		<p class="mb-4 text-sm text-zinc-400">{emptyCopy.detail}</p>
		<button
			class="rounded-[7.2px] bg-primary/20 px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary/30"
			onclick={emptyCopy.run}>{emptyCopy.action}</button
		>
	</div>
{/snippet}

{#snippet aboutCard()}
	<div class="mb-3 flex items-center gap-2 px-1">
		<h2 class="text-lg font-medium text-white">About Anime</h2>
	</div>
	<div
		class="flex w-full flex-col gap-4 rounded-lg border border-white/5 bg-zinc-900/40 p-4 lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:grid-rows-[auto_auto] lg:gap-x-6 lg:gap-y-4 lg:p-5"
	>
		<div class="flex flex-row items-start gap-4 lg:col-start-1 lg:row-start-1 lg:gap-5">
			<div
				class="aspect-[2/3] w-24 shrink-0 overflow-hidden rounded-md border border-white/10 bg-zinc-800/40 lg:w-36 lg:shadow-xl"
			>
				{#if anime.cover_image?.large ?? anime.cover_image?.extra_large}
					<img
						src={anime.cover_image?.large ?? anime.cover_image?.extra_large}
						alt={title}
						class="h-full w-full object-cover"
						loading="eager"
					/>
				{:else}
					<div class="grid h-full w-full place-items-center text-zinc-600">
						<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" class="h-10 w-10">
							<path d="M8 5v14l11-7z"></path>
						</svg>
					</div>
				{/if}
			</div>
			<div class="flex min-w-0 flex-1 flex-col">
				<h3
					data-anime-title=""
					class="line-clamp-2 text-base leading-tight font-bold text-white lg:text-xl"
				>
					{title}
				</h3>
				<div class="mt-3 flex flex-wrap gap-1.5">
					{#if anime.subbed}
						<div
							class="relative flex -skew-x-12 items-center justify-center border border-white/10 bg-black/80 px-2 py-0.5 shadow-sm transition duration-300 hover:-translate-y-0.5 hover:border-primary/50 hover:bg-black"
						>
							<div class="absolute top-0 right-0 h-full w-1 bg-white/10"></div>
							<div
								class="relative z-10 flex skew-x-12 items-center gap-1.5 text-[10px] font-black tracking-wider text-primary uppercase"
							>
								<svg
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									class="size-3"
									aria-hidden="true"
									><rect width="18" height="14" x="3" y="5" rx="2" /><path
										d="M7 15h4M15 15h2M7 11h2M13 11h4"
									/></svg
								>
								<span>{anime.subbed}</span>
							</div>
						</div>
					{/if}
					{#if dubAvailable}
						<div
							class="relative flex -skew-x-12 items-center justify-center border border-white/10 bg-black/80 px-2 py-0.5 shadow-sm transition duration-300 hover:-translate-y-0.5 hover:border-primary/50 hover:bg-black"
						>
							<div class="absolute top-0 right-0 h-full w-1 bg-white/10"></div>
							<div
								class="relative z-10 flex skew-x-12 items-center gap-1.5 text-[10px] font-black tracking-wider text-primary uppercase"
							>
								<svg
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									class="size-3"
									aria-hidden="true"
									><path d="M12 19v3" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><rect
										x="9"
										y="2"
										width="6"
										height="13"
										rx="3"
									/></svg
								>
								<span>{anime.dubbed && anime.dubbed > 0 ? anime.dubbed : 'DUB'}</span>
							</div>
						</div>
					{/if}
					{#if anime.status}
						<div
							class="relative flex -skew-x-12 items-center justify-center border border-white/10 bg-black/80 px-2 py-0.5 shadow-sm transition duration-300 hover:-translate-y-0.5 hover:border-primary/50 hover:bg-black"
						>
							<div class="absolute top-0 right-0 h-full w-1 bg-white/10"></div>
							<div
								class="relative z-10 flex skew-x-12 items-center justify-center text-[10px] font-black tracking-wider text-primary uppercase"
							>
								{statusLabel}
							</div>
						</div>
					{/if}
				</div>
				<div
					class="mt-3 line-clamp-4 text-[12px] leading-relaxed text-zinc-400 lg:line-clamp-5 lg:text-[13px]"
				>
					<!-- eslint-disable-next-line svelte/no-at-html-tags -- aboutHtml keeps text and a fixed tag list, with no attributes -->
					{@html aboutHtmlText}
				</div>
			</div>
		</div>
		<div class="mt-1 flex w-full flex-col gap-3 text-sm text-zinc-300 lg:contents">
			<div
				class="flex flex-col gap-2 rounded border border-white/5 bg-black/40 p-3 text-[12px] lg:col-start-1 lg:row-start-2 lg:flex-row lg:flex-wrap lg:gap-x-8 lg:gap-y-2 lg:text-[13px]"
			>
				{#if studioNames.length}
					<div class="flex min-w-0 gap-2">
						<span class="w-[60px] shrink-0 font-medium text-zinc-500">Studio:</span>
						<span class="min-w-0 truncate text-zinc-200">
							{#each studioNames as studio, index (studio + '-' + index)}<a
									href="/search?studio={encodeURIComponent(studio)}"
									class="transition-colors hover:text-primary">{studio}</a
								>{#if index < studioNames.length - 1}<span>,</span>{/if}{:else}<span
									class="text-zinc-500">—</span
								>{/each}</span
						>
					</div>
				{/if}
				{#if airedYear}
					<div class="flex gap-2">
						<span class="w-[60px] shrink-0 font-medium text-zinc-500">Aired:</span>
						<span class="truncate text-zinc-200">
							{#if airedYear}
								<a
									href="/search?year={airedYear}"
									class="-my-[5px] inline-block py-[5px] transition-colors hover:text-primary"
									>{airedYear}</a
								>
							{:else}
								<span class="text-zinc-500">—</span>
							{/if}
						</span>
					</div>
				{/if}
				{#if genreNames.length}
					<div class="flex min-w-0 gap-2">
						<span class="w-[70px] shrink-0 font-medium text-zinc-500">Genres:</span>
						<span class="min-w-0 line-clamp-2 text-zinc-200">
							{#each genreNames as genre, index (genre)}<a
									href="/search?genre={encodeURIComponent(genre)}"
									class="transition-colors hover:text-primary">{genre}</a
								>{#if index < genreNames.length - 1}<span>,</span>{/if}{/each}</span
						>
					</div>
				{/if}
			</div>
			<div class="lg:col-start-2 lg:row-start-1 lg:self-center lg:[&>.anime-rating]:w-full">
				<AnimeRating
					animeId={anime.anime_id}
					fallbackScore={score10 === '—' ? null : Number(score10)}
				/>
			</div>
		</div>
		<a
			href="/anime/{anime.anime_id}"
			class="group relative z-10 mx-auto mt-1 flex h-10 w-[98%] items-center justify-center overflow-hidden border border-white/10 bg-white/5 transition duration-300 hover:border-white/20 hover:bg-white/10 hover:shadow-[0_0_15px_rgba(255,255,255,0.1)] active:scale-95 lg:col-start-2 lg:row-start-2 lg:mt-0 lg:w-[96%] lg:self-end"
			style="transform: skew(-10deg);"
		>
			<div class="flex flex-row items-center justify-center gap-2" style="transform: skew(10deg);">
				<span
					class="relative z-10 text-[11px] font-bold tracking-widest text-zinc-300 uppercase transition-colors group-hover:text-white"
					>View Details</span
				>
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2.5"
					stroke-linecap="round"
					stroke-linejoin="round"
					class="relative z-10 h-3.5 w-3.5 text-zinc-400 transition duration-300 group-hover:translate-x-1 group-hover:text-white"
				>
					<polyline points="9 18 15 12 9 6" />
				</svg>
			</div>
			<div
				class="absolute inset-0 -translate-x-[150%] bg-gradient-to-r from-transparent via-white/10 to-transparent transition-transform duration-700 ease-in-out group-hover:translate-x-[150%]"
			></div>
		</a>
	</div>
{/snippet}

<div class="watch-page-enter mt-4 px-2 lg:px-4 xl:px-8">
	<div class="watch-row flex flex-col gap-4 lg:flex-row lg:items-stretch lg:justify-center">
		{#if anime && !theatre}
			<aside
				class="watch-sidebar-enter relative hidden shrink-0 2xl:flex 2xl:w-[clamp(220px,calc(20vw_/_var(--vz)),320px)] 2xl:self-stretch"
			>
				<div
					class="bg-card-background relative flex min-h-full w-full flex-col overflow-hidden rounded-xl border border-white/5 shadow-xl"
				>
					<div
						class="absolute inset-x-0 top-0 z-0 h-[320px] scale-110 bg-cover bg-center bg-no-repeat opacity-40 blur-[16px]"
						style="background-image: url('{anime.cover_image?.extra_large ??
							anime.cover_image?.large}')"
					></div>
					<div
						class="from-card-background/30 via-card-background/95 to-card-background absolute inset-0 z-0 bg-gradient-to-b"
					></div>
					<div
						class="relative z-10 flex h-full min-h-0 w-full flex-1 flex-col gap-3 p-4 xl:gap-4 xl:p-5"
					>
						<div class="relative z-10 flex shrink-0 flex-col items-center gap-4">
							<div
								class="relative aspect-[2/3] w-full max-w-[170px] overflow-hidden rounded-lg border border-white/10 shadow-2xl xl:max-w-[200px]"
							>
								<img
									src={anime.cover_image?.large}
									alt={title}
									class="h-full w-full object-cover transition-transform duration-500 hover:scale-105"
								/>
							</div>
							<div class="w-full text-center">
								<h2
									data-anime-title=""
									class="line-clamp-2 text-lg leading-tight font-bold text-white xl:text-xl"
									{title}
								>
									{title}
								</h2>
							</div>
						</div>

						<div
							class="relative z-10 flex shrink-0 flex-wrap justify-center gap-2 border-b border-white/5 pb-4"
						>
							{#each [`SUB ${anime.subbed ?? 0}`, dubAvailable ? `DUB ${dubCount}` : '', anime.status].filter(Boolean) as badge}
								<div
									class="relative flex -skew-x-12 items-center justify-center border border-white/10 bg-black/80 px-3 py-1 shadow-sm transition duration-300 hover:-translate-y-0.5 hover:border-primary/40"
								>
									<div class="absolute top-0 right-0 h-full w-1 bg-white/10"></div>
									<div
										class="relative z-10 flex skew-x-12 items-center gap-1.5 text-[11px] font-black tracking-wider text-primary uppercase"
									>
										{badge}
									</div>
								</div>
							{/each}
						</div>

						<div
							class="no-scrollbar relative z-10 max-h-16 shrink-0 overflow-y-auto text-[13px] leading-relaxed font-medium tracking-wide text-zinc-200/90"
						>
							<div class="pb-2">
								{cleanText(anime.description)}
							</div>
						</div>

						<div
							class="relative z-10 flex shrink-0 flex-col gap-2.5 border-t border-white/5 pt-4 text-[13px]"
						>
							{#each info as [label, value] (label)}
								<div class="flex gap-2">
									<span class="w-[70px] shrink-0 font-medium text-zinc-500">{label}:</span>
									<span class="truncate text-zinc-200">{value}</span>
								</div>
							{/each}
						</div>

						{#if (anime.tags ?? []).length}
							<div class="relative z-10 shrink-0 border-t border-white/5 pt-4">
								<span class="text-[11px] font-bold tracking-wider text-zinc-500 uppercase"
									>Tags</span
								>
								<div class="mt-2 flex flex-wrap gap-1.5">
									{#each anime.tags.slice(0, 8) as tag (tag.id)}
										<a
											href="/search?tag={encodeURIComponent(tag.name)}"
											title={tag.description}
											class="rounded-sm border border-white/[0.06] bg-white/[0.04] px-2 py-0.5 text-[11px] text-zinc-300 transition-colors hover:border-primary/40 hover:text-primary"
											>{tag.name}</a
										>
									{/each}
								</div>
							</div>
						{/if}

						<a
							href="/anime/{anime.anime_id}"
							class="group relative z-10 mt-1 flex h-9 shrink-0 items-center justify-center gap-2 overflow-hidden border border-white/10 bg-white/[0.04] text-[11px] font-bold tracking-wider text-zinc-200 uppercase transition-colors hover:border-primary/40 hover:text-primary"
							style="transform: skew(-12deg);"
						>
							<span class="flex items-center gap-2" style="transform: skew(10deg);">
								View Details
								<svg
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									class="h-3.5 w-3.5"
									aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg
								>
							</span>
						</a>
					</div>
				</div>
			</aside>
		{/if}

		<div
			class="flex w-full min-w-0 flex-1 flex-col lg:max-w-[calc((100lvh_/_var(--vz)_-_9rem)_*_16_/_9)]"
		>
			<nav
				aria-label="Breadcrumb"
				class="mb-2.5 flex min-w-0 items-center gap-1.5 px-0.5 text-[11px] font-medium tracking-wide text-zinc-500"
			>
				<a href="/" class="shrink-0 transition-colors hover:text-primary">Home</a>
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					class="h-3 w-3 shrink-0"
					aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg
				>
				<a
					data-anime-title=""
					href="/anime/{anime?.anime_id ?? '#'}"
					class="truncate text-zinc-300 transition-colors hover:text-primary">{title}</a
				>
				<svg
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					class="h-3 w-3 shrink-0"
					aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg
				>
				<span class="shrink-0 text-primary">Episode {epNumber}</span>
			</nav>

			<div
				class="relative aspect-video w-full overflow-hidden rounded-lg bg-black {theatre
					? 'z-40 !fixed !top-1/2 !left-1/2 !w-[90vw] !max-h-[90vh] !-translate-x-1/2 !-translate-y-1/2'
					: ''}"
			>
				<div id="player-wrapper" class="absolute inset-0 overflow-hidden rounded-lg bg-black">
					{#if anime}
						{#if activeEmbed}
							<iframe
								src={activeEmbed}
								title="{title} episode {epNumber} on {selectedServer?.label ?? embed?.label ?? 'provider'}"
								class="h-full w-full rounded-lg border-0 bg-black"
								allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
								allowfullscreen
							></iframe>
						{:else if STREAM}
							{#if data.features?.playerV1}
								{#key `${epNumber}-${lang}-${retryTick}-${STREAM}`}
									<PlayerIsland
										streamUrl={STREAM_URL}
										isMp4={isMp4Source(selectedServer?.kind)}
										audio={lang === 'dub' ? 'dub' : 'sub'}
										onAudioTracks={(codes: string[]) => (sourceAudioLangs = codes)}
										subtitles={toV1Subtitles(tracksForPlayer)}
										intro={selectedServer?.intro ?? markers?.intro ?? skipSpans.intro ?? null}
										outro={selectedServer?.outro ?? markers?.outro ?? skipSpans.outro ?? null}
										thumbnails={selectedServer?.thumbnails ??
											servers.find((s: any) => s.thumbnails)?.thumbnails ??
											''}
										autoPlay={resumeAfterFailover ||
											(switchFrom?.ep === epNumber ? !switchPaused : autoplay)}
										autoSkip={autoskip}
										autoNext={autonext}
										initialTime={switchFrom?.ep === epNumber ? switchFrom.t : startAt}
										userId={data.user?.id}
										maxHeight={data.user ? undefined : 480}
										poster={episode?.thumbnail ||
											anime?.banner_image ||
											anime?.cover_image?.large ||
											''}
										onProgress={saveFromPlayer}
										onPlaybackStateChange={(t: number, playing: boolean, intent: boolean) => {
											playerIntentPlaying = intent ?? playing;
										}}
										onTimeUpdate={(t: number, d: number) => {
											playerDuration = d;
											if (t > 0.5) {
												playedOnce = true;
												playerTrouble = 0;
												stalledSource = false;
												lastProgressAt = Date.now();
												lastProgressT = t;
												if (resumeAfterFailover) resumeAfterFailover = false;
											}
										}}
										onEnded={() => {
											if (autonext && epNumber < episodes.length)
												location.href = link(epNumber + 1);
										}}
										onError={onPlayerTrouble}
										onstall={onPlayerTrouble}
									/>
								{/key}
							{:else}
								<Player
									src={STREAM}
									forceSubs={lang === 'hsub'}
									autoPlay={autoplay}
									skipIntro={autoskip && skipIntroOn}
									skipOutro={autoskip && skipOutroOn}
									intro={selectedServer?.intro ?? markers?.intro ?? skipSpans.intro ?? null}
									outro={selectedServer?.outro ?? markers?.outro ?? skipSpans.outro ?? null}
									chapters={selectedServer?.chapters ?? []}
									thumbnails={selectedServer?.thumbnails ??
										servers.find((s: any) => s.thumbnails)?.thumbnails ??
										resolvedByKey
											.flatMap((entry) => entry.servers ?? [])
											.find((s: any) => s.thumbnails)?.thumbnails ??
										''}
									kind={selectedServer?.kind ?? 'hls'}
									tracks={selectedServer?.subtitles ?? []}
									fallback={STREAM_FALLBACK !== STREAM ? STREAM_FALLBACK : ''}
									resolveFresh={refreshStream}
									poster={episode?.thumbnail || anime.banner_image || anime.cover_image?.large}
									title="{title} episode {epNumber}"
									onprogress={save}
									onended={() => {
										if (autonext && epNumber < episodes.length) location.href = link(epNumber + 1);
									}}
									hasNext={epNumber < episodes.length}
									onnext={() => {
										if (epNumber < episodes.length) location.href = link(epNumber + 1);
									}}
									onprev={() => {
										if (epNumber > 1) location.href = link(epNumber - 1);
									}}
									ontheater={() => (theatre = !theatre)}
									onstall={fallbackFromError}
								/>
							{/if}
							{#if stalledSource}
								<div
									class="absolute inset-0 z-30 grid place-items-center bg-black/80 px-6 text-center"
									role="status"
								>
									<div class="max-w-sm">
										<p class="text-base font-bold text-white">That server is not responding</p>
										<p class="mt-1 text-xs leading-relaxed text-zinc-400">
											Pick another server above, or try this one again.
										</p>
										<button
											type="button"
											class="mt-3 rounded-[7.2px] bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
											onclick={retrySource}>Try again</button
										>
									</div>
								</div>
							{/if}
						{:else}
							<div
								class="pointer-events-none absolute -inset-4 scale-110 blur-md brightness-[0.3]"
								style="background: url('/placeholder.svg') center/cover no-repeat;"
							></div>
							<div class="relative grid h-full place-items-center overflow-y-auto px-6 py-8">
								<div class="route-enter max-w-md text-center">
									{#if missingTitle}
										<p class="text-base font-bold text-white">This title does not exist</p>
										<p class="mt-1 text-xs leading-relaxed text-zinc-400">
											The catalogue has no anime at this address. It may have been renamed or
											removed.
										</p>
										<a
											class="mt-4 inline-block rounded-md bg-primary px-4 py-2 text-xs font-semibold text-black transition hover:brightness-110"
											href="/search">Search anime</a
										>
									{:else if gathering}
										<p class="text-base font-bold text-white">Gathering providers..</p>
										<p class="mt-1 text-xs leading-relaxed text-zinc-400">
											{resolveStep}
										</p>
										<div class="mx-auto mt-4 h-1 w-40 overflow-hidden rounded-full bg-white/10">
											<div class="gather-bar h-full w-1/2 rounded-full bg-primary"></div>
										</div>
									{:else}
										<svg
											xmlns="http://www.w3.org/2000/svg"
											class="mx-auto h-12 w-12 text-zinc-400"
											fill="none"
											viewBox="0 0 24 24"
											stroke="currentColor"
											stroke-width="1.5"
										>
											<path
												stroke-linecap="round"
												stroke-linejoin="round"
												d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636"
											></path>
										</svg>
										{#if failedKeys.includes(gatherKey)}
											<p class="mt-3 text-sm font-medium text-zinc-300">
												Couldn't reach the servers
											</p>
											<p class="mt-1 text-xs text-zinc-500">
												The connection dropped before a source answered.
											</p>
											<button
												type="button"
												class="mt-4 rounded-md bg-primary px-4 py-2 text-xs font-semibold text-black transition hover:brightness-110"
												onclick={retry}>Try again</button
											>
										{:else}
											<p class="mt-3 text-sm font-medium text-zinc-300">
												No streaming servers available
											</p>
											<p class="mt-1 text-xs text-zinc-500">
												This episode doesn't have any sources yet
											</p>
										{/if}
									{/if}
								</div>
							</div>
						{/if}
					{:else}
						<div class="grid h-full place-items-center">
							<div class="text-center">
								<p class="text-sm font-semibold text-zinc-300">
									{#if stalledSource}That server is not responding{:else}No streaming servers
										available{/if}
								</p>
								<p class="mt-1 text-xs text-zinc-500">
									{#if stalledSource}Pick another server above to keep watching{:else}This episode
										doesn't have any sources yet{/if}
								</p>
							</div>
						</div>
					{/if}
				</div>
			</div>

			<div class="mt-1.5 flex flex-col">
				<div
					class="mt-1 mb-2.5 flex items-center gap-2 rounded-md bg-primary/30 px-3 py-2 text-xs opacity-90 lg:text-sm"
				>
					<svg
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						class="size-4"
						aria-hidden="true"
						><path
							d="M3 3v1.5M3 21v-6m0 0 2.77-.693a9 9 0 0 1 6.208.682l.108.054a9 9 0 0 0 6.086.71l3.114-.732a48.524 48.524 0 0 1-.005-10.499l-3.11.732a9 9 0 0 1-6.085-.711l-.108-.054a9 9 0 0 0-6.208-.682L3 4.5M3 15V4.5"
						/></svg
					>
					<p>
						If episode is not working, please report it, and we will fix it as soon as possible.
					</p>
				</div>

				<div class="tb-row @container flex w-full flex-row items-center justify-between">
					<div
						class="tb-group watch-controls-enter flex w-full flex-row flex-wrap items-center justify-end gap-1 sm:gap-1.5 md:gap-2 lg:flex-nowrap xl:gap-1.5 2xl:@[1040px]:gap-3"
					>
						<div class="tb-slot tb-count relative flex mr-auto">
							<div
								class="tb-jig tb-pill bg-card-background relative flex items-center justify-center gap-2 overflow-hidden rounded-md px-2.5 py-1 sm:px-3 sm:py-1"
							>
								<div
									class="absolute bottom-0 left-0 h-[2px] w-full bg-gradient-to-r from-transparent via-primary/60 to-transparent"
								></div>
								<div class="relative flex h-1.5 w-1.5 items-center justify-center">
									<span
										class="absolute inline-flex h-full w-full animate-ping bg-primary opacity-60"
									></span>
									<span class="relative inline-flex h-1 w-1 bg-primary"></span>
								</div>
								<div class="flex items-baseline font-mono tracking-wider">
									<span
										style="text-shadow: 0 0 5px color-mix(in oklch, var(--primary) 30%, transparent)"
										class="text-[11px] font-bold text-primary sm:text-xs">{watchers}</span
									>
									<span
										class="ml-1.5 text-[9px] font-semibold text-muted-foreground uppercase sm:text-[10px]"
										>watching</span
									>
								</div>
							</div>
						</div>

						{#each toolbar as tool (tool.id)}
							<div
								class="tb-slot relative {tool.id === 'theater' || tool.id === 'keys'
									? 'hidden lg:flex'
									: 'flex'}"
							>
								<div class="tb-jig group relative">
									<button
										type="button"
										class="tb-btn bg-card-background flex items-center justify-center gap-1 rounded-md px-2 py-1 transition-colors hover:bg-card-background/80 sm:px-2.5 {active(
											tool.id
										)
											? 'text-primary'
											: 'text-zinc-300 hover:text-white'}"
										aria-label={tool.aria ?? tool.label}
										aria-pressed={active(tool.id)}
										onclick={() => toggle(tool.id)}
									>
										<svg
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="2"
											class="h-4 w-4"
											aria-hidden="true"><path d={tool.icon} /></svg
										>
										<span
											class="tb-label hidden text-[11px] leading-none font-semibold tracking-tight uppercase @[920px]:inline"
											>{tool.label}</span
										>
									</button>
									{#if tool.id === 'keys'}
										<div
											class="pointer-events-none absolute right-0 bottom-full z-50 mb-2 w-max rounded-lg border border-zinc-700 bg-black px-3.5 py-3 text-left opacity-0 transition-opacity duration-200 group-focus-within:opacity-100 group-hover:opacity-100"
										>
											<p
												class="mb-2 text-[10px] font-semibold tracking-wider text-zinc-500 uppercase"
											>
												Keyboard Shortcuts
											</p>
											<div
												class="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1.5 text-xs whitespace-nowrap text-zinc-300"
											>
												{#each SHORTCUTS as row (row.keys.join('+'))}
													<span>
														{#each row.keys as key, i (key)}
															{#if i > 0}<span class="text-zinc-600">{row.sep ?? ' '}</span
																>{/if}<kbd
																class="inline-block rounded border border-zinc-700 bg-zinc-900 px-[5px] py-[2px] font-mono text-[10px] leading-none text-zinc-200"
																>{key}</kbd
															>
														{/each}
													</span>
													<span>{row.label}</span>
												{/each}
											</div>
											<p
												class="mt-2.5 max-w-[230px] text-[10px] leading-snug whitespace-normal text-zinc-500"
											>
												Shortcuts pause after clicking inside the player. Click anywhere on the page
												to get them back.
											</p>
										</div>
									{:else}
										<div
											class="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 hidden -translate-x-1/2 rounded-lg border border-zinc-700 bg-black px-3 py-2 text-sm whitespace-nowrap text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100 sm:block"
										>
											{tip(tool.id)}
										</div>
									{/if}
								</div>
							</div>
						{/each}

						<div class="tb-slot relative flex">
							<div class="relative inline-block">
								<button
									type="button"
									class="tb-btn bg-card-background flex items-center justify-center gap-1 rounded-md px-2 py-1 transition-colors hover:bg-card-background/80 sm:px-2.5 {wlStatus
										? 'text-primary'
										: 'text-zinc-300 hover:text-white'}"
									title="Add to Watchlist"
									aria-label="Add to Watchlist"
									aria-expanded={wlOpen}
									onclick={() => {
										if (!session.user) ui.authOpen = true;
										else wlOpen = !wlOpen;
									}}
								>
									<svg
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										class="h-3.5 w-3.5 sm:size-4"
										aria-hidden="true"
										><path
											d="M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0 1 11.186 0z"
										/></svg
									>
									<span
										class="tb-label hidden text-[11px] leading-none font-semibold tracking-tight uppercase @[920px]:inline"
										>Add to List</span
									>
									<svg
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										class="tb-chev hidden h-3 w-3 transition-transform @[920px]:block {wlOpen
											? 'rotate-180'
											: ''}"
										aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg
									>
								</button>

								{#if wlOpen}
									<div
										class="absolute top-full right-0 z-50 mt-2 w-44 rounded-lg border border-zinc-700 bg-black py-1 text-sm text-zinc-300 shadow-xl"
										role="menu"
										aria-label="Watchlist status"
									>
										{#each WATCH_STATUSES as option (option)}
											<button
												type="button"
												role="menuitemradio"
												aria-checked={wlStatus === option}
												class="flex w-full items-center justify-between px-3 py-1.5 text-left transition-colors hover:bg-white/10 {wlStatus ===
												option
													? 'text-primary'
													: ''}"
												disabled={wlBusy}
												onclick={() => setWatchStatus(option)}
											>
												<span>{option}</span>
												{#if wlStatus === option}
													<svg
														viewBox="0 0 24 24"
														fill="none"
														stroke="currentColor"
														stroke-width="2"
														class="h-3.5 w-3.5"
														aria-hidden="true"><path d="m5 13 4 4L19 7" /></svg
													>
												{/if}
											</button>
										{/each}
										{#if wlStatus}
											<div class="my-1 border-t border-zinc-800"></div>
											<button
												type="button"
												role="menuitem"
												class="flex w-full items-center px-3 py-1.5 text-left text-zinc-400 transition-colors hover:bg-white/10"
												disabled={wlBusy}
												onclick={removeFromWatchlist}>Remove</button
											>
										{/if}
									</div>
								{/if}
							</div>
						</div>

						<div class="tb-slot relative flex">
							<button
								type="button"
								class="tb-btn bg-card-background flex items-center justify-center gap-1 rounded-md px-2 py-1 text-zinc-300 transition-colors hover:bg-card-background/80 sm:px-2.5"
								title="Report an Issue"
								aria-label="Report an Issue"
								onclick={() => (reportOpen = true)}
							>
								<svg
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									class="h-4 w-4"
									aria-hidden="true"><path d="M4 22V4h12l-2 4 2 4H4" /></svg
								>
								<span
									class="tb-label hidden text-[11px] leading-none font-semibold tracking-tight uppercase @[920px]:inline"
									>Report</span
								>
							</button>
						</div>
					</div>
				</div>

				<div class="my-3 border-t border-solid border-gray-300/10"></div>

				<div class="watch-servers-enter lg:hidden">
					<div
						class="bg-card-background flex w-full flex-col items-center justify-center gap-2.5 rounded-lg px-4 py-3"
					>
						<div class="flex flex-col items-center gap-1 pb-0.5">
							<span class="text-sm font-bold text-white"
								>You are watching <span class="text-primary">Episode {epNumber}</span></span
							>
							<span class="text-center text-[11px] leading-relaxed text-zinc-500"
								>If the current server is not working, please try switching to other servers.</span
							>
						</div>
						{@render serverRows()}
					</div>
				</div>

				<div class="watch-servers-enter hidden h-auto lg:block">
					<div
						class="flex h-full flex-col items-start gap-3 rounded-lg xl:flex-row xl:items-center xl:gap-2"
					>
						<div
							class="bg-card-background hidden h-full shrink-0 flex-col items-center justify-center rounded-lg p-4 xl:flex xl:w-2/6"
						>
							<span class="text-xs text-zinc-400 xl:text-sm">You are Watching</span>
							<span class="mt-0.5 text-sm font-medium md:text-white">Episode {epNumber}</span>
							<span
								class="mt-1 flex flex-col items-center justify-center text-center text-xs !leading-tight text-zinc-500 xl:text-sm"
								>If current server doesn't work please try other servers beside.</span
							>
						</div>
						<div
							class="bg-card-background flex h-full w-full min-w-0 flex-col justify-center gap-2.5 rounded-lg px-4 py-3 md:w-fit md:max-w-full md:flex-shrink-0 lg:px-6 xl:px-8"
						>
							{@render serverRows()}
						</div>
					</div>
				</div>
			</div>

			{#if anime}
				<div class="watch-info-enter mt-8 hidden flex-col lg:flex 2xl:hidden">
					{@render aboutCard()}
				</div>
			{/if}

			{#if relations.length}
				<div class="mt-0.5 lg:hidden">
					<div class="mb-3 flex items-center justify-between">
						<h2 class="text-[10px] font-bold tracking-[0.22em] text-zinc-500 uppercase">
							Watch more seasons of this anime
						</h2>
						<span class="text-[9px] font-semibold text-zinc-400">{relations.length} ENTRIES</span>
					</div>
					<div class="flex flex-wrap gap-2.5">
						{#each relations as rel (rel.anime_id)}
							<a
								href="/anime/{rel.anime_id}"
								class="group relative flex h-[75px] w-[calc(50%-5px)] items-center justify-center overflow-hidden rounded-[10px] border border-zinc-800/80 transition duration-300 hover:scale-[1.02]"
							>
								<div class="absolute inset-0 z-0">
									<img
										src={rel.cover_image?.extra_large ?? rel.cover_image?.large}
										alt={titleOf(rel, ui.romajiTitles)}
										class="h-full w-full object-cover blur-[2px] brightness-[0.45]"
										loading="eager"
									/>
								</div>
								<div
									class="pointer-events-none relative z-20 w-full max-w-full overflow-hidden px-2.5 text-center"
								>
									<span
										class="block truncate text-[8px] font-bold tracking-widest text-primary drop-shadow-lg"
										>{rel.format}</span
									>
									<h3 class="mt-0.5 line-clamp-1 text-[11px] font-semibold text-zinc-100">
										{titleOf(rel, ui.romajiTitles)}
									</h3>
								</div>
							</a>
						{/each}
					</div>
				</div>
			{/if}
		</div>

		{#if !theatre}
			<aside
				class="watch-episodes-enter relative w-full shrink-0 lg:w-[clamp(300px,calc(26vw_/_var(--vz)),380px)] lg:self-stretch xl:w-[374px]"
			>
				<div
					class="mr-2 flex h-full flex-col gap-3 lg:absolute lg:inset-x-0 lg:top-0 lg:max-h-full"
				>
					<div class="flex flex-row flex-wrap items-center justify-between gap-2">
						<div class="flex items-center gap-2">
							<h2 class="text-lg font-medium xl:text-xl">Episodes</h2>
							{#if episodes.length}<span
									class="rounded-md border border-white/[0.07] bg-white/[0.05] px-2 py-0.5 text-xs font-semibold text-white/70"
									>{episodes.length}</span
								>{/if}
							{#if ranges.length > 1}
								<div class="relative">
									<button
										type="button"
										class="flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.05] px-2 py-1 text-xs font-medium whitespace-nowrap transition-colors hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
										aria-haspopup="listbox"
										aria-expanded={rangeOpen}
										aria-label={`Episode range ${ranges[activeRange]?.label ?? ''}`}
										onclick={() => (rangeOpen = !rangeOpen)}
									>
										<span>{ranges[activeRange]?.label}</span>
										<svg
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											aria-hidden="true"
											class="h-3.5 w-3.5 transform transition-transform {rangeOpen
												? 'rotate-180'
												: ''}"
										>
											<path
												stroke-linecap="round"
												stroke-linejoin="round"
												stroke-width="2"
												d="M19 9l-7 7-7-7"
											/>
										</svg>
									</button>
									{#if rangeOpen}
										<div
											class="no-scrollbar absolute top-full z-10 mt-1 max-h-60 w-28 overflow-y-auto rounded-md border border-white/[0.08] bg-black shadow-lg"
											role="listbox"
											aria-label="Episode range"
										>
											{#each ranges as range, index (range.label)}
												<button
													type="button"
													role="option"
													aria-selected={index === activeRange}
													class="w-full px-3 py-2 text-left text-sm whitespace-nowrap transition-colors hover:bg-white/[0.06] {index ===
													activeRange
														? 'bg-primary/10 text-primary'
														: 'text-zinc-300'}"
													onclick={() => {
														rangeIndex = index;
														rangeOpen = false;
													}}
												>
													{range.label}
												</button>
											{/each}
										</div>
									{/if}
								</div>
							{/if}
						</div>
						<div class="ml-auto flex flex-row items-center justify-center gap-2">
							<div
								class="mr-1 flex items-center overflow-hidden rounded-md border border-zinc-700/60 bg-zinc-800/40"
							>
								<button
									class="px-1.5 py-1 text-[10px] font-bold tracking-wide uppercase transition-colors {audioFilter ===
									'all'
										? 'bg-white/10 text-white'
										: 'text-zinc-400 hover:text-white'}"
									title="All episodes"
									onclick={() => pickAudio('all')}>All</button
								>
								<button
									class="px-1.5 py-1 transition-colors {audioFilter === 'sub'
										? 'bg-white/10 text-white'
										: 'text-zinc-400 hover:text-white'}"
									title="Subbed episodes"
									aria-label="Subbed episodes"
									onclick={() => pickAudio('sub')}
								>
									<svg
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"
										class="h-3.5 w-3.5"
										><rect width="18" height="14" x="3" y="5" rx="2" ry="2" /><path
											d="M7 15h4M15 15h2M7 11h2M13 11h4"
										/></svg
									>
								</button>
								<button
									class="px-1.5 py-1 transition-colors {audioFilter === 'dub'
										? 'bg-white/10 text-white'
										: 'text-zinc-400 hover:text-white'}"
									title="Dubbed episodes"
									aria-label="Dubbed episodes"
									onclick={() => pickAudio('dub')}
								>
									<svg
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"
										class="h-3.5 w-3.5"
										><path d="M12 19v3" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><rect
											x="9"
											y="2"
											width="6"
											height="13"
											rx="3"
										/></svg
									>
								</button>
							</div>
							<button
								class="text-zinc-400 transition-colors hover:text-white"
								aria-label="Toggle episode view"
								title={gridView ? 'Switch to list view' : 'Switch to grid view'}
								onclick={() => {
									gridView = !gridView;
									writeEpisodePref('episodeView', gridView ? 'grid' : 'list');
								}}
							>
								{#if gridView}
									<svg
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										class="h-5 w-5"
										aria-hidden="true"
										><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M21 9H3" /><path
											d="M21 15H3"
										/></svg
									>
								{:else}
									<svg
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										stroke-linecap="round"
										stroke-linejoin="round"
										class="h-5 w-5"
										aria-hidden="true"
										><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M3 9h18" /><path
											d="M3 15h18"
										/></svg
									>
								{/if}
							</button>
							<button
								class="transition-colors {shields
									? 'text-primary'
									: 'text-zinc-400 hover:text-white'}"
								aria-label="Toggle spoiler shield"
								title={shields ? 'Disable spoiler shield' : 'Enable spoiler shield'}
								onclick={() => {
									shields = !shields;
									writeEpisodePref('spoilerMode', shields ? 'true' : 'false');
								}}
							>
								<svg
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="2"
									class="h-5 w-5"
									aria-hidden="true"
									><path
										d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"
									/><circle cx="12" cy="12" r="3" /></svg
								>
							</button>
						</div>
					</div>

					<div class="relative w-full">
						<input
							placeholder="Search episodes..."
							aria-label="Search episodes"
							bind:value={query}
							class="w-full rounded-[7.2px] border border-white/[0.08] bg-white/[0.04] px-3 py-2 pr-10 text-xs font-medium text-white placeholder-zinc-400 transition duration-200 outline-none focus:border-primary/50 focus:bg-white/[0.06] focus:ring-2 focus:ring-primary/20"
							type="text"
						/>
						<div class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 transform">
							<svg
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								class="h-4 w-4 text-zinc-400"
								aria-hidden="true"><path d="m21 21-6-6M17 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0" /></svg
							>
						</div>
					</div>

					<div class="relative flex min-h-[200px] w-full flex-1 flex-col">
						{#if gridView}
							<div
								class="ep-grid no-scrollbar h-full max-h-[26rem] !w-full !max-w-full overflow-y-auto transition duration-300 content-start gap-1.5 p-0.5 pt-1 lg:max-h-full lg:min-h-0 lg:flex-1"
								data-episodes-container=""
							>
								{#each visible as ep (ep.number)}
									<a
										href={link(ep.number)}
										onclick={() => (booting = true)}
										title={audioTitle(ep)}
										data-episode={ep.number}
										data-no-preload="true"
										class="episode-grid-stagger grid-ep-hover relative flex h-10 w-full items-center justify-center border text-[12px] font-bold tracking-widest {ep.filler
											? 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:border-amber-400/70 hover:bg-amber-500/20 hover:text-amber-200'
											: ep.number === epNumber
												? 'episode-playing pointer-events-none border-white/50 bg-primary text-black'
												: 'border-white/[0.06] bg-black text-zinc-400 hover:border-primary/40 hover:bg-white/[0.04] hover:text-white'} {dimWatched(
											ep.number
										)
											? 'is-watched opacity-50'
											: ''} {ep.filler ? '' : 'episode-grid-stagger'}"
										style="clip-path: polygon(10px 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%, 0 10px);"
									>
										<div
											class="absolute top-0 left-0 h-1 w-1 border-t border-l {ep.filler
												? 'border-amber-500/40'
												: ep.number === epNumber
													? 'border-black/50'
													: 'border-white/20'}"
										></div>
										<div
											class="absolute right-0 bottom-0 h-1 w-1 border-r border-b {ep.filler
												? 'border-amber-500/40'
												: ep.number === epNumber
													? 'border-black/50'
													: 'border-white/20'}"
										></div>
										{ep.number}
									</a>
								{:else}
									{#if episodes.length}{@render emptyEpisodes()}{/if}
								{/each}
							</div>
						{:else}
							<div
								class="no-scrollbar flex h-full max-h-[26rem] !w-full !max-w-full flex-col overflow-y-auto transition duration-300 lg:max-h-full lg:min-h-0 lg:flex-1 lg:gap-0"
								data-episodes-container=""
							>
								{#each visible as ep (ep.number)}
									<div class="ep-collapse episode-stagger w-full shrink-0">
										<div class="ep-collapse-inner">
											<a
												class="ep-card group mb-2 w-full {ep.number === epNumber
													? 'is-playing'
													: ''} {dimWatched(ep.number) ? 'opacity-50' : ''}"
												href={link(ep.number)}
												onclick={() => (booting = true)}
												data-episode={ep.number}
												data-discover="true"
												data-no-preload="true"
											>
												<div class="ep-scrim"></div>
												<span class="ep-arc"></span>
												{#if ep.number === epNumber}<span class="ep-notch"></span>{/if}
												<div class="ep-inner">
													<div class="ep-thumb">
														<img
															alt={ep.title ?? `Episode ${ep.number}`}
															class="h-full w-full object-cover transition-opacity duration-200 {shields
																? 'scale-110 blur-md'
																: ''} opacity-80 group-hover:opacity-100"
															src={ep.thumbnail ?? anime?.cover_image?.large ?? '/placeholder.svg'}
															loading="eager"
														/>
														<div class="ep-play">
															<div class="ep-play-chip">
																<svg
																	viewBox="0 0 24 24"
																	fill="currentColor"
																	class="h-4 w-4 translate-x-[1px]"
																	aria-hidden="true"><path d="M8 5v14l11-7z" /></svg
																>
															</div>
														</div>
													</div>
													<div class="ep-info">
														<div class="ep-head">
															<h3 class="ep-title">
																<span class="ep-title-num">{pad2(ep.number)}.</span>
																{ep.title ?? `Episode ${ep.number}`}
															</h3>
														</div>
														{#if ep.description}
															<p class="ep-desc {shields ? 'is-shielded' : ''}">
																{ep.description}
															</p>
														{/if}
														<div class="ep-foot">
															<EpisodeTags
																sub={Boolean(ep.sub ?? ep.subbed)}
																dub={Boolean(ep.dub ?? ep.dubbed)}
																filler={Boolean(ep.filler)}
																recap={Boolean(ep.recap)}
															/>
															<span class="ep-aired">{airedLabel(ep.aired_at ?? ep.aired)}</span>
														</div>
													</div>
												</div>
											</a>
										</div>
									</div>
								{:else}
									{@render emptyEpisodes()}
								{/each}
							</div>
						{/if}
					</div>
				</div>
			</aside>
		{/if}
	</div>

	{#if anime}
		<div class="mt-8 flex flex-col lg:hidden">
			{@render aboutCard()}
		</div>
	{/if}

	{#if anime}
		<div class="my-5 border-t border-solid border-gray-300/10"></div>
		<div
			class="mt-6 gap-6 {relations.length || recommendations.length
				? 'grid lg:grid-cols-[1fr_360px] xl:grid-cols-[1fr_440px]'
				: ''}"
		>
			<div class="min-w-0">
				<CommentsSection
					targetType="episode"
					targetId={String(anime.anime_id)}
					episode={epNumber}
					title="Comments"
				/>
			</div>

			{#if relations.length || recommendations.length}
				<aside class="min-w-0 space-y-5">
					{#if relations.length}
						<div class="scrollbar-hide flex flex-col overflow-hidden rounded-lg">
							<div class="mb-3 flex items-center gap-2 leading-tight">
								<span class="ml-0.5 h-6 w-[.35rem] rounded-md bg-white md:w-[.3rem]"></span>
								<h2 class="text-lg font-medium xl:text-xl">Related Anime</h2>
							</div>
							<div class="relative min-h-[100px] w-full">
								<div class="space-y-2 transition duration-300">
									{#each relations.slice(0, showAllRelations ? relations.length : 4) as rel (rel.anime_id)}
										<a
											href="/anime/{rel.anime_id}"
											class:pointer-events-none={rel.anime_id === anime?.anime_id}
										>
											<div
												class="bg-card-background mb-3 flex h-[5.4rem] gap-2 overflow-hidden rounded-lg pr-1 transition duration-300 ease-out hover:scale-[0.975] hover:bg-[#27272c] md:gap-3"
											>
												<div class="h-full w-[65px] flex-shrink-0 rounded-lg">
													<img
														width="70"
														height="90"
														alt={titleOf(rel, ui.romajiTitles)}
														class="h-full w-full rounded-lg object-cover"
														src={rel.cover_image?.large ?? rel.cover_image?.extra_large}
														loading="eager"
														referrerpolicy="no-referrer"
													/>
												</div>
												<div class="flex h-full min-w-0 flex-grow flex-col justify-center gap-0.5">
													<p
														data-anime-title=""
														class="line-clamp-2 text-sm font-medium opacity-90"
														class:text-primary={rel.anime_id === anime?.anime_id}
													>
														{titleOf(rel, ui.romajiTitles)}
													</p>
													<p class="mt-1 flex items-center text-[10px] font-medium text-zinc-400">
														{#if relationTag(rel)}
															<span
																class="line-clamp-1 tracking-widest text-primary uppercase drop-shadow-sm"
															>
																{relationTag(rel)}
															</span>
															<span class="mx-1.5 opacity-40">•</span>
														{/if}
														<span class="shrink-0"
															>{rel.format}{rel.season_year ? ` • ${rel.season_year}` : ''}</span
														>
													</p>
												</div>
											</div>
										</a>
									{/each}
								</div>
								{#if relations.length > 4 && !showAllRelations}
									<button
										class="mt-2 w-full rounded-lg border border-zinc-800/80 bg-zinc-900/30 py-2.5 text-xs font-semibold tracking-wide text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-white"
										onclick={() => (showAllRelations = true)}
										>Show {relations.length - 4} More</button
									>
								{/if}
							</div>
						</div>
					{/if}
					{#if recommendations.length}
						<div class="scrollbar-hide flex-col overflow-y-hidden rounded-lg">
							<div class="mb-3 flex items-center gap-2 leading-tight">
								<span class="ml-0.5 h-6 w-[.35rem] rounded-md bg-white md:w-[.3rem]"></span>
								<h2 class="text-lg font-medium xl:text-xl">Recommendations</h2>
							</div>
							<div class="relative min-h-[100px] w-full">
								<div
									class="no-scrollbar flex w-full flex-col transition duration-300 lg:max-h-[25rem] lg:overflow-y-scroll"
								>
									{#each shownRecs as rec (rec.anime_id)}
										<a href="/anime/{rec.anime_id}">
											<div
												class="bg-card-background mb-3 flex h-[5.4rem] gap-2 overflow-hidden rounded-lg pr-1 transition duration-300 ease-out hover:scale-[0.975] hover:bg-[#27272c] md:gap-3"
											>
												<div class="h-full w-[65px] flex-shrink-0 rounded-lg">
													<img
														width="70"
														height="90"
														loading="eager"
														class="h-full w-full rounded-lg object-cover"
														alt={titleOf(rec, ui.romajiTitles)}
														src={rec.cover_image?.large ?? rec.cover ?? '/rover.jpg'}
													/>
												</div>
												<div class="flex h-full flex-grow flex-col justify-center gap-0.5">
													<p
														class="line-clamp-2 text-sm font-medium opacity-90"
														class:text-primary={rec.anime_id === anime?.anime_id}
														data-anime-title=""
													>
														{titleOf(rec, ui.romajiTitles)}
													</p>
													<p class="flex items-center text-xs text-[#ffffffb2]">
														{rec.format || 'TV'} <span class="mx-1">•</span>
														<svg
															class="mr-0.5 h-3 w-3 text-yellow-500"
															viewBox="0 0 24 24"
															fill="currentColor"
															aria-hidden="true"
														>
															<path
																d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"
															/>
														</svg>
														{(((rec.average_score ?? rec.score ?? 0) as number) / 10).toFixed(1)}
													</p>
												</div>
											</div>
										</a>
									{/each}
								</div>
								{#if recommendations.length > 5}
									<button
										type="button"
										class="bg-card-background mb-3 w-full rounded-lg py-2.5 text-sm font-medium text-[#ffffffb2] transition-colors duration-200 hover:bg-[#27272c] hover:text-white"
										onclick={() => (recExpanded = !recExpanded)}
									>
										{recExpanded ? 'Show less' : `Show ${recommendations.length - 5} more`}
									</button>
								{/if}
							</div>
						</div>
					{/if}
				</aside>
			{/if}
		</div>
	{/if}
</div>

<ReportIssueDialog
	open={reportOpen}
	animeId={anime?.anime_id ?? ''}
	animeTitle={title}
	cover={anime?.cover_image?.large ?? anime?.cover_image?.extra_large ?? ''}
	episode={epNumber}
	server={server ? `${server} (${lang === 'dub' ? 'DUB' : 'SUB'})` : ''}
	onclose={() => (reportOpen = false)}
/>

<CreateRoomDialog
	open={roomOpen}
	animeTitle={title}
	cover={anime?.cover_image?.large ?? anime?.cover_image?.extra_large ?? ''}
	episode={epNumber}
	onclose={() => (roomOpen = false)}
	oncreate={async (payload) => {
		roomOpen = false;
		if (!session.user) {
			ui.authOpen = true;
			return;
		}
		await createParty(payload);
	}}
/>
