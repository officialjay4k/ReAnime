import { resolverBase } from './anivexa';

/**
 * What each provider actually carries for a title, asked before any stream is resolved.
 *
 * `/episodes/<provider>/<anilistId>` answers with that provider's own episode list split
 * into sub and dub, so the counts are the provider's, not a guess from AniList's `dubbed`
 * flag — that flag says the *series* has a dub somewhere, not that this episode is dubbed
 * on this host. A handful of hosts answer in under a second, the rest never answer at all,
 * hence the short deadline: a badge that arrives late is worse than one that is missing.
 */
export type ProviderAvailability = { provider: string; sub: number; dub: number; ms: number };

// Nine seconds was the old deadline and it was the slowest thing on the watch page. The
// counts it feeds are advisory, so a host that has not answered in three and a half
// seconds is not worth holding the badge for.
const DEADLINE_MS = Number(process.env.STREAM_AVAILABILITY_TIMEOUT_MS ?? 3_500);
const TTL_MS = Number(process.env.STREAM_AVAILABILITY_TTL_MS ?? 30 * 60_000);
// The hosts that answered the episode probe in under eight seconds. The others either
// hang or carry nothing, and asking them would only lengthen the wait.
const ASKED = (
	process.env.STREAM_AVAILABILITY_PROVIDERS ??
	'reanime,anihq,anikoto,animegg,anipm,animeheaven,mmani,anizone,animenosub,animesalt'
)
	.split(',')
	.map((name) => name.trim())
	.filter(Boolean);

const memo = new Map<string, { at: number; value: ProviderAvailability[] }>();

const count = (value: unknown): number => (Array.isArray(value) ? value.length : 0);

const askOne = async (
	provider: string,
	anilistId: string
): Promise<ProviderAvailability | null> => {
	const started = Date.now();
	try {
		const res = await fetch(`${resolverBase()}/episodes/${provider}/${anilistId}`, {
			headers: { accept: 'application/json' },
			signal: AbortSignal.timeout(DEADLINE_MS)
		});
		if (!res.ok) return null;
		const data: any = await res.json();
		const episodes = data?.[provider]?.episodes ?? null;
		if (!episodes) return null;
		return {
			provider,
			sub: count(episodes.sub),
			dub: count(episodes.dub),
			ms: Date.now() - started
		};
	} catch {
		return null;
	}
};

export async function providerAvailability(anilistId: string): Promise<ProviderAvailability[]> {
	const hit = memo.get(anilistId);
	if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
	const rows = (await Promise.all(ASKED.map((provider) => askOne(provider, anilistId)))).filter(
		Boolean
	) as ProviderAvailability[];
	if (rows.length) memo.set(anilistId, { at: Date.now(), value: rows });
	return rows;
}
