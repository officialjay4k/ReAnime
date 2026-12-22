import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { detailFor, withSynopsis } from '$lib/server/anime-detail';
import { resolveAnime } from '$lib/server/anime-resolve';
import { tagsFor } from '$lib/server/tags';
import { canonicalSlug } from '$lib/server/slugs';
import { currentUser, episodesFor } from '$lib/server/store';
import { db, plateClass, plateDelay } from '$lib/server/db';
import { availability } from '$lib/server/availability';
import { requestState } from '$lib/server/requests';
import { avatarOf } from '$lib/avatar';

const sparse = (anime: any): boolean => !anime?.description || !(anime?.relations?.length ?? 0);

/**
 * Threads filed against this title, in the shape the detail page renders: the card
 * shows a vote count, a reply count and who posted it, and the page slices the list
 * and grows it with "Show more".
 */
function discussionsFor(slug: string, viewerId?: string | null) {
	const store = db();
	return store.posts
		.filter((post) => post.anime?.slug === slug)
		.sort((a, b) => b.votes - a.votes || b.comments - a.comments)
		.slice(0, 12)
		.map((post) => {
			const author = store.users.find((u) => u.id === post.user_id);
			return {
				id: post.id,
				slug: post.slug,
				title: post.title,
				likes: post.votes,
				replies: post.comments,
				author: author?.username ?? 'deleted',
				author_display_name: author?.display_name ?? author?.username ?? 'deleted',
				author_avatar: avatarOf(author),
				author_frame: author?.avatarFrame ?? '',
				author_level: author?.level ?? 1,
				author_rn_class: plateClass(author?.nameplate),
				author_rn_color: author?.rn_color ?? '',
				author_rn_delay: plateDelay(author?.username),
				created_at: post.created_at,
				tags: post.category ? [post.category] : [],
				viewer_voted: viewerId
					? (store.votes ?? []).some(
							(v) => v.user_id === viewerId && v.target_type === 'post' && v.target_id === post.id
						)
					: false
			};
		});
}

/**
 * The reference detail page's head, field for field: the title carries the year and
 * the "watch online free" clause, the description names the genres and episode count,
 * and the canonical/og:url pair points at the title's own URL on whichever host serves
 * it. A title without a year drops the parenthetical rather than printing "(0)".
 */
function seoFor(anime: any, slug: string, origin: string) {
	const name = String(anime?.title?.user_preferred ?? anime?.title?.romaji ?? slug);
	const year = Number(anime?.season_year ?? 0);
	const heading = year > 0 ? `${name} (${year})` : name;
	const genres = (Array.isArray(anime?.genres) ? anime.genres : []).slice(0, 4).join(', ');
	const count = Number(anime?.episodes_total ?? 0);
	const description = `Watch ${name} free online on Re:ANIME. Stream ${
		genres ? `${genres} ` : ''
	}anime with ${count} episodes in HD with English subs and dubs on reanime.to.`;
	const image = String(
		anime?.cover_image?.medium ?? anime?.cover_image?.large ?? anime?.cover_image?.extra_large ?? ''
	);
	return {
		title: `${heading} - Watch Online Free | Re:ANIME`,
		description,
		keywords: `${name}, watch ${name} online free, ${genres}, reanime, reanime.to`,
		canonical: `${origin}/anime/${slug}`,
		image,
		robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
	};
}

/**
 * Same data node upstream renders: `{anime, resume, discussions, seo}`.
 *
 * Mirrored payloads are served as captured. A catalogue row the mirror never
 * reached is replaced by its AniList record, which carries the synopsis, cast,
 * relations and recommendation ids the preview page needs.
 */
export const load: PageServerLoad = async ({ params, cookies, url }) => {
	// A slug the mirror never captured is still a real title: the resolver below
	// reaches AniList for it, so an unknown slug is not a 404 by itself.
	const canonical = canonicalSlug(params.id);
	// Legacy mirror ids move to the id the original site serves, keeping the query.
	if (canonical && canonical !== params.id) throw redirect(308, `/anime/${canonical}${url.search}`);

	const mirrored = detailFor(params.id);
	let detail = mirrored ? await withSynopsis(mirrored) : null;

	if (mirrored && sparse(mirrored.anime)) {
		const rich = await resolveAnime(params.id, Number(mirrored.anime.anilist_id) || undefined);
		if (rich) {
			rich.anime_id = mirrored.anime.anime_id;
			rich.subbed = mirrored.anime.subbed;
			rich.dubbed = mirrored.anime.dubbed;
			rich.rating = mirrored.anime.rating ?? rich.rating;
			const flags = availability(rich);
			rich.can_watch = flags.canWatch;
			rich.can_request = flags.canRequest;
			detail = {
				anime: rich,
				resume: null,
				discussions: mirrored.discussions ?? [],
				seo: { title: `${rich.title?.user_preferred ?? params.id} — ReAnime` }
			};
		}
	} else if (!detail) {
		const rich = await resolveAnime(params.id);
		detail = rich
			? {
					anime: rich,
					resume: null,
					discussions: { posts: [], total: 0 },
					seo: { title: `${rich.title?.user_preferred ?? params.id} — ReAnime` }
				}
			: null;
	}

	if (!detail) throw error(404, 'Anime not found');

	// The reference's payload always carries AniList tags; rows described from the
	// catalogue alone do not, so the Tags section is filled from the tag index.
	if (!(detail.anime.tags ?? []).length) detail.anime.tags = tagsFor(detail.anime.anilist_id);

	const session = currentUser(cookies);
	const progress = session
		? db().progress.find(
				(p) => p.user_id === session.user.id && p.anime_id === detail.anime.anime_id
			)
		: null;

	const flags = availability(detail.anime);
	const requests = requestState(detail.anime.anime_id, session?.user.id);

	// A mirrored record for a long-running show carries `episodes_total: 0` and no
	// episode array, so the panel read "Episodes N/A" while the episode snapshot held
	// hundreds of rows. Count from the source the watch page lists from.
	const episodes = episodesFor(detail.anime);
	if (episodes.length > Number(detail.anime.episodes_total ?? 0)) {
		detail.anime.episodes_total = episodes.length;
	}

	const filed = Array.isArray(detail.discussions)
		? detail.discussions
		: (detail.discussions?.posts ?? []);
	const discussions = [...filed, ...discussionsFor(detail.anime.anime_id, session?.user.id)];

	return {
		anime: detail.anime,
		episodes,
		flags,
		requests,
		resume: progress ?? null,
		discussions: { posts: discussions, total: discussions.length },
		seo: seoFor(detail.anime, params.id, url.origin)
	};
};
