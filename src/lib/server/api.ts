/**
 * The `/api/v1` surface, mirrored from the endpoints the site's own client
 * calls. Path shapes are copied; several endpoints answer only for a signed-in
 * user, exactly as upstream does.
 *
 * Route table and evidence for each entry: docs/reanime-notes/ENDPOINTS.md.
 */
import { json, error, type Cookies } from '@sveltejs/kit';
import { pingRedis } from '$lib/server/upstash';
import { query as pgQuery } from '$lib/server/pg';
import { schemaName as sessionSchema } from '$lib/server/pg';
import { storeBackend, storeFailedOver, storePreference } from '$lib/server/doc-store';
import { googleIdentity } from '$lib/server/google-auth';
import { purgeAccount } from '$lib/server/account-purge';
import { noticeForDisplay } from '$lib/notice';
import { isAttributed } from '$lib/server/comment-visibility';
import { activityFeed } from '$lib/server/activity';
import {
	serversFor,
	availabilityFor,
	officialEmbed,
	mediaSources,
	resolvePlayback
} from '$lib/server/streams';
import {
	fetchKey,
	fetchManifest,
	fetchSegment,
	isUp,
	probeProvider,
	probeSegment,
	noteStreamFault,
	PROVIDERS,
	resolverBase,
	linkStreamRow,
	markStreamChecked,
	markStreamDead,
	resolverDiagnostics,
	streamRowChecked,
	streamRowDead,
	toVtt,
	MEDIA_HEADERS
} from '$lib/server/anivexa';
import { b64, signQuery, unb64, verifyQuery } from '$lib/server/stream-token';
import {
	availabilityStats,
	providerAvailability,
	type ProviderAvailability
} from '$lib/server/provider-meta';
import { flattenManifest, upstreamOfRelay } from '$lib/server/flat-manifest';
import { pinKey, readPin, readPinFresh, writePin } from '$lib/server/resolve-cache';
import { resignRow, resignRows } from '$lib/server/relay-sign';
import { dedupeTracks, mergeTracks, playlistKey } from '$lib/provider-list';
import { SLOTS, numberServerRows, sortServerRows } from '$lib/server-menu';
import { clearartFor } from '$lib/hero-art';
import { isThrowawayEmail } from '$lib/server/email-guard';
import { edgeMetrics, getEdgeCache } from '$lib/server/edge-cache';
import {
	checkIdempotency,
	fingerprint,
	pageLimit,
	pageOffset,
	rememberIdempotency
} from '$lib/server/api-limits';
import { leave, touch, watchingEpisode, watchingTitle, isViewerId } from '$lib/server/presence';
import {
	storeReady,
	storeMetrics,
	db,
	save,
	flush,
	syncIfMoved,
	syncChat,
	readCommittedNow,
	mutateCommitted,
	writeMark,
	uid,
	publicUser,
	plateClass,
	plateDelay,
	selfUser,
	timeAgo,
	timeAgoLong,
	verifyPassword,
	hashPassword,
	isLegacyPasswordHash,
	levelFromXp,
	xpForLevel,
	tierFor,
	MAX_LEVEL,
	defaultSettings,
	projectSettings,
	mergeSettings,
	COLLECTIONS,
	revokeSession,
	type User,
	type Role,
	type WatchlistEntry,
	type MediaRow,
	type Progress,
	type Comment as CommentRow,
	type Room,
	type RoomPlayback,
	type RoomChat,
	ownsCosmetic,
	initStore,
} from '$lib/server/db';
import { radio } from '$lib/server/radio';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { avatarOf, DEFAULT_AVATAR } from '$lib/avatar';
import { askKind, canAccept, pairOf } from '$lib/server/friends';
import { nextLikeCount, resolveVote, type Vote } from '$lib/server/comment-votes';
import { xpPage } from '$lib/server/xp';
import scheduleData from '../../../data/schedule.json';
import {
	byId,
	resolveAnime,
	bucket,
	catalog,
	ranked,
	search,
	episodesFor,
	nextAiring,
	currentUser,
	sessionSource,
	authSource,
	createSession,
	createSessionDurable,
	SessionWriteError,
	destroySession,
	destroySessionDurable,
	grantXp,
	applyAward,
	awardLedger,
	applyAura,
	auraLedger,
	rankFor,
	titleFor,
	type Anime
} from '$lib/server/store';
import { resolveStaffCredits } from '$lib/server/credits';
import {
	latestAiredItem,
	homeLatestAired,
	homeNewOnSite,
	homeUpcoming,
	baseItem,
	newOnSitePayload,
	upcomingPayload
} from '$lib/server/home';
import { topAnimeLive } from '$lib/server/top-live';
import { bumpViews, feedArticle, feedArticles, flushViews } from '$lib/server/news-feed';
import {
	addRequest,
	myRequests,
	pool,
	poolTotals,
	requestState,
	settleRequests,
	type RequestSort
} from '$lib/server/requests';
import { availability } from '$lib/server/availability';
import { searchCatalog } from '$lib/server/search-catalog';
import { filterVocabulary, facetCounts, facetValues } from '$lib/server/filters';
import { animeFor, charactersFor, relatedFor } from '$lib/server/anime-detail';
import { tagsFor } from '$lib/server/tags';
import {
	remoteCast,
	remoteRelated,
	resolveAnime as resolveRemoteAnime,
	trailerFor
} from '$lib/server/anime-resolve';
import { QUESTS, claimDaily, dailyState } from '$lib/server/economy';
import { bucket as partyBucket, roomCards } from '$lib/server/w2g';
import type { RoomQueueItem, RoomReaction } from '$lib/server/db';
import { commentTargetId, animeOfTarget, resolveKey } from '$lib/server/comment-key';
import { onlineMembers, onlineUserIds } from '$lib/server/session-store';
import { shopPayload, shopItems, SLOT_OF, findItem, findAnyItem, labelFromId } from '$lib/server/shop';
import { chat } from '$lib/server/chat';
import { sendMail, verificationEmail, resetEmail, mailEnabled } from '$lib/server/mail';
import {
	addressOf,
	clientKey,
	countHits,
	forgive,
	policyFor,
	rateLimit,
	recordHit,
	take
} from '$lib/server/ratelimit';
import { pruneAndFlush } from '$lib/server/maintenance';
import { turnstileGate } from '$lib/server/turnstile';
import { challenge, solutionValid, issueToken, tokenValid } from '$lib/server/human';
import { completionAward, episodeAward, socialAward, streakAward } from '$lib/server/xp-award';
import {
	WATCH_RULES,
	concurrentSession,
	creditBeat,
	freeze,
	frozen,
	issueLease,
	leaseKey,
	newSession,
	payoutReady,
	strike,
	trackCredit,
	verifyLease
} from '$lib/server/watch-guard';
import { discordAlert } from '$lib/server/alerts';
import { auraComment, auraLike, auraPost, auraRating, auraWatchlist } from '$lib/server/aura';
import { registrationGate } from '$lib/server/registration';
import { notify } from '$lib/server/notify';
import {
	hallPayload,
	openTable,
	closeTable,
	joinTable,
	gameView,
	playMove,
	resign,
	offerDraw,
	myTable
} from '$lib/server/chess';

type Ctx = { cookies: Cookies; url: URL; request: Request; params: Record<string, string> };
type Handler = (ctx: Ctx) => Response | Promise<Response>;

const ok = (data: unknown, status = 200, headers?: Record<string, string>) =>
	json(data as object, { status, ...(headers ? { headers } : {}) });
const authed = (ctx: Ctx): User => {
	const session = currentUser(ctx.cookies);
	if (!session) throw error(401, 'Not signed in');
	return session.user;
};

/** The signed-in viewer, or null. Reads are public, so most handlers want this
 *  rather than authed(). */
const viewerId = (ctx: Ctx): string | null => currentUser(ctx.cookies)?.user.id ?? null;

const voteOf = (
	targetType: 'post' | 'comment',
	targetId: string,
	userId: string | null
): number => {
	if (!userId) return 0;
	const store = db();
	// Stores written before votes existed have no array; backfill on first touch.
	if (!store.votes) store.votes = [];
	const row = store.votes.find(
		(v) => v.user_id === userId && v.target_type === targetType && v.target_id === targetId
	);
	return row?.direction ?? 0;
};

/** Applies one vote and reports the new state plus how far the counter moves.
 *  Voting the way you already voted clears it; voting the other way flips it. */
const applyVote = (
	targetType: 'post' | 'comment',
	targetId: string,
	userId: string,
	want: 1 | -1 | 0
): { state: number; delta: number } => {
	const store = db();
	if (!store.votes) store.votes = [];
	const idx = store.votes.findIndex(
		(v) => v.user_id === userId && v.target_type === targetType && v.target_id === targetId
	);
	const prev = idx >= 0 ? store.votes[idx].direction : 0;
	const next = resolveVote(prev as Vote, want);
	if (next === 0) {
		if (idx >= 0) store.votes.splice(idx, 1);
	} else if (idx >= 0) {
		store.votes[idx].direction = next as 1 | -1;
		store.votes[idx].at = new Date().toISOString();
	} else {
		store.votes.push({
			user_id: userId,
			target_type: targetType,
			target_id: targetId,
			direction: next as 1 | -1,
			at: new Date().toISOString()
		});
	}
	return { state: next, delta: next - prev };
};

/* ---------------------------------------------------------------- catalog -- */

export const cardShape = (a: Anime) => ({
	anime_id: a.anime_id,
	title: a.title,
	cover_image: a.cover_image,
	banner_image: a.banner_image?.replace('/t/p/original/', '/t/p/w1280/') ?? null,
	clearart:
		a.clearart || clearartFor([a.title?.english, a.title?.romaji, a.title?.user_preferred]) || '',
	description: a.description,
	format: a.format,
	status: a.status,
	genres: a.genres,
	season: a.season,
	season_year: a.season_year,
	episodes: a.episodes,
	duration: a.duration,
	// Counters are the captured availability of the title, not a guess.
	subbed: a.subbed || a.episodes || 0,
	dubbed: a.dubbed || 0,
	average_score: a.average_score,
	trailer: a.trailer ?? null,
	mal_score: a.mal_score,
	popularity: a.popularity,
	rating: a.rating,
	can_watch: a.can_watch,
	can_request: a.can_request
});

/** The fields a watchlist card paints, without the long description/clearart
 *  that made a 253-row profile payload ~1.9 MB. */
const slimCard = (a: Anime) => ({
	anime_id: a.anime_id,
	clearart:
		a.clearart || clearartFor([a.title?.english, a.title?.romaji, a.title?.user_preferred]) || '',
	title: a.title,
	cover_image: {
		color: a.cover_image?.color,
		large: a.cover_image?.large,
		medium: a.cover_image?.medium
	},
	format: a.format,
	status: a.status,
	episodes: a.episodes,
	average_score: a.average_score,
	rating: a.rating,
	subbed: a.subbed || a.episodes || 0,
	dubbed: a.dubbed || 0,
	can_watch: a.can_watch
});

const homeLatest: Handler = (ctx) => {
	const limit = pageLimit(ctx.url.searchParams.get('limit'), 12);
	const lang = ctx.url.searchParams.get('lang') ?? 'all';
	const cursor = ctx.url.searchParams.get('cursor');
	const page = homeLatestAired(limit, lang, cursor);
	return ok({
		data: page.data.map((a) => {
			const { anime, episode } = latestAiredItem(a);
			return { ...baseItem(anime), episode };
		}),
		has_more: page.has_more,
		next_cursor: page.next_cursor
	});
};

const homeNew: Handler = (ctx) => {
	const limit = pageLimit(ctx.url.searchParams.get('limit'), 12);
	const cursor = ctx.url.searchParams.get('cursor');
	const page = homeNewOnSite(limit, cursor);
	return ok({
		data: page.data.map(newOnSitePayload),
		has_more: page.has_more,
		next_cursor: page.next_cursor
	});
};

const homeUpcomingRows: Handler = (ctx) => {
	const limit = pageLimit(ctx.url.searchParams.get('limit'), 12);
	const cursor = ctx.url.searchParams.get('cursor');
	const page = homeUpcoming(limit, cursor);
	return ok({
		data: page.data.map(upcomingPayload),
		has_more: page.has_more,
		next_cursor: page.next_cursor
	});
};

/**
 * Everything the front page draws, in one call.
 *
 * The page used to ask for eight endpoints. Each one re-parsed the cookies,
 * resolved the viewer and opened its own write mark, and a stalled store turned
 * that fan-out into eight separate chances to wait. This handler runs the same
 * eight in process and answers once, so the page load is one call and one place
 * to bound. The individual endpoints stay for rails that paginate on their own.
 */
const homeBundle: Handler = async (ctx) => {
	const viewer = currentUser(ctx.cookies)?.user ?? null;
	const sub = async (path: string, handler: Handler): Promise<any> => {
		try {
			const res = await handler({ ...ctx, url: new URL(path, ctx.url) });
			return res.ok ? await res.json() : null;
		} catch {
			return null;
		}
	};
	const [latest, fresh, upcoming, trending, posts, schedule, watching, site] = await Promise.all([
		sub('/home/latest-aired?limit=20', homeLatest),
		sub('/home/new-on-site?limit=20', homeNew),
		sub('/home/upcoming?limit=20', homeUpcomingRows),
		sub('/top/anime?period=today&limit=10', topAnime),
		sub('/community/top-posts?limit=5', topPosts),
		sub('/schedule?week=0&slim=1&lean=1', scheduleHandler),
		viewer ? sub('/watch/continue?limit=10', continueWatching) : null,
		sub('/site', siteNotice)
	]);

	// One front page, one payload: the rails repeat four title strings per row and the
	// hero carries full descriptions it clamps to three lines, so the bundle sends the
	// shape the page draws. The per-rail endpoints keep the complete rows.
	const released = (rows: any[] | undefined) =>
		(rows ?? []).filter((row) => !/not[_ ]yet|upcoming|unreleased/i.test(String(row.status ?? '')));
	const rail = (rows: any[] | undefined) =>
		released(rows).map((row) => ({ ...row, title: compactTitle(row.title) }));

	return ok({
		latest_aired: rail(latest?.data),
		latest_aired_cursor: latest?.next_cursor ?? null,
		new_on_site: rail(fresh?.data),
		new_on_site_cursor: fresh?.next_cursor ?? null,
		// Not rail(): that filter drops exactly the statuses an upcoming rail is made of,
		// so the front page's Upcoming row was always empty.
		upcoming: (upcoming?.data ?? []).map((row: any) => ({
			...row,
			title: compactTitle(row.title)
		})),
		upcoming_cursor: upcoming?.next_cursor ?? null,
		trending: rail(trending?.data).map((row: any) => ({
			...row,
			description: clampText(row.description, 320)
		})),
		posts: posts?.posts ?? [],
		schedule: schedule?.schedule ?? [],
		watching: watching?.data ?? [],
		notice: site?.notice ?? null
	});
};

const periodBucket = (period: string) =>
	period === 'week' ? 'popular' : period === 'month' ? 'top_rated' : 'trending';

/* ------------------------------------------------------------------- auth -- */

const setSessionCookie = (ctx: Ctx, token: string) =>
	ctx.cookies.set('project_r_token', token, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		// Local dev and test hosts are plain http; anything public is https only.
		secure: ctx.url.protocol === 'https:',
		maxAge: 60 * 60 * 24 * 400
	});

const googleLogin: Handler = async (ctx) => {
	const body = await ctx.request.json().catch(() => ({}));
	const identity = await googleIdentity(String(body.access_token ?? ''));
	if (!identity)
		return json(
			{ success: false, message: 'Google sign-in could not be verified.' },
			{ status: 401 }
		);
	const user = db().users.find((u) => u.email.toLowerCase() === identity.email);
	if (!user)
		return json(
			{ success: false, message: 'That Google account is not a CloudHub member yet.' },
			{ status: 403 }
		);
	if (user.banned)
		return json({ success: false, message: 'This account is banned.' }, { status: 403 });
	const token = await createSessionDurable(user.id);
	setSessionCookie(ctx, token);
	return ok({ success: true, token, user_id: user.id });
};

const login: Handler = async (ctx) => {
	const body = await ctx.request.json().catch(() => ({}));
	const identifier = String(body.identifier ?? '')
		.trim()
		.toLowerCase();
	const password = String(body.password ?? '');
	// Only guesses count against the window. A correct password proves the caller is
	// not guessing, so it clears the window instead of spending it — otherwise
	// everyone behind one address shares ten sign-ins a quarter hour, and a member
	// with two tabs locks out their own household.
	const loginKey = clientKey(ctx.request, 'login');
	const loginWindowMs = 15 * 60 * 1000;
	if (countHits(loginKey, loginWindowMs) >= 10) {
		return json(
			{ message: 'Too many attempts, try again in a few minutes', success: false },
			{ status: 429 }
		);
	}
	const user = db().users.find(
		(u) => u.email.toLowerCase() === identifier || u.username.toLowerCase() === identifier
	);
	if (!user || !verifyPassword(password, user.password)) {
		recordHit(loginKey, loginWindowMs);
		return json({ message: 'Invalid email or password', success: false }, { status: 401 });
	}
	forgive(loginKey);
	// ReAnime v1 bcrypt hashes are accepted once and upgraded to the local format.
	if (isLegacyPasswordHash(user.password)) {
		user.password = hashPassword(password);
		save();
	}
	// A banned account cannot come back in; the ban is only lifted by an admin.
	if (user.banned) {
		const until = user.ban_until ? Date.parse(user.ban_until) : 0;
		if (!until || until > Date.now()) {
			return json(
				{
					message: user.ban_reason
						? `This account is banned: ${user.ban_reason}`
						: 'This account is banned',
					success: false
				},
				{ status: 403 }
			);
		}
		user.banned = false;
		user.ban_reason = '';
		user.ban_until = null;
	}
	if (user.email_verified === false) {
		return json(
			{
				message: 'Confirm your email address to sign in',
				success: false,
				verification_required: true
			},
			{ status: 403 }
		);
	}
	let token: string;
	try {
		token = await createSessionDurable(user.id);
	} catch (err) {
		if (err instanceof SessionWriteError)
			return json(
				{
					message: 'The session could not be saved, so nothing was signed in. Try again.',
					success: false
				},
				{ status: 503 }
			);
		throw err;
	}
	setSessionCookie(ctx, token);
	return ok({
		success: true,
		message: 'Logged in successfully',
		token,
		user_id: user.id,
		role: user.role,
		session_id: uid(10),
		private_key: uid(32)
	});
};

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/**
 * One rule for the handle, applied at signup and on every later edit. Signup
 * used to accept anything three characters or longer while the profile form
 * demanded three to ten letters or digits, so a member who signed up as
 * `perf-probe` could never save their profile again.
 */
const USERNAME_RE = /^[A-Za-z0-9_.-]{3,20}$/;

const humanChallenge: Handler = () => ok({ success: true, ...challenge() });

const humanVerify: Handler = async (ctx) => {
	const body = await ctx.request.json().catch(() => ({}));
	const chal = String(body.challenge ?? '');
	if (!solutionValid(chal, String(body.nonce ?? ''))) {
		return json({ success: false, message: 'Human check failed' }, { status: 400 });
	}
	return ok({ success: true, token: issueToken(chal), challenge: chal });
};

const chessHall: Handler = () => ok(hallPayload());

const chessOpen: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = (await ctx.request.json().catch(() => ({}))) as Record<string, unknown>;
	const result = openTable(user, body);
	if (result.error) return json({ message: result.error, success: false }, { status: 400 });
	return ok({ success: true, ...result });
};

const chessClose: Handler = (ctx) => {
	const user = authed(ctx);
	return ok({ ...closeTable(user, ctx.params.slug ?? ctx.params.id ?? ''), success: true });
};

const chessJoin: Handler = (ctx) => {
	const user = authed(ctx);
	const result = joinTable(user, ctx.params.slug ?? ctx.params.id ?? '');
	if (result.error) return json({ message: result.error, success: false }, { status: 400 });
	return ok({ success: true, ...result });
};

const chessGame: Handler = (ctx) => {
	const viewer = currentUser(ctx.cookies)?.user ?? null;
	const game = gameView(ctx.params.slug ?? ctx.params.id ?? '', viewer);
	if (!game) throw error(404, 'No such game');
	return ok(game);
};

const chessMove: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = (await ctx.request.json().catch(() => ({}))) as Record<string, unknown>;
	const result = playMove(user, ctx.params.slug ?? ctx.params.id ?? '', body);
	if (result.error) return json({ message: result.error, success: false }, { status: 400 });
	return ok({ success: true, ...result });
};

const chessResign: Handler = (ctx) => {
	const user = authed(ctx);
	const result = resign(user, ctx.params.slug ?? ctx.params.id ?? '');
	if (result.error) return json({ message: result.error, success: false }, { status: 400 });
	return ok({ success: true, ...result });
};

const chessDraw: Handler = (ctx) => {
	const user = authed(ctx);
	const result = offerDraw(user, ctx.params.slug ?? ctx.params.id ?? '');
	if (result.error) return json({ message: result.error, success: false }, { status: 400 });
	return ok({ success: true, ...result });
};

const chessMine: Handler = (ctx) => ok(myTable(authed(ctx)));

const registrationInfo: Handler = () => {
	const gate = registrationGate(db().site?.registration);
	return ok({ success: true, mode: gate.mode, requires_code: gate.mode === 'invite' });
};

const signup: Handler = async (ctx) => {
	const body = await ctx.request.json().catch(() => ({}));
	const email = String(body.email ?? '')
		.trim()
		.toLowerCase();
	const username = String(body.username ?? '').trim();
	const password = String(body.password ?? '');
	const code = String(body.code ?? body.invite ?? '').trim();
	const turnstile = await turnstileGate(
		body,
		process.env.TURNSTILE_SECRET ?? '',
		addressOf(ctx.request)
	);
	if (turnstile.required && !turnstile.ok) {
		return json(
			{
				message: 'Complete the Turnstile check and try again',
				success: false,
				reason: turnstile.reason
			},
			{ status: 400 }
		);
	}

	if (!rateLimit(clientKey(ctx.request, 'signup'), 5, HOUR)) {
		return json({ message: 'Too many signups, try again later', success: false }, { status: 429 });
	}
	if (process.env.HUMAN_CHECK !== 'off') {
		const human = body.human ?? {};
		if (!tokenValid(String(human.challenge ?? ''), String(human.token ?? ''))) {
			return json(
				{ message: 'Complete the human check and try again', success: false },
				{ status: 400 }
			);
		}
	}
	const gate = registrationGate(db().site?.registration);
	if (gate.mode === 'invite' && code !== gate.code) {
		return json({ message: 'That invite code is not valid', success: false }, { status: 403 });
	}
	if (!email.includes('@') || username.length < 3 || password.length < 6) {
		return json({ message: 'Check the form and try again', success: false }, { status: 400 });
	}
	if (isThrowawayEmail(email)) {
		return json(
			{
				message: 'Use an address that can receive mail',
				success: false,
				reason: 'throwaway-email'
			},
			{ status: 400 }
		);
	}
	if (!USERNAME_RE.test(username)) {
		return json(
			{
				message: 'Usernames are 3-20 letters, numbers, dots, dashes or underscores',
				success: false
			},
			{ status: 400 }
		);
	}
	if (db().users.some((u) => u.email.toLowerCase() === email)) {
		return json({ message: 'That email is already registered', success: false }, { status: 409 });
	}
	if (db().users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
		return json({ message: 'That username is taken', success: false }, { status: 409 });
	}

	const verifyToken = uid(24);
	const user: User = {
		id: uid(10),
		username,
		email,
		password: hashPassword(password),
		// The first account to register runs the site.
		role: db().users.length === 0 ? 'Admin' : 'User',
		created_at: new Date().toISOString(),
		xp: 0,
		level: 1,
		// Selenite is earned, never granted: the reference wallet is `aura - spent`
		// and a new account has no earnings yet.
		selenite: 0,
		pfp: '',
		banner: '',
		bio: '',
		avatarFrame: '',
		nameplate: '',
		profileEffect: '',
		title: '',
		isPrivate: false,
		showOnlineStatus: false,
		settings: defaultSettings(),
		badges: [],
		streak: 0,
		last_claim: null,
		claimed_quests: [],
		email_verified: false,
		verify_token: verifyToken,
		verify_expires: new Date(Date.now() + DAY).toISOString()
	};
	db().users.push(user);

	const mail = verificationEmail(username, verifyToken);
	// Without a mailer there is no link to click, so verification is skipped
	// rather than locking every new account out.
	const noMailer = process.env.MAIL_DISABLED === '1' || !process.env.RESEND_API_KEY;
	const sent = noMailer ? false : await sendMail(email, mail.subject, mail.html, mail.text);
	const devFallback = noMailer;
	if (!sent && !devFallback) {
		// A mail outage must not take signup down with it. The account is
		// confirmed here instead; signup is already gated by the human check
		// and the invite code.
		console.warn('[auth] confirmation mail failed; confirming', email, 'inline');
	}
	if (!sent) {
		user.email_verified = true;
		user.verify_token = null;
		user.verify_expires = null;
		console.info(
			'[auth] verification link for',
			email,
			'->',
			`${process.env.PUBLIC_SITE_URL ?? ''}/verify?token=${verifyToken}`
		);
	}
	save();

	if (!sent) {
		let token: string;
		try {
			token = await createSessionDurable(user.id);
		} catch (err) {
			if (err instanceof SessionWriteError)
				return json(
					{
						message:
							'The account was created, but the session could not be saved. Sign in to continue.',
						success: false
					},
					{ status: 503 }
				);
			throw err;
		}
		setSessionCookie(ctx, token);
		return ok({
			message: 'Account created',
			token,
			user_id: user.id,
			role: user.role,
			success: true
		});
	}
	return ok({
		message: 'Check your email to confirm your account',
		success: true,
		verification_required: true,
		user_id: user.id
	});
};

const verifyEmail: Handler = async (ctx) => {
	const body = await ctx.request.json().catch(() => ({}));
	const token = String(body.token ?? ctx.url.searchParams.get('token') ?? '').trim();
	if (!token) return json({ message: 'Missing token', success: false }, { status: 400 });
	const user = db().users.find((u) => u.verify_token === token);
	if (!user)
		return json(
			{ message: 'That confirmation link is not valid', success: false },
			{ status: 400 }
		);
	if (user.verify_expires && Date.parse(user.verify_expires) < Date.now()) {
		return json(
			{ message: 'That link has expired, request a new one', success: false },
			{ status: 410 }
		);
	}
	user.email_verified = true;
	user.verify_token = null;
	user.verify_expires = null;
	save();
	let session: string;
	try {
		session = await createSessionDurable(user.id);
	} catch (err) {
		if (err instanceof SessionWriteError)
			return json(
				{
					message:
						'The email was confirmed, but the session could not be saved. Sign in to continue.',
					success: false
				},
				{ status: 503 }
			);
		throw err;
	}
	setSessionCookie(ctx, session);
	return ok({
		message: 'Email confirmed',
		success: true,
		token: session,
		user_id: user.id,
		role: user.role
	});
};

const resendVerification: Handler = async (ctx) => {
	const body = await ctx.request.json().catch(() => ({}));
	const email = String(body.email ?? '')
		.trim()
		.toLowerCase();
	if (!rateLimit(clientKey(ctx.request, 'resend'), 3, HOUR)) {
		return json({ message: 'Too many requests, try again later', success: false }, { status: 429 });
	}
	const user = db().users.find((u) => u.email.toLowerCase() === email);
	if (user && user.email_verified === false) {
		user.verify_token = uid(24);
		user.verify_expires = new Date(Date.now() + DAY).toISOString();
		save();
		const mail = verificationEmail(user.username, user.verify_token);
		const sent = await sendMail(user.email, mail.subject, mail.html, mail.text);
		if (!sent) console.info('[auth] verification link ->', user.verify_token);
	}
	return ok({ message: 'If that address needs confirming, an email is on its way', success: true });
};

const forgotPassword: Handler = async (ctx) => {
	const body = await ctx.request.json().catch(() => ({}));
	const email = String(body.email ?? '')
		.trim()
		.toLowerCase();
	if (!rateLimit(clientKey(ctx.request, 'forgot'), 5, HOUR)) {
		return json({ message: 'Too many requests, try again later', success: false }, { status: 429 });
	}
	const user = db().users.find((u) => u.email.toLowerCase() === email);
	if (user) {
		user.reset_token = uid(24);
		user.reset_expires = new Date(Date.now() + HOUR).toISOString();
		save();
		const mail = resetEmail(user.username, user.reset_token);
		const sent = await sendMail(user.email, mail.subject, mail.html, mail.text);
		if (!sent) {
			// No mailer configured: admins are the delivery channel, so the link goes
			// where somebody will actually see it.
			console.info('[auth] reset link ->', user.reset_token);
			for (const admin of db().users.filter((u) => u.role === 'Admin'))
				notify(
					admin.id,
					'system',
					'Password reset requested',
					`${user.username} asked for a reset link (${user.email}). Send them /reset?token=${user.reset_token} within the hour.`,
					'/admin'
				);
		}
	}
	return ok({
		message: 'If that address has an account, a reset link is on its way',
		success: true
	});
};

const resetPassword: Handler = async (ctx) => {
	const body = await ctx.request.json().catch(() => ({}));
	const token = String(body.token ?? '').trim();
	const password = String(body.password ?? '');
	if (password.length < 6) {
		return json({ message: 'Use at least 6 characters', success: false }, { status: 400 });
	}
	const user = db().users.find((u) => u.reset_token === token);
	if (!user)
		return json({ message: 'That reset link is not valid', success: false }, { status: 400 });
	if (user.reset_expires && Date.parse(user.reset_expires) < Date.now()) {
		return json(
			{ message: 'That link has expired, request a new one', success: false },
			{ status: 410 }
		);
	}
	user.password = hashPassword(password);
	user.reset_token = null;
	user.reset_expires = null;
	user.email_verified = true;
	db().sessions = db().sessions.filter((s) => s.user_id !== user.id);
	save();
	return ok({ message: 'Password updated, you can sign in', success: true });
};

/** Per-anime notification preference: off | new | all. */
const getAnimeNotify: Handler = (ctx) => {
	const user = authed(ctx);
	const id = new URL(ctx.request.url).searchParams.get('anime_id') ?? '';
	const prefs = (user.notifyPrefs ?? {}) as Record<string, string>;
	return ok({ success: true, anime_id: id, mode: prefs[id] ?? 'off', prefs });
};

const setAnimeNotify: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	const id = String(body.anime_id ?? '');
	const mode = String(body.mode ?? 'off');
	if (!id) return json({ success: false, message: 'anime_id is required' }, { status: 400 });
	if (!['off', 'new', 'all'].includes(mode))
		return json({ success: false, message: 'mode must be off, new or all' }, { status: 400 });
	user.notifyPrefs = { ...(user.notifyPrefs ?? {}), [id]: mode };
	save();
	return ok({ success: true, anime_id: id, mode });
};

/** Health lives on its own route (`src/routes/api/v1/health/+server.ts`) so a
 *  cold isolate answers a 40-byte probe without the whole feature graph. */

/**
 * The cron target. Cloudflare's scheduled trigger cannot import this module, so
 * `workers/entry.js` calls this endpoint with a bearer token. A token that is not
 * configured means the endpoint is closed, not open: an unauthenticated prune
 * would be a way to empty the session table.
 */
const maintenance: Handler = async (ctx) => {
	const secret = process.env.MAINTENANCE_TOKEN ?? '';
	if (!secret)
		return json({ success: false, message: 'Maintenance is not configured' }, { status: 503 });
	const given = ctx.request.headers.get('authorization') ?? '';
	const expected = `Bearer ${secret}`;
	// Constant-time comparison so the token cannot be guessed a byte at a time.
	const same =
		given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
	if (!same) return json({ success: false, message: 'Forbidden' }, { status: 403 });
	const report = await pruneAndFlush();
	return ok({ success: true, ...report });
};

const logout: Handler = async (ctx) => {
	const session = currentUser(ctx.cookies);
	// Both stores: the local row stops this isolate, the Redis key stops the others.
	// The row is deleted before the cookie is cleared, so a stale isolate holding the
	// document copy cannot sign this cookie back in.
	if (session) await destroySessionDurable(session.token);
	ctx.cookies.delete('project_r_token', { path: '/' });
	return ok({ message: 'Logged out', success: true });
};

/**
 * Credits the calling account's Selenite in the throwaway test store only.
 * Production answers 404. The shop/economy flows need two affordable purchases
 * from a freshly signed-up member, who starts with no Selenite.
 */
const testGrantSelenite: Handler = async (ctx) => {
	if (process.env.REANIME_TEST_STORE !== '1')
		return json({ success: false, message: 'Not found' }, { status: 404 });
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	const amount = Math.max(0, Math.min(100_000, Math.round(Number(body.selenite ?? 0))));
	user.selenite += amount;
	user.seleniteEarned = (user.seleniteEarned ?? 0) + amount;
	save();
	return ok({ success: true, selenite: user.selenite });
};

/**
 * Deletes the calling account and every row it owns.
 *
 * Only reachable when `REANIME_TEST_STORE=1`, which the Playwright server sets for
 * its throwaway store and production never does — a browser test that signs up has
 * to be able to take its account back out again, and no other caller may delete
 * members this way.
 */
const testAccountDelete: Handler = (ctx) => {
	if (process.env.REANIME_TEST_STORE !== '1')
		return json({ success: false, message: 'Not found' }, { status: 404 });
	const user = authed(ctx);
	const store = db();
	const id = user.id;
	const owned = <T extends { user_id?: string; from_id?: string; to_id?: string }>(
		rows: T[]
	): T[] => rows.filter((row) => row.user_id !== id && row.from_id !== id && row.to_id !== id);
	store.users = store.users.filter((u) => u.id !== id);
	store.sessions = store.sessions.filter((s) => s.user_id !== id);
	store.progress = owned(store.progress);
	store.watchlist = owned(store.watchlist);
	store.watch_sessions = owned(store.watch_sessions ?? []);
	store.comments = owned(store.comments);
	store.posts = owned(store.posts);
	store.notifications = owned(store.notifications ?? []);
	store.friendships = owned(store.friendships ?? []);
	store.messages = store.messages.filter((m) => m.from_id !== id && m.to_id !== id);
	store.lists = owned(store.lists ?? []);
	store.votes = owned(store.votes ?? []);
	store.xp_awards = owned(store.xp_awards ?? []);
	store.aura_awards = owned(store.aura_awards ?? []);
	store.level_events = owned(store.level_events ?? []);
	store.shop_claims = owned(store.shop_claims ?? []);
	save();
	return ok({ success: true, deleted: id });
};

/* ------------------------------------------------------------------- user -- */

const getUser: Handler = async (ctx) => {
	const session = currentUser(ctx.cookies);
	if (!session) return json({ success: false, user: null }, { status: 401 });
	const body: Record<string, unknown> = {
		success: true,
		session: { sessionId: uid(10), userId: session.user.id },
		user: selfUser(session.user)
	};
	// ?debug=1 says where the cookie resolved, which is how a session that outlives
	// its row becomes visible instead of looking like a working sign-in.
	if (ctx.url.searchParams.get('debug') === '1')
		body.session_source = await sessionSource(ctx.cookies);
	const res = ok(body);
	res.headers.set('x-auth-source', authSource(ctx.cookies));
	return res;
};

const getSettings: Handler = (ctx) => {
	const user = authed(ctx);
	// Mirrors the upstream response: the whole settings object, never a partial one.
	return ok(projectSettings(user.settings));
};

const patchSettings: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	user.settings = mergeSettings(user.settings, body);
	// Upstream keeps two booleans as mirrors of the visibility pickers so
	// older readers (and the player's local cache) still see a flag.
	if (typeof body.watchlistVisibility === 'string')
		user.settings.publicWatchlist = body.watchlistVisibility === 'public';
	if (typeof body.watchingVisibility === 'string')
		user.settings.hideWatching = body.watchingVisibility === 'private';
	save();
	return ok({ success: true, settings: projectSettings(user.settings) });
};

const updateProfile: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	if (typeof body.username === 'string' && body.username.trim()) {
		const name = body.username.trim();
		if (!USERNAME_RE.test(name))
			return ok(
				{
					success: false,
					message: 'Usernames are 3-20 letters, numbers, dots, dashes or underscores'
				},
				400
			);
		if (db().users.some((u) => u.id !== user.id && u.username.toLowerCase() === name.toLowerCase()))
			return ok({ success: false, message: 'That username is taken' }, 409);
		user.username = name;
	}
	if (typeof body.display_name === 'string') user.display_name = body.display_name.slice(0, 32);
	if (typeof body.bio === 'string') user.bio = body.bio.slice(0, 500);
	if (typeof body.website === 'string') user.website = body.website;
	// Cosmetics are worn by id, and only if the account owns them. Without the
	// ownership check a crafted PATCH wears anything in the shop for free.
	for (const field of ['avatarFrame', 'nameplate', 'profileEffect'] as const) {
		const value = body[field];
		if (typeof value !== 'string') continue;
		if (value && !db().shop_claims.some((c) => c.user_id === user.id && c.item_id === value))
			return ok({ success: false, message: 'You do not own that item' }, 403);
		user[field] = value.slice(0, 64);
	}
	save();
	return ok({ success: true, user: selfUser(user) });
};

const updatePassword: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	if (!verifyPassword(body.current ?? '', user.password))
		return ok({ success: false, message: 'Current password is wrong' }, 400);
	if (typeof body.next !== 'string' || body.next.length < 8)
		return ok({ success: false, message: 'Password must be at least 8 characters' }, 400);
	user.password = hashPassword(body.next);
	save();
	return ok({ success: true });
};

const syncState = (user: User) => {
	const settings = projectSettings(user.settings);
	const sync = user.sync ?? {};
	return {
		success: true,
		anilist: Boolean(sync.anilist),
		mal: Boolean(sync.mal),
		service: sync.service === 'mal' ? 'mal' : 'anilist',
		interval: 30,
		percentage: settings.syncPercentage
	};
};

const getSync: Handler = (ctx) => ok(syncState(authed(ctx)));

const postSync: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = (await ctx.request.json().catch(() => ({}))) as Record<string, unknown>;
	const service = body.service === 'mal' ? 'mal' : 'anilist';
	const connected = body.connected === undefined ? true : Boolean(body.connected);
	user.sync = {
		...(user.sync ?? {}),
		service,
		...(service === 'mal' ? { mal: connected } : { anilist: connected })
	};
	save();
	return ok(syncState(user));
};

/* ------------------------------------------------------- account settings -- */

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Change the address on the account. The password is required so a borrowed
 *  session cannot quietly move the account somewhere else. */
const changeEmail: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = (await ctx.request.json().catch(() => ({}))) as Record<string, unknown>;
	const email = String(body.email ?? '')
		.trim()
		.toLowerCase();
	const password = String(body.password ?? '');
	if (!EMAIL_RE.test(email)) {
		return json(
			{ success: false, message: 'That does not look like an email address' },
			{ status: 400 }
		);
	}
	if (email === user.email.toLowerCase()) {
		return json({ success: false, message: 'That is already your address' }, { status: 400 });
	}
	if (!verifyPassword(password, user.password)) {
		return json({ success: false, message: 'Password is wrong' }, { status: 400 });
	}
	if (db().users.some((entry) => entry.id !== user.id && entry.email.toLowerCase() === email)) {
		return json({ success: false, message: 'That email is already registered' }, { status: 409 });
	}
	user.email = email;
	user.email_verified = false;
	user.verify_token = null;
	user.verify_expires = null;
	save();
	return ok({ success: true, email: user.email, verified: false });
};

/**
 * Serves a stored avatar as its own cacheable response.
 *
 * A member's face is kept as a data URL, and inlining it into every list row made
 * the leaderboard rail the heaviest thing on the page. One request per face, with
 * an ETag, keeps the document small and lets the browser cache the picture.
 */
const avatarImage: Handler = async (ctx) => {
	// The route's capture is unnamed, so the dispatcher files it under `p0`.
	const id = ctx.params.slug ?? ctx.params.id;
	const user = db().users.find((u) => u.id === id);
	const pfp = user?.pfp?.trim() ?? '';
	if (!pfp) return new Response(null, { status: 404 });
	if (/^https?:\/\//i.test(pfp))
		return new Response(null, { status: 302, headers: { location: pfp } });
	const match = /^data:(image\/(?:png|jpe?g|gif|webp));base64,([A-Za-z0-9+/=_-]+)$/.exec(pfp);
	if (!match) return new Response(null, { status: 404 });
	const binary = atob(match[2]);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
	const etag = `"${createHash('sha1').update(match[2]).digest('hex').slice(0, 20)}"`;
	if (ctx.request.headers.get('if-none-match') === etag)
		return new Response(null, { status: 304, headers: { etag } });
	return new Response(bytes, {
		headers: {
			'content-type': match[1],
			'cache-control': 'public, max-age=3600, stale-while-revalidate=86400',
			etag,
			'x-content-type-options': 'nosniff'
		}
	});
};

/** Store an avatar. Data URLs are capped so the JSON store stays small; an
 *  http(s) URL is accepted as-is for people who host their own image. */
const uploadAvatar: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = (await ctx.request.json().catch(() => ({}))) as Record<string, unknown>;
	const dataUrl = String(body.dataUrl ?? '');
	const url = String(body.url ?? '');
	// Going back to the mascot is a real choice, so it needs a way to be said.
	if (body.clear === true) {
		user.pfp = '';
		save();
		return ok({ success: true, pfp: '' });
	}
	if (url) {
		if (!/^https?:\/\//i.test(url)) {
			return json({ success: false, message: 'Avatar links must be http(s)' }, { status: 400 });
		}
		user.pfp = url.slice(0, 500);
	} else if (/^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) {
		if (dataUrl.length > 400_000) {
			return json(
				{ success: false, message: 'That image is too large (400 KB max)' },
				{ status: 413 }
			);
		}
		user.pfp = dataUrl;
	} else {
		return json(
			{ success: false, message: 'Send a PNG, JPEG, GIF or WebP image' },
			{ status: 400 }
		);
	}
	save();
	return ok({ success: true, pfp: user.pfp });
};

/** Store a profile banner URL or image data URL. Same validation as the avatar. */
const uploadBanner: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = (await ctx.request.json().catch(() => ({}))) as Record<string, unknown>;
	const dataUrl = String(body.dataUrl ?? '');
	const url = String(body.url ?? '');
	if (body.clear === true) {
		user.banner = '';
		save();
		return ok({ success: true, banner: '' });
	}
	if (url) {
		if (!/^https?:\/\//i.test(url)) {
			return json({ success: false, message: 'Banner links must be http(s)' }, { status: 400 });
		}
		user.banner = url.slice(0, 500);
	} else if (/^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) {
		if (dataUrl.length > 900_000) {
			return json(
				{ success: false, message: 'That image is too large (900 KB max)' },
				{ status: 413 }
			);
		}
		user.banner = dataUrl;
	} else {
		return json(
			{ success: false, message: 'Send a PNG, JPEG, GIF or WebP image' },
			{ status: 400 }
		);
	}
	save();
	return ok({ success: true, banner: user.banner });
};

/** Re-send the confirmation link. With no mailer configured the link comes back
 *  in the response so the flow is still testable end to end. */
const resendVerificationForMe: Handler = async (ctx) => {
	const user = authed(ctx);
	if (!rateLimit(clientKey(ctx.request, 'resend-me'), 3, HOUR)) {
		return json({ success: false, message: 'Too many requests, try again later' }, { status: 429 });
	}
	if (user.email_verified !== false) return ok({ success: true, already: true });
	const token = uid(24);
	user.verify_token = token;
	user.verify_expires = new Date(Date.now() + DAY).toISOString();
	save();
	const mail = verificationEmail(user.username, token);
	const link = `${process.env.PUBLIC_SITE_URL ?? ''}/verify?token=${token}`;
	const sent = mailEnabled()
		? await sendMail(user.email, mail.subject, mail.html, mail.text)
		: false;
	if (!sent) console.info('[auth] verification link for', user.email, '->', link);
	return ok({ success: true, sent, link: sent ? undefined : link });
};

const exportEntries = (user: User) => {
	const store = db();
	return store.watchlist
		.filter((row) => row.user_id === user.id)
		.map((row) => {
			const anime = resolveAnime(row.anime_id);
			return {
				anime_id: row.anime_id,
				title: anime?.title?.english ?? anime?.title?.romaji ?? row.anime_id,
				status: row.status,
				progress: row.progress,
				score: row.score,
				notes: row.notes,
				updated_at: row.updated_at
			};
		});
};

const escapeXml = (value: unknown) =>
	String(value ?? '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');

/** Watchlist download in the three shapes the Sync cards advertise. */
const exportWatchlist: Handler = (ctx) => {
	const user = authed(ctx);
	const format = (ctx.url.searchParams.get('format') ?? 'json').toLowerCase();
	const entries = exportEntries(user);
	const stamp = new Date().toISOString().slice(0, 10);
	const filename = `watchlist-${user.username}-${stamp}.${format === 'xml' ? 'xml' : format === 'txt' ? 'txt' : 'json'}`;
	let body: string;
	let type: string;
	if (format === 'xml') {
		body =
			'<?xml version="1.0" encoding="UTF-8"?>\n<watchlist user="' +
			escapeXml(user.username) +
			'">\n' +
			entries
				.map(
					(entry) =>
						`  <anime id="${escapeXml(entry.anime_id)}" status="${escapeXml(entry.status)}" progress="${entry.progress}" score="${entry.score}"><title>${escapeXml(entry.title)}</title></anime>`
				)
				.join('\n') +
			'\n</watchlist>\n';
		type = 'application/xml';
	} else if (format === 'txt') {
		body =
			entries
				.map((entry) => [entry.anime_id, entry.status, entry.progress, entry.score].join('\t'))
				.join('\n') + '\n';
		type = 'text/plain';
	} else {
		body = JSON.stringify(
			{
				user: user.username,
				exported_at: new Date().toISOString(),
				entries
			},
			null,
			2
		);
		type = 'application/json';
	}
	return new Response(body, {
		headers: {
			'content-type': `${type}; charset=utf-8`,
			'content-disposition': `attachment; filename="${filename}"`,
			'cache-control': 'no-store'
		}
	});
};

/** Merge an exported list back in. Unknown rows are created, known rows updated;
 *  nothing is deleted, so importing twice is harmless. */
const importWatchlist: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = (await ctx.request.json().catch(() => ({}))) as Record<string, unknown>;
	const format = String(body.format ?? 'json').toLowerCase();
	const raw = String(body.data ?? '');
	if (!raw.trim()) return json({ success: false, message: 'No file contents' }, { status: 400 });
	type Row = { anime_id: string; status?: string; progress?: number; score?: number };
	let rows: Row[] = [];
	if (format === 'xml') {
		rows = [
			...raw.matchAll(
				/<anime\s+id="([^"]+)"(?:\s+status="([^"]*)")?(?:\s+progress="([^"]*)")?(?:\s+score="([^"]*)")?/g
			)
		].map((match) => ({
			anime_id: match[1],
			status: match[2],
			progress: Number(match[3] ?? 0),
			score: Number(match[4] ?? 0)
		}));
	} else if (format === 'txt') {
		rows = raw
			.split(/\r?\n/)
			.map((line) => line.trim())
			.filter(Boolean)
			.map((line) => {
				const [anime_id, status, progress, score] = line.split(/\t|,/);
				return { anime_id, status, progress: Number(progress ?? 0), score: Number(score ?? 0) };
			});
	} else {
		const parsed = JSON.parse(raw) as unknown;
		const list = Array.isArray(parsed)
			? parsed
			: Array.isArray((parsed as { entries?: unknown[] })?.entries)
				? (parsed as { entries: unknown[] }).entries
				: [];
		rows = list.map((row) => {
			const entry = row as Record<string, unknown>;
			return {
				anime_id: String(entry.anime_id ?? entry.animeId ?? entry.id ?? ''),
				status: entry.status === undefined ? undefined : String(entry.status),
				progress: Number(entry.progress ?? 0),
				score: Number(entry.score ?? 0)
			};
		});
	}
	rows = rows.filter((row) => row.anime_id);
	if (!rows.length)
		return json({ success: false, message: 'No entries found in that file' }, { status: 400 });
	const store = db();
	const now = new Date().toISOString();
	let created = 0;
	let updated = 0;
	for (const row of rows) {
		const existing = store.watchlist.find(
			(w) => w.user_id === user.id && w.anime_id === row.anime_id
		);
		if (existing) {
			existing.status = asStatus(row.status ?? existing.status);
			existing.progress = Math.max(0, Number(row.progress) || 0);
			existing.score = Math.max(0, Math.min(10, Number(row.score) || 0));
			existing.updated_at = now;
			updated += 1;
			continue;
		}
		store.watchlist.push({
			user_id: user.id,
			anime_id: row.anime_id,
			status: asStatus(row.status ?? 'WATCHING'),
			score: Math.max(0, Math.min(10, Number(row.score) || 0)),
			progress: Math.max(0, Number(row.progress) || 0),
			rewatch_count: 0,
			notes: '',
			is_private: false,
			added_at: now,
			updated_at: now
		});
		created += 1;
	}
	save();
	return ok({ success: true, created, updated, total: rows.length, format });
};

const levelUps: Handler = (ctx) => {
	const user = authed(ctx);
	const events = db()
		.level_events.filter((e) => e.user_id === user.id)
		.map((e) => ({ level: e.level, title: e.title, at: e.at }));
	return ok({ levels: events });
};

const wsTicket: Handler = (ctx) => {
	const user = authed(ctx);
	return ok({
		ticket: `${user.username}|${user.role}|${Math.floor(Date.now() / 1000)}|p|${uid(32)}`
	});
};

const presenceGrant: Handler = (ctx) => {
	const user = authed(ctx);
	return ok({
		success: true,
		expiresAt: Math.floor(Date.now() / 1000) + 300,
		grant: `${user.username}|${Math.floor(Date.now() / 1000)}||${uid(32)}`,
		usernames: []
	});
};

const userProfile: Handler = (ctx) => {
	// The route captures the name into `slug`; reading `username` here answered
	// every request with a 500.
	const username = String(ctx.params.slug ?? ctx.params.username ?? '').replace(/^@/, '');
	const user = db().users.find(
		(u) => String(u.username ?? '').toLowerCase() === username.toLowerCase()
	);
	if (!user) return json({ success: false, message: 'Not found' }, { status: 404 });
	return ok({
		success: true,
		user: publicUser(user),
		rank: rankFor(user.level),
		title: titleFor(user.level)
	});
};

/* ---------------------------------------------------------------- catalog -- */

/** Status board feed: public shape mirrors the uptime panel, auth required upstream. */
const statusBoard: Handler = () => {
	const started = Date.now() - Math.round(process.uptime() * 1000);
	// Only subsystems this process can vouch for, with numbers measured on
	// this request: latency is the time the store read actually took, and
	// uptimeSec is this process's real age in seconds — never a hard-coded 100.
	const probe = <T>(fn: () => T): { value: T; latency: number } => {
		const t0 = Date.now();
		const value = fn();
		return { value, latency: Math.max(1, Date.now() - t0) };
	};
	const store = db();
	const accounts = probe(() => store.users.length);
	const catalogue = probe(() => catalog().anime.length);
	const media = probe(() => store.media.length);
	const resolver = resolverBase();
	// Playback is healthy when either source can serve: uploaded media rows,
	// or the configured provider resolver the watch page actually uses. The
	// old check only counted uploads, so it reported DEGRADED while streams
	// were playing fine through providers.
	const playbackUp = media.value > 0 || Boolean(resolver);
	const services = [
		{ name: 'Web', status: 'up', latency: accounts.latency },
		{ name: 'API', status: 'up', latency: catalogue.latency },
		{
			name: 'Accounts',
			status: 'up',
			latency: accounts.latency,
			detail: accounts.value + ' members'
		},
		{
			name: 'Catalogue',
			status: 'up',
			latency: catalogue.latency,
			detail: catalogue.value + ' titles'
		},
		{
			name: 'Playback',
			status: playbackUp ? 'up' : 'degraded',
			latency: media.latency,
			detail: media.value
				? media.value + (media.value === 1 ? ' uploaded source' : ' uploaded sources')
				: resolver
					? 'provider resolves'
					: 'no playback source configured'
		}
	];
	const overall = services.some((svc) => svc.status === 'down')
		? 'DOWN'
		: services.some((svc) => svc.status !== 'up')
			? 'DEGRADED'
			: 'UP';
	return ok({
		status: overall,
		since: new Date(started).toISOString(),
		updatedAt: new Date().toISOString(),
		uptimeSec: Math.round(process.uptime()),
		services,
		incidents: []
	});
};

const topAnime: Handler = async (ctx) => {
	const period = ctx.url.searchParams.get('period') ?? 'today';
	const limit = pageLimit(ctx.url.searchParams.get('limit'), 10);
	// The reference ranks the same AniList shelf it shows: currently releasing
	// shows by trending. Asking AniList live keeps the front page on today's list
	// instead of a snapshot of somebody's older one.
	const live = await topAnimeLive(limit);
	if (live.length) return ok({ cached: true, period, data: live });
	return ok({ cached: false, period, data: ranked(periodBucket(period), limit).map(cardShape) });
};

const listAnime: Handler = (ctx) => {
	const kind = ctx.url.searchParams.get('kind') ?? 'trending';
	const limit = pageLimit(ctx.url.searchParams.get('limit'), 12);
	return ok({ kind, data: bucket(kind, limit).map(cardShape) });
};

const animeDetail: Handler = async (ctx) => {
	// Upstream answers with the flat anime object itself, not an envelope.
	const mirrored = animeFor(ctx.params.slug);
	if (mirrored) {
		// Mirrored rows for long-running shows carry `episodes_total: 0` and no episode
		// list; the watch page lists from the snapshot, so answer with the same rows here.
		const episodes = episodesFor(mirrored as never);
		return json({
			...mirrored,
			episodes,
			episodes_total: Math.max(Number(mirrored.episodes_total ?? 0), episodes.length)
		});
	}
	const anime =
		resolveAnime(ctx.params.slug) ??
		(await resolveRemoteAnime(ctx.params.slug)) ??
		searchCatalog().anime.find((a) => a.anime_id === ctx.params.slug);
	if (!anime) return json({ error: 'Anime not found' }, { status: 404 });
	if (!(anime.tags ?? []).length) anime.tags = tagsFor(anime.anilist_id);
	const store = db();
	const detailEpisodes = episodesFor(anime);
	// Count the dub from the rows the page will actually list, so the counter and the
	// per-episode badges cannot disagree; fall back to the captured total when the
	// list came without flags.
	const dubCount =
		detailEpisodes.filter((ep) => ep.dub).length ||
		Math.min(Number((anime as { dubbed?: number }).dubbed ?? 0) || 0, detailEpisodes.length);
	const genres = anime.genres ?? [];
	const related = catalog()
		.anime.filter(
			(a) => a.anime_id !== anime.anime_id && (a.genres ?? []).some((g) => genres.includes(g))
		)
		.sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
		.slice(0, 10)
		.map(cardShape);
	return ok({
		success: true,
		anime,
		episodes: detailEpisodes,
		recommendations: related,
		stats: {
			watching: store.watchlist.filter(
				(w) =>
					w.anime_id === anime.anime_id && (w.status === 'Watching' || w.status === 'Rewatching')
			).length,
			completed: store.watchlist.filter(
				(w) => w.anime_id === anime.anime_id && w.status === 'Completed'
			).length,
			ratings: store.watchlist.filter((w) => w.anime_id === anime.anime_id && w.score > 0).length,
			average: anime.average_score
		},
		subbed: detailEpisodes.length,
		dubbed: dubCount,
		watchlist:
			store.watchlist.find(
				(w) => w.anime_id === anime.anime_id && w.user_id === currentUser(ctx.cookies)?.user.id
			)?.status ?? null
	});
};

const animeRating: Handler = (ctx) => {
	const anime = byId(ctx.params.slug);
	if (!anime) return json({ success: false }, { status: 404 });
	const scores = db()
		.watchlist.filter((w) => w.anime_id === anime.anime_id && w.score > 0)
		.map((w) => Math.max(1, Math.min(5, Math.round(w.score))));
	const dist = [5, 4, 3, 2, 1].map((stars) => ({
		stars,
		count: scores.filter((s) => s === stars).length
	}));
	const total = scores.length;
	return ok({
		success: true,
		average: total ? Number((scores.reduce((a, b) => a + b, 0) / total).toFixed(2)) : null,
		total,
		distribution: dist
	});
};

/**
 * Why an on-demand AniList resolve failed, from the deployment that failed it.
 * Workers cannot be inspected directly, so the endpoint reports what the outbound
 * call actually returned — status and error name only, never the payload.
 */
const diagUpstream: Handler = async () => {
	const probes: Array<{ name: string; url: string; init?: RequestInit }> = [
		{
			name: 'anilist',
			url: 'https://graphql.anilist.co',
			init: {
				method: 'POST',
				headers: { 'content-type': 'application/json', accept: 'application/json' },
				body: JSON.stringify({ query: 'query{Media(id:16498,type:ANIME){id}}' })
			}
		},
		{ name: 'jikan-characters', url: 'https://api.jikan.moe/v4/anime/16498/characters' },
		{ name: 'jikan-recommendations', url: 'https://api.jikan.moe/v4/anime/16498/recommendations' },
		{ name: 'kitsu', url: 'https://kitsu.io/api/edge/anime/7442/characters?page%5Blimit%5D=1' }
	];
	const out: Record<string, unknown> = {};
	for (const probe of probes) {
		const started = Date.now();
		try {
			const res = await fetch(probe.url, { ...probe.init, signal: AbortSignal.timeout(8000) });
			const text = await res.text();
			out[probe.name] = {
				status: res.status,
				ms: Date.now() - started,
				head: text.slice(0, 90)
			};
		} catch (error) {
			out[probe.name] = {
				error: (error as Error)?.name ?? 'unknown',
				message: String((error as Error)?.message ?? '').slice(0, 90),
				ms: Date.now() - started
			};
		}
	}
	return ok(out);
};

/**
 * What the store is doing, from the deployment itself.
 *
 * Workers cannot be inspected, so a latency question ("why do writes sometimes sit
 * for five seconds") has to be answerable with one curl: which backend the isolate
 * picked, whether Upstash answers a ping and how long it took, and how long the floor
 * took to answer the same question.
 */
const diagStore: Handler = async () => {
	const timed = async <T>(
		work: () => Promise<T>
	): Promise<{ ms: number; value?: T; error?: string }> => {
		const started = Date.now();
		try {
			const value = await work();
			return { ms: Date.now() - started, value };
		} catch (error) {
			return {
				ms: Date.now() - started,
				error: String((error as Error)?.message ?? error).slice(0, 120)
			};
		}
	};
	const ping = await timed(() =>
		Promise.race([
			pingRedis(),
			new Promise<never>((_, reject) => {
				const timer = setTimeout(() => reject(new Error('ping budget spent')), 2000);
				timer.unref?.();
			})
		])
	);
	const floor = await timed(() => pgQuery('select 1 as ok'));
	const doc = await timed(() => readCommittedNow());
	// The session read is its own round trip on every request that carries a cookie, so it
	// gets its own line: a doc read that works while every session read times out is exactly
	// the shape of a sign-out that never lands.
	const sessions = await timed(() =>
		pgQuery<{ rows: string; online: string }>(
			`select (select count(*)::text from ${sessionSchema()}.sessions) as rows,
				(select count(*)::text from ${sessionSchema()}.sessions where last_seen > now() - interval '10 minutes') as online`
		)
	);
	return ok({
		preferred: storePreference(),
		backend: storeBackend(),
		failed_over: storeFailedOver(),
		configured: {
			upstash_url: Boolean((process.env.UPSTASH_REDIS_REST_URL ?? '').trim()),
			upstash_token: Boolean((process.env.UPSTASH_REDIS_REST_TOKEN ?? '').trim()),
			postgres: Boolean((process.env.DATABASE_URL ?? '').trim())
		},
		budgets: {
			store_failover_ms: Number(process.env.STORE_FAILOVER_MS ?? 1200),
			store_probe_ms: Number(process.env.STORE_PROBE_MS ?? 400),
			redis_timeout_ms: Number(process.env.REDIS_TIMEOUT_MS ?? 1500)
		},
		ping: { ms: ping.ms, result: ping.value ?? null, error: ping.error ?? null },
		postgres: { ms: floor.ms, error: floor.error ?? null },
		sessions: {
			ms: sessions.ms,
			rows: sessions.value?.[0]?.rows ?? null,
			online: sessions.value?.[0]?.online ?? null,
			error: sessions.error ?? null
		},
		committed_doc: { ms: doc.ms, error: doc.error ?? null }
	});
};

const diagAniList: Handler = async () => {
	const started = Date.now();
	try {
		const res = await fetch('https://graphql.anilist.co', {
			method: 'POST',
			headers: { 'content-type': 'application/json', accept: 'application/json' },
			body: JSON.stringify({ query: 'query{Media(id:20829,type:ANIME){id title{romaji}}}' }),
			signal: AbortSignal.timeout(8000)
		});
		const text = await res.text();
		return ok({
			status: res.status,
			ok: res.ok,
			ms: Date.now() - started,
			cf_ray: res.headers.get('cf-ray'),
			retry_after: res.headers.get('retry-after'),
			body_head: text.slice(0, 160)
		});
	} catch (error) {
		return ok({
			error: (error as Error)?.name ?? 'unknown',
			message: String((error as Error)?.message ?? '').slice(0, 160),
			ms: Date.now() - started
		});
	}
};

const animeTrailer: Handler = async (ctx) => {
	const anime = animeFor(ctx.params.slug);
	const trailer =
		(await trailerFor(ctx.params.slug, Number(anime?.anilist_id) || undefined)) ??
		anime?.trailer ??
		null;
	return ok({ success: true, trailer: trailer?.id ? trailer : null });
};

const animeCharacters: Handler = async (ctx) => {
	const slug = ctx.params.slug;
	let cast = charactersFor(slug);
	if (!cast?.characters?.length) {
		// The mirror only holds what was captured. A title reached without one (a share
		// link, /random) still has a cast upstream, and asking for it once is cheaper
		// than a 404 the page has to explain.
		await resolveRemoteAnime(slug).catch(() => null);
		cast = charactersFor(slug) ?? remoteRelated(slug)?.characters ?? null;
	}
	// AniList blocks this deployment, so a title with no local cast asks Kitsu, which
	// names characters but not their actors.
	if (!cast?.characters?.length) cast = await remoteCast(slug).catch(() => null);
	// An anime with no listed cast is an empty section, not a missing title.
	if (!cast?.characters?.length) return ok({ success: true, characters: [], languages: [] });
	return ok({
		success: true,
		characters: cast.characters,
		languages: cast.languages ?? []
	});
};

const titleKey = (value: unknown) =>
	String(value ?? '')
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[^a-z0-9]+/g, '');

/**
 * Maps AniList recommendation entries onto titles this deployment actually lists.
 * The curated home snapshot only carries a few hundred titles, so the index has to
 * come from the full search catalogue or half a title's recommendations get dropped
 * and backfilled with popularity neighbours.
 */
const catalogueByTitle = () => {
	const index = new Map<string, string>();
	for (const a of searchCatalog().anime) {
		for (const name of [
			a.title?.english,
			a.title?.romaji,
			a.title?.native,
			a.title?.user_preferred
		]) {
			const key = titleKey(name);
			if (key && !index.has(key)) index.set(key, a.anime_id);
		}
	}
	return index;
};

const resolveRecommendations = (payload: any) => {
	const list: any[] = payload?.recommendations ?? payload?.data ?? [];
	if (!list.length) return [];
	const index = catalogueByTitle();
	const resolved: any[] = [];
	for (const rec of list) {
		const key =
			titleKey(rec?.title?.english) ||
			titleKey(rec?.title?.romaji) ||
			titleKey(rec?.title?.user_preferred) ||
			titleKey(typeof rec?.title === 'string' ? rec.title : '');
		const anime_id = key ? index.get(key) : undefined;
		if (anime_id) resolved.push({ ...rec, id: anime_id, anime_id });
	}
	return resolved;
};

/**
 * Similarity between a title and a candidate: genre overlap plus relation links.
 * Studio and artwork deliberately do not contribute — a title is "similar" when it
 * shares genres or is formally related, not when it looks alike.
 */
export const similarityScore = (
	genres: string[],
	relationIds: Set<string>,
	candidate: { anime_id: string; genres?: string[] }
) => {
	const overlap = (candidate.genres ?? []).filter((g) => genres.includes(g)).length;
	return overlap * 2 + (relationIds.has(String(candidate.anime_id)) ? 3 : 0);
};

const animeRecommendations: Handler = async (ctx) => {
	const slug = ctx.params.slug;
	let anime = byId(slug) ?? resolveAnime(slug);
	let mirrored = relatedFor(slug)?.recommendations ?? remoteRelated(slug)?.recommendations;
	if (!mirrored?.length) {
		// Nothing captured for this title: the upstream payload also carries the
		// recommendation rail, so one resolve fills both.
		const remote = await resolveRemoteAnime(slug).catch(() => null);
		anime = anime ?? (remote ? { anime_id: slug, ...remote } : undefined);
		// Titles picked from the full search catalogue (e.g. /random) may miss the
		// curated catalogue the resolvers above read; the search catalogue carries
		// their genres, which is all the neighbour top-up below needs.
		anime = anime ?? searchCatalog().anime.find((a) => a.anime_id === slug);
		mirrored = remoteRelated(slug)?.recommendations ?? mirrored;
	}
	const resolved = mirrored ? resolveRecommendations(mirrored) : [];
	// Mirrored recs only survive when the title is in our catalogue, which can
	// leave the row short; top it up with genre neighbours to the usual twelve.
	const genres = anime?.genres ?? [];
	if (anime && genres.length && resolved.length < 12) {
		const seen = new Set(resolved.map((r: any) => r.anime_id));
		const relationIds = new Set<string>((animeFor(anime.anime_id)?.relations ?? []).map(String));
		for (const candidate of catalog()
			.anime.filter(
				(a) => a.anime_id !== anime.anime_id && (a.genres ?? []).some((g) => genres.includes(g))
			)
			.sort(
				(a, b) =>
					similarityScore(genres, relationIds, b) - similarityScore(genres, relationIds, a) ||
					(b.popularity ?? 0) - (a.popularity ?? 0)
			)) {
			if (resolved.length >= 12) break;
			if (seen.has(candidate.anime_id)) continue;
			seen.add(candidate.anime_id);
			resolved.push(cardShape(candidate));
		}
	}
	if (resolved.length)
		return json({ ...(mirrored ?? { success: true }), recommendations: resolved });
	// A title that resolves to a show but has no neighbours yet answers with an empty
	// rail; only an id no catalogue and no upstream knows is a 404.
	if (!anime && !mirrored) return json({ success: false }, { status: 404 });
	// The key is the contract: an empty rail used to answer under `data`, so callers
	// that read `recommendations` saw nothing and drew the seed title on its own.
	return ok({ success: true, recommendations: [], data: [] });
};

const typeaheadShape = (a: Anime) => ({
	anime_id: a.anime_id,
	anilist_id: (a as any).anilist_id ?? null,
	title: a.title,
	cover_image: a.cover_image,
	format: a.format,
	status: a.status,
	genres: a.genres,
	season: a.season,
	season_year: a.season_year,
	episodes: a.episodes,
	duration: a.duration,
	subbed: a.subbed,
	dubbed: a.dubbed,
	average_score: a.average_score,
	popularity: a.popularity,
	rating: a.rating,
	can_watch: a.can_watch,
	can_request: a.can_request
});

/**
 * A facet that repeats a key (`?staff=A&staff=B`) must be read as a list: `get()`
 * returns the first value alone, which turned "both people" into "the first
 * person" and let impossible pairs answer with results.
 */
const multiParam = (url: URL, key: string): string | undefined => {
	const values = url.searchParams
		.getAll(key)
		.flatMap((value) => value.split(','))
		.map((value) => value.trim())
		.filter(Boolean);
	return values.length ? values.join(',') : undefined;
};

const searchHandler: Handler = async (ctx) => {
	const started = Date.now();
	const q = ctx.url.searchParams.get('q') ?? '';
	// The original coerces a missing or non-positive limit back to 20.
	const asked = pageLimit(ctx.url.searchParams.get('limit'), 20);
	const limit = Number.isFinite(asked) && asked > 0 ? asked : 20;
	// The app paginates with `?page=`, the endpoint also takes an explicit offset.
	const page = Math.max(1, Number(ctx.url.searchParams.get('page') ?? 1) || 1);
	const explicit = ctx.url.searchParams.get('offset');
	const offset = explicit !== null ? Math.max(0, Number(explicit) || 0) : (page - 1) * limit;
	// Staff lives on composer/ADR credits far beyond the mirrored detail snapshot, so a
	// staff filter resolves the names upstream before the catalogue pass.
	const staffRaw = multiParam(ctx.url, 'staff') ?? '';
	const staffCredits = staffRaw
		? await resolveStaffCredits(
				staffRaw
					.split(',')
					.map((v) => v.trim().replace(/^!/, ''))
					.filter(Boolean)
			)
		: undefined;
	const results = search(q, {
		genre: multiParam(ctx.url, 'genre'),
		tag: multiParam(ctx.url, 'tag'),
		character: multiParam(ctx.url, 'character'),
		staff: staffRaw || undefined,
		staffCredits,
		year: multiParam(ctx.url, 'year'),
		format: multiParam(ctx.url, 'format'),
		status: multiParam(ctx.url, 'status'),
		season: multiParam(ctx.url, 'season'),
		country: multiParam(ctx.url, 'country'),
		audio: multiParam(ctx.url, 'audio'),
		rating: multiParam(ctx.url, 'rating'),
		studio: multiParam(ctx.url, 'studio'),
		sort: multiParam(ctx.url, 'sort')
	});
	const payload: Record<string, unknown> = {
		limit,
		offset,
		processing_ms: Date.now() - started,
		query: q,
		results: results.slice(offset, offset + limit).map(typeaheadShape),
		total: results.length,
		success: true
	};
	if (ctx.url.searchParams.get('facets') === 'true') payload.facets = facetCounts();
	return ok(payload);
};

const facetList =
	(kind: 'characters' | 'staff' | 'studios'): Handler =>
	(ctx) =>
		ok({ values: facetValues(kind, ctx.url.searchParams.get('q') ?? '') });

const getRadio: Handler = async () => ok(await radio.state());

const searchFilters: Handler = () => ok({ success: true, ...filterVocabulary() });

const searchUsers: Handler = (ctx) => {
	const q = (ctx.url.searchParams.get('q') ?? '').toLowerCase();
	const limit = pageLimit(ctx.url.searchParams.get('limit'), 5);
	const page = Number(ctx.url.searchParams.get('page') ?? 1);
	const users = db()
		.users.filter(
			(u: any) =>
				!q ||
				String(u.username ?? '')
					.toLowerCase()
					.includes(q) ||
				String(u.display_name ?? '')
					.toLowerCase()
					.includes(q)
		)
		.sort((a: any, b: any) => Number(b.created_at ?? 0) - Number(a.created_at ?? 0));
	return ok({
		meta: { page, total: users.length },
		results: users.slice((page - 1) * limit, page * limit).map((u: any) => ({
			created_at: Math.floor(new Date(u.created_at ?? 0).getTime() / 1000) || 0,
			display_name: u.display_name ?? '',
			pfp: u.pfp ?? '',
			role: u.role ?? 'User',
			user_id: u.id,
			username: u.username
		})),
		success: true
	});
};

const trendingAnime = (limit: number) =>
	[...catalog().anime]
		.sort((a, b) => Number(b.popularity ?? 0) - Number(a.popularity ?? 0))
		.slice(0, limit);

const trendingSearches: Handler = () =>
	ok({
		results: trendingAnime(5).map((a) => ({
			anime_id: a.anime_id,
			cover_image: a.cover_image,
			format: a.format,
			season_year: a.season_year,
			title: a.title
		}))
	});

/* -------------------------------------------------------------- schedule -- */

// The reference's `?slim=1` rows keep all 28 fields, description included, and only
// shrink the title and the cover; the card prints the synopsis, so trimming the row
// down to a dozen keys left it reading "No description available" on every card.
const SCHEDULE_SLIM_KEYS = [
	'anime_id',
	'title',
	'cover_image',
	'genres',
	'format',
	'episode_number',
	'episode_date',
	'episodes_total',
	'air_type',
	'airing_status',
	'status',
	'description',
	'duration',
	'season',
	'season_year',
	'subbed',
	'dubbed',
	'average_score',
	'popularity',
	'delayed_from',
	'delayed_until',
	'route',
	'image_route',
	'anilist_id',
	'mal_id',
	'anidb_id',
	'kitsu_id',
	'anime_planet_id'
] as const;

// The home widget paints a title, a time and an episode number for the whole
// week and reads nothing else, so it can skip covers and genres entirely.
const SCHEDULE_LEAN_KEYS = [
	'anime_id',
	'title',
	'format',
	'episode_number',
	'episode_date',
	'air_type',
	'airing_status',
	'delayed_until'
] as const;

/**
 * Titles arrive as four strings per row, and on a week of 205 episodes that is half
 * the payload: `english` is often empty and `user_preferred` is usually a copy of
 * `romaji`. Readers fall back through the keys anyway, so the empty and duplicate
 * ones can go.
 */
const compactTitle = (title: unknown): unknown => {
	if (!title || typeof title !== 'object') return title;
	const source = title as Record<string, string | undefined>;
	const seen = new Set<string>();
	const out: Record<string, string> = {};
	for (const key of ['english', 'romaji', 'native', 'user_preferred']) {
		const value = (source[key] ?? '').trim();
		if (!value || seen.has(value)) continue;
		seen.add(value);
		out[key] = value;
	}
	return out;
};

/** The hero clamps a description to three lines; the rest never reaches a pixel. */
const clampText = (text: unknown, max: number): string => {
	const value = String(text ?? '');
	if (value.length <= max) return value;
	return `${value.slice(0, max).replace(/\s+\S*$/, '')}…`;
};

const leanEpisode = (e: Record<string, unknown>) => {
	const out: Record<string, unknown> = {};
	for (const key of SCHEDULE_LEAN_KEYS) out[key] = e[key];
	out.title = compactTitle(e.title);
	return out;
};

const slimEpisode = (e: Record<string, unknown>) => {
	const out: Record<string, unknown> = {};
	for (const key of SCHEDULE_SLIM_KEYS) out[key] = e[key];
	out.title = compactTitle(e.title);
	// Three cover sizes per row is most of the payload; the grid and its wash only
	// ever read `large` and `medium`.
	const cover = e.cover_image as Record<string, string> | undefined;
	if (cover)
		out.cover_image = { large: cover.large ?? cover.medium, medium: cover.medium ?? cover.large };
	return out;
};

/**
 * The schedule as the reference API names it: one array of days, each holding
 * light entries keyed `id/title/cover/airingAt/episode`. The richer `schedule`
 * array stays for the page, which needs the full card; clients written against
 * the observed payload read `days`.
 */
const scheduleDays = (payload: { schedule?: any[] }, row: (episode: any) => any) =>
	(payload.schedule ?? []).map((day: any) => ({
		date: day.date,
		items: (day.episodes ?? []).map((episode: any) => ({
			id: episode.anime_id,
			title:
				episode.title?.english ||
				episode.title?.romaji ||
				episode.title?.user_preferred ||
				episode.title?.native ||
				'Untitled',
			cover: episode.cover_image?.extra_large ?? '',
			airingAt: Math.floor(Date.parse(episode.episode_date) / 1000),
			episode: episode.episode_number ?? null,
			// The full card the page draws, so one payload serves both readers.
			anime: row(episode)
		}))
	}));

const mondayOf = (date: Date) => {
	const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
	day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
	return day;
};

/**
 * Stored weeks are a snapshot, so key `0` stops meaning "this week" the moment the
 * snapshot ages past a Sunday. Resolve the requested week by date instead: the
 * Monday of (today + week × 7), matched against each stored `week_start`.
 */
const pickWeek = (store: Record<string, any>, week: number) => {
	const target = mondayOf(new Date());
	target.setUTCDate(target.getUTCDate() + week * 7);
	const wanted = target.toISOString().slice(0, 10);
	const byStart = new Map<string, any>();
	for (const entry of Object.values(store)) {
		if (entry?.week_start && !byStart.has(entry.week_start)) byStart.set(entry.week_start, entry);
	}
	// No stored week means no rows: falling back to a neighbour would paint the
	// same cards on two tabs.
	return byStart.get(wanted) ?? { schedule: [], week_start: wanted, week_end: wanted };
};

const scheduleHandlerLocal: Handler = (ctx) => {
	const week = String(Number(ctx.url.searchParams.get('week') ?? 0));
	const store = scheduleData.weeks as Record<string, any>;
	const payload = pickWeek(store, Number(week));
	if (!payload) return ok({ success: false, schedule: [] });
	const timezone = ctx.url.searchParams.get('tz') ?? payload.timezone ?? 'America/New_York';
	const lean = ctx.url.searchParams.get('lean') === '1';
	const row = lean ? leanEpisode : slimEpisode;
	if (ctx.url.searchParams.get('slim') === '1') {
		return ok({
			success: true,
			schedule: (payload.schedule ?? []).map((d: any) => ({
				date: d.date,
				day: d.day,
				episodes: (d.episodes ?? []).map(row)
			})),
			days: scheduleDays(payload, row),
			timezone,
			week: payload.week,
			week_start: payload.week_start,
			week_end: payload.week_end,
			year: payload.year
		});
	}
	return ok({ ...payload, timezone, days: scheduleDays(payload, row) });
};

/* ----------------------------------------------------------------- watch -- */

const continueWatching: Handler = (ctx) => {
	const user = authed(ctx);
	const limit = pageLimit(ctx.url.searchParams.get('limit'), 10);
	// Progress is tracked per episode, so a series you have watched three
	// episodes of has three rows. The shelf shows one card per series, taken
	// from the most recent episode.
	const latest = new Map<string, Progress>();
	for (const p of db().progress) {
		if (p.user_id !== user.id || !(byId(p.anime_id) ?? animeFor(p.anime_id))) continue;
		const seen = latest.get(p.anime_id);
		if (!seen || +new Date(p.updated_at) > +new Date(seen.updated_at)) latest.set(p.anime_id, p);
	}
	const rows = [...latest.values()].sort(
		(a, b) => +new Date(b.updated_at) - +new Date(a.updated_at)
	);
	return ok({
		data: rows.slice(0, limit).map((p) => {
			const anime = byId(p.anime_id) ?? animeFor(p.anime_id);
			return {
				anime: anime ? slimCard(anime) : null,
				animeId: p.anime_id,
				continueId: p.id,
				episodeId: p.episode_id,
				language: p.language,
				server: p.server,
				currentTime: p.current_time,
				duration: p.duration,
				lastUpdated: p.updated_at,
				progress: (p.current_time / p.duration) * 100
			};
		}),
		total: rows.length,
		totalPages: Math.max(1, Math.ceil(rows.length / limit)),
		offset: 0,
		limit
	});
};

/** The length the server knows for an episode, in seconds; null when unknown. */
const knownAnime = (animeId: string) =>
	resolveAnime(animeId) ??
	searchCatalog().anime.find((entry) => entry.anime_id === animeId) ??
	null;

const episodeLength = (animeId: string, episodeId: string): number | null => {
	const anime = knownAnime(animeId);
	if (!anime) return null;
	const episode = episodesFor(anime).find(
		(entry) => entry.episode_id === episodeId || String(entry.number) === episodeId
	);
	const duration = Number(episode?.duration ?? 0);
	return duration > 0 ? duration : null;
};

const postProgress: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	const store = db();
	// The watch page posts camelCase; parties and embeds have sent the stored names.
	const animeId = String(body.animeId ?? body.anime_id ?? '');
	const episodeId = String(body.episodeId ?? body.episode_id ?? '1');
	if (!animeId || animeId === 'undefined') {
		return json({ success: false, message: 'animeId required' }, { status: 400 });
	}
	const existing = store.progress.find(
		(p) => p.user_id === user.id && p.anime_id === animeId && p.episode_id === episodeId
	);
	const previous = existing ? { ...existing } : null;
	const row = {
		id: existing?.id ?? uid(),
		user_id: user.id,
		anime_id: animeId,
		episode_id: episodeId,
		current_time: Number(body.currentTime ?? body.current_time ?? body.position ?? 0),
		duration: Number(body.duration ?? 1440),
		server: String(body.server ?? 'HD-1'),
		language: (body.language === 'dub' ? 'dub' : 'sub') as 'sub' | 'dub',
		updated_at: new Date().toISOString()
	};
	if (existing) Object.assign(existing, row);
	else store.progress.push(row);

	const at = new Date().toISOString();
	// Position is the browser's business — it is what the player resumes from. What
	// gets paid is the time this server has seen the player open, against a lease
	// it signed itself. Without a lease the progress still saves; it just pays
	// nothing, and says so.
	const lease =
		verifyLease(String(body.lease ?? ctx.request.headers.get('x-watch-lease') ?? '')) ?? null;
	const claimed =
		lease && lease.sub === user.id && lease.anime === animeId && lease.episode === episodeId;
	if (!claimed) {
		// The player pings on a timer and a paused tab repeats the same position. Those
		// calls carry no credit, so an unchanged one must not rewrite the whole document.
		if (
			previous &&
			Math.abs(previous.current_time - row.current_time) < 2 &&
			previous.duration === row.duration &&
			previous.server === row.server &&
			previous.language === row.language
		) {
			return ok({ success: true, progress: previous, xp: 0, accounted_secs: 0, verified: false });
		}
		applyAward(user, {
			amount: 0,
			reason: 'Watch session not verified',
			key: `episode:${animeId}:${episodeId}`
		});
		save();
		return ok({ success: true, progress: row, xp: 0, accounted_secs: 0, verified: false });
	}

	store.watch_sessions ??= [];
	const sessionId = leaseKey(user.id, animeId, episodeId);
	let session = store.watch_sessions.find((entry) => entry.id === sessionId);
	if (!session) {
		session = newSession(lease);
		store.watch_sessions.push(session);
	}
	// Two episodes at once is not something a person does; refuse the credit and
	// count a strike, so a tab farm pays nothing instead of six times.
	const rival = concurrentSession(store.watch_sessions, user.id, sessionId);
	if (rival) {
		session.anomalies = (session.anomalies ?? 0) + 1;
		const counted = strike(user);
		if (counted.frozen) freeze(user, 'Two episodes playing at once');
		save();
		// `paused` is what tells the player to stop beating; a frozen account that only
		// ever saw the concurrent answer would keep retrying for a day.
		return ok({
			success: true,
			progress: row,
			xp: 0,
			accounted_secs: session.seconds,
			verified: true,
			concurrent: true,
			paused: frozen(user)
		});
	}

	const beat = creditBeat(session);
	Object.assign(session, beat.session);
	// The hourly cap is measured on the account, not the session: alternating episodes
	// resets every per-session counter and would never trip a per-session check.
	const credit = trackCredit(user, beat.credited);
	if (credit.overLimit && !frozen(user)) {
		freeze(user, 'Credits faster than a person can watch');
		void discordAlert('Watch credits over the hourly cap', {
			user: user.username,
			user_id: user.id,
			credited_minutes: Math.round(credit.creditedInHour / 60),
			limit_minutes: Math.round(WATCH_RULES.maxCreditsPerHourSecs / 60),
			episode: `${animeId}:${episodeId}`
		});
	}
	// The player may be open on several devices; only the row this request found is
	// rewritten, so a second tab cannot roll the counter back.

	if (frozen(user)) {
		save();
		return ok({
			success: true,
			progress: row,
			xp: 0,
			accounted_secs: session.seconds,
			verified: true,
			paused: true
		});
	}

	// Credits pay per FIRST-TIME minute of the episode (by playback position),
	// never per accounted second: buckets derived from cumulative seconds kept
	// growing on a rewatch (24 -> 48 -> ...), paying the same episode forever.
	// A position minute pays once ~30 verified seconds have been beaten near
	// it in this session (30, not 60, so 2x playback still earns), and only
	// once ever — the aura ledger key is the durable record. The shards bonus
	// rides along only when a minute really pays out. A client that lies about
	// position can still mint minutes, but only at wall-clock speed and under
	// the hourly cap + freeze above.
	const posSecs = Number(body.currentTime ?? body.current_time ?? NaN);
	if (beat.credited > 0 && Number.isFinite(posSecs) && posSecs >= 0) {
		const posMinute = Math.floor(posSecs / 60);
		const epLen = episodeLength(animeId, episodeId);
		if (epLen === null || posMinute <= Math.floor(epLen / 60)) {
			session.pos_seconds ??= {};
			const posKey = String(posMinute);
			session.pos_seconds[posKey] = (session.pos_seconds[posKey] ?? 0) + beat.credited;
			if (session.pos_seconds[posKey] >= 30) {
				const ledgerKey = `watchpos:${animeId}:${episodeId}:${posMinute}`;
				const alreadyPaid = auraLedger(user.id).some((row) => row.key === ledgerKey);
				if (!alreadyPaid) {
					applyAura(user, {
						amount: WATCH_RULES.creditsPerMinute,
						reason: 'Verified first-watch minute',
						key: ledgerKey
					});
					// New accounts have no shards object (it was migration-computed),
					// so create it lazily: first-watch minutes accrue for everyone.
					user.shards ??= { total: 0, minutes: 0 };
					user.shards.minutes = (user.shards.minutes ?? 0) + 1;
					user.shards.total = (user.shards.total ?? 0) + 50;
				}
			}
		}
	}
	const episodeSeconds = episodeLength(animeId, episodeId);
	const alreadyPaid = Boolean(session.paid_at);
	let paid = 0;
	if (!alreadyPaid && payoutReady(session, episodeSeconds)) {
		const fraction = episodeSeconds ? Math.min(1, session.seconds / episodeSeconds) : 1;
		const decision = episodeAward({
			ledger: awardLedger(user.id),
			animeId,
			episodeId,
			watchedFraction: fraction,
			seconds: session.seconds,
			level: user.level,
			at
		});
		if (decision.amount > 0) {
			session.paid_at = at;
			paid = decision.amount;
			const recent = awardLedger(user.id).filter(
				(entry) =>
					entry.amount > 0 &&
					entry.key.startsWith('episode:') &&
					Date.now() - Date.parse(entry.at) < 3_600_000
			).length;
			if (recent >= WATCH_RULES.maxEpisodeAwardsPerHour) {
				freeze(user, 'Episode payouts faster than a person can watch');
				applyAward(user, {
					amount: 0,
					reason: 'Payouts paused for review',
					key: `episode:${animeId}:${episodeId}`
				});
				save();
				return ok({
					success: true,
					progress: row,
					xp: 0,
					accounted_secs: session.seconds,
					verified: true,
					paused: true
				});
			}
		}
		applyAward(user, decision);
		if (decision.amount > 0) {
			const lastPaidDay =
				awardLedger(user.id)
					.filter((entry) => entry.amount > 0 && entry.key.startsWith('streak:'))
					.map((entry) => entry.at.slice(0, 10))
					.sort()
					.pop() ?? null;
			const streak = streakAward({
				ledger: awardLedger(user.id),
				streak: user.streak,
				lastPaidDay,
				at
			});
			user.streak = streak.streak;
			applyAward(user, streak.decision);
		}
	} else if (alreadyPaid) {
		applyAward(user, {
			amount: 0,
			reason: 'Episode already paid',
			key: `episode:${animeId}:${episodeId}`
		});
	}

	save();
	return ok({
		success: true,
		progress: row,
		xp: paid,
		accounted_secs: session.seconds,
		verified: true,
		ready: payoutReady(session, episodeSeconds)
	});
};

/**
 * The player asks for a lease when it mounts. Claims are bound to the account and
 * the episode, so a lease for one episode cannot pay another.
 */
const watchLease: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	const animeId = String(body.animeId ?? body.anime_id ?? '');
	const episodeId = String(body.episodeId ?? body.episode_id ?? '1');
	if (!animeId) return json({ success: false, message: 'animeId required' }, { status: 400 });
	// A lease is the only thing that makes a heartbeat payable, so it is only minted
	// for a title the catalogue knows. Without this an account could accrue watch
	// history, episode counts and XP for shows that do not exist.
	if (!knownAnime(animeId))
		return json({ success: false, message: 'Unknown title' }, { status: 404 });
	const { lease, claims } = issueLease(user.id, animeId, episodeId);
	const store = db();
	store.watch_sessions ??= [];
	const sessionId = leaseKey(user.id, animeId, episodeId);
	const existing = store.watch_sessions.find((entry) => entry.id === sessionId);
	if (existing) existing.lease_expires_at = new Date(claims.exp * 1000).toISOString();
	else store.watch_sessions.push(newSession(claims));
	save();
	return ok({
		success: true,
		lease,
		expires_at: new Date(claims.exp * 1000).toISOString(),
		accounted_secs: existing?.seconds ?? 0
	});
};

/* ------------------------------------------------------- watchlist + lists -- */

const WATCH_STATUSES = [
	'Watching',
	'Rewatching',
	'Completed',
	'Planning',
	'Paused',
	'Dropped'
] as const;
type WatchStatus = (typeof WATCH_STATUSES)[number];

const asStatus = (value: unknown): WatchStatus => {
	const raw = String(value ?? '').trim();
	const label = raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
	return WATCH_STATUSES.includes(label as WatchStatus) ? (label as WatchStatus) : 'Planning';
};

const FOLDERS: { id: string; label: string; status: WatchStatus }[] = [
	{ id: 'Watching', label: 'Watching', status: 'Watching' },
	{ id: 'Rewatching', label: 'Rewatching', status: 'Rewatching' },
	{ id: 'Planning', label: 'Planning', status: 'Planning' },
	{ id: 'Completed', label: 'Completed', status: 'Completed' },
	{ id: 'Paused', label: 'Paused', status: 'Paused' },
	{ id: 'Dropped', label: 'Dropped', status: 'Dropped' }
];

const watchlistEntry = (row: WatchlistEntry) => {
	const anime =
		resolveAnime(row.anime_id) ?? catalog().anime.find((a) => a.anime_id === row.anime_id);
	const episodes = anime ? episodesFor(anime).length : 0;
	return {
		anime_id: row.anime_id,
		status: row.status,
		folder: row.status,
		score: row.score,
		progress: row.progress,
		episodes,
		rewatch_count: row.rewatch_count,
		notes: row.notes,
		is_private: row.is_private,
		added_at: row.added_at,
		updated_at: row.updated_at,
		// A row can name a title this build has no catalogue entry for. Its own title
		// and cover came with the row, so the card can still be drawn.
		anime: anime
			? slimCard(anime)
			: (row as any).title || (row as any).image
				? {
						anime_id: row.anime_id,
						title: {
							english: (row as any).title ?? row.anime_id,
							romaji: (row as any).title ?? row.anime_id,
							native: null
						},
						cover_image: (row as any).image
							? {
									large: (row as any).image,
									medium: (row as any).image,
									color: null
								}
							: null,
						average_score: null,
						episodes: null,
						format: null
					}
				: null
	};
};

/** The list a viewer sees: their own rows, optionally narrowed to one folder. */
function watchlistPayload(rows: WatchlistEntry[], url: URL) {
	const folder = url.searchParams.get('folder') ?? url.searchParams.get('status') ?? 'All';
	const sort = url.searchParams.get('sort') ?? 'updated';
	const query = (url.searchParams.get('q') ?? '').trim().toLowerCase();
	const limit = Math.max(
		1,
		Math.min(500, pageLimit(url.searchParams.get('limit'), 100, 500) || 100)
	);
	const offset = pageOffset(url.searchParams.get('offset'));

	const counts: Record<string, number> = { All: rows.length };
	for (const f of FOLDERS) counts[f.id] = rows.filter((r) => r.status === f.status).length;

	let filtered = folder === 'All' ? rows.slice() : rows.filter((r) => r.status === folder);
	if (query) {
		filtered = filtered.filter((r) => {
			const anime = resolveAnime(r.anime_id);
			const title = anime
				? `${anime.title.romaji} ${anime.title.english ?? ''} ${anime.title.native ?? ''}`
				: '';
			return title.toLowerCase().includes(query);
		});
	}
	const byTitle = (a: WatchlistEntry, b: WatchlistEntry) => {
		const left = resolveAnime(a.anime_id)?.title.romaji ?? '';
		const right = resolveAnime(b.anime_id)?.title.romaji ?? '';
		return left.localeCompare(right);
	};
	filtered.sort((a, b) => {
		if (sort === 'title') return byTitle(a, b);
		if (sort === 'score') return b.score - a.score || byTitle(a, b);
		if (sort === 'added') return b.added_at.localeCompare(a.added_at);
		return b.updated_at.localeCompare(a.updated_at);
	});

	return {
		success: true,
		data: filtered.slice(offset, offset + limit).map(watchlistEntry),
		watchlist: filtered.map(watchlistEntry),
		total: filtered.length,
		folderCounts: counts,
		folders: FOLDERS.map((f) => ({ ...f, count: counts[f.id] })),
		statuses: WATCH_STATUSES,
		folder,
		sort,
		limit,
		offset
	};
}

const watchlistList: Handler = (ctx) => {
	const user = authed(ctx);
	return ok(
		watchlistPayload(
			db().watchlist.filter((w) => w.user_id === user.id),
			ctx.url
		)
	);
};

const watchlistUpsert: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	const animeId = String(body.anime_id ?? body.animeId ?? '');
	if (!animeId) return json({ success: false, message: 'anime_id required' }, { status: 400 });
	const store = db();
	const status = asStatus(body.status ?? body.folder);
	const score = Math.max(0, Math.min(10, Number(body.score ?? 0) || 0));
	const now = new Date().toISOString();
	const existing = store.watchlist.find((w) => w.user_id === user.id && w.anime_id === animeId);
	const row: WatchlistEntry = existing ?? {
		user_id: user.id,
		anime_id: animeId,
		status,
		score,
		progress: 0,
		rewatch_count: 0,
		notes: '',
		is_private: false,
		added_at: now,
		updated_at: now
	};
	row.status = status;
	if (body.score !== undefined && row.score !== score && score > 0) {
		applyAura(
			user,
			auraRating({ ledger: auraLedger(user.id), animeId: String(row.anime_id), at: now })
		);
	}
	if (body.score !== undefined) row.score = score;
	if (body.progress !== undefined) {
		const total = episodesFor(resolveAnime(animeId) ?? ({ episodes: [] } as never)).length;
		row.progress = Math.max(0, Math.min(total || 100000, Number(body.progress) || 0));
	}
	if (body.notes !== undefined) row.notes = String(body.notes).slice(0, 2000);
	if (body.rewatch_count !== undefined)
		row.rewatch_count = Math.max(0, Number(body.rewatch_count) || 0);
	row.updated_at = now;
	if (!existing) {
		store.watchlist.push(row);
		applyAura(
			user,
			auraWatchlist({ ledger: auraLedger(user.id), animeId: String(row.anime_id), at: now })
		);
	}
	if (status === 'Completed' && existing?.status !== 'Completed') {
		const hasHistory = store.progress.some(
			(p) => p.user_id === user.id && p.anime_id === String(row.anime_id)
		);
		applyAward(
			user,
			completionAward({
				ledger: awardLedger(user.id),
				animeId: String(row.anime_id),
				hasHistory,
				at: now
			})
		);
	}
	save();
	return ok({ success: true, entry: watchlistEntry(row), rewatchCount: row.rewatch_count });
};

const watchlistPatch: Handler = async (ctx) => {
	const user = authed(ctx);
	const animeId = ctx.params.anime_id ?? ctx.params.slug ?? '';
	const body = await ctx.request.json().catch(() => ({}));
	const row = db().watchlist.find((w) => w.user_id === user.id && w.anime_id === animeId);
	if (!row) return json({ success: false, message: 'not in watchlist' }, { status: 404 });
	if (body.status !== undefined || body.folder !== undefined)
		row.status = asStatus(body.status ?? body.folder);
	if (body.score !== undefined) row.score = Math.max(0, Math.min(10, Number(body.score) || 0));
	if (body.progress !== undefined) row.progress = Math.max(0, Number(body.progress) || 0);
	if (body.notes !== undefined) row.notes = String(body.notes).slice(0, 2000);
	row.is_private = false;
	if (body.rewatch_count !== undefined)
		row.rewatch_count = Math.max(0, Number(body.rewatch_count) || 0);
	row.updated_at = new Date().toISOString();
	save();
	return ok({ success: true, entry: watchlistEntry(row) });
};

const watchlistRemove: Handler = (ctx) => {
	const user = authed(ctx);
	const animeId =
		ctx.url.searchParams.get('anime_id') ?? ctx.params.anime_id ?? ctx.params.slug ?? '';
	db().watchlist = db().watchlist.filter((w) => !(w.user_id === user.id && w.anime_id === animeId));
	save();
	return ok({ success: true });
};

/** Public view used by /@username; 403 when the owner keeps the list private. */
const publicOwner = (ctx: { params: Record<string, string> }) => {
	const username = (ctx.params.slug ?? ctx.params.username ?? '').replace(/^@/, '');
	return db().users.find((u) => u.username.toLowerCase() === username.toLowerCase());
};

const acceptedFriends = (a: string, b: string) =>
	db().friendships.some(
		(f) =>
			f.status === 'accepted' &&
			((f.from_id === a && f.to_id === b) || (f.from_id === b && f.to_id === a))
	);

/**
 * Who may see a member's lists. The per-row `is_private` flag is the oldest layer;
 * the Preferences tiers sit on top of it, and `friends` means an accepted request.
 */
const canSee = (
	owner: User,
	viewerId: string | undefined,
	key: 'watchlistVisibility' | 'watchingVisibility'
) => {
	if (key === 'watchlistVisibility') return true;
	if (viewerId && viewerId === owner.id) return true;
	if (owner.isPrivate) return false;
	const tier = owner.settings?.[key] ?? 'private';
	if (tier === 'public') return true;
	if (tier === 'friends') return Boolean(viewerId && acceptedFriends(owner.id, viewerId));
	return false;
};

const viewerOf = (ctx: Ctx): string | undefined => viewerId(ctx) ?? undefined;

const publicWatchlist: Handler = (ctx) => {
	const owner = publicOwner(ctx);
	if (!owner) return json({ error: 'User not found' }, { status: 404 });
	const viewerId = viewerOf(ctx);
	if (!canSee(owner, viewerId, 'watchlistVisibility')) {
		return json(
			{
				error:
					owner.settings?.watchlistVisibility === 'friends'
						? "This user's watchlist is friends-only"
						: "This user's watchlist is private"
			},
			{ status: 403 }
		);
	}
	const rows = db().watchlist.filter((w) => w.user_id === owner.id);
	const payload = watchlistPayload(rows, ctx.url) as Record<string, unknown>;
	// The profile reads `data` + `folderCounts`; the full `watchlist` copy doubled
	// the payload for a 253-row library.
	delete payload.watchlist;
	delete payload.folders;
	delete payload.statuses;
	return ok(payload);
};

/**
 * The counts a profile can show without saying what was watched.
 *
 * Everything here is arithmetic over rows the account already owns: how many
 * episodes it has opened, on how many separate days, how many titles sit in each
 * list status, and the mean of the scores it gave. Nothing is estimated, and a
 * profile with no rows reports zeroes rather than a made-up figure.
 */
const publicStats: Handler = (ctx) => {
	const owner = publicOwner(ctx);
	if (!owner) return json({ error: 'User not found' }, { status: 404 });
	const viewerId = viewerOf(ctx);
	if (!canSee(owner, viewerId, 'watchlistVisibility')) {
		return json({ error: "This user's lists are private" }, { status: 403 });
	}
	const own = (t: { user_id: string; is_private?: boolean }) =>
		t.user_id === owner.id && (viewerId === owner.id || !t.is_private);

	const progress = db().progress.filter(own);
	const list = db().watchlist.filter(own);
	const days = new Set(progress.map((row) => String(row.updated_at).slice(0, 10)));
	const scored = list.filter((row) => Number(row.score) > 0);
	const mean = scored.length
		? Math.round((scored.reduce((sum, row) => sum + Number(row.score), 0) / scored.length) * 10) /
			10
		: null;
	const count = (status: string) =>
		list.filter((row) => String(row.status ?? '').toLowerCase() === status.toLowerCase()).length;

	return ok({
		episodesWatched: progress.length,
		daysWatched: days.size,
		meanScore: mean,
		titlesScored: scored.length,
		inList: {
			watching: count('Watching') + count('Rewatching'),
			completed: count('Completed'),
			planned: count('Planning'),
			paused: count('Paused'),
			dropped: count('Dropped'),
			total: list.length
		}
	});
};

const publicXp: Handler = (ctx) => {
	const owner = publicOwner(ctx);
	if (!owner) return json({ error: 'User not found' }, { status: 404 });
	const { level, into } = levelFromXp(owner.xp);
	return ok({
		bestStreak: owner.streak ?? 0,
		level,
		maxLevel: MAX_LEVEL,
		streakDays: owner.streak ?? 0,
		xp: owner.xp,
		xpIntoLevel: into,
		xpLevelCost: xpForLevel(level)
	});
};

/**
 * The dated trace, one page at a time. `before` is the timestamp of the oldest
 * row already on screen, so paging never repeats a row that arrived between two
 * requests. Counts live on the page itself; this endpoint is the feed only.
 */
const publicActivity: Handler = (ctx) => {
	const owner = publicOwner(ctx);
	if (!owner) return json({ error: 'User not found' }, { status: 404 });
	const viewerId = viewerOf(ctx);
	if (!canSee(owner, viewerId, 'watchlistVisibility')) {
		return json({ error: "This user's activity is private" }, { status: 403 });
	}
	const limit = Math.max(1, Math.min(50, pageLimit(ctx.url.searchParams.get('limit'), 5) || 5));
	const before = ctx.url.searchParams.get('before') ?? undefined;
	return ok(activityFeed(owner, limit, before));
};

const publicCard: Handler = (ctx) => {
	const owner = publicOwner(ctx);
	if (!owner) return json({ error: 'User not found' }, { status: 404 });
	const level = levelFromXp(owner.xp).level;
	return ok({
		status: 'issued',
		username: owner.username,
		level,
		tier: tierFor(level).id,
		issuedAt: owner.created_at
	});
};

const publicProfile: Handler = (ctx) => {
	const owner = publicOwner(ctx);
	if (!owner) return json({ error: 'User not found' }, { status: 404 });
	const rows = db().watchlist.filter((w) => w.user_id === owner.id);
	const counts = {
		completed: rows.filter((r) => r.status === 'Completed').length,
		watching: rows.filter((r) => r.status === 'Watching' || r.status === 'Rewatching').length,
		planning: rows.filter((r) => r.status === 'Planning').length
	};
	const { level, into } = levelFromXp(owner.xp);
	return ok({
		success: true,
		user: publicUser(owner),
		rank: rankFor(level),
		title: titleFor(level),
		tier: tierFor(level),
		xp: { level, into, need: xpForLevel(level), maxLevel: MAX_LEVEL },
		counts,
		friends: db().friendships.filter(
			(f) => (f.from_id === owner.id || f.to_id === owner.id) && f.status === 'accepted'
		).length,
		followers: (db().follows ?? []).filter((f) => f.following_id === owner.id).length,
		following: (db().follows ?? []).filter((f) => f.follower_id === owner.id).length,
		favorites: (db().favorites ?? [])
			.filter((f) => f.user_id === owner.id)
			.sort((a, b) => a.position - b.position)
			.map((f) => ({ anilist_id: f.anilist_id, title: f.title, cover: f.cover })),
		shards: owner.shards?.total ?? 0,
		credits: owner.selenite,
		private: owner.isPrivate
	});
};

const listsIndex: Handler = (ctx) => {
	const user = authed(ctx);
	const animeId = ctx.url.searchParams.get('anime_id');
	return ok({
		success: true,
		lists: db()
			.lists.filter((l) => l.user_id === user.id)
			.map((l) => ({
				listId: l.id,
				name: l.name,
				isPublic: l.is_public,
				itemCount: l.anime_ids.length,
				contains: animeId ? l.anime_ids.includes(animeId) : false
			}))
	});
};

const listCreate: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	const name = String(body.name ?? '')
		.trim()
		.slice(0, 60);
	if (!name) return json({ success: false, message: 'Name required' }, { status: 400 });
	const store = db();
	if (store.lists.some((l) => l.user_id === user.id && l.name.toLowerCase() === name.toLowerCase()))
		return json(
			{ success: false, message: 'You already have a folder with that name' },
			{ status: 409 }
		);
	const list = {
		id: uid(),
		user_id: user.id,
		name,
		is_public: body.isPublic !== false,
		anime_ids: [] as string[],
		created_at: new Date().toISOString()
	};
	store.lists.push(list);
	save();
	return ok({
		success: true,
		listId: list.id,
		name: list.name,
		isPublic: list.is_public,
		itemCount: 0,
		contains: false
	});
};

const listItems: Handler = async (ctx) => {
	const user = authed(ctx);
	const listId = ctx.params.listId ?? ctx.params.slug ?? '';
	const list = db().lists.find((l) => l.id === listId && l.user_id === user.id);
	if (!list) return json({ success: false, message: 'Folder not found' }, { status: 404 });
	const body = await ctx.request.json().catch(() => ({}));
	const animeId = String(
		body.anime_id ?? body.animeId ?? ctx.url.searchParams.get('anime_id') ?? ''
	);
	if (!animeId) return json({ success: false, message: 'anime_id required' }, { status: 400 });
	if (ctx.request.method === 'DELETE')
		list.anime_ids = list.anime_ids.filter((id) => id !== animeId);
	else if (!list.anime_ids.includes(animeId)) list.anime_ids.push(animeId);
	save();
	return ok({
		success: true,
		itemCount: list.anime_ids.length,
		contains: list.anime_ids.includes(animeId)
	});
};

const listDetail: Handler = (ctx) => {
	const user = authed(ctx);
	const list = db().lists.find(
		(l) => l.id === (ctx.params.slug ?? ctx.params.listId ?? '') && l.user_id === user.id
	);
	if (!list) return json({ success: false, message: 'Folder not found' }, { status: 404 });
	const items = list.anime_ids
		.map((id) => resolveAnime(id))
		.filter((anime): anime is NonNullable<typeof anime> => Boolean(anime))
		.map((anime) => cardShape(anime));
	return ok({
		success: true,
		list: {
			listId: list.id,
			name: list.name,
			isPublic: list.is_public,
			itemCount: list.anime_ids.length,
			createdAt: list.created_at
		},
		items
	});
};

const listUpdate: Handler = async (ctx) => {
	const user = authed(ctx);
	const list = db().lists.find(
		(l) => l.id === (ctx.params.slug ?? ctx.params.listId ?? '') && l.user_id === user.id
	);
	if (!list) return json({ success: false, message: 'Folder not found' }, { status: 404 });
	if (ctx.request.method === 'DELETE') {
		db().lists = db().lists.filter((l) => l !== list);
		save();
		return ok({ success: true });
	}
	const body = await ctx.request.json().catch(() => ({}));
	if (body.name !== undefined) {
		const name = String(body.name).trim().slice(0, 60);
		if (!name) return json({ success: false, message: 'Name required' }, { status: 400 });
		list.name = name;
	}
	if (body.isPublic !== undefined) list.is_public = Boolean(body.isPublic);
	save();
	return ok({
		success: true,
		list: {
			listId: list.id,
			name: list.name,
			isPublic: list.is_public,
			itemCount: list.anime_ids.length
		}
	});
};

const deleteContinue: Handler = (ctx) => {
	const user = authed(ctx);
	const id = ctx.url.searchParams.get('id');
	db().progress = db().progress.filter((p) => !(p.user_id === user.id && p.id === id));
	save();
	return ok({ success: true });
};

const skipTimes: Handler = async (ctx) => {
	const mal = ctx.url.searchParams.get('mal');
	const ep = ctx.url.searchParams.get('ep') ?? '1';
	const dur = Number(ctx.url.searchParams.get('dur') ?? 0) || 0;
	const { skipTimesFor } = await import('./skip-times');
	const spans = await skipTimesFor(mal, ep, dur);
	return ok({ success: true, ...spans });
};

const watchData: Handler = async (ctx) => {
	// The watch route only addresses ids that carry the catalog suffix; anything
	// else is reported by the page as an unknown title, exactly like upstream.
	if (!/-[a-z0-9]{6}$/i.test(String(ctx.params.slug ?? '')))
		return json({ error: 'could not extract anime ID from identifier' }, { status: 400 });
	// Titles outside the 292-row snapshot are synthesised from the search catalogue,
	// so the watch page has to read the same source the detail page does.
	const t0 = Date.now();
	const tCatalog = Date.now();
	const anime = resolveAnime(ctx.params.slug) ?? animeFor(ctx.params.slug) ?? undefined;
	if (!anime) {
		await initStore();
		return ok({ success: true, anime: null, episodes: [], servers: [], subtitles: [] });
	}
	const eps = episodesFor(anime);
	// The counter is the number of rows this list marks as dubbed, so the header and
	// the per-episode badges cannot disagree.
	const dubTotal = eps.filter((e) => e.dub).length;
	const user = currentUser(ctx.cookies)?.user;
	const lang = ctx.url.searchParams.get('lang') === 'dub' ? 'dub' : 'sub';
	const requested = ctx.params.episode ?? ctx.url.searchParams.get('ep');
	// Pins live in their own table, so the read does not need the document. Starting it
	// before the store loads makes a cold isolate pay the Postgres handshake once, in
	// parallel with the document read, instead of twice in series.
	const earlyDeadline = <T>(work: Promise<T>, ms: number) =>
		Promise.race([work, new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]);
	/**
	 * The row if the database answers in time, the colo's copy otherwise. A document that
	 * ships no server at all because one query was slow is worse than one that names the
	 * providers this colo saw a minute ago: the page would then fill the menu itself.
	 */
	const pinForDocument = (key: string) =>
		earlyDeadline(readPinFresh(key), 2500).then(async (fresh) => fresh ?? (await readPin(key)));
	const earlyEp =
		requested && requested !== 'latest' ? String(requested) : String(eps[0]?.episode_id ?? '1');
	const earlyNumber = Number(eps.find((e) => String(e.episode_id) === earlyEp)?.number ?? earlyEp);
	const earlyPins = Promise.all([
		pinForDocument(pinKey(String(anime.anime_id), earlyNumber, 'sub')),
		pinForDocument(pinKey(String(anime.anime_id), earlyNumber, 'dub'))
	]).catch(() => [null, null] as [null, null]);
	const tHydrate = Date.now();
	await initStore();
	const hydrate = Date.now() - tHydrate;
	// No episode in the URL means "resume": the newest progress row wins, and a
	// viewer with no history starts at the first episode. `ep=latest` follows the
	// airing order, which is what the "latest episode" cards link to.
	const resume = user
		? db()
				.progress.filter((p) => p.user_id === user.id && p.anime_id === anime.anime_id)
				.sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0]
		: undefined;
	const ep =
		requested === 'latest'
			? String(eps.at(-1)?.episode_id ?? '1')
			: (requested ?? resume?.episode_id ?? String(eps[0]?.episode_id ?? '1'));
	const settings = user?.settings;
	const card = cardShape(anime);
	const episode =
		eps.find((e) => String(e.episode_id) === String(ep)) ??
		eps.find((e) => Number(e.number) === Number(ep)) ??
		eps[0];
	const episodeNumber = episode?.number ?? Number(ep);
	const uploaded = await serversFor(card.anime_id, episodeNumber, lang);
	// The pins are what make the menu instant: the sweep already asked both languages
	// for this episode, so the buttons and the first source ride along in the document
	// instead of waiting for a resolve the viewer would watch spin. Uploads still win,
	// because they are the operator's own copy.
	let servers = uploaded;
	const tPin = Date.now();
	if (!uploaded.length) {
		// The read started before the store loaded, so it is already in flight. Only a
		// resume that moved the episode pays a second round trip.
		const [subPin, dubPin] =
			episodeNumber === earlyNumber
				? await earlyPins
				: await Promise.all([
						pinForDocument(pinKey(String(card.anime_id), episodeNumber, 'sub')),
						pinForDocument(pinKey(String(card.anime_id), episodeNumber, 'dub'))
					]);
		const pinned = [
			...((subPin?.servers ?? []) as typeof uploaded),
			...((dubPin?.servers ?? []) as typeof uploaded)
		];
		if (pinned.length) servers = pinned;
	}
	// A sweep that served one encode stores it under both audio keys, and a host re-signs
	// the same playlist on every ask: the payload carries each file once, so a client never
	// sees one source offered twice, or a dub that is really the sub. A provider that answers
	// for both tracks is then named once, with its dub kept on the same entry, so the list a
	// client reads carries no repeated provider.
	servers = mergeTracks(dedupeTracks(servers as typeof servers));
	// Both tracks are numbered from their own list, so a dub row can read the same slot as a
	// sub row while pointing at another host. The card draws them side by side, so a dub takes
	// the next free name instead of repeating one.
	// Slot names come from the row's place in the provider order, not from the ids the
	// providers hand back: those differ per episode, which is how the same dub source read
	// HD-5 on one episode and HD-3 on the next. Dubs keep the four names after the
	// subtitle block and subtitles skip past them, so a chip means the same source on
	// every episode.
	// The ladder is sorted by provider preference first: providers answer in whichever
	// order they finish, so numbering by arrival read one way cold and another after a click.
	servers = sortServerRows(
		servers as { id: string; label: string; provider?: string | null }[],
		PROVIDERS
	) as typeof servers;
	for (const row of servers) {
		const dub = (row as { dub?: { id: string; label: string; provider?: string | null } }).dub;
		if (dub) (row as { dub?: unknown }).dub = sortServerRows([dub], PROVIDERS)[0];
	}
	const dubCount = servers.filter((row) => (row as { dub?: unknown }).dub).length;
	// Two names stay reserved for dubs even on an episode without one, so a subtitle chip
	// keeps its number whether or not this episode has a dub row.
	const reserved = Math.max(2, dubCount);
	const dubSlots = SLOTS.slice(4, 4 + reserved);
	// The same numbering rule the resolve endpoint uses, so a chip means one source here
	// too: a provider keeps its own slots and a host that did not answer leaves a hole.
		servers = numberServerRows(
			servers as unknown as {
				id: string;
				label: string;
				provider?: string | null;
				language?: string | null;
			}[],
			// Numbered by the row's own track, so a document that ships both audio rows names
			// them the way the resolve endpoint does: subtitles first, dubs on the next slots.
			undefined,
			PROVIDERS
		) as typeof servers;
	// Pins outlive the secret that signed them, so every relay URL is re-signed here.
	servers = resignRows(servers as unknown as { hls?: string }[]) as typeof servers;
	for (const row of servers) {
		const dub = (row as { dub?: { hls?: string } }).dub;
		if (dub) (row as { dub?: unknown }).dub = resignRow(dub);
	}
	let dubIndex = 0;
	for (const row of servers) {
		const dub = (row as { dub?: { id?: string } }).dub;
		if (!dub) continue;
		const slot = dubSlots[dubIndex++];
		if (slot) dub.id = slot;
	}
	const links = (animeFor(card.anime_id)?.external_links ?? anime.external_links ?? []) as {
		site?: string;
		url?: string;
		type?: string;
	}[];
	return ok({
		success: true,
		subbed: eps.length,
		// The card shape drops the counters; the servers card needs the dub count to
		// know whether a DUB row exists at all.
		// Skip spans are keyed by MAL id, which the card shape drops.
		anime: { ...card, subbed: eps.length, dubbed: dubTotal, mal_id: (anime as any).mal_id ?? null },
		episode,
		episodes: eps,
		// Nothing plays unless the operator uploaded it (or STREAM_DEMO=1); the
		// page offers the official provider links instead of a fake video.
		hls: servers[0]?.hls ?? '',
		hlsFallback: '',
		embed: null,
		availability: availabilityFor(links),
		watching: watchingTitle(anime.anime_id),
		servers,
		subtitles: [
			{ lang: 'en', label: 'English', default: true, font: 'Inter' },
			{ lang: 'ja', label: '日本語', default: false, font: 'Noto Sans JP' }
		],
		settings: settings ?? defaultSettings(),
		next_airing: nextAiring(card.anime_id),
		studios: animeFor(card.anime_id)?.studios ?? [],
		start_date: animeFor(card.anime_id)?.start_date ?? null,
		relations: animeFor(card.anime_id)?.relations ?? [],
		next: eps.find((e) => e.number === Number(ep) + 1) ?? null,
		prev: eps.find((e) => e.number === Number(ep) - 1) ?? null,
		// Episode numbers the viewer has finished, so the list can dim them.
		watched: watchedEpisodes(anime.anime_id, user),
		// Phase costs for a speed probe: the catalog lookup and the pin read are the
		// only two pieces of work between the request and a playable answer.
		timing: { hydrate, catalog: tPin - tCatalog, pin: Date.now() - tPin }
	});
};

/** Episodes whose saved position reached the end, as episode numbers. */
function watchedEpisodes(animeId: string, user: User | null | undefined): number[] {
	if (!user) return [];
	const numbers = new Set<number>();
	for (const row of db().progress) {
		if (row.user_id !== user.id || row.anime_id !== animeId) continue;
		const fraction = row.duration > 0 ? row.current_time / row.duration : 0;
		if (fraction >= 0.9) numbers.add(Number(row.episode_id));
	}
	return [...numbers].filter((n) => Number.isFinite(n));
}

/* ------------------------------------------------------------- community -- */

const postCover = (p: { title: string; media?: { url: string }[] }) => {
	const image = p.media?.find((m) => m.url);
	if (image) return image.url;
	const label = p.title.length > 52 ? `${p.title.slice(0, 51)}…` : p.title;
	const svg =
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400">' +
		'<rect width="600" height="400" fill="#1a1a1a"/>' +
		'<text x="300" y="200" fill="#666" font-family="Arial,Helvetica,sans-serif" ' +
		`font-size="${p.title.length <= 24 ? 44 : 20}" font-weight="700" ` +
		'text-anchor="middle" dominant-baseline="middle">' +
		`${label.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text></svg>`;
	return `data:image/svg+xml,${encodeURIComponent(svg.toWellFormed())}`;
};

/**
 * A thread can belong to a title: the reference detail page lists the threads filed
 * against that anime. The slug is resolved through the catalogue rather than trusted
 * from the body, so a row cannot point at a title that does not exist.
 */
function animeAttachment(raw: unknown) {
	const slug = String(raw ?? '').trim();
	if (!slug) return null;
	const anime = animeFor(slug) as any;
	if (!anime) return null;
	return {
		id: Number(anime.anilist_id ?? anime.id ?? 0),
		slug,
		title: String(anime.title?.user_preferred ?? anime.title?.romaji ?? slug),
		cover: String(anime.cover_image?.large ?? anime.cover_image?.extra_large ?? ''),
		year: Number(anime.season_year ?? 0) || undefined,
		genres: Array.isArray(anime.genres) ? anime.genres.slice(0, 4) : []
	};
}

const postShape = (
	p: (typeof db)['prototype'] extends never ? never : ReturnType<typeof db>['posts'][number],
	viewer: string | null = null
) => {
	const author = db().users.find((u) => u.id === p.user_id);
	return {
		id: p.id,
		title: p.title,
		content: p.content,
		author: author?.username ?? 'deleted',
		author_display_name: author?.display_name ?? author?.username ?? 'deleted',
		author_id: p.user_id,
		author_avatar: avatarOf(author),
		author_frame: author?.avatarFrame ?? '',
		author_effect: author?.profileEffect ?? '',
		author_plate: author?.nameplate ?? '',
		author_aura: author?.level ?? 1,
		author_level: author?.level ?? 1,
		author_rn_class: plateClass(author?.nameplate),
		author_rn_color: author?.rn_color ?? '',
		author_rn_delay: plateDelay(author?.username),
		author_rt_class: author?.rt_class ?? '',
		author_rt_color: author?.rt_color ?? '',
		author_rt_delay: author?.rt_delay ?? '',
		author_rt_title: author?.rt_title ?? '',
		content_html: p.content_html ?? '',
		cover: postCover(p),
		author_role: author?.role ?? 'User',
		author_donator: Boolean(
			(author as any)?.donator || ((author as any)?.shards?.donator_points ?? 0) > 0
		),
		category: p.category,
		category_id: p.category_id,
		flair: p.flair,
		votes: p.votes,
		user_vote: voteOf('post', p.id, viewer),
		comments: p.comments,
		views: p.views,
		viewed: false,
		time: timeAgo(p.created_at),
		created_at: p.created_at,
		pinned: p.pinned,
		locked: p.locked,
		spoiler: p.spoiler,
		slug: p.slug,
		media: p.media ?? [],
		anime: p.anime ?? null
	};
};

/**
 * One-off housekeeping for the demo deployment: drops accounts created while
 * testing the harness and everything they left behind. The catalogue and the
 * mirrored community posts are untouched.
 */
/**
 * Empty every collection that holds user activity and drop the mirrored
 * author accounts, so a fresh install only ever shows what its own users
 * create. Accounts people signed up with are kept.
 */
const resetContent: Handler = async (ctx) => {
	const expected = process.env.MAINTENANCE_TOKEN;
	if (!expected) throw error(503, 'MAINTENANCE_TOKEN is not set');
	const body = await ctx.request.json().catch(() => ({}) as Record<string, unknown>);
	const token = String((body as any)?.token ?? ctx.url.searchParams.get('token') ?? '');
	if (token !== expected) return json({ success: false, message: 'forbidden' }, { status: 403 });

	const store = db();
	const cleared = {
		posts: store.posts.length,
		comments: store.comments.length,
		chat: store.chat.length,
		notifications: store.notifications.length,
		friendships: store.friendships.length,
		messages: store.messages.length,
		rooms: store.rooms.length,
		watchlist: store.watchlist.length,
		progress: store.progress.length,
		tickets: store.tickets.length,
		requests: store.requests.length,
		shop_claims: store.shop_claims.length
	};

	store.posts = [];
	store.comments = [];
	store.chat = [];
	store.notifications = [];
	store.friendships = [];
	store.messages = [];
	store.rooms = [];
	store.watchlist = [];
	store.progress = [];
	store.tickets = [];
	store.requests = [];
	store.shop_claims = [];
	store.level_events = [];
	store.lists = [];
	store.sessions = [];

	for (const user of store.users) {
		user.xp = 0;
		user.level = 1;
		user.selenite = 0;
		user.seleniteEarned = 0;
		user.seleniteSpent = 0;
		user.streak = 0;
		user.last_claim = null;
		user.claimed_quests = [];
		user.badges = [];
	}

	save();
	return ok({ success: true, cleared, users_left: store.users.length });
};

const cleanupHandler: Handler = async (ctx) => {
	const expected = process.env.MAINTENANCE_TOKEN;
	if (!expected) throw error(503, 'MAINTENANCE_TOKEN is not set');
	const body = await ctx.request.json().catch(() => ({}) as Record<string, unknown>);
	const token = String((body as any)?.token ?? ctx.url.searchParams.get('token') ?? '');
	if (token !== expected) return json({ success: false, message: 'forbidden' }, { status: 403 });

	const store = db();
	const junk = new Set(['admin', 'test', 'tester', 'admin test']);
	const ids = new Set(
		store.users.filter((u) => junk.has(String(u.username ?? '').toLowerCase())).map((u) => u.id)
	);

	const removed = { users: ids.size, chat: 0, sessions: 0, posts: 0, comments: 0, messages: 0 };
	if (!ids.size) return ok({ success: true, removed });

	store.chat = (store.chat ?? []).filter((m: any) => {
		const hit = ids.has(m.user_id) || junk.has(String(m.username ?? '').toLowerCase());
		if (hit) removed.chat++;
		return !hit;
	});
	store.sessions = store.sessions.filter((s: any) => {
		const hit = ids.has(s.user_id);
		if (hit) removed.sessions++;
		return !hit;
	});
	store.posts = store.posts.filter((p: any) => {
		const hit = ids.has(p.user_id);
		if (hit) removed.posts++;
		return !hit;
	});
	store.comments = store.comments.filter((c: any) => {
		const hit = ids.has(c.user_id);
		if (hit) removed.comments++;
		return !hit;
	});
	store.messages = store.messages.filter((m: any) => {
		const hit = ids.has(m.from_id) || ids.has(m.to_id);
		if (hit) removed.messages++;
		return !hit;
	});
	store.notifications = store.notifications.filter((n: any) => !ids.has(n.user_id));
	store.friendships = store.friendships.filter(
		(f: any) => !ids.has(f.user_id) && !ids.has(f.friend_id)
	);
	store.progress = store.progress.filter((r: any) => !ids.has(r.user_id));
	store.watchlist = store.watchlist.filter((r: any) => !ids.has(r.user_id));
	store.users = store.users.filter((u) => !ids.has(u.id));
	save();

	return ok({ success: true, removed });
};

const topPosts: Handler = (ctx) => {
	const limit = pageLimit(ctx.url.searchParams.get('limit'), 5);
	const rank = (p: any) => (typeof p.top_order === 'number' ? p.top_order : 1e6);
	const live = [...db().posts].sort((a: any, b: any) => rank(a) - rank(b) || b.votes - a.votes);
	const rows = live.map((p) => postShape(p, viewerId(ctx)));
	return ok({
		posts: rows.slice(0, limit),
		window: ctx.url.searchParams.get('window') ?? '48h'
	});
};

const COMMUNITY_CATEGORIES = [
	{ slug: 'all', name: 'All', icon: 'layers' },
	{ slug: 'general', name: 'General', icon: 'message-circle' },
	{ slug: 'anime', name: 'Anime', icon: 'tv' },
	{ slug: 'manga', name: 'Manga', icon: 'book-open' },
	{ slug: 'recommendations', name: 'Recommendations', icon: 'sparkles' },
	{ slug: 'news', name: 'News', icon: 'newspaper' }
];

const communityCategories: Handler = () => ok({ categories: COMMUNITY_CATEGORIES });

const communityStats: Handler = async () => {
	const data = db();
	// `sessions` in the document only ever carries the moment a session was created, so
	// a member who is reading right now looked offline ten minutes later. The session
	// table's `last_seen` is the heartbeat the online counter actually needs.
	const online = await onlineMembers();
	if (online !== null) return ok({ online_count: online, members: data.users.length });
	const cutoff = Date.now() - 10 * 60 * 1000;
	const recent = new Set(
		data.sessions
			.filter((s: any) => new Date(s.updated_at ?? s.created_at ?? 0).getTime() > cutoff)
			.map((s: any) => s.user_id ?? s.userId)
	);
	return ok({ online_count: recent.size, members: data.users.length });
};

const communityTrending: Handler = (ctx) => {
	const limit = pageLimit(ctx.url.searchParams.get('limit'), 5);
	const rows = [...db().posts]
		.sort((a, b) => b.votes - a.votes)
		.slice(0, limit)
		.map((p) => postShape(p, viewerId(ctx)))
		.map((post) => ({ ...post, cover: post.cover || postCover(post as any) }));
	return ok({ posts: rows });
};

/** Votes and replies weighted against age, so a fresh thread outranks a stale hit. */
const hotness = (p: { votes: number; comments: number; created_at: string }) => {
	const hours = Math.max(1, (Date.now() - +new Date(p.created_at)) / 3_600_000);
	return (p.votes * 2 + p.comments * 3) / Math.pow(hours + 2, 1.5);
};

const listPosts: Handler = (ctx) => {
	const perPage = pageLimit(ctx.url.searchParams.get('limit'), 16);
	const requestedPage = Math.max(1, Number(ctx.url.searchParams.get('page') ?? 1) || 1);
	// The feed scrolls by offset, so offsets are what it asks for; a page number is
	// still accepted for links that only know that. Reading only `page` made every
	// "load more" hand back page one again.
	const offset = Math.max(
		0,
		Number(ctx.url.searchParams.get('offset') ?? (requestedPage - 1) * perPage) || 0
	);
	const sort = ctx.url.searchParams.get('sort') ?? 'new';
	const category = ctx.url.searchParams.get('category') ?? '';
	// A title's own page asks for the threads filed against it, and the board's
	// "discuss this anime" link asks for the same list.
	const anime = ctx.url.searchParams.get('anime') ?? ctx.url.searchParams.get('discuss');
	const byAge = (
		a: ReturnType<typeof db>['posts'][number],
		b: ReturnType<typeof db>['posts'][number]
	) => +new Date(b.created_at) - +new Date(a.created_at);
	const ORDER: Record<
		string,
		(a: ReturnType<typeof db>['posts'][number], b: ReturnType<typeof db>['posts'][number]) => number
	> = {
		new: byAge,
		top: (a, b) => b.votes - a.votes || b.comments - a.comments || byAge(a, b),
		// Hacker-News style decay, so a thread with a burst of votes yesterday does not
		// outrank one being read today.
		hot: (a, b) => hotness(b) - hotness(a),
		old: (a, b) => byAge(b, a)
	};
	const live = [...db().posts]
		.filter((p) => !anime || p.anime?.slug === anime)
		.filter((p) => !category || category === 'all' || p.category === category)
		.sort((a, b) => Number(b.pinned) - Number(a.pinned) || (ORDER[sort] ?? byAge)(a, b));
	const all = live.map((p) => postShape(p, viewerId(ctx)));
	return ok({
		hasMore: offset + perPage < all.length,
		posts: all.slice(offset, offset + perPage),
		total: all.length,
		page: Math.floor(offset / perPage) + 1,
		limit: perPage,
		offset,
		totalPages: Math.max(1, Math.ceil(all.length / perPage)),
		sort
	});
};

const getPost: Handler = async (ctx) => {
	const find = () => db().posts.find((p) => p.slug === ctx.params.slug || p.id === ctx.params.slug);
	let post = find();
	if (!post) {
		// A thread opened right after it was created can land on an instance whose
		// copy predates it; one read of the committed row is cheaper than a 404.
		await readCommittedNow().catch(() => {});
		post = find();
	}
	if (!post) return json({ success: false }, { status: 404 });
	return ok({ success: true, post: postShape(post, viewerId(ctx)) });
};

const deletePost: Handler = async (ctx) => {
	const user = authed(ctx);
	// Delete against the committed row: a copy that predates another instance
	// makes the removal the one write that merger undoes.
	await readCommittedNow().catch(() => {});
	const store = db();
	const post = store.posts.find((p) => p.id === ctx.params.slug || p.slug === ctx.params.slug);
	if (!post) return json({ success: false, message: 'No such post' }, { status: 404 });
	const moderator = user.role !== 'User';
	if (post.user_id !== user.id && !moderator) {
		return json({ success: false, message: 'Not your post' }, { status: 403 });
	}
	// The comments and votes belong to the post, so they leave with it; a row that
	// outlives its thread would keep showing up in the profile and in search.
	const commentIds = new Set(
		store.comments
			.filter(
				(c) => c.target_type === 'post' && (c.target_id === post.id || c.target_id === post.slug)
			)
			.map((c) => c.id)
	);
	const removed = await mutateCommitted((doc) => {
		doc.posts = doc.posts.filter((row) => row.id !== post.id);
		doc.comments = doc.comments.filter((row) => !commentIds.has(row.id));
		doc.votes = (doc.votes ?? []).filter(
			(vote) =>
				!(vote.target_type === 'post' && vote.target_id === post.id) &&
				!(vote.target_type === 'comment' && commentIds.has(vote.target_id))
		);
	});
	if (!removed) {
		return json({ success: false, message: 'Could not delete that post' }, { status: 503 });
	}
	return ok({ success: true, deleted: post.id });
};

const editPost: Handler = async (ctx) => {
	const user = authed(ctx);
	const store = db();
	const post = store.posts.find((p) => p.id === ctx.params.slug || p.slug === ctx.params.slug);
	if (!post) return json({ success: false, message: 'No such post' }, { status: 404 });
	if (post.user_id !== user.id && user.role === 'User') {
		return json({ success: false, message: 'Not your post' }, { status: 403 });
	}
	const body = (await ctx.request.json().catch(() => ({}))) as {
		title?: string;
		content?: string;
		body?: string;
	};
	const title = typeof body.title === 'string' ? body.title.trim() : '';
	const content =
		typeof (body.content ?? body.body) === 'string' ? String(body.content ?? body.body).trim() : '';
	if (title.length < 3)
		return json({ success: false, message: 'Title is too short' }, { status: 400 });
	post.title = title;
	post.content = content || post.content;
	(post as any).edited_at = new Date().toISOString();
	save();
	return ok({ success: true, post: postShape(post, viewerId(ctx)) });
};

const postComments: Handler = (ctx) => {
	// A thread is read through the same assembly as every other target, so a
	// reply arrives under the row it answers instead of beside it.
	const id = db().posts.find((p) => p.slug === ctx.params.slug)?.id ?? ctx.params.slug;
	const page = Number(ctx.url.searchParams.get('page') ?? 1);
	return ok(
		commentsFor(
			'post',
			id,
			page,
			viewerId(ctx),
			ctx.url.searchParams.get('sort') ?? 'new',
			ctx.url.searchParams.get('commentId') ?? '',
			ctx.url.searchParams.get('parentId') ?? ''
		)
	);
};

const communityName = (raw: unknown): string => {
	const value = String(raw ?? 'General').trim();
	const bySlug: Record<string, string> = {
		general: 'General',
		news: 'News',
		recommendations: 'Recommendations',
		'art-media': 'Art & Media',
		discussion: 'Discussion',
		'help-support': 'Help & Support',
		feedback: 'Feedback'
	};
	const key = value.toLowerCase();
	return bySlug[key] ?? value;
};

const createPost: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	const title = String(body.title ?? '').trim();
	const content = String(body.content ?? '').trim();
	if (title.length < 3 || content.length < 3) {
		return json({ success: false, message: 'Title and body are required' }, { status: 400 });
	}
	const slug = `${title
		.toLowerCase()
		.replace(/[^\w\s-]/g, '')
		.trim()
		.replace(/\s+/g, '-')
		.slice(0, 48)}-${uid(3)}`;
	const category = communityName(body.category);
	const post = {
		id: uid(),
		title,
		content,
		category,
		category_id: 1,
		flair: String(body.flair ?? category),
		user_id: user.id,
		votes: 0,
		comments: 0,
		views: 0,
		created_at: new Date().toISOString(),
		pinned: false,
		locked: false,
		spoiler: Boolean(body.spoiler) || /\|\|[\s\S]*\|\|/.test(content),
		images: Array.isArray(body.images) ? body.images : [],
		anime: animeAttachment(body.anime),
		slug
	};
	db().posts.push(post);
	applyAward(
		user,
		socialAward({
			ledger: awardLedger(user.id),
			id: post.id,
			kind: 'post',
			length: content.length,
			level: user.level,
			at: post.created_at
		})
	);
	applyAura(user, auraPost({ ledger: auraLedger(user.id), id: post.id, at: post.created_at }));
	save();
	return ok({ success: true, post: postShape(post, viewerId(ctx)) });
};

const unreadCommunity: Handler = () =>
	ok({ unread_count: db().comments.filter((c) => !c.hidden).length });
const markCommunityRead: Handler = () => ok({ success: true });

/* --------------------------------------------------------------- comments -- */

const commentEdit: Handler = async (ctx) => {
	const user = authed(ctx);
	const row = db().comments.find((c) => c.id === (ctx.params.id ?? ctx.params.slug));
	if (!row) throw error(404, 'Comment not found');
	if (row.deleted_at) throw error(400, 'Comment was deleted');
	if (row.user_id !== user.id && user.role === 'User') throw error(403, 'Not your comment');
	const body = (await ctx.request.json().catch(() => ({}))) as { body?: string };
	const text = String(body.body ?? '').trim();
	if (!text) throw error(400, 'Comment cannot be empty');
	row.body = text;
	row.edited_at = new Date().toISOString();
	save();
	return ok({ success: true, comment: commentShape(row, viewerId(ctx)) });
};

const commentDelete: Handler = (ctx) => {
	const user = authed(ctx);
	const store = db();
	const idx = store.comments.findIndex((c) => c.id === (ctx.params.id ?? ctx.params.slug));
	if (idx < 0) throw error(404, 'Comment not found');
	const row = store.comments[idx];
	if (row.user_id !== user.id && user.role === 'User') throw error(403, 'Not your comment');
	// Deleting a comment deletes the thread under it. Leaving a tombstone kept the
	// page honest about the replies but left the author's words half-present, and the
	// reply authors were the ones asking for the whole branch to go.
	const doomed = new Set<string>([row.id]);
	let grew = true;
	while (grew) {
		grew = false;
		for (const c of store.comments) {
			if (!doomed.has(c.id) && c.parent_id && doomed.has(c.parent_id)) {
				doomed.add(c.id);
				grew = true;
			}
		}
	}
	store.comments = store.comments.filter((c) => !doomed.has(c.id));
	store.votes = (store.votes ?? []).filter(
		(v) => !(v.target_type === 'comment' && doomed.has(v.target_id))
	);
	for (const c of store.comments) {
		if (c.parent_id && doomed.has(c.parent_id)) c.parent_id = null;
	}
	save();
	return ok({ success: true, deleted: true, removed: doomed.size });
};

/**
 * Rows come either from a local account or from an imported upstream thread,
 * which carries its author inline because that person never signed up here.
 */
const commentAuthor = (c: ReturnType<typeof db>['comments'][number]) => {
	const user = db().users.find((u) => u.id === c.user_id);
	const snap = c.author_snapshot;
	return {
		name: user?.username ?? snap?.username ?? 'deleted',
		id: c.user_id,
		avatar: user ? avatarOf(user) : snap?.avatar?.trim() || DEFAULT_AVATAR,
		frame: user?.avatarFrame ?? snap?.frame ?? '',
		plate: user?.nameplate ?? snap?.plate ?? '',
		level: user?.level ?? snap?.level ?? 1,
		role: user?.role ?? snap?.role ?? 'User'
	};
};

const commentShape = (
	c: ReturnType<typeof db>['comments'][number],
	viewer: string | null = null
) => {
	const author = commentAuthor(c);
	const deleted = Boolean(c.deleted_at);
	return {
		id: c.id,
		body: deleted ? '' : c.body,
		content: deleted ? '' : c.body,
		deleted,
		parent_id: c.parent_id,
		parentCommentId: c.parent_id ?? '',
		likes: c.likes,
		dislikes: c.dislikes ?? 0,
		user_like: voteOf('comment', c.id, viewer) === 1,
		isLiked: voteOf('comment', c.id, viewer) === 1,
		isUnliked: voteOf('comment', c.id, viewer) === -1,
		created_at: c.created_at,
		time: timeAgo(c.created_at),
		pinned: c.pinned,
		highlight: Boolean(c.pinned),
		hidden: c.hidden,
		spoiler: c.spoiler,
		edited: Boolean(c.edited_at),
		author: author.name,
		author_id: author.id,
		authorId: author.id,
		author_avatar: author.avatar,
		authorPfp: author.avatar,
		author_frame: author.frame,
		authorFrame: author.frame,
		author_effect: (author as any).effect ?? '',
		author_plate: author.plate,
		authorPlate: author.plate,
		author_level: author.level,
		author_role: author.role,
		author_donator: Boolean(
			(author as any)?.donator || ((author as any)?.shards?.donator_points ?? 0) > 0
		),
		reply_count: 0,
		replies: [] as unknown[]
	};
};

const COMMENT_SORTS = ['new', 'old', 'best', 'top'] as const;

/** Maps a row captured off an upstream thread (any target type) onto our shape. */
const commentsFor = (
	targetType: string,
	targetId: string,
	page = 1,
	viewer: string | null = null,
	sort = 'new',
	targetCommentId = '',
	parentId = ''
) => {
	const rows = db().comments.filter(
		// An imported row always names its author in the snapshot; a row with neither that
		// nor a local account has nobody to attribute it to, so it is not shown as a comment.
		(c) => c.target_type === targetType && c.target_id === targetId && !c.hidden && isAttributed(c)
	);
	const childrenOf = (id: string) => rows.filter((c) => c.parent_id === id);
	// A reply can be answered, so the thread under a root is a tree.
	// Flattening it would draw a grandchild beside its parent instead of under it.
	const treeOf = (id: string, seen = new Set<string>()): unknown[] =>
		childrenOf(id)
			.filter((child) => !seen.has(child.id))
			.map((child) => {
				seen.add(child.id);
				const replies = treeOf(child.id, seen);
				return { ...commentShape(child, viewer), reply_count: replies.length, replies };
			});
	// `parent_id` expands one comment's replies, which is how upstream serves them.
	if (parentId) {
		const thread = childrenOf(parentId);
		const slice = thread.slice((page - 1) * 15, page * 15);
		return {
			success: true,
			comments: slice.map((c) => commentShape(c, viewer)),
			total: thread.length,
			total_comments: rows.length,
			total_root_comments: rows.filter((c) => !c.parent_id).length,
			page,
			has_more: page * 15 < thread.length,
			sort: 'old',
			targetCommentId: parentId,
			totalPages: Math.max(1, Math.ceil(thread.length / 15))
		};
	}
	const roots = rows.filter((c) => !c.parent_id);
	const order = (COMMENT_SORTS as readonly string[]).includes(sort) ? sort : 'new';
	const sorted = [...roots].sort((a, b) => {
		if (Number(b.pinned) - Number(a.pinned)) return Number(b.pinned) - Number(a.pinned);
		if (order === 'old') return +new Date(a.created_at) - +new Date(b.created_at);
		if (order === 'best' || order === 'top')
			return b.likes - a.likes || +new Date(b.created_at) - +new Date(a.created_at);
		return +new Date(b.created_at) - +new Date(a.created_at);
	});
	const perPage = 15;
	const slice = sorted.slice((page - 1) * perPage, page * perPage);
	const comments = slice.map((c) => {
		const replies = treeOf(c.id);
		return { ...commentShape(c, viewer), reply_count: replies.length, replies };
	});
	return {
		success: true,
		comments,
		total: roots.length,
		total_comments: rows.length,
		total_root_comments: roots.length,
		page,
		has_more: page * perPage < roots.length,
		sort: order,
		targetCommentId,
		totalPages: Math.max(1, Math.ceil(roots.length / perPage))
	};
};

const episodeComments: Handler = (ctx) => {
	const key = `${ctx.params.slug}:${ctx.params.episode}`;
	const page = Number(ctx.url.searchParams.get('page') ?? 1);
	return ok(
		commentsFor(
			'episode',
			key,
			page,
			viewerId(ctx),
			ctx.url.searchParams.get('sort') ?? 'new',
			ctx.url.searchParams.get('target') ?? '',
			ctx.url.searchParams.get('parent_id') ?? ''
		)
	);
};

const animeComments: Handler = (ctx) => {
	const episode = ctx.url.searchParams.get('episode');
	const page = Number(ctx.url.searchParams.get('page') ?? 1);
	const key = episode ? `${ctx.params.slug}:${episode}` : ctx.params.slug;
	return ok(
		commentsFor(
			episode ? 'episode' : 'anime',
			key,
			page,
			viewerId(ctx),
			ctx.url.searchParams.get('sort') ?? 'new',
			ctx.url.searchParams.get('target') ?? '',
			ctx.url.searchParams.get('parent_id') ?? ''
		)
	);
};

/**
 * Alert everyone who keeps this show in a watchlist folder they asked to hear
 * about. `list_folder` rides along so the notification list re-checks the
 * preference at read time.
 */
const notifyWatchers = (actor: User, targetId: string, told: Set<string>) => {
	const animeId = animeOfTarget(targetId);
	const store = db();
	const anime = resolveAnime(animeId);
	for (const row of store.watchlist.filter((entry) => entry.anime_id === animeId)) {
		if (told.has(row.user_id)) continue;
		const watcher = store.users.find((entry) => entry.id === row.user_id);
		if (!watcher) continue;
		const folders = watcher.settings?.notifFolders ?? [];
		if (folders.length && !folders.includes(row.status)) continue;
		told.add(row.user_id);
		notify(
			watcher.id,
			'anime',
			`New comment on ${anime?.title?.english ?? anime?.title?.romaji ?? animeId}`,
			`${actor.username} commented on an episode on your list`,
			`/watch/${targetId}`,
			anime?.cover_image?.large ?? null,
			actor.id,
			row.status
		);
	}
};

/**
 * One comment can be worth several notifications: the post's author, everyone
 * watching the anime, the author of the comment being replied to, and anyone
 * named with @. A person who is two of those at once gets one notification, not
 * two, so every branch shares `told` and checks it before writing.
 */
/** A comment target as a link a reader can open. Posts route by slug, so the
 *  stored id is not enough on its own. */
const commentHref = (targetType: string, targetId: string): string => {
	if (targetType === 'post') {
		const post = db().posts.find((p) => p.id === targetId || p.slug === targetId);
		return `/community/${post?.slug ?? targetId}`;
	}
	if (targetType === 'news') return `/news/${targetId}`;
	const anime = resolveKey(targetId, resolveAnime);
	// A key no catalogue entry answers is not a link: a row that opens "Unknown
	// Title" is worse than one that stays plain text.
	if (!anime) return '';
	const episode = targetType === 'episode' ? String(targetId).split(':')[1] : '';
	return episode ? `/watch/${anime.anime_id}/${episode}` : `/watch/${anime.anime_id}`;
};

/**
 * One like per member per target: the author hears about the first one, and a
 * repeat like from the same member while the notice is still unread adds nothing.
 */
const notifyLike = (actor: User, targetType: 'post' | 'comment', targetId: string) => {
	const store = db();
	const ownerId =
		targetType === 'post'
			? store.posts.find((p) => p.id === targetId || p.slug === targetId)?.user_id
			: store.comments.find((c) => c.id === targetId)?.user_id;
	if (!ownerId || ownerId === actor.id) return;
	const href = commentHref(targetType, targetId);
	const dup = store.notifications.some(
		(n) =>
			n.user_id === ownerId &&
			n.actor_id === actor.id &&
			n.href === href &&
			n.title === 'New like' &&
			!n.read
	);
	if (dup) return;
	notify(
		ownerId,
		'community',
		'New like',
		`${actor.username} liked your ${targetType === 'post' ? 'post' : 'comment'}`,
		href,
		actor.pfp || null,
		actor.id
	);
};

const notifyCommentCreated = (
	actor: User,
	comment: { id: string; body: string; parent_id: string | null },
	targetId: string,
	targetType: string
) => {
	const told = new Set<string>([actor.id]);
	const isPost = targetType === 'post';
	const href = commentHref(targetType, targetId);
	const store = db();

	if (isPost) {
		const post = store.posts.find((p) => p.id === targetId);
		if (post && !told.has(post.user_id)) {
			told.add(post.user_id);
			notify(
				post.user_id,
				'community',
				'New comment',
				`${actor.username} replied to your post`,
				href,
				actor.pfp || null,
				actor.id
			);
		}
	} else {
		notifyWatchers(actor, targetId, told);
	}

	if (comment.parent_id) {
		const parent = store.comments.find((x) => x.id === comment.parent_id);
		if (parent && !told.has(parent.user_id)) {
			told.add(parent.user_id);
			notify(
				parent.user_id,
				'community',
				'New reply',
				`${actor.username} replied to your comment`,
				href,
				actor.pfp || null,
				actor.id
			);
		}
	}

	for (const name of mentionedUsernames(comment.body)) {
		const target = store.users.find((u) => u.username.toLowerCase() === name);
		if (!target || told.has(target.id)) continue;
		told.add(target.id);
		notify(
			target.id,
			'community',
			'Mention',
			`${actor.username} mentioned you in a comment`,
			href,
			actor.pfp || null,
			actor.id
		);
	}
};

/** `@name` as people type it; the caller resolves the name against real users. */
const mentionedUsernames = (body: string): string[] => {
	const names = new Set<string>();
	for (const match of body.matchAll(/@([A-Za-z0-9_.-]{2,32})/g)) names.add(match[1].toLowerCase());
	return [...names];
};

const postComment: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	const targetType = String(body.targetType ?? 'episode');
	const rawId = String(body.targetId ?? '');
	// A post thread is read under the post's id, so a write that names the slug has to
	// land on the same key or the comment is stored where nobody reads.
	const namedId =
		targetType === 'post'
			? (db().posts.find((p) => p.slug === rawId || p.id === rawId)?.id ?? rawId)
			: targetType === 'anime' || targetType === 'episode'
				? (resolveKey(rawId, resolveAnime)?.anime_id ?? rawId)
				: rawId;
	const targetId = commentTargetId(targetType, namedId, body.episode as string | number | null);
	if (!body.body || !rawId)
		return json({ success: false, message: 'Empty comment' }, { status: 400 });
	const c = {
		id: uid(),
		target_type: targetType as 'episode',
		target_id: targetId,
		user_id: user.id,
		body: String(body.body).slice(0, 4000),
		parent_id: body.parentId ? String(body.parentId) : null,
		likes: 0,
		created_at: new Date().toISOString(),
		pinned: false,
		hidden: false,
		spoiler: Boolean(body.spoiler)
	};
	db().comments.push(c);
	notifyCommentCreated(user, c, targetId, targetType);
	applyAward(
		user,
		socialAward({
			ledger: awardLedger(user.id),
			id: c.id,
			kind: 'comment',
			length: String(c.body ?? '').length,
			level: user.level,
			at: c.created_at
		})
	);
	applyAura(
		user,
		auraComment({
			ledger: auraLedger(user.id),
			id: c.id,
			length: String(c.body ?? '').length,
			at: c.created_at
		})
	);
	save();
	return ok({ success: true, comment: commentShape(c, viewerId(ctx)) });
};

/** Shared by the legacy `/anime/comment/like` shape (body id + like flag) and
 *  the path-based vote endpoint, so both keep the same counters. */
const commentVote = (c: CommentRow, userId: string, want: 1 | -1 | 0) => {
	const prev = voteOf('comment', c.id, userId);
	const { state } = applyVote('comment', c.id, userId, want);
	c.likes = nextLikeCount(c.likes, prev as Vote, state as Vote);
	if (state === 1 && prev !== 1) {
		const actor = db().users.find((u) => u.id === userId);
		if (actor) notifyLike(actor, 'comment', c.id);
	}
	const dislikes = (db().votes ?? []).filter(
		(v) => v.target_type === 'comment' && v.target_id === c.id && v.direction === -1
	).length;
	c.dislikes = dislikes;
	// Saved after both counters are set: the row that reaches the store is the one the
	// response describes, not the one before the dislike count was known.
	save();
	return { likes: c.likes, dislikes, state };
};

const likeComment: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	const c = db().comments.find((x) => x.id === body.id);
	if (!c) return json({ success: false }, { status: 404 });
	if (c.deleted_at)
		return json({ success: false, message: 'Comment was deleted' }, { status: 400 });
	const want =
		body.likeState === 'dislike' ? -1 : body.likeState === 'none' ? 0 : body.like === false ? 0 : 1;
	const { likes, dislikes, state } = commentVote(c, user.id, want as 1 | -1 | 0);
	const likeState = state === 1 ? 'like' : state === -1 ? 'dislike' : 'none';
	return ok({
		success: true,
		likes,
		dislikes,
		user_vote: state,
		user_like: state === 1,
		isLiked: state === 1,
		isUnliked: state === -1,
		likeState
	});
};

const votePost: Handler = async (ctx) => {
	const user = authed(ctx);
	const post = db().posts.find((p) => p.id === ctx.params.slug || p.slug === ctx.params.slug);
	if (!post) return json({ success: false, message: 'No such post' }, { status: 404 });
	const body = await ctx.request.json().catch(() => ({}));
	const want = Number(body.direction) === -1 ? -1 : 1;
	const prev = voteOf('post', post.id, user.id);
	const { state, delta } = applyVote('post', post.id, user.id, want);
	post.votes = post.votes + delta;
	save();
	if (state === 1 && prev !== 1) notifyLike(user, 'post', post.id);
	return ok({ success: true, votes: post.votes, user_vote: state });
};

const voteComment: Handler = async (ctx) => {
	const user = authed(ctx);
	const c = db().comments.find((x) => x.id === ctx.params.slug);
	if (!c) return json({ success: false, message: 'No such comment' }, { status: 404 });
	const body = await ctx.request.json().catch(() => ({}));
	// 1 like, -1 dislike, 0 clear. `like: false` keeps working for old callers.
	const raw = body.direction ?? (body.like === false ? 0 : 1);
	const want: 1 | -1 | 0 = raw === 0 ? 0 : raw === -1 ? -1 : 1;
	const { likes, dislikes, state } = commentVote(c, user.id, want);
	if (state === 1 && c.user_id !== user.id) {
		// A like pays the author one Selenite; accounts that never watched pay none.
		const author = db().users.find((u) => u.id === c.user_id);
		if (author) {
			const createdAt = Date.parse(user.created_at);
			const ageDays = Number.isFinite(createdAt) ? (Date.now() - createdAt) / 86_400_000 : 0;
			const episodes = db().progress.filter((p) => p.user_id === user.id).length;
			applyAura(
				author,
				auraLike({
					ledger: auraLedger(author.id),
					id: `${c.id}:${user.id}:${state}`,
					selfLike: false,
					likerAgeDays: ageDays,
					likerEpisodes: episodes,
					at: new Date().toISOString()
				})
			);
		}
	}
	save();
	return ok({ success: true, likes, dislikes, user_vote: state, user_like: state === 1 });
};

/* ------------------------------------------------------------------ news -- */

const newsList: Handler = async (ctx) => {
	const page = Number(ctx.url.searchParams.get('page') ?? 1);
	const perPage = 32;
	const articles = await feedArticles();
	const rows = articles.map((entry) => ({
		slug: entry.slug,
		title: entry.title,
		desc: entry.excerpt,
		image: entry.image,
		hero: entry.image,
		byline: entry.source,
		category: entry.category,
		// The list cards render a badge; it is the article's category.
		badge: entry.category,
		source: entry.source,
		published_at: entry.published_at,
		excerpt: entry.excerpt
	}));
	return ok({
		success: true,
		data: rows.slice((page - 1) * perPage, page * perPage),
		total: rows.length,
		page,
		totalPages: Math.max(1, Math.ceil(rows.length / perPage))
	});
};

const newsDetail: Handler = async (ctx) => {
	const article = await feedArticle(ctx.params.slug);
	if (!article) return json({ success: false }, { status: 404 });
	return ok({ success: true, article: { ...article, views: bumpViews(article.slug) } });
};

const newsComments: Handler = (ctx) =>
	ok(
		commentsFor(
			'news',
			ctx.params.slug,
			Number(ctx.url.searchParams.get('page') ?? 1),
			viewerId(ctx)
		)
	);

/* --------------------------------------------------------- notifications -- */

const notificationCount: Handler = (ctx) => {
	const user = currentUser(ctx.cookies)?.user;
	if (!user)
		return ok({ success: true, count: 0, anime: 0, community: 0, friends: 0, system: 0, total: 0 });
	const mine = db().notifications.filter((n) => n.user_id === user.id && !n.read);
	return ok({
		success: true,
		// `count` is the field the header badge and the menu read.
		count: mine.length,
		anime: mine.filter((n) => n.folder === 'anime').length,
		community: mine.filter((n) => n.folder === 'community').length,
		friends: mine.filter((n) => n.folder === 'friends').length,
		system: mine.filter((n) => n.folder === 'system').length,
		total: mine.length
	});
};

const notificationCache = new Map<string, { at: number; payload: any }>();

const notificationList: Handler = (ctx) => {
	const user = authed(ctx);
	const cacheKey = `notif:${user.id}`;
	const hit = notificationCache.get(cacheKey);
	if (hit && Date.now() - hit.at < 8000) return ok(hit.payload);
	const folder = ctx.url.searchParams.get('folder');
	const folders = user.settings?.notifFolders ?? [];
	const rows = db()
		.notifications.filter((n) => {
			if (n.user_id !== user.id) return false;
			if (folder && n.folder !== folder) return false;
			// A watchlist episode alert names the folder it came from; the
			// Preferences checkboxes decide whether that folder is announced.
			const listFolder = (n as { list_folder?: string }).list_folder;
			if (listFolder && folders.length && !folders.includes(listFolder)) return false;
			return true;
		})
		.sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
	return ok({
		success: true,
		notifications: rows.map((n) => {
			const slug = n.href?.match(/(?:\/watch|\/anime)\/([^?/]+)/)?.[1];
			const anime = slug ? catalog().anime.find((a) => a.anime_id === slug) : undefined;
			return {
				...n,
				time: timeAgoLong(n.created_at),
				kind: n.folder === 'anime' ? 'episode' : n.folder === 'community' ? 'reply' : 'system',
				// Social notifications are about a person, so they carry that person's face;
				// episode alerts carry the show's cover.
				avatar: avatarOf(db().users.find((u) => u.id === n.actor_id)),
				actor_effect: (db().users.find((u) => u.id === n.actor_id) as any)?.profileEffect ?? '',
				cover_image:
					n.folder === 'anime'
						? (anime?.cover_image?.large ?? null)
						: avatarOf(db().users.find((u) => u.id === n.actor_id)),
				label: n.folder === 'anime' ? 'Episode' : n.folder === 'community' ? 'Reply' : 'System',
				is_person: n.folder !== 'anime'
			};
		})
	});
};

/** Every member carries one code; the leaderboard's invite card shows it. */
const inviteMine: Handler = (ctx) => {
	const user = authed(ctx);
	const store = db();
	let row = store.invites.find((i) => i.user_id === user.id);
	if (!row) {
		row = {
			code: `${user.username.slice(0, 12)}-${randomBytes(3).toString('hex')}`.toLowerCase(),
			user_id: user.id,
			created_at: new Date().toISOString(),
			uses: []
		};
		store.invites.push(row);
		save();
	}
	return ok({
		code: row.code,
		uses: row.uses.length,
		invited: row.uses.map((u: { user_id: string; at: string }) => {
			const friend = store.users.find((x) => x.id === u.user_id);
			return { username: friend?.username ?? 'deleted', at: u.at };
		}),
		url: `https://ch.4kun.top/?invite=${row.code}`
	});
};

const inviteClaim: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = (await ctx.request.json().catch(() => ({}))) as { code?: string };
	const code = String(body.code ?? '')
		.trim()
		.toLowerCase();
	if (!code) throw error(400, 'Missing invite code');
	const store = db();
	const row = store.invites.find((i) => i.code === code);
	if (!row) throw error(404, 'Unknown invite code');
	if (row.user_id === user.id) throw error(400, 'You cannot claim your own invite');
	if (row.uses.some((u: { user_id: string }) => u.user_id === user.id))
		return ok({ success: true, already: true });
	row.uses.push({ user_id: user.id, at: new Date().toISOString() });
	const inviter = store.users.find((u) => u.id === row.user_id);
	if (inviter) {
		inviter.xp += 100;
		notify(
			inviter.id,
			'friends',
			'Invite claimed',
			`${user.username} joined with your code. +100 XP`,
			'/leaderboard'
		);
	}
	save();
	return ok({ success: true, xp: 100 });
};

/** Clears one row, so opening a single notice does not blind the whole bell. */
const notificationReadOne: Handler = (ctx) => {
	const user = authed(ctx);
	const id = ctx.params.slug ?? ctx.params.id ?? '';
	const row = db().notifications.find((n) => n.id === id && n.user_id === user.id);
	if (!row) return json({ success: false }, { status: 404 });
	if (!row.read) {
		row.read = true;
		save();
	}
	const unread = db().notifications.filter((n) => n.user_id === user.id && !n.read).length;
	return ok({ success: true, unread });
};

const notificationsRead: Handler = (ctx) => {
	const user = authed(ctx);
	db().notifications.forEach((n) => {
		if (n.user_id === user.id) n.read = true;
	});
	save();
	return ok({ success: true });
};

/** The push keypair lives in the store so a deploy keeps the key a browser
 *  subscribed against. WebCrypto hands back the uncompressed point as `raw`,
 *  which is exactly what `applicationServerKey` wants once base64url'd. */
async function ensurePushKeys() {
	const store = db() as any;
	if (store.push_keys?.publicKey) return store.push_keys;
	const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
		'sign',
		'verify'
	]);
	const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
	const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
	const publicKey = btoa(String.fromCharCode(...raw))
		.replace(/\+/g, '-')
		.replace(/\//g, '_')
		.replace(/=+$/, '');
	store.push_keys = { publicKey, privateKey: String(jwk.d ?? '') };
	save();
	return store.push_keys;
}

const vapidPublicKey: Handler = async () => {
	const keys = await ensurePushKeys();
	return ok({ publicKey: keys.publicKey });
};

const pushSubscribe: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => null);
	if (!body?.endpoint) return ok({ success: false, error: 'Missing subscription' }, 400);
	const store = db() as any;
	store.push_subscriptions = (store.push_subscriptions ?? []).filter(
		(row: any) => !(row.user_id === user.id && row.endpoint === body.endpoint)
	);
	store.push_subscriptions.push({
		id: crypto.randomUUID(),
		user_id: user.id,
		endpoint: body.endpoint,
		keys: body.keys ?? null,
		created_at: new Date().toISOString()
	});
	save();
	return ok({ success: true });
};

const pushUnsubscribe: Handler = (ctx) => {
	const user = authed(ctx);
	const endpoint = ctx.url.searchParams.get('endpoint') ?? '';
	const store = db() as any;
	const before = (store.push_subscriptions ?? []).length;
	store.push_subscriptions = (store.push_subscriptions ?? []).filter(
		(row: any) => !(row.user_id === user.id && row.endpoint === endpoint)
	);
	if (store.push_subscriptions.length !== before) save();
	return ok({ success: true });
};

const notificationDelete: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	db().notifications = db().notifications.filter(
		(n) => !(n.user_id === user.id && n.id === body.id)
	);
	save();
	return ok({ success: true });
};

/* --------------------------------------------------------------- friends -- */

const friendRequests: Handler = (ctx) => {
	const user = currentUser(ctx.cookies)?.user;
	if (!user) return ok({ success: true, incoming: [], outgoing: [] });
	const store = db();
	const find = (id: string) => store.users.find((u) => u.id === id);
	const name = (id: string) => find(id)?.username ?? 'unknown';
	const face = (id: string) => avatarOf(find(id));
	return ok({
		success: true,
		incoming: store.friendships
			.filter((f) => f.to_id === user.id && f.status === 'pending')
			.map((f) => ({
				id: f.id,
				from: name(f.from_id),
				from_id: f.from_id,
				pfp: face(f.from_id),
				at: f.created_at
			})),
		outgoing: store.friendships
			.filter((f) => f.from_id === user.id && f.status === 'pending')
			.map((f) => ({
				id: f.id,
				to: name(f.to_id),
				to_id: f.to_id,
				pfp: face(f.to_id),
				at: f.created_at
			}))
	});
};

const friendList: Handler = async (ctx) => {
	const user = authed(ctx);
	const store = db();
	const onlineSet = await onlineUserIds();
	const friends = store.friendships
		.filter((f) => f.status === 'accepted' && (f.from_id === user.id || f.to_id === user.id))
		.map((f) => {
			const other = store.users.find((u) => u.id === (f.from_id === user.id ? f.to_id : f.from_id));
			if (!other) return null;
			const progress = store.progress
				.filter((row) => row.user_id === other.id)
				.sort((a, b) => String(b.updated_at ?? '').localeCompare(String(a.updated_at ?? '')))[0];
			return {
				...publicUser(other),
				online: Boolean(onlineSet?.has(other.id)),
				last_seen: other.last_seen ?? null,
				activity: progress
					? `Watching ${animeFor(progress.anime_id)?.title?.romaji ?? progress.anime_id}`
					: null
			};
		})
		.filter(Boolean);
	const blocked = store.friendships
		.filter((f) => f.status === 'blocked' && f.from_id === user.id)
		.map((f) => store.users.find((u) => u.id === f.to_id))
		.filter(Boolean)
		.map((other) => publicUser(other as any));
	return ok({ success: true, friends, total: friends.length, blocked });
};

/** Blocking is one row per pair, same as a request; unblocking deletes it. */
const friendBlock: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	const store = db();
	const target = store.users.find((u) => u.username === body.username || u.id === body.user_id);
	if (!target) return json({ success: false, message: 'No such user' }, { status: 404 });
	if (target.id === user.id)
		return json({ success: false, message: 'That is you' }, { status: 400 });
	const existing = pairOf(store.friendships, user.id, target.id);
	if (existing) existing.status = 'blocked';
	else
		store.friendships.push({
			id: `fr-${Date.now().toString(36)}`,
			from_id: user.id,
			to_id: target.id,
			status: 'blocked',
			created_at: new Date().toISOString()
		} as any);
	save();
	return ok({ success: true, blocked: true });
};

const friendUnblock: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	const store = db();
	const target = store.users.find((u) => u.username === body.username || u.id === body.user_id);
	if (!target) return json({ success: false, message: 'No such user' }, { status: 404 });
	const idx = store.friendships.findIndex(
		(f) => f.status === 'blocked' && f.from_id === user.id && f.to_id === target.id
	);
	if (idx === -1) return ok({ success: true, blocked: false });
	store.friendships.splice(idx, 1);
	save();
	return ok({ success: true, blocked: false });
};

const friendAdd: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	const store = db();
	const target = store.users.find((u) => u.username === body.username);
	if (!target) return json({ success: false, message: 'No such user' }, { status: 404 });
	const existing = pairOf(store.friendships, user.id, target.id);
	const kind = askKind(existing, user.id, target.id);
	if (kind === 'self') return json({ success: false, message: 'That is you' }, { status: 400 });
	// One row per pair, so the same ask twice changes nothing.
	if (existing) {
		if (kind === 'accept') {
			existing.status = 'accepted';
			notify(
				target.id,
				'friends',
				'Friend request accepted',
				`${user.username} is now your friend`,
				`/@${user.username}`,
				user.pfp || null,
				user.id
			);
			save();
		}
		return ok({ success: true, status: existing.status });
	}
	store.friendships.push({
		id: uid(),
		from_id: user.id,
		to_id: target.id,
		status: 'pending',
		created_at: new Date().toISOString()
	});
	notify(
		target.id,
		'friends',
		'New friend request',
		`${user.username} wants to be friends`,
		'/friends',
		user.pfp || null,
		user.id
	);
	save();
	return ok({ success: true, status: 'pending' });
};

/**
 * `POST /friends/remove { username }` — either side may end a friendship, and a
 * pending ask can be withdrawn the same way. Before this the row only ever
 * changed status, so a friendship could not be ended at all.
 */
const friendRemove: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	const store = db();
	const target = store.users.find((u) => u.username === String(body.username ?? '').trim());
	if (!target) return json({ success: false, message: 'No such user' }, { status: 404 });
	const row = pairOf(store.friendships, user.id, target.id);
	if (!row) return json({ success: false, message: 'Not friends' }, { status: 404 });
	store.friendships = store.friendships.filter((f) => f.id !== row.id);
	save();
	return ok({ success: true, removed: row.status });
};

/** `POST /friends/accept { id | username }` — only the person who was asked may say yes. */
const friendAccept: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	const store = db();
	const id = String(body.id ?? '');
	const name = String(body.username ?? '').trim();
	const asked = store.users.find((u) => u.username === name);
	const row = store.friendships.find(
		(f) =>
			f.status === 'pending' &&
			f.to_id === user.id &&
			((id && f.id === id) || (!!asked && f.from_id === asked.id))
	);
	if (!canAccept(row, user.id))
		return json({ success: false, message: 'No such request' }, { status: 404 });
	row.status = 'accepted';
	notify(
		row.from_id,
		'friends',
		'Friend request accepted',
		`${user.username} is now your friend`,
		`/@${user.username}`,
		user.pfp || null,
		user.id
	);
	save();
	return ok({ success: true });
};

/* -------------------------------------------------------------- messages -- */

const conversations: Handler = (ctx) => {
	const user = authed(ctx);
	const store = db();
	const mine = store.messages.filter((m) => m.to_id === user.id || m.from_id === user.id);
	const byPeer = new Map<string, typeof mine>();
	for (const m of mine) {
		const peer = m.from_id === user.id ? m.to_id : m.from_id;
		byPeer.set(peer, [...(byPeer.get(peer) ?? []), m]);
	}
	const list = [...byPeer.entries()].map(([peerId, msgs]) => {
		const peer = store.users.find((u) => u.id === peerId);
		const last = msgs.sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at))[0];
		return {
			conversation_id: peerId,
			peer: peer ? publicUser(peer) : null,
			last_message: last.body,
			last_at: last.created_at,
			time: timeAgo(last.created_at),
			unread: msgs.filter((m) => m.to_id === user.id && !m.read).length
		};
	});
	return ok({ success: true, conversations: list });
};

const thread: Handler = (ctx) => {
	const user = authed(ctx);
	const peerId = ctx.url.searchParams.get('with') ?? '';
	const store = db();
	const msgs = store.messages
		.filter(
			(m) =>
				(m.from_id === user.id && m.to_id === peerId) ||
				(m.from_id === peerId && m.to_id === user.id)
		)
		.sort((a, b) => +new Date(a.created_at) - +new Date(b.created_at))
		.map((m) => ({ ...m, mine: m.from_id === user.id, time: timeAgo(m.created_at) }));
	msgs.forEach((m) => {
		const raw = store.messages.find((x) => x.id === m.id);
		if (raw && raw.to_id === user.id) raw.read = true;
	});
	save();
	const peer =
		store.users.find((u) => u.id === peerId) ?? store.users.find((u) => u.username === peerId);
	return ok({ success: true, peer: peer ? publicUser(peer) : null, messages: msgs });
};

const sendMessage: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	const peer = db().users.find((u) => u.username === body.to || u.id === body.to);
	if (!peer) return json({ success: false }, { status: 404 });
	const m = {
		id: uid(),
		conversation_id: [user.id, peer.id].sort().join(':'),
		from_id: user.id,
		to_id: peer.id,
		body: String(body.body ?? '').slice(0, 2000),
		created_at: new Date().toISOString(),
		read: false
	};
	db().messages.push(m);
	notify(
		peer.id,
		'friends',
		'New message',
		`${user.username}: ${m.body.slice(0, 80)}`,
		'/messages',
		user.pfp || null,
		user.id
	);
	save();
	return ok({ success: true, message: { ...m, mine: true } });
};

/* ------------------------------------------------- parties (watch2gether) -- */

/** A member row older than this is someone who closed the tab rather than left. */
const ROOM_PRESENCE_TTL = 45_000;
/** How long the room waits for an absent host before anyone may drive playback. */
const ROOM_HOST_GRACE = 60_000;
/** A reaction is a burst on screen, not a message: only the last few seconds ship. */
const ROOM_REACTION_TTL = 12_000;
const ROOM_REACTIONS = ['🔥', '❤️', '😂', '😮', '👏', '🎉', '😭', '💀', '👀', '🍿'];

const roomRow = (slug: string): Room | undefined => db().rooms.find((r) => r.slug === slug);

const roomMembers = (slug: string) => {
	const store = db();
	if (!store.room_members) store.room_members = [];
	const cutoff = Date.now() - ROOM_PRESENCE_TTL;
	return store.room_members
		.filter((m) => m.slug === slug && Date.parse(m.at) >= cutoff)
		.map((m) => {
			const u = store.users.find((x) => x.id === m.user_id);
			if (!u) return null;
			return {
				id: u.id,
				username: u.username,
				pfp: u.pfp ?? '',
				level: u.level ?? 1,
				role: u.role ?? 'User',
				granted: Boolean(m.granted),
				at: m.at
			};
		})
		.filter((m): m is NonNullable<typeof m> => m !== null);
};

/** The stored playback, or the room sitting at zero, paused, never touched. */
const roomPlayback = (slug: string): RoomPlayback => {
	const store = db();
	if (!store.room_playback) store.room_playback = [];
	const row = store.room_playback.find((r) => r.slug === slug);
	return (
		row ?? {
			slug,
			position: 0,
			playing: false,
			updated_at: new Date(0).toISOString(),
			updated_by: ''
		}
	);
};

const roomTouch = (slug: string, userId: string, granted = false) => {
	const store = db();
	if (!store.room_members) store.room_members = [];
	const row = store.room_members.find((m) => m.slug === slug && m.user_id === userId);
	if (row) {
		row.at = new Date().toISOString();
		if (granted) row.granted = true;
	} else {
		store.room_members.push({ slug, user_id: userId, at: new Date().toISOString(), granted });
	}
};

const roomQueueRows = (slug: string): RoomQueueItem[] => {
	const store = db();
	if (!store.room_queue) store.room_queue = [];
	return store.room_queue
		.filter((q) => q.slug === slug)
		.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
};

const roomReactions = (slug: string): RoomReaction[] => {
	const store = db();
	if (!store.room_reactions) store.room_reactions = [];
	const cutoff = Date.now() - ROOM_REACTION_TTL;
	return store.room_reactions.filter((r) => r.slug === slug && Date.parse(r.at) >= cutoff);
};

const roomPasswordOk = (room: Room, given: string): boolean =>
	!room.password || given === room.password;

/**
 * Who may seek and pause. The host always can. A locked room is the host's alone.
 * Otherwise a guest can once the host has been gone for the grace period — a party
 * whose host shut the laptop should not be stuck on the same frame forever.
 */
const roomCanControl = (room: Room, members: { id: string }[], viewer: User | null): boolean => {
	if (!viewer) return false;
	if (room.host_id === viewer.id) return true;
	if (room.locked) return false;
	if (room.allow_guest_control === false) return false;
	if (members.some((m) => m.id === room.host_id)) return false;
	const hostGone = Date.now() - Date.parse(room.created_at) > ROOM_HOST_GRACE;
	return hostGone && members.some((m) => m.id === viewer.id);
};

const roomEpisodes = (animeId: string) => {
	const anime = byId(animeId);
	if (!anime) return [];
	return episodesFor(anime)
		.slice(0, 600)
		.map((ep) => ({
			number: ep.number,
			episode_id: ep.episode_id,
			title: ep.title,
			thumbnail: ep.thumbnail,
			dub: Boolean(ep.dub)
		}));
};

const roomPayload = (room: Room, viewer: User | null) => {
	const store = db();
	const members = roomMembers(room.slug);
	const host = store.users.find((u) => u.id === room.host_id);
	const anime = byId(room.anime_id);
	const granted = members.some((m) => m.id === viewer?.id && m.granted);
	const lockedByPassword = Boolean(room.password) && !granted && viewer?.id !== room.host_id;
	const queue = roomQueueRows(room.slug).map((q) => {
		const queued = byId(q.anime_id);
		return {
			id: q.id,
			anime_id: q.anime_id,
			episode_id: q.episode_id,
			added_by: q.added_by,
			at: q.at,
			anime_title: queued?.title?.english || queued?.title?.romaji || '',
			cover: queued?.cover_image?.large || queued?.cover_image?.extra_large || ''
		};
	});
	return {
		success: true,
		room: {
			...room,
			members: members.length,
			time: timeAgo(room.created_at),
			host_name: host?.username ?? room.host_name ?? '',
			visibility: room.visibility ?? (room.is_public ? 'public' : 'unlisted'),
			locked: Boolean(room.locked),
			allow_guest_control: room.allow_guest_control !== false,
			auto_next: room.auto_next !== false
		},
		members,
		playback: roomPlayback(room.slug),
		host: host ? { id: host.id, username: host.username, pfp: host.pfp ?? '' } : null,
		anime: anime ? cardShape(anime) : null,
		episodes: roomEpisodes(room.anime_id),
		queue,
		reactions: roomReactions(room.slug),
		is_host: viewer?.id === room.host_id,
		can_control: roomCanControl(room, members, viewer),
		locked_by_password: lockedByPassword,
		server_time: new Date().toISOString()
	};
};

const rooms: Handler = (ctx) => {
	const tab = (ctx.url.searchParams.get('tab') ?? 'all').toLowerCase();
	const page = Math.max(1, Number(ctx.url.searchParams.get('page') ?? 1));
	const viewer = currentUser(ctx.cookies)?.user ?? null;
	let rows = roomCards();
	if (tab === 'mine') rows = viewer ? rows.filter((r) => r.hostId === viewer.id) : [];
	if (tab === 'friends') {
		const friends = new Set(
			db()
				.friendships.filter(
					(f) =>
						f.status === 'accepted' &&
						(viewer ? f.from_id === viewer.id || f.to_id === viewer.id : false)
				)
				.map((f) => (f.from_id === viewer?.id ? f.to_id : f.from_id))
		);
		rows = viewer ? rows.filter((r) => friends.has(r.hostId)) : [];
	}
	if (tab === 'live' || tab === 'waiting' || tab === 'ended') {
		rows = rows.filter((r) => partyBucket(r.status) === tab);
	}
	const start = (page - 1) * 12;
	return ok({
		success: true,
		data: {
			page,
			rooms: rows.slice(start, start + 12),
			total: rows.length,
			total_pages: Math.max(1, Math.ceil(rows.length / 12))
		}
	});
};

const createRoom: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	const animeId = String(body.anime_id ?? '').trim();
	const anime = animeId ? byId(animeId) : null;
	const visibility: Room['visibility'] =
		body.visibility === 'private' ? 'private' : body.visibility === 'unlisted' ? 'unlisted' : 'public';
	const base = String(body.name ?? '').trim() || (anime ? `Watch ${anime.title.english || anime.title.romaji}` : 'Watch party');
	const name = base.slice(0, 60);
	const slug = `${name
		.toLowerCase()
		.replace(/[^\w\s-]/g, '')
		.trim()
		.replace(/\s+/g, '-')
		.slice(0, 40)}-${uid(3)}`;
	const password = visibility === 'private' ? String(body.password ?? '').slice(0, 40) : null;
	if (visibility === 'private' && !password) {
		return json({ success: false, message: 'A private room needs a password' }, { status: 400 });
	}
	const room: Room = {
		id: uid(),
		slug,
		name,
		host_id: user.id,
		anime_id: anime?.anime_id ?? '',
		episode_id: String(body.episode_id ?? '1'),
		is_public: visibility === 'public',
		visibility,
		password,
		participants: 1,
		created_at: new Date().toISOString(),
		status: 'waiting',
		locked: false,
		allow_guest_control: true,
		auto_next: true,
		lang: body.lang === 'dub' ? 'dub' : 'sub',
		server_id: '',
		description: String(body.description ?? '').slice(0, 120),
		ended_at: null
	};
	db().rooms.push(room);
	const store = db();
	if (!store.room_playback) store.room_playback = [];
	store.room_playback.push({
		slug,
		position: 0,
		playing: false,
		updated_at: new Date().toISOString(),
		updated_by: user.id
	});
	roomTouch(slug, user.id, true);
	save();
	return ok({ success: true, room });
};

const roomBySlug: Handler = (ctx) => {
	const room = roomRow(ctx.params.slug);
	if (!room) return json({ success: false }, { status: 404 });
	const viewer = currentUser(ctx.cookies)?.user ?? null;
	if (viewer) roomTouch(room.slug, viewer.id);
	return ok(roomPayload(room, viewer));
};

const roomJoin: Handler = async (ctx) => {
	const user = authed(ctx);
	const room = roomRow(ctx.params.slug);
	if (!room) return json({ success: false }, { status: 404 });
	const body = await ctx.request.json().catch(() => ({}) as Record<string, unknown>);
	const given = String(body.password ?? '');
	if (room.password && !roomPasswordOk(room, given)) {
		return ok({ success: false, reason: 'password', locked_by_password: true }, 403);
	}
	roomTouch(room.slug, user.id, true);
	const payload = roomPayload(room, user);
	room.participants = Math.max(1, payload.members.length);
	save();
	return ok(payload);
};

const roomLeave: Handler = (ctx) => {
	const user = authed(ctx);
	const store = db();
	if (!store.room_members) store.room_members = [];
	const before = store.room_members.length;
	store.room_members = store.room_members.filter(
		(m) => !(m.slug === ctx.params.slug && m.user_id === user.id)
	);
	const room = roomRow(ctx.params.slug);
	if (room) room.participants = Math.max(0, roomMembers(room.slug).length);
	save();
	return ok({ success: true, removed: before !== store.room_members.length });
};

const roomState: Handler = (ctx) => {
	const room = roomRow(ctx.params.slug);
	if (!room) return json({ success: false }, { status: 404 });
	const viewer = currentUser(ctx.cookies)?.user ?? null;
	// Polling is the heartbeat: a member still polling is still watching.
	if (viewer) roomTouch(room.slug, viewer.id);
	const members = roomMembers(room.slug);
	// The lobby lists `participants`; keep it honest as presence expires.
	if (room.participants !== members.length) room.participants = members.length;
	const payload = roomPayload(room, viewer);
	if (viewer) roomTouch(room.slug, viewer.id);
	return ok({
		success: true,
		members: payload.members,
		playback: payload.playback,
		host_id: room.host_id,
		can_control: payload.can_control,
		is_host: payload.is_host,
		episode_id: room.episode_id,
		server_id: room.server_id ?? '',
		lang: room.lang ?? 'sub',
		locked: Boolean(room.locked),
		locked_by_password: payload.locked_by_password,
		queue: payload.queue,
		reactions: payload.reactions,
		server_time: payload.server_time
	});
};

const roomChatGet: Handler = (ctx) => {
	const room = roomRow(ctx.params.slug);
	if (!room) return json({ success: false }, { status: 404 });
	const store = db();
	if (!store.room_chat) store.room_chat = [];
	const since = Number(ctx.url.searchParams.get('since') ?? 0) || 0;
	const rows = store.room_chat
		.filter((m) => m.slug === room.slug)
		.slice(-300)
		.map((m) => {
			const u = store.users.find((x) => x.id === m.user_id);
			return {
				id: m.id,
				body: m.body,
				at: m.at,
				user_id: m.user_id,
				username: u?.username ?? 'someone',
				pfp: u?.pfp ?? ''
			};
		});
	return ok({
		success: true,
		messages: since ? rows.filter((m) => Date.parse(m.at) > since) : rows
	});
};

const roomChatPost: Handler = async (ctx) => {
	const user = authed(ctx);
	const room = roomRow(ctx.params.slug);
	if (!room) return json({ success: false }, { status: 404 });
	const body = await ctx.request.json().catch(() => ({}) as Record<string, unknown>);
	const text = String(body.body ?? '')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, 400);
	if (!text) return json({ success: false, message: 'Empty message' }, { status: 400 });
	const store = db();
	if (!store.room_chat) store.room_chat = [];
	const row: RoomChat = {
		slug: room.slug,
		id: uid(),
		user_id: user.id,
		body: text,
		at: new Date().toISOString()
	};
	store.room_chat.push(row);
	// A party is short-lived: keep the last few hundred lines, not the archive.
	const mine = store.room_chat.filter((m) => m.slug === room.slug);
	if (mine.length > 300) {
		const drop = new Set(mine.slice(0, mine.length - 300).map((m) => m.id));
		store.room_chat = store.room_chat.filter((m) => !drop.has(m.id));
	}
	roomTouch(room.slug, user.id);
	save();
	return ok({
		success: true,
		message: {
			id: row.id,
			body: row.body,
			at: row.at,
			user_id: user.id,
			username: user.username,
			pfp: user.pfp ?? ''
		}
	});
};

/** Writes a line into the room's own chat as the system, so an episode change is
 *  visible where people are already looking instead of only in the player. */
const roomSystem = (slug: string, body: string) => {
	const store = db();
	if (!store.room_chat) store.room_chat = [];
	store.room_chat.push({ slug, id: uid(), user_id: 'system', body, at: new Date().toISOString() });
};

const roomSetPlayback: Handler = async (ctx) => {
	const user = authed(ctx);
	const room = roomRow(ctx.params.slug);
	if (!room) return json({ success: false }, { status: 404 });
	const members = roomMembers(room.slug);
	if (!roomCanControl(room, members, user)) {
		return ok({ success: false, reason: 'host', can_control: false }, 403);
	}
	const body = await ctx.request.json().catch(() => ({}) as Record<string, unknown>);
	const position = Number(body.position);
	const store = db();
	if (!store.room_playback) store.room_playback = [];
	const row: RoomPlayback = {
		slug: room.slug,
		position: Number.isFinite(position) ? Math.min(86_400, Math.max(0, position)) : 0,
		playing: body.playing === true,
		updated_at: new Date().toISOString(),
		updated_by: user.id
	};
	const idx = store.room_playback.findIndex((r) => r.slug === room.slug);
	if (idx === -1) store.room_playback.push(row);
	else store.room_playback[idx] = row;
	room.status = row.playing ? 'live' : 'waiting';
	roomTouch(room.slug, user.id);
	save();
	return ok({ success: true, playback: row });
};

const roomSetEpisode: Handler = async (ctx) => {
	const user = authed(ctx);
	const room = roomRow(ctx.params.slug);
	if (!room) return json({ success: false }, { status: 404 });
	if (room.host_id !== user.id) return ok({ success: false, reason: 'host' }, 403);
	const body = await ctx.request.json().catch(() => ({}) as Record<string, unknown>);
	const episode = String(body.episode_id ?? '').trim();
	if (!episode) return json({ success: false, message: 'Which episode?' }, { status: 400 });
	const animeId = String(body.anime_id ?? room.anime_id).trim();
	if (animeId !== room.anime_id && !byId(animeId)) {
		return json({ success: false, message: 'Unknown title' }, { status: 404 });
	}
	const before = `${room.anime_id}:${room.episode_id}`;
	room.anime_id = animeId;
	room.episode_id = episode;
	if (body.server_id !== undefined) room.server_id = String(body.server_id ?? '');
	if (body.lang === 'sub' || body.lang === 'dub') room.lang = body.lang;
	// A new episode starts from the top, paused: everyone re-resolves the feed.
	const store = db();
	if (!store.room_playback) store.room_playback = [];
	const row: RoomPlayback = {
		slug: room.slug,
		position: 0,
		playing: false,
		updated_at: new Date().toISOString(),
		updated_by: user.id
	};
	const idx = store.room_playback.findIndex((r) => r.slug === room.slug);
	if (idx === -1) store.room_playback.push(row);
	else store.room_playback[idx] = row;
	if (before !== `${animeId}:${episode}`) roomSystem(room.slug, `Episode ${episode} is up next`);
	roomTouch(room.slug, user.id);
	save();
	return ok({ success: true, room, playback: row });
};

const roomSetSettings: Handler = async (ctx) => {
	const user = authed(ctx);
	const room = roomRow(ctx.params.slug);
	if (!room) return json({ success: false }, { status: 404 });
	if (room.host_id !== user.id) return ok({ success: false, reason: 'host' }, 403);
	const body = await ctx.request.json().catch(() => ({}) as Record<string, unknown>);
	if (typeof body.name === 'string') {
		const name = body.name.trim().slice(0, 60);
		if (name) room.name = name;
	}
	if (body.visibility === 'public' || body.visibility === 'unlisted' || body.visibility === 'private') {
		room.visibility = body.visibility;
		room.is_public = body.visibility === 'public';
		if (body.visibility !== 'private') room.password = null;
	}
	if (typeof body.password === 'string') {
		const password = body.password.slice(0, 40);
		if (room.visibility === 'private' && !password) {
			return json({ success: false, message: 'A private room needs a password' }, { status: 400 });
		}
		room.password = room.visibility === 'private' ? password : null;
	}
	if (typeof body.locked === 'boolean') room.locked = body.locked;
	if (typeof body.allow_guest_control === 'boolean') room.allow_guest_control = body.allow_guest_control;
	if (typeof body.auto_next === 'boolean') room.auto_next = body.auto_next;
	if (typeof body.server_id === 'string') room.server_id = body.server_id;
	if (body.lang === 'sub' || body.lang === 'dub') room.lang = body.lang;
	roomTouch(room.slug, user.id);
	save();
	return ok({ success: true, room: roomPayload(room, user).room });
};

const roomQueueAdd: Handler = async (ctx) => {
	const user = authed(ctx);
	const room = roomRow(ctx.params.slug);
	if (!room) return json({ success: false }, { status: 404 });
	if (room.host_id !== user.id) return ok({ success: false, reason: 'host' }, 403);
	const body = await ctx.request.json().catch(() => ({}) as Record<string, unknown>);
	const animeId = String(body.anime_id ?? room.anime_id).trim();
	const episode = String(body.episode_id ?? '').trim();
	if (!episode) return json({ success: false, message: 'Which episode?' }, { status: 400 });
	const store = db();
	if (!store.room_queue) store.room_queue = [];
	if (store.room_queue.some((q) => q.slug === room.slug && q.anime_id === animeId && q.episode_id === episode)) {
		return ok({ success: true, queue: roomPayload(room, user).queue, duplicate: true });
	}
	if (store.room_queue.filter((q) => q.slug === room.slug).length >= 40) {
		return json({ success: false, message: 'The queue is full' }, { status: 400 });
	}
	store.room_queue.push({
		slug: room.slug,
		id: uid(),
		anime_id: animeId,
		episode_id: episode,
		added_by: user.id,
		at: new Date().toISOString()
	});
	save();
	return ok({ success: true, queue: roomPayload(room, user).queue });
};

const roomQueueRemove: Handler = async (ctx) => {
	const user = authed(ctx);
	const room = roomRow(ctx.params.slug);
	if (!room) return json({ success: false }, { status: 404 });
	if (room.host_id !== user.id) return ok({ success: false, reason: 'host' }, 403);
	const body = await ctx.request.json().catch(() => ({}) as Record<string, unknown>);
	const animeId = String(body.anime_id ?? '');
	const episode = String(body.episode_id ?? '');
	const index = Number(body.index);
	const store = db();
	if (!store.room_queue) store.room_queue = [];
	const mine = store.room_queue.filter((q) => q.slug === room.slug);
	const target = Number.isInteger(index) && index >= 0 && index < mine.length ? mine[index] : null;
	store.room_queue = store.room_queue.filter((q) => {
		if (q.slug !== room.slug) return true;
		if (target) return q !== target;
		return !(q.anime_id === animeId && q.episode_id === episode);
	});
	save();
	return ok({ success: true, queue: roomPayload(room, user).queue });
};

const roomReact: Handler = async (ctx) => {
	const user = authed(ctx);
	const room = roomRow(ctx.params.slug);
	if (!room) return json({ success: false }, { status: 404 });
	const body = await ctx.request.json().catch(() => ({}) as Record<string, unknown>);
	const emoji = String(body.emoji ?? '');
	if (!ROOM_REACTIONS.includes(emoji)) {
		return json({ success: false, message: 'Unknown reaction' }, { status: 400 });
	}
	const store = db();
	if (!store.room_reactions) store.room_reactions = [];
	const cutoff = Date.now() - ROOM_REACTION_TTL * 4;
	store.room_reactions = store.room_reactions.filter((r) => Date.parse(r.at) >= cutoff);
	store.room_reactions.push({
		slug: room.slug,
		id: uid(),
		user_id: user.id,
		emoji,
		at: new Date().toISOString()
	});
	roomTouch(room.slug, user.id);
	save();
	return ok({ success: true });
};

const roomKick: Handler = async (ctx) => {
	const user = authed(ctx);
	const room = roomRow(ctx.params.slug);
	if (!room) return json({ success: false }, { status: 404 });
	if (room.host_id !== user.id) return ok({ success: false, reason: 'host' }, 403);
	const body = await ctx.request.json().catch(() => ({}) as Record<string, unknown>);
	const target = String(body.user_id ?? '');
	if (!target || target === room.host_id) {
		return json({ success: false, message: 'Cannot remove that member' }, { status: 400 });
	}
	const store = db();
	if (!store.room_members) store.room_members = [];
	store.room_members = store.room_members.filter((m) => !(m.slug === room.slug && m.user_id === target));
	room.participants = roomMembers(room.slug).length;
	save();
	return ok({ success: true });
};

const roomTransfer: Handler = async (ctx) => {
	const user = authed(ctx);
	const room = roomRow(ctx.params.slug);
	if (!room) return json({ success: false }, { status: 404 });
	if (room.host_id !== user.id) return ok({ success: false, reason: 'host' }, 403);
	const body = await ctx.request.json().catch(() => ({}) as Record<string, unknown>);
	const target = String(body.user_id ?? '');
	const next = db().users.find((u) => u.id === target);
	if (!next || !roomMembers(room.slug).some((m) => m.id === target)) {
		return json({ success: false, message: 'That member is not in the room' }, { status: 400 });
	}
	room.host_id = next.id;
	roomSystem(room.slug, `${next.username} is now hosting`);
	save();
	return ok({ success: true, host_id: next.id });
};

const roomEnd: Handler = (ctx) => {
	const user = authed(ctx);
	const room = roomRow(ctx.params.slug);
	if (!room) return json({ success: false }, { status: 404 });
	if (room.host_id !== user.id) return ok({ success: false, reason: 'host' }, 403);
	room.status = 'ended';
	room.ended_at = new Date().toISOString();
	const store = db();
	if (store.room_playback) {
		const row = store.room_playback.find((p) => p.slug === room.slug);
		if (row) {
			row.playing = false;
			row.updated_at = new Date().toISOString();
			row.updated_by = user.id;
		}
	}
	roomSystem(room.slug, 'The host ended the party');
	save();
	return ok({ success: true });
};

/* ------------------------------------------------------------- reports -- */

/** A viewer's "this episode is broken" note. Free text is capped at the field's
 *  own maxlength so a hand-rolled request cannot store an essay. */
const createReport: Handler = async (ctx) => {
	const body = await ctx.request.json().catch(() => ({}));
	const store = db() as unknown as { watch_reports?: unknown[] };
	if (!store.watch_reports) store.watch_reports = [];
	const report = {
		id: uid(),
		anime_id: String(body.anime_id ?? ''),
		episode: String(body.episode ?? ''),
		server: String(body.server ?? ''),
		reason: String(body.reason ?? '').slice(0, 60),
		details: String(body.details ?? '').slice(0, 500),
		meta: String(body.meta ?? '').slice(0, 160),
		at: new Date().toISOString()
	};
	store.watch_reports.push(report);
	save();
	return ok({ success: true, id: report.id });
};

/* ------------------------------------------------------------------ shop -- */

const shop: Handler = (ctx) => {
	const session = currentUser(ctx.cookies);
	const user = session?.user ?? null;
	const claims = user ? db().shop_claims.filter((c) => c.user_id === user.id) : [];
	// A claim is a permanent purchase, so it resolves against every catalogue this
	// build has shipped, not only what happens to be shelved right now.
	const owned = claims.map((c) => {
		const item = findAnyItem(c.item_id);
		if (item) return { ...item };
		return {
			type: 'legacy' as const,
			id: c.item_id,
			name: labelFromId(c.item_id),
			description: 'Owned before this shop opened.',
			price: 0,
			rarity: 'legacy',
			image: ''
		};
	});
	const payload = shopPayload();
	return ok({
		...payload,
		now: new Date().toISOString(),
		success: true,
		items: shopItems(),
		wallet: user
			? {
					available: user.selenite,
					earned: user.seleniteEarned ?? 0,
					spent: user.seleniteSpent ?? 0
				}
			: null,
		owned,
		equipped: user
			? {
					frame: user.avatarFrame ?? '',
					nameplate: user.nameplate ?? '',
					effect: user.profileEffect ?? ''
				}
			: {},
		claims: claims.slice(-20).reverse(),
		streak: user?.streak ?? 0
	});
};

const claimShop: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	const item = findItem(String(body.id ?? body.item_id ?? ''));
	if (!item) return json({ success: false, message: 'Unknown item' }, { status: 404 });
	if (body.type && body.type !== item.type)
		return json({ success: false, message: 'Type mismatch' }, { status: 400 });
	// Buying the same item twice used to charge twice and leave two claims, which is
	// the cheapest exploit there is: the second purchase buys nothing and still costs.
	// An item is owned once; claiming it again is a no-op that says so.
	if (db().shop_claims.some((c) => c.user_id === user.id && c.item_id === item.id)) {
		return ok({
			success: true,
			already_owned: true,
			wallet: {
				available: user.selenite,
				earned: user.seleniteEarned ?? 0,
				spent: user.seleniteSpent ?? 0
			},
			owned: { type: item.type, id: item.id }
		});
	}
	if (user.selenite < item.price)
		return json({ success: false, message: 'Not enough Selenite' }, { status: 402 });
	user.selenite -= item.price;
	user.seleniteSpent = (user.seleniteSpent ?? 0) + item.price;
	const at = new Date().toISOString();
	db().shop_claims.push({ user_id: user.id, item_id: item.id, at });
	const slot = SLOT_OF[item.type];
	if (slot === 'frame') user.avatarFrame = item.id;
	if (slot === 'nameplate') user.nameplate = item.id;
	if (slot === 'effect') user.profileEffect = item.id;
	save();
	return ok({
		success: true,
		wallet: {
			available: user.selenite,
			earned: user.seleniteEarned ?? 0,
			spent: user.seleniteSpent ?? 0
		},
		owned: { type: item.type, id: item.id },
		claim: { type: item.type, id: item.id, at },
		item: { type: item.type, id: item.id, stock: null },
		season: null
	});
};

const frames: Handler = () =>
	ok({ success: true, frames: shopItems().filter((i) => i.type === 'frame') });
const nameplates: Handler = () =>
	ok({ success: true, nameplates: shopItems().filter((i) => i.type === 'nameplate') });
const effects: Handler = () =>
	ok({ success: true, effects: shopItems().filter((i) => i.type === 'profile_effect') });

/* -------------------------------------------------- economy: dailies/xp -- */

const daily: Handler = (ctx) => ok(dailyState(authed(ctx)));
const dailyClaim: Handler = (ctx) => {
	const user = authed(ctx);
	const result = claimDaily(user);
	save();
	return ok(result);
};

const questProgress = (userId: string, id: string): number => {
	const data = db();
	const today = new Date().toISOString().slice(0, 10);
	const todayOf = (value?: string) => String(value ?? '').slice(0, 10) === today;
	switch (id) {
		case 'watch_3':
			// Progress rows are saved even for a player that never opened, so the quest counts
			// the sessions the guard actually credited time to.
			return new Set(
				(data.watch_sessions ?? [])
					.filter(
						(entry) =>
							entry.user_id === userId &&
							todayOf(entry.last_beat_at) &&
							entry.seconds >= WATCH_RULES.minAccountedSecs
					)
					.map((entry) => `${entry.anime_id}:${entry.episode_id}`)
			).size;
		case 'comment_1':
			return data.comments.filter((c) => c.user_id === userId && todayOf(c.created_at)).length;
		case 'daily_claim':
			return data.users.find((u) => u.id === userId)?.last_claim === today ? 1 : 0;
		case 'watchlist_1':
			return data.watchlist.filter((w) => w.user_id === userId && todayOf(w.added_at)).length;
		case 'rate_5':
			return data.watchlist.filter((w) => w.user_id === userId && Number(w.score) > 0).length;
		default:
			return 0;
	}
};

const requireAdmin = (ctx: Ctx) => {
	const user = authed(ctx);
	if (user.role === 'User') throw error(403, 'Admins only');
	return user;
};

/** Member list for the admin page. No password material leaves the store. */
const adminUsers: Handler = (ctx) => {
	requireAdmin(ctx);
	const page = Math.max(1, Number(ctx.url.searchParams.get('page') ?? 1) || 1);
	const limit = Math.min(100, Math.max(10, pageLimit(ctx.url.searchParams.get('limit'), 50) || 50));
	const rows = [...db().users].sort((a, b) =>
		String(b.created_at ?? '').localeCompare(String(a.created_at ?? ''))
	);
	const users = rows.slice((page - 1) * limit, page * limit).map((user) => ({
		id: user.id,
		username: user.username,
		email: user.email,
		role: user.role,
		created_at: user.created_at,
		level: user.level,
		xp: user.xp,
		avatar: avatarOf(user),
		email_verified: user.email_verified !== false,
		banned: Boolean(user.banned),
		ban_reason: user.ban_reason ?? '',
		ban_until: user.ban_until ?? null
	}));
	return ok({ users, total: rows.length });
};

/**
 * Set a member's password. Without a mailer this is the only recovery path, so
 * the new password is returned once for the admin to hand over, and every
 * session for that account is dropped.
 */
const adminResetPassword: Handler = async (ctx) => {
	requireAdmin(ctx);
	const user = db().users.find((entry) => entry.id === (ctx.params.id ?? ctx.params.slug));
	if (!user) return json({ success: false, message: 'No such member' }, { status: 404 });
	const body = (await ctx.request.json().catch(() => ({}))) as { password?: unknown };
	const given = String(body.password ?? '').trim();
	const password = given.length >= 6 ? given : randomBytes(9).toString('base64url');
	user.password = hashPassword(password);
	db().sessions = db().sessions.filter((session) => session.user_id !== user.id);
	save();
	return ok({ success: true, username: user.username, password });
};

/**
 * Change a member's role. Reserved to Admins — a Mod can use the rest of the
 * panel but cannot promote itself — and the instance always keeps one Admin, so
 * demoting the only one is refused instead of locking everyone out.
 */
const adminSetRole: Handler = async (ctx) => {
	const actor = requireAdmin(ctx);
	if (actor.role !== 'Admin') throw error(403, 'Admins only');
	const body = (await ctx.request.json().catch(() => ({}))) as { role?: unknown };
	const role = String(body.role ?? '') as Role;
	if (role !== 'User' && role !== 'Mod' && role !== 'Admin') throw error(400, 'Unknown role');
	const target = db().users.find((entry) => entry.id === (ctx.params.id ?? ctx.params.slug));
	if (!target) return json({ success: false, message: 'No such member' }, { status: 404 });
	const admins = db().users.filter((entry) => entry.role === 'Admin').length;
	if (target.role === 'Admin' && role !== 'Admin' && admins === 1) {
		return json(
			{ success: false, message: 'The instance needs at least one Admin' },
			{ status: 409 }
		);
	}
	if (target.role === role) return ok({ success: true, id: target.id, role });
	target.role = role;
	save();
	return ok({ success: true, id: target.id, username: target.username, role });
};

/**
 * Ban a member, or lift it. A ban drops every session the account holds, so it
 * takes effect on the next request rather than whenever the cookie happens to
 * expire; `ban_until` empty means indefinitely.
 */
const adminSetBan: Handler = async (ctx) => {
	const actor = requireAdmin(ctx);
	const target = db().users.find((entry) => entry.id === (ctx.params.id ?? ctx.params.slug));
	if (!target) return json({ success: false, message: 'No such member' }, { status: 404 });
	if (target.id === actor.id) throw error(400, 'You cannot ban yourself');
	if (target.role === 'Admin' && actor.role !== 'Admin') throw error(403, 'Admins only');
	const body = (await ctx.request.json().catch(() => ({}))) as {
		banned?: unknown;
		reason?: unknown;
		until?: unknown;
	};
	const banned = body.banned !== false;
	const until = String(body.until ?? '').trim();
	target.banned = banned;
	if (banned) {
		target.ban_reason = String(body.reason ?? '').slice(0, 200);
		target.ban_until = until && !Number.isNaN(Date.parse(until)) ? until : null;
		db().sessions = db().sessions.filter((session) => session.user_id !== target.id);
	} else {
		target.ban_reason = '';
		target.ban_until = null;
	}
	save();
	return ok({
		success: true,
		id: target.id,
		username: target.username,
		banned: Boolean(target.banned),
		reason: target.ban_reason ?? '',
		until: target.ban_until ?? null
	});
};

/** Recent comments with the flag that hides them, for the moderation list. */
const adminDeleteUser: Handler = async (ctx) => {
	const actor = requireAdmin(ctx);
	const target = db().users.find((entry) => entry.id === (ctx.params.id ?? ctx.params.slug));
	if (!target) return json({ success: false, message: 'No such member' }, { status: 404 });
	if (target.id === actor.id) throw error(400, 'You cannot delete your own account here');
	if (target.role === 'Admin' && actor.role !== 'Admin') throw error(403, 'Admins only');
	const username = target.username;
	purgeAccount(target.id);
	return ok({ success: true, id: target.id, username });
};

const adminComments: Handler = (ctx) => {
	requireAdmin(ctx);
	const only = ctx.url.searchParams.get('filter') ?? 'all';
	const rows = [...db().comments]
		.sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')))
		.filter((row) => (only === 'hidden' ? row.hidden : only === 'visible' ? !row.hidden : true))
		.slice(0, 100)
		.map((row) => {
			const author = db().users.find((user) => user.id === row.user_id);
			return {
				id: row.id,
				body: row.body,
				created_at: row.created_at,
				hidden: Boolean(row.hidden),
				target_type: row.target_type,
				target_id: row.target_id,
				username: author?.username ?? 'unknown',
				avatar: author ? avatarOf(author) : ''
			};
		});
	return ok({ success: true, comments: rows });
};

/** Hide or restore a comment. Hidden comments vanish from every public read. */
const adminHideComment: Handler = async (ctx) => {
	requireAdmin(ctx);
	const row = db().comments.find((comment) => comment.id === (ctx.params.id ?? ctx.params.slug));
	if (!row) return json({ success: false, message: 'No such comment' }, { status: 404 });
	const body = (await ctx.request.json().catch(() => ({}))) as { hidden?: unknown };
	row.hidden = body.hidden !== false;
	save();
	return ok({ success: true, id: row.id, hidden: row.hidden });
};

/** The request pool, as the admin queue: one row per title still pending. */
const adminRequests: Handler = (ctx) => {
	requireAdmin(ctx);
	const sort = (ctx.url.searchParams.get('sort') ?? 'most') as 'most' | 'recent' | 'waiting' | 'az';
	return ok({ success: true, requests: pool(sort), totals: poolTotals() });
};

/**
 * Close a request. `approve` marks the title wanted and notifies the queue;
 * `dismiss` drops every pending request for it. Neither adds the title to the
 * catalog — an admin does that through the media form.
 */
const adminSettleRequest: Handler = async (ctx) => {
	requireAdmin(ctx);
	const body = (await ctx.request.json().catch(() => ({}))) as {
		action?: unknown;
		anime_id?: unknown;
	};
	const action = String(body.action ?? 'dismiss');
	const animeId = String(body.anime_id ?? ctx.params.id ?? ctx.params.slug);
	if (!animeId) throw error(400, 'Missing title');
	const rows = db().requests.filter((row) => row.anime_id === animeId && row.status === 'PENDING');
	if (!rows.length) return json({ success: false, message: 'Nothing pending' }, { status: 404 });
	const stamp = new Date().toISOString();
	for (const row of rows) {
		row.status = action === 'approve' ? 'APPROVED' : 'DISMISSED';
		row.settled_at = stamp;
		if (action === 'approve') {
			notify(
				row.user_id,
				'system',
				'Your request was approved',
				`${row.title} is on the admin list — it lands as soon as a source is added.`,
				'/requests'
			);
		}
	}
	save();
	return ok({ success: true, action, anime_id: animeId, affected: rows.length });
};

/** Whole document as a download, for a snapshot before opening the site up. */
const adminBackup: Handler = (ctx) => {
	requireAdmin(ctx);
	const stamp = new Date().toISOString().slice(0, 10);
	return new Response(JSON.stringify(db(), null, 1), {
		headers: {
			'content-type': 'application/json',
			'content-disposition': `attachment; filename="reanime-${stamp}.json"`,
			'cache-control': 'no-store'
		}
	});
};

/**
 * Operator-supplied playback. Rows are per episode and per language; the watch
 * page plays them with the normal player. Only an admin may write here, and only
 * http(s) URLs are accepted.
 */
const adminMedia: Handler = (ctx) => {
	requireAdmin(ctx);
	const rows = [...(db().media ?? [])].sort(
		(a, b) => a.anime_id.localeCompare(b.anime_id) || a.episode - b.episode
	);
	return ok({ media: rows });
};

const adminAddMedia: Handler = async (ctx) => {
	const user = requireAdmin(ctx);
	const body = (await ctx.request.json().catch(() => ({}))) as Record<string, unknown>;
	const animeId = String(body.anime_id ?? '').trim();
	const url = String(body.url ?? '').trim();
	if (!animeId || !/^https?:\/\//i.test(url)) {
		return json(
			{ success: false, message: 'anime_id and an http(s) url are required' },
			{ status: 400 }
		);
	}
	const episode = Math.max(1, Math.round(Number(body.episode) || 1));
	const lang = body.lang === 'dub' ? 'dub' : 'sub';
	const row: MediaRow = {
		id: uid(10),
		anime_id: animeId,
		episode,
		lang,
		kind: body.kind === 'mp4' ? 'mp4' : 'hls',
		url,
		label: String(body.label ?? 'HD-2').slice(0, 24),
		provider: String(body.provider ?? 'local').slice(0, 24),
		subtitles: Array.isArray(body.subtitles)
			? (body.subtitles as Record<string, unknown>[])
					.map((track) => ({
						label: String(track.label ?? 'English').slice(0, 32),
						lang: String(track.lang ?? 'en').slice(0, 12),
						url: String(track.url ?? ''),
						default: Boolean(track.default)
					}))
					.filter((track) => /^https?:\/\//i.test(track.url))
			: [],
		added_at: new Date().toISOString(),
		added_by: user.id
	};
	db().media.push(row);
	save();
	return ok({ success: true, media: row });
};

const adminDeleteMedia: Handler = (ctx) => {
	requireAdmin(ctx);
	const id = ctx.params.id ?? ctx.params.slug;
	const before = db().media.length;
	db().media = db().media.filter((row) => row.id !== id);
	if (db().media.length === before)
		return json({ success: false, message: 'No such source' }, { status: 404 });
	save();
	return ok({ success: true });
};

const adminQuests: Handler = (ctx) => {
	requireAdmin(ctx);
	return ok({ quests: db().quests.length ? db().quests : QUESTS });
};

const adminSaveQuests: Handler = async (ctx) => {
	requireAdmin(ctx);
	const body = (await ctx.request.json().catch(() => ({}))) as { quests?: unknown };
	const rows = Array.isArray(body.quests) ? body.quests : [];
	const clean = rows
		.map((row) => {
			const q = row as Record<string, unknown>;
			const title = String(q.title ?? '').trim();
			if (!title) return null;
			return {
				id: String(q.id ?? title.toLowerCase().replace(/[^a-z0-9]+/g, '_')).slice(0, 40),
				title: title.slice(0, 80),
				description: String(q.description ?? '').slice(0, 200),
				goal: Math.max(1, Math.min(999, Math.round(Number(q.goal) || 1))),
				reward: Math.max(0, Math.min(10000, Math.round(Number(q.reward) || 0))),
				kind: q.kind === 'weekly' ? ('weekly' as const) : ('daily' as const)
			};
		})
		.filter((row): row is NonNullable<typeof row> => row !== null);
	if (!clean.length) throw error(400, 'At least one quest is required');
	db().quests = clean;
	save();
	return ok({ success: true, quests: clean });
};

/* ------------------------------------------------------------ site settings -- */

const siteNotice = (ctx: Ctx) => {
	return ok({ notice: noticeForDisplay(db().site.notice) });
};

const adminSite: Handler = (ctx) => {
	requireAdmin(ctx);
	return ok({ site: db().site });
};

const adminSaveSite: Handler = async (ctx) => {
	requireAdmin(ctx);
	const body = (await ctx.request.json().catch(() => ({}))) as { notice?: Record<string, unknown> };
	const raw = body.notice ?? {};
	const text = String(raw.text ?? '')
		.trim()
		.slice(0, 240);
	const notice = {
		enabled: Boolean(raw.enabled) && text.length > 0,
		dismissible: raw.dismissible === undefined ? true : Boolean(raw.dismissible),
		eyebrow: String(raw.eyebrow ?? '')
			.trim()
			.slice(0, 48),
		text,
		href: String(raw.href ?? '')
			.trim()
			.slice(0, 400),
		ctaLabel: String(raw.ctaLabel ?? '')
			.trim()
			.slice(0, 32),
		ctaHref: String(raw.ctaHref ?? '')
			.trim()
			.slice(0, 400)
	};
	db().site = { ...db().site, notice };
	save();
	return ok({ success: true, site: db().site });
};

const adminSaveRegistration: Handler = async (ctx) => {
	requireAdmin(ctx);
	const body = (await ctx.request.json().catch(() => ({}))) as { mode?: string; code?: string };
	const mode = body.mode === 'invite' ? 'invite' : 'open';
	const code = String(body.code ?? '')
		.trim()
		.slice(0, 64);
	if (mode === 'invite' && code.length < 3) {
		return json(
			{ message: 'An invite code needs at least 3 characters', success: false },
			{ status: 400 }
		);
	}
	db().site = { ...db().site, registration: { mode, code: mode === 'invite' ? code : '' } };
	save();
	return ok({ success: true, registration: db().site.registration });
};

const adminShop: Handler = (ctx) => {
	requireAdmin(ctx);
	return ok({ items: shopItems() });
};

const adminSaveShop: Handler = async (ctx) => {
	requireAdmin(ctx);
	const body = (await ctx.request.json().catch(() => ({}))) as { items?: unknown };
	const rows = Array.isArray(body.items) ? body.items : [];
	const TYPES = new Set(['frame', 'nameplate', 'profile_effect', 'boost']);
	const clean = rows
		.map((row) => {
			const item = row as Record<string, unknown>;
			const name = String(item.name ?? '').trim();
			const type = String(item.type ?? 'frame') as
				'frame' | 'nameplate' | 'profile_effect' | 'boost';
			if (!name || !TYPES.has(type)) return null;
			const price = Math.max(0, Math.min(100000, Math.round(Number(item.price) || 0)));
			return {
				id:
					String(item.id ?? '').trim() ||
					`${type}_${name
						.toLowerCase()
						.replace(/[^a-z0-9]+/g, '_')
						.replace(/^_|_$/g, '')}`,
				type,
				name: name.slice(0, 60),
				description: String(item.description ?? '').slice(0, 160),
				price,
				rarity: (['common', 'rare', 'legendary', 'mythic', 'ultra_mythic'] as const).includes(
					item.rarity as never
				)
					? (item.rarity as 'common' | 'rare' | 'legendary' | 'mythic' | 'ultra_mythic')
					: 'common'
			};
		})
		.filter((row): row is NonNullable<typeof row> => row !== null);
	const seen = new Set<string>();
	const unique = clean.filter((row) => (seen.has(row.id) ? false : (seen.add(row.id), true)));
	db().shop = unique;
	save();
	return ok({ success: true, items: shopItems() });
};

const adminExport: Handler = (ctx) => {
	requireAdmin(ctx);
	const store = db();
	const snapshot = {
		version: 1,
		exported_at: new Date().toISOString(),
		counts: Object.fromEntries(
			COLLECTIONS.map((key) => [
				key,
				(store as unknown as Record<string, unknown[]>)[key]?.length ?? 0
			])
		)
	};
	return json({ ...snapshot, data: store });
};

const adminImport: Handler = async (ctx) => {
	requireAdmin(ctx);
	const body = (await ctx.request.json().catch(() => ({}))) as { data?: Record<string, unknown[]> };
	if (!body.data) throw error(400, 'Missing data');
	const store = db() as unknown as Record<string, { id?: string }[]>;
	const merged: Record<string, number> = {};
	for (const key of COLLECTIONS) {
		const incoming = body.data[key];
		if (!Array.isArray(incoming)) continue;
		const existing = Array.isArray(store[key]) ? store[key] : (store[key] = []);
		let added = 0;
		for (const row of incoming) {
			const id = (row as { id?: string })?.id;
			if (!id) continue;
			const at = existing.findIndex((r) => r.id === id);
			if (at >= 0) existing[at] = row as { id?: string };
			else {
				existing.push(row as { id?: string });
				added += 1;
			}
		}
		merged[key] = added;
	}
	save();
	return ok({ success: true, added: merged });
};

const quests: Handler = (ctx) => {
	const user = authed(ctx);
	return ok({
		success: true,
		quests: (db().quests.length ? db().quests : QUESTS).map((q) => {
			const progress = Math.min(q.goal, questProgress(user.id, q.id));
			const claimed = user.claimed_quests.includes(q.id);
			return { ...q, claimed, claimable: !claimed && progress >= q.goal, progress };
		}),
		xp: levelFromXp(user.xp),
		nextLevelXp: xpForLevel(user.level)
	});
};

const xpOverview: Handler = (ctx) => ok(xpPage(authed(ctx)));

const claimQuest: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	const quest = QUESTS.find((q) => q.id === body.id);
	if (!quest) return json({ success: false }, { status: 404 });
	if (user.claimed_quests.includes(quest.id))
		return json({ success: false, message: 'Already claimed' }, { status: 409 });
	if (questProgress(user.id, quest.id) < quest.goal)
		return json({ success: false, message: 'Quest not finished' }, { status: 409 });
	user.claimed_quests.push(quest.id);
	user.selenite += quest.reward;
	save();
	return ok({ success: true, selenite: user.selenite });
};

/* --------------------------------------------------------------- support -- */

const tickets: Handler = (ctx) => {
	const user = currentUser(ctx.cookies)?.user;
	if (!user) return ok({ success: true, tickets: [] });
	return ok({
		success: true,
		tickets: db()
			.tickets.filter((t) => t.user_id === user.id)
			.map((t) => ({ ...t, time: timeAgo(t.created_at) }))
	});
};

const createTicket: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	const ticket = {
		id: uid(),
		user_id: user.id,
		subject: String(body.subject ?? 'Support request').slice(0, 140),
		category: String(body.category ?? 'Other'),
		status: 'open' as const,
		created_at: new Date().toISOString(),
		messages: [
			{ from: 'user' as const, body: String(body.body ?? ''), at: new Date().toISOString() }
		]
	};
	db().tickets.push(ticket);
	save();
	return ok({ success: true, ticket });
};

const requestsMine: Handler = (ctx) => {
	const user = currentUser(ctx.cookies)?.user;
	if (!user) return json({ error: 'Missing or invalid token' }, { status: 401 });
	return json(myRequests(user.id));
};

const requestsPool: Handler = (ctx) => {
	// Reading the pool is where the release sweep runs: a title whose air date
	// has passed is settled, its requests turn SOLVED and the askers get told.
	settleRequests();
	const sort = (ctx.url.searchParams.get('sort') ?? 'most') as RequestSort;
	const q = (ctx.url.searchParams.get('q') ?? '').trim();
	const user = currentUser(ctx.cookies)?.user;
	const totals = poolTotals();
	const mine = new Set(
		user
			? db()
					.requests.filter((r) => r.user_id === user.id && r.status !== 'SOLVED')
					.map((r) => r.anime_id)
			: []
	);
	const rows = pool(sort, q).map((row) => ({
		...row,
		slug: row.anime_id,
		pending: row.count,
		requested: mine.has(row.anime_id)
	}));
	return ok({
		success: true,
		anime_count: totals.titles,
		pending_total: totals.pending,
		page: 1,
		has_more: false,
		requests: rows
	});
};

/** `POST /requests/{slug}` — no body, one row per member per title. */
const requestAdd: Handler = (ctx) => {
	const user = currentUser(ctx.cookies)?.user;
	if (!user) return json({ error: 'Missing or invalid token' }, { status: 401 });
	const slug = String(ctx.params.slug ?? '');
	const anime =
		searchCatalog().anime.find((a) => a.anime_id === slug) ??
		searchCatalog().anime.find((a) => a.anime_id.endsWith(`-${slug}`));
	if (!anime) return json({ error: 'could not extract anime ID from identifier' }, { status: 400 });
	const flags = availability(anime);
	if (flags.canWatch) return json({ error: 'This title is already available' }, { status: 400 });
	if (flags.upcoming)
		return json({ error: 'This title has not been released yet' }, { status: 400 });
	const result = addRequest({ id: user.id, username: user.username }, anime);
	notify(
		user.id,
		'anime',
		'Request added',
		`${anime.title.english || anime.title.romaji || anime.anime_id} joined the request queue. We will tell you the moment it is playable.`,
		`/anime/${anime.anime_id}`,
		anime.cover_image?.large ?? null
	);
	save();
	save();
	save();
	save();
	return ok(result);
};

const guidelines: Handler = () =>
	ok({
		success: true,
		version: '2026.11',
		updated_at: '2026-11-04T00:00:00.000Z',
		sections: [
			{
				id: 'respect',
				title: 'Respect each other',
				body: 'No harassment, hate speech, or targeted abuse. Disagree with the argument, not the person.'
			},
			{
				id: 'spoilers',
				title: 'Mark spoilers',
				body: 'Use the spoiler toggle for anything past the current episode of a show. Tags in chat use ||triple pipes||.'
			},
			{
				id: 'piracy',
				title: 'No links to other streams',
				body: 'Do not advertise other streaming sites or file hosts.'
			},
			{
				id: 'adult',
				title: 'Keep it clean',
				body: 'No adult media, gore, or sexual content in avatars, banners, chat or comments.'
			},
			{
				id: 'spam',
				title: 'No spam or self-promotion',
				body: 'One post per topic. Repeated promotion is removed and can strike the account.'
			}
		]
	});

const siteConfig: Handler = () =>
	ok({
		email_verification_enabled: true,
		require_verified_email_chat: false,
		require_verified_email_community: false,
		require_verified_email_episode_comments: false
	});

let popularTop: { at: number; rows: any[] } | null = null;

/** The five most popular titles that resolve, cached for five minutes. */
function popularTopAnime(cardFor: (id: string, i: number) => any) {
	if (popularTop && Date.now() - popularTop.at < 300_000) return popularTop.rows;
	// Resolving every catalogue row through the detail snapshot costs about a
	// second; the list only needs five, so the ranking is walked and abandoned.
	const ranked = searchCatalog()
		.anime.filter((a) => a.popularity > 0 && a.anime_id)
		.sort((a, b) => b.popularity - a.popularity);
	const rows: any[] = [];
	for (const entry of ranked) {
		if (!byId(entry.anime_id) && !animeFor(entry.anime_id)) continue;
		rows.push(cardFor(entry.anime_id, rows.length));
		if (rows.length === 5) break;
	}
	popularTop = { at: Date.now(), rows };
	return rows;
}

const leaderboard: Handler = (ctx) => {
	// `period`/`range` picks the board. There is no honest time-windowed
	// completion timestamp (updated_at moves with notes/edits), so the
	// boards are lifetime totals and the UI labels them as such.
	const range = ctx.url.searchParams.get('period') ?? ctx.url.searchParams.get('range') ?? 'week';
	const limit = Math.min(25, Math.max(3, pageLimit(ctx.url.searchParams.get('limit'), 10) || 10));

	// ReAnime v1 boards: Most completed by default, Most shards for the month
	// range. The value is the board's own number; level rides along for the badge.
	const completedCount = new Map<string, number>();
	for (const row of db().watchlist) {
		if (row.status === 'Completed')
			completedCount.set(row.user_id, (completedCount.get(row.user_id) ?? 0) + 1);
	}
	const board = range === 'shards' ? 'shards' : 'completed';
	const boardLabel = board === 'shards' ? 'Most shards' : 'Most completed';
	const metricOf = (u: User) =>
		board === 'shards' ? (u.shards?.total ?? 0) : (completedCount.get(u.id) ?? 0);
	const nameOf = (u: User) => u.display_name || u.username;
	const rankedUsers = db()
		.users.filter((u) => !u.banned && !u.isPrivate)
		.sort((a, b) => metricOf(b) - metricOf(a) || nameOf(a).localeCompare(nameOf(b)));
	const valueOf = (u: User) => metricOf(u).toLocaleString('en-US');

	const podium = rankedUsers.slice(0, 3).map((u, i) => ({
		order: i + 1,
		rank: i + 1,
		name: nameOf(u),
		xp: valueOf(u),
		level: u.level,
		avatar: avatarOf(u),
		frame: u.avatarFrame ?? '',
		rn_class: plateClass(u.nameplate),
		rn_delay: plateDelay(u.username),
		titleSeen: (u as any).titleSeen ?? (u as any).title ?? '',
		title2: (u as any).title2 ?? '',
		profileEffect: (u as any).profileEffect ?? '',
		role: u.role ?? 'User',
		donator: Boolean((u as any).donator || ((u.shards as any)?.donator_points ?? 0) > 0)
	}));

	const contenders = rankedUsers.slice(3, limit).map((u, i) => ({
		href: `/@${u.username}`,
		rank: i + 4,
		name: nameOf(u),
		xp: valueOf(u),
		lvl: String(u.level),
		level: u.level,
		avatar: avatarOf(u),
		frame: u.avatarFrame ?? '',
		rn_class: plateClass(u.nameplate),
		rn_delay: plateDelay(u.username),
		titleSeen: (u as any).titleSeen ?? (u as any).title ?? '',
		title2: (u as any).title2 ?? '',
		profileEffect: (u as any).profileEffect ?? '',
		role: u.role ?? 'User',
		donator: Boolean((u as any).donator || ((u.shards as any)?.donator_points ?? 0) > 0)
	}));

	const bannedIds = new Set(db().users.filter((u) => u.banned).map((u) => u.id));
	const replyCounts = new Map<string, number>();
	for (const c of db().comments)
		if (c.parent_id) replyCounts.set(c.parent_id, (replyCounts.get(c.parent_id) ?? 0) + 1);
	const dislikeCounts = new Map<string, number>();
	for (const v of db().votes ?? [])
		if (v.direction === -1 && v.target_type === 'comment')
			dislikeCounts.set(v.target_id, (dislikeCounts.get(v.target_id) ?? 0) + 1);
	const liveComments = [...db().comments]
		.filter((c) => !c.hidden && !c.deleted_at && !bannedIds.has(c.user_id))
		// Deterministic ties: equal likes fall to the newer comment first.
		.sort((a, b) => b.likes - a.likes || Date.parse(b.created_at) - Date.parse(a.created_at))
		.slice(0, 5)
		.map((c, i) => {
			const author = commentAuthor(c);
			return {
				id: c.id,
				user_vote: voteOf('comment', c.id, viewerId(ctx)),
				rank: i + 1,
				author: author.name,
				avatar: author.avatar,
				level: author.level,
				frame: author.frame,
				ago: timeAgo(c.created_at),
				rn_class: plateClass(author.plate),
				rn_delay: plateDelay(author.name),

				body: c.body.slice(0, 160),
				likes: String(c.likes),
				dislikes: String(dislikeCounts.get(c.id) ?? 0),
				replies: String(replyCounts.get(c.id) ?? 0),
				// The stored key may predate a catalogue refresh, so the link is resolved;
				// the fragment is what makes the row open *this* comment rather than the
				// top of a page holding forty of them.
				href: (() => {
					const base = commentHref(c.target_type, c.target_id);
					return base ? `${base}#comment-${c.id}` : '';
				})()
			};
		});
	const topComments = liveComments.slice(0, 5);

	const counts = new Map<string, number>();
	for (const p of db().progress) counts.set(p.anime_id, (counts.get(p.anime_id) ?? 0) + 1);
	const commentCounts = new Map<string, number>();
	for (const c of db().comments) {
		if (c.target_type !== 'anime') continue;
		commentCounts.set(c.target_id, (commentCounts.get(c.target_id) ?? 0) + 1);
	}
	const cardFor = (id: string, i: number) => {
		const cat = byId(id);
		const full = animeFor(id);
		const title = full?.title ?? cat?.title ?? {};
		const desc = String(full?.description ?? '')
			.replace(/<[^>]*>/g, ' ')
			.replace(/\s+/g, ' ')
			.trim();
		return {
			href: `/anime/${id}`,
			cover: full?.cover_image?.large ?? cat?.cover_image?.large ?? '',
			rank: String(i + 1),
			score: (() => {
				const raw = Number(full?.average_score ?? cat?.average_score ?? 0);
				return (raw > 10 ? raw / 10 : raw).toFixed(1);
			})(),
			title: title.english || title.romaji || title.native || id,
			desc: desc.slice(0, 180),
			episodes: full?.episodes_total ?? null,
			views: counts.get(id) ?? 0,
			comments: commentCounts.get(id) ?? 0
		};
	};
	const liveAnime = [...counts.entries()]
		// Ids that no longer resolve to a catalogue entry are leftovers from old
		// clients; a card for them would render as "undefined".
		.filter(([id]) => Boolean(byId(id) || animeFor(id)))
		.sort((a, b) => b[1] - a[1])
		.slice(0, 5)
		.map(([animeId], i) => cardFor(animeId, i));
	// Nothing watched yet on a fresh deploy: the board still leads with the
	// catalogue's most popular titles rather than rendering empty. Scanning the whole
	// catalogue and resolving every row costs about a second, so it is memoised --
	// the catalogue is static and the card only reads popularity and metadata.
	const topAnime = liveAnime.length ? liveAnime : popularTopAnime(cardFor);

	return ok({
		success: true,
		leaderboard: rankedUsers.slice(0, 25).map((u, i) => ({
			rank: i + 1,
			...publicUser(u),
			rank_tag: rankFor(u.level).name,
			title: titleFor(u.level)
		})),
		podium,
		contenders,
		board: boardLabel,
		top_comments: topComments,
		top_anime: topAnime,
		period: range,
		limit
	});
};

const chatMessages: Handler = async (ctx) => {
	// Converge on the committed log first: another isolate may hold the newest
	// lines, and answering from a stale copy makes sent messages vanish.
	// Narrow chat-only sync keeps this fresh without a whole-document pull.
	await syncChat().catch(() => {});
	const since = Number(ctx.url.searchParams.get('since') ?? 0);
	const all = chat.history();
	const messages = since > 0 ? all.filter((m) => m.seq > since) : all;
	return ok({
		success: true,
		messages,
		online: (await onlineMembers()) ?? chat.onlineCount,
		seq: all.length ? all[all.length - 1].seq : 0
	});
};

const chatSend: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	const text = String(body.text ?? '').trim();
	if (!text) return json({ success: false, message: 'Empty message' }, { status: 400 });
	const message = chat.send(user, text);
	// Wait for this request's commit before answering: replying first let a
	// slow/conflicted commit be dropped with the isolate after the 200, which
	// read back as a message that never sent. force: bypass the inline
	// batching gate so the line is visible to the very next read.
	await flush({ force: true }).catch(() => {});
	return ok({ success: true, message });
};

/** Page heartbeat: whoever keeps beating counts as watching that episode. */
const watchPresence: Handler = async (ctx) => {
	const slug = String(ctx.params.slug ?? '');
	const anime = resolveAnime(slug) ?? animeFor(slug);
	if (!anime) return json({ success: false }, { status: 404 });
	const type = ctx.request.headers.get('content-type') ?? '';
	const body: any = type.includes('application/json')
		? await ctx.request.json().catch(() => ({}))
		: {};
	const episode = Number(ctx.url.searchParams.get('ep') ?? body.episode ?? 1) || 1;
	// A signed-in viewer counts once across their tabs; guests carry a per-tab token.
	const viewer = viewerId(ctx) ?? body.viewer;
	if (!isViewerId(viewer)) return json({ success: false, error: 'bad viewer' }, { status: 400 });
	if (ctx.url.searchParams.has('leave')) {
		leave(anime.anime_id, episode, viewer);
		return ok({ success: true, watching: watchingEpisode(anime.anime_id, episode) });
	}
	return ok({ success: true, watching: touch(anime.anime_id, episode, viewer) });
};

const chatReact: Handler = (ctx) => {
	authed(ctx);
	return ok({ success: true });
};

const onlineStats: Handler = async () => {
	const data = db();
	const cutoff = Date.now() - 10 * 60 * 1000;
	const recent = (row: any) =>
		new Date(row.updated_at ?? row.created_at ?? row.at ?? 0).getTime() > cutoff;
	// Guest rows carry no user id; counting them put a phantom member in "online now".
	const owner = (row: any) => row.user_id ?? row.userId ?? null;
	const watching = new Set(data.progress.filter(recent).map(owner).filter(Boolean));
	const online = await onlineMembers();
	const live = new Set(data.sessions.filter(recent).map(owner).filter(Boolean));
	return ok({
		success: true,
		online: online ?? live.size,
		watching: watching.size,
		members: data.users.length
	});
};

/* ----------------------------------------------------------------- table -- */

/* ------------------------------------------------------------------ chat -- */

const chatStream: Handler = (ctx) => {
	const encoder = new TextEncoder();
	let unsubscribe: (() => void) | null = null;
	const body = new ReadableStream({
		start(controller) {
			const sink = (event: string, data: unknown) => {
				controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
			};
			unsubscribe = chat.subscribe(sink);
			ctx.request.signal.addEventListener('abort', () => {
				unsubscribe?.();
				controller.close();
			});
		},
		cancel() {
			unsubscribe?.();
		}
	});
	return new Response(body, {
		headers: {
			'Content-Type': 'text/event-stream',
			'Cache-Control': 'no-cache, no transform',
			Connection: 'keep-alive',
			'X-Accel-Buffering': 'no'
		}
	});
};

/* --------------------------------------------------------------- streaming -- */

/**
 * The playable sources for one episode: rows the operator uploaded, or the
 * configured ladder. Empty means we have nothing we are allowed to serve, and
 * the page offers the official provider instead.
 */
const streamSources: Handler = async (ctx) => {
	const animeId = ctx.url.searchParams.get('anime') ?? ctx.url.searchParams.get('id') ?? '';
	const ep = ctx.url.searchParams.get('ep') ?? '1';
	const lang = ctx.url.searchParams.get('lang') === 'dub' ? 'dub' : 'sub';
	const sources = await serversFor(animeId, ep, lang);
	return ok({
		success: true,
		provider: sources[0]?.provider ?? null,
		sources: resignRows(sources)
	});
};

/**
 * Ask every provider for one episode and report each answer. Diagnostics for the
 * operator: it answers with counts and latencies, never with stream URLs, and it
 * is the only way to tell a provider that is down from one that lacks the title.
 */
const streamProbe: Handler = async (ctx) => {
	const anilist = (ctx.url.searchParams.get('anilist') ?? '16498').replace(/\D/g, '');
	const ep = (ctx.url.searchParams.get('ep') ?? '1').replace(/[^\d.]/g, '');
	const lang = ctx.url.searchParams.get('lang') === 'dub' ? 'dub' : 'sub';
	if (!anilist) return json({ success: false, message: 'Bad anilist id' }, { status: 400 });
	const results = await Promise.all(
		PROVIDERS.map((provider) => probeProvider(provider, anilist, ep || '1', lang))
	);
	// A title the sibling has never seen is built once for every provider at the same
	// time, so the first pass can time out everywhere. Retrying only the timeouts
	// separates a cold catalogue from a provider that is actually down.
	const retried = results.filter((row) => row.status === 'error' && row.ms >= 19_000);
	if (retried.length) {
		const again = await Promise.all(
			retried.map((row) => probeProvider(row.provider, anilist, ep || '1', lang))
		);
		for (const row of again) {
			const at = results.findIndex((existing) => existing.provider === row.provider);
			if (at >= 0) results[at] = row;
		}
	}
	return ok({
		success: true,
		anilist,
		ep: ep || '1',
		lang,
		answering: results.filter((r) => r.ok).length,
		providers: results.sort((a, b) => Number(b.ok) - Number(a.ok) || a.ms - b.ms)
	});
};

/** Providers that can appear in the server menu on this deployment. */
const streamProviders: Handler = () => {
	const providers = [...new Set((db().media ?? []).map((row) => row.provider || 'local'))];
	return ok({ success: true, providers });
};

/** Relay parameters are signed, so only URLs this server resolved can be fetched. */
const signed = (ctx: Ctx): URLSearchParams | null =>
	verifyQuery(ctx.url.searchParams) ? ctx.url.searchParams : null;

const upstreamOf = (ctx: Ctx): string | null => {
	const params = signed(ctx);
	if (!params) return null;
	try {
		const parsed = new URL(unb64(params.get('u') ?? ''));
		return /^https?:$/.test(parsed.protocol) ? parsed.toString() : null;
	} catch {
		return null;
	}
};

const keyOf = (ctx: Ctx): string | undefined => {
	const raw = ctx.url.searchParams.get('k');
	return raw ? unb64(raw) : undefined;
};

const refererOf = (ctx: Ctx): string | undefined => {
	const raw = ctx.url.searchParams.get('r');
	return raw ? unb64(raw) : undefined;
};

const mediaStream = (body: ReadableStream<Uint8Array>, type: string, cache: string) =>
	new Response(body, {
		headers: {
			'content-type': type,
			'cache-control': cache,
			'access-control-allow-origin': '*'
		}
	});

const mediaResponse = (
	body: string | Buffer | Uint8Array,
	type: string,
	cache = 'public, max-age=3600'
) =>
	new Response(body as unknown as BodyInit, {
		headers: {
			'content-type': type,
			'cache-control': cache,
			'access-control-allow-origin': '*'
		}
	});

/** Resolve one episode to playable servers; a failure carries the reason. */
// The player gives a resolve twelve seconds before it shows an error. The provider race
// stops at eight, which leaves the master fetch and the response inside that window; a
// cold scrape that has not answered by then is not going to start a video this visit.
const FAST_BUDGET_MS = Number(process.env.STREAM_FAST_BUDGET_MS ?? 8_000);
// The master and its variant are a convenience: the player can fetch both through the
// relay. They must never decide whether the answer arrives in time.
const FAST_MANIFEST_MS = Number(process.env.STREAM_FAST_MANIFEST_MS ?? 1_200);

/**
 * A pinned row whose segments answered 404 is not a source any more, but its playlist still
 * loads, so nothing else evicts it. The pin read drops such rows and, when nothing is left,
 * falls through to a fresh sweep instead of handing the viewer a dead button.
 */
/**
 * A row is only a source if its first segment downloads. A playlist that still loads but
 * whose media has expired is the failure a pin hides: the button looks alive, the player
 * gets a 404, and nothing evicts it. One ranged request before the pin is written, with a
 * short budget, keeps a dead row out of the store the next viewer reads.
 */
async function firstSegmentStatus(
	upstream: string,
	playlistKey?: string,
	referer?: string
): Promise<'ok' | 'gone' | 'unknown'> {
	const budget = Number(process.env.STREAM_VERIFY_MS ?? 900);
	const attempt = (async (): Promise<'ok' | 'gone' | 'unknown'> => {
		try {
			// `fetchManifest` rewrites every line it returns to our relay, and a relay path
			// resolved against the provider host asks that host for /api/v1/stream/segment:
			// a 403 that read as a dead row. Follow the playlists, and decode each relay line
			// back to the upstream URL before asking whether it downloads.
			let url = upstream;
			for (let hop = 0; hop < 3; hop += 1) {
				const { manifest } = await flattenManifest(url, playlistKey, referer);
				const line = manifest.split(/\r?\n/).find((row) => row && !row.startsWith('#'));
				if (!line) return 'unknown';
				const trimmed = line.trim();
				const target = trimmed.includes('/api/v1/stream/')
					? (upstreamOfRelay(trimmed) ?? new URL(trimmed, url).toString())
					: new URL(trimmed, url).toString();
				// A media playlist names a segment; anything else is another playlist to follow.
				if (/#EXTINF/.test(manifest) || !/#EXT-X-|#EXTM3U/.test(manifest))
					return await probeSegment(target, referer, budget);
				url = target;
			}
			return 'unknown';
		} catch {
			return 'unknown';
		}
	})();
	return Promise.race([
		attempt,
		new Promise<'unknown'>((resolve) => setTimeout(() => resolve('unknown'), budget + 400))
	]);
}

/** The upstream behind the first row: the row the player will start with. */
const upstreamOfHead = (servers: unknown[]): string => {
	const head = servers[0] as { hls?: string } | undefined;
	const relay = String(head?.hls ?? '');
	return relay.includes('?') ? (upstreamOfRelay(relay) ?? '') : '';
};

const rowLive = (row: { hls?: string }): boolean => {
	const upstream = row.hls ? upstreamOfRelay(row.hls) : null;
	return !upstream || !streamRowDead(upstream);
};

const streamResolve: Handler = async (ctx) => {
	const slug = ctx.url.searchParams.get('anime') ?? ctx.url.searchParams.get('id') ?? '';
	const ep = ctx.url.searchParams.get('ep') ?? '1';
	const lang = ctx.url.searchParams.get('lang') === 'dub' ? 'dub' : 'sub';
	const anime = slug ? (resolveAnime(slug) ?? animeFor(slug) ?? undefined) : undefined;
	const anilist = ctx.url.searchParams.get('anilist') ?? anime?.anilist_id ?? null;
	if (!anime && !anilist)
		return json({ success: false, servers: [], error: 'Unknown title.' }, { status: 404 });
	const wantBoth = ctx.url.searchParams.get('lang') === 'both';
	const id = anime?.anime_id ?? slug;
	// A dub sweep costs a provider request per provider; an episode without the tag has
	// nothing to find, so it is never started.
	const dubOffered = (): boolean => {
		if (!anime) return true;
		const row = episodesFor(anime as any).find((entry) => Number(entry.number) === Number(ep));
		if (row) return Boolean((row as { dub?: boolean }).dub);
		return Number((anime as { dubbed?: number }).dubbed ?? 0) > 0;
	};
	const NO_DUB = {
		success: false,
		provider: null,
		servers: [] as unknown[],
		cache: null,
		providers: null,
		error: 'This episode has no dub.'
	};
	if (!wantBoth) {
		// A flag is not evidence. The episode tag and AniList's series flag are stale for
		// titles whose providers do carry dubs (One Piece is tagged without one), so a dub
		// ask is always swept. What stops that costing a scrape per viewer is the negative
		// pin below: a title that answered "no dub" is remembered for hours.
		if (lang === 'dub') {
			const known = (await readPin(pinKey(String(id), ep, 'dub'))) as {
				servers?: unknown[];
				at?: number;
				none?: boolean;
			} | null;
			if (known?.none && Date.now() - Number(known.at ?? 0) < 6 * 60 * 60 * 1000) return ok(NO_DUB);
		}
		const wantFast = ctx.url.searchParams.get('fast') === '1';
		// A cold title costs its providers' first scrape, which is seconds and cannot be
		// optimised away at request time. The sweep pins the answer ahead of the viewer,
		// so a first visit reads one row instead of waiting on a scrape.
		const pinId = pinKey(String(id), ep, lang);
		// A host that serves one encode answers a dub ask with the sub's own file. Those rows
		// are not a dub, and a pin full of them is not a menu: it hides the providers that do
		// carry one, so the pin is dropped and the sweep runs again.
		const subKeys =
			lang === 'dub'
				? new Set(
						(
							await (async () => {
								const owned = (await serversFor(String(id), ep, 'sub')) as { hls?: string }[];
								const pin = ((await readPin(pinKey(String(id), ep, 'sub')))?.servers ?? []) as {
									hls?: string;
								}[];
								const known = [...owned, ...pin];
								// The sub is what tells a dub apart, so when neither store knows it the sweep is asked:
								// a page opens both tracks at once, and this call lands on the answer already in flight.
								if (known.length) return known;
								const swept = await resolvePlayback(String(id), anilist, ep, 'sub', {
									origin: ctx.url.origin,
									fast: true
								}).catch(() => null);
								return (swept?.servers ?? []) as { hls?: string }[];
							})()
						)
								.map((row) => playlistKey(String(row.hls ?? '')))
								// An embed carries no playlist of ours, so it has no key to collide with: an
								// empty key would match every embed and drop the dub rows a provider does carry.
								.filter(Boolean)
					)
				: null;
           const realDub = <R extends { hls?: string }>(rows: R[]): R[] =>
                   subKeys
                           ? rows.filter((row) => {
                                           const key = playlistKey(String(row.hls ?? ''));
                                           return !key || !subKeys.has(key);
                                   })
                           : rows;
		const stored = wantFast ? await readPin(pinId) : null;
		const pinned = stored
			? (() => {
					const live = realDub(stored.servers as { hls?: string }[]).filter(rowLive);
					return live.length ? { ...stored, servers: live } : null;
				})()
			: null;
		let playback: Awaited<ReturnType<typeof resolvePlayback>> = pinned
			? {
					servers: pinned.servers as never[],
					provider: pinned.provider ?? undefined,
					cache: 'pinned',
					error: undefined,
					providers: undefined
				}
			: await resolvePlayback(id, anilist, ep, lang, {
					origin: ctx.url.origin,
					// `fast` returns the first playable source so the video starts; the default sweep
					// answers with the whole menu; `slow` asks the hosts that need half a minute, on a
					// third call the player makes once the menu is already on screen.
					fast: wantFast,
					budgetMs: wantFast ? FAST_BUDGET_MS : undefined,
					slow: ctx.url.searchParams.get('slow') === '1',
					all: ctx.url.searchParams.get('all') === '1',
					// A pre-warm sweep names the direct hosts so it can never spend proxy credits; a
					only: (ctx.url.searchParams.get('providers') ?? '')
						.split(',')
						.map((p) => p.trim())
						.filter(Boolean)
				});
		if (subKeys) {
			const kept = realDub(playback.servers as { hls?: string }[]) as typeof playback.servers;
			if (kept.length !== playback.servers.length) playback = { ...playback, servers: kept };
		}
		// A cold episode can answer before its sweep finishes, and the page then renders a
		// card with no HD row while the same title answers fine on a reload. One cheap
		// retry that stops at the first playable source is a slower page, not an empty one.
		if (!playback.servers.length && !pinned) {
			const retry = await resolvePlayback(id, anilist, ep, lang, { fast: true, origin: ctx.url.origin }).catch(() => null);
			if (retry?.servers.length) playback = retry;
		}
		// Four labels on one file is one source, and the payload says so before the browser sees it.
		playback = {
			...playback,
			servers: dedupeTracks(playback.servers as { hls?: string }[]) as typeof playback.servers
		};
		// A live answer is worth pinning so the next viewer skips the sweep entirely, and a
		// fuller sweep replaces a thinner pin: the document then carries every provider, so
		// the menu a viewer sees does not grow a chip at a time on the next visit.
		// An empty dub answer is worth remembering too: without it every viewer of a show
		// with no dub pays a sweep to learn what the last viewer already learned.
		// The row the player will use is checked before it is remembered: a pin whose media has
		// expired is worse than no pin, because every viewer gets a dead button and nothing evicts it.
		if (
			wantFast &&
			playback.servers.length &&
			!streamRowChecked(upstreamOfHead(playback.servers))
		) {
			const head = playback.servers[0] as { hls?: string };
			const relay = String(head.hls ?? '');
			const upstream = relay.includes('?') ? upstreamOfRelay(relay) : null;
			if (upstream) {
				const query = new URLSearchParams(relay.slice(relay.indexOf('?') + 1));
				const status = await firstSegmentStatus(
					upstream,
					query.get('k') ? unb64(query.get('k') as string) : undefined,
					query.get('r') ? unb64(query.get('r') as string) : undefined
				);
				// A failed probe is evidence, not a verdict: the same file that answers 404 from one
				// egress answers 200 from another, so the row leaves this answer now and the menu
				// only on a second strike.
				if (status === 'gone') {
					noteStreamFault(upstream);
					playback = { ...playback, servers: playback.servers.slice(1) };
				} else if (status === 'ok') markStreamChecked(upstream);
			}
		}
		// Dropping a dead head must never empty the answer: one cheap refill keeps the page
		// playable instead of trading a dead button for no button.
		if (!playback.servers.length && pinned) {
			const refill = await resolvePlayback(id, anilist, ep, lang, { fast: true, origin: ctx.url.origin }).catch(() => null);
			if (refill?.servers.length) playback = refill;
		}

		if (lang === 'dub' && !playback.servers.length && !pinned)
			await writePin(pinId, { servers: [], provider: null, at: Date.now(), none: true } as never);
		if (playback.servers.length > ((pinned?.servers as unknown[] | undefined)?.length ?? 0))
			// Awaited: a write left to float is cancelled when the isolate answers, and a pin
			// that never lands is a menu that grows a chip at a time on the next visit.
			await writePin(pinId, {
				servers: (playback.servers as { hls?: string }[]).filter(rowLive),
				provider: playback.provider ?? null,
				at: Date.now()
			});
		// The master and its variant are two round trips the browser would otherwise make
		// before it can ask for a single segment, each waiting for the last. Both are one
		// CDN request for us, so the first-frame answer carries the variant already
		// rewritten to our relay and the player starts buffering immediately.
		let manifest: string | null = null;
		const flat = false;
		if (wantFast && playback.servers.length) {
			const relay = String((playback.servers[0] as { hls?: string }).hls ?? '');
			const upstream = relay.includes('?') ? upstreamOfRelay(relay) : null;
			const query = new URLSearchParams(relay.slice(relay.indexOf('?') + 1));
			const key = query.get('k') ? unb64(query.get('k') as string) : undefined;
			const referer = query.get('r') ? unb64(query.get('r') as string) : undefined;
			if (upstream) {
				try {
					const flattened = await Promise.race([
						flattenManifest(upstream, key, referer),
						new Promise<null>((resolve) => setTimeout(() => resolve(null), FAST_MANIFEST_MS))
					]);
					if (!flattened) throw new Error('manifest budget');
					// The player fetches the segments of this flattened text, so the link the relay records
					// on a playlist request is recorded here too.
					const firstLine = flattened.manifest
						.split(/\r?\n/)
						.find((line) => line && !line.startsWith('#'));
					const firstQuery = firstLine?.includes('?')
						? new URLSearchParams(firstLine.slice(firstLine.indexOf('?') + 1))
						: null;
					if (firstQuery?.get('u')) linkStreamRow(unb64(firstQuery.get('u') as string), upstream);
					// The player hands this text to hls.js as a blob, and a blob has no base URL:
					// every relative line, and every URI="" attribute, has to name its origin or
					// the player resolves it against `blob:` and never loads a segment.
					const origin = ctx.url.origin;
					const abs = (value: string) =>
						value.startsWith('http') ? value : new URL(value, origin).toString();
					manifest = flattened.manifest
						.split(/\r?\n/)
						.map((line) =>
							line && !line.startsWith('#')
								? abs(line.trim())
								: line.replace(/URI="([^"]+)"/g, (_match, uri: string) => `URI="${abs(uri)}"`)
						)
						.join('\n');
				} catch {
					// A playlist we cannot flatten still plays through the relay.
				}
			}
		}
		// Where the milliseconds went, so a slow resolve can be read straight off a curl.
		const timing = playback.timing
			? `store;dur=${playback.timing.store}, resolve;dur=${playback.timing.resolve}`
			: undefined;
		return ok(
			{
				success: playback.servers.length > 0,
				provider: playback.provider ?? null,
				// The menu is numbered here, not by the providers: their ids move from
				// episode to episode, so HD-5 would name a different source on the next one.
				servers: resignRows(
					numberServerRows(
						numberServerRows(
							playback.servers as unknown as { id: string; label: string; language?: string }[],
							lang,
							PROVIDERS
						)
					)
				),
				manifest,
				flat,
				cache: playback.cache ?? 'miss',
				providers: playback.providers ?? null,
				error: playback.error ?? null
			},
			200,
			timing ? { 'server-timing': timing } : undefined
		);
	}
	// Both audio tracks are offered on every episode, so a dub is one click away
	// even when the page opened on the sub (and the other way round).
	const dubWanted = lang === 'dub' || dubOffered();
	const [sub, dub] = await Promise.all([
		resolvePlayback(id, anilist, ep, 'sub', { origin: ctx.url.origin }),
		dubWanted ? resolvePlayback(id, anilist, ep, 'dub', { origin: ctx.url.origin }) : Promise.resolve(null)
	]);
	const shape = (playback: typeof sub, track: 'sub' | 'dub') => ({
		success: playback.servers.length > 0,
		provider: playback.provider ?? null,
		servers: resignRows(
			numberServerRows(
				numberServerRows(
					playback.servers as unknown as { id: string; label: string }[],
					track,
					PROVIDERS
				)
			)
		),
		cache: playback.cache ?? 'miss',
		providers: playback.providers ?? null,
		error: playback.error ?? null
	});
	const primary = shape(lang === 'dub' && dub ? dub : sub, lang);
	return ok({
		...primary,
		variants: { sub: shape(sub, 'sub'), dub: dub ? shape(dub, 'dub') : NO_DUB }
	});
};

/**
 * Per-provider episode counts for one title, so the audio row can say what actually
 * exists before any stream is asked for. Cheap (the hosts answer with their own list),
 * cached for half an hour, and answered with an empty list rather than an error when a
 * provider stays quiet: a badge is an improvement, not a requirement.
 */
const streamAvailability: Handler = async (ctx) => {
	const slug = ctx.url.searchParams.get('anime') ?? ctx.url.searchParams.get('id') ?? '';
	const anime = slug ? (resolveAnime(slug) ?? animeFor(slug) ?? undefined) : undefined;
	const anilist = ctx.url.searchParams.get('anilist') ?? anime?.anilist_id ?? null;
	if (!anilist)
		return json({ success: false, providers: [], error: 'Unknown title.' }, { status: 404 });
	// Ten hosts asked for a badge is the same answer for every viewer of a title, so it goes
	// through the colo cache as well as the isolate memo: the first viewer pays the probe,
	// the rest read it from the edge.
	const started = Date.now();
	const edge = getEdgeCache();
	const cacheKey = `https://ch.4kun.top/__availability/${String(anilist)}`;
	if (edge) {
		try {
			const hit = await edge.match(cacheKey);
			if (hit) return hit;
		} catch {
			/* a cache miss is not an error */
		}
	}
	const providers = await providerAvailability(String(anilist));
	const peak = (key: 'sub' | 'dub') =>
		providers.reduce(
			(best: number, row: ProviderAvailability) => (row[key] > best ? row[key] : best),
			0
		);
	const response = json(
		{
			success: true,
			anilist: String(anilist),
			providers,
			episodes: { sub: peak('sub'), dub: peak('dub') },
			audio: { sub: peak('sub') > 0, dub: peak('dub') > 0 }
		},
		{
			headers: {
				'cache-control': 'public, max-age=60, s-maxage=600',
				'server-timing': `availability;dur=${Date.now() - started}`
			}
		}
	);
	if (edge && providers.length) void edge.put(cacheKey, response.clone()).catch(() => {});
	return response;
};

/** Where the resolver points and whether it answers. */
const streamStatus: Handler = async () => {
	const up = await isUp();
	return ok({ success: true, base: resolverBase(), up });
};

/**
 * The streaming backend's own state: which path a resolve took, how long it held the
 * request, which hosts are open-circuited, and how the two caches are doing. Aggregate
 * only — no titles, no stream URLs, no tokens — so it is safe to leave unauthenticated
 * next to `/health` and it is the one page that tells a dead provider from a cache miss.
 */
const streamDiagnostics: Handler = async () => {
	const edge = getEdgeCache();
	return ok({
		success: true,
		at: new Date().toISOString(),
		resolver: resolverDiagnostics(),
		availability: {
			...availabilityStats,
			budgets: {
				softMs: Number(process.env.STREAM_AVAILABILITY_SOFT_MS ?? 1_200),
				hostMs: Number(process.env.STREAM_AVAILABILITY_TIMEOUT_MS ?? 3_500)
			}
		},
		resolve: {
			budgets: {
				fastMs: FAST_BUDGET_MS,
				manifestMs: FAST_MANIFEST_MS,
				resolveMs: Number(process.env.STREAM_RESOLVE_BUDGET_MS ?? 11_000),
				providerMs: Number(process.env.STREAM_PROVIDER_TIMEOUT_MS ?? 4_500)
			},
			pinStore: process.env.DATABASE_URL ? 'postgres' : 'edge-only'
		},
		edge: { ...edgeMetrics, available: Boolean(edge) }
	});
};

const streamManifest: Handler = async (ctx) => {
	if (!signed(ctx)) return json({ success: false, message: 'Bad stream token' }, { status: 403 });
	const url = upstreamOf(ctx);
	if (!url) return json({ success: false, message: 'Missing stream url' }, { status: 400 });
	// A playlist is small and re-requested by every viewer of the same episode, so the
	// edge holds it for a few seconds; the signed query is already part of the key.
	const edge = getEdgeCache();
	const cacheKey = new Request(ctx.request.url, { method: 'GET' });
	if (edge) {
		try {
			const hit = await edge.match(cacheKey);
			if (hit) return hit;
		} catch {
			/* a cache miss is not an error */
		}
	}
	try {
		const manifest = await fetchManifest(url, keyOf(ctx), refererOf(ctx));
		// A 404 on a segment has to condemn the row that lists it; the playlist is the only
		// place the two are seen together.
		const firstMedia = manifest.split(/\r?\n/).find((line) => line && !line.startsWith('#'));
		if (firstMedia)
			try {
				linkStreamRow(new URL(firstMedia.trim(), url).toString(), url);
			} catch {
				/* a malformed line is not worth failing the manifest for */
			}
		const response = mediaResponse(
			manifest,
			'application/vnd.apple.mpegurl',
			'public, max-age=5, s-maxage=30'
		);
		if (edge) void edge.put(cacheKey, response.clone()).catch(() => {});
		return response;
	} catch (err) {
		const message = err instanceof Error ? err.message : 'Manifest failed';
		if (/\b(403|404|410)\b/.test(message)) {
			const { evictStreams, markStreamDead } = await import('./anivexa');
			evictStreams(url);
			markStreamDead(url);
		} else if (/\b5\d\d\b/.test(message)) {
			// One upstream 5xx is a blip; a second inside a minute means the host is gone.
			const { noteStreamFault } = await import('./anivexa');
			noteStreamFault(url);
		}
		return json({ success: false, message }, { status: 502 });
	}
};

const streamSegment: Handler = async (ctx) => {
	if (!signed(ctx)) return json({ success: false, message: 'Bad stream token' }, { status: 403 });
	const url = upstreamOf(ctx);
	if (!url) return json({ success: false, message: 'Missing segment url' }, { status: 400 });
	// A segment is immutable and identical for every viewer of that episode, so the
	// edge keeps it: the first viewer pays the origin fetch, everyone after reads the
	// copy. Range requests bypass the cache, because a partial body must not be stored
	// as the whole segment.
	const edge = getEdgeCache();
	const ranged = Boolean(ctx.request.headers.get('range'));
	const cacheKey = new Request(ctx.request.url, { method: 'GET' });
	if (edge && !ranged) {
		try {
			const hit = await edge.match(cacheKey);
			if (hit) return hit;
		} catch {
			// A cache miss is not an error.
		}
	}
	try {
		const { body, stream, type } = await fetchSegment(url, refererOf(ctx));
		// A playable segment goes out as it arrives; only a wrapped one is buffered.
		const response = stream
			? mediaStream(stream, type, 'public, max-age=86400, immutable')
			: mediaResponse(body ?? new Uint8Array(), type, 'public, max-age=86400, immutable');
		if (edge && !ranged) void edge.put(cacheKey, response.clone()).catch(() => {});
		return response;
	} catch (err) {
		const message = err instanceof Error ? err.message : 'Segment failed';
		// A signed link that has aged out answers 403/404 forever; drop the cached
		// resolve so the next request (the player retries once) gets a fresh one.
		if (/\b(403|404|410)\b/.test(message)) {
			const { evictStreams, markStreamDead } = await import('./anivexa');
			evictStreams(url);
			markStreamDead(url);
		} else if (/\b5\d\d\b/.test(message)) {
			// One upstream 5xx is a blip; a second inside a minute means the host is gone.
			const { noteStreamFault } = await import('./anivexa');
			noteStreamFault(url);
		}
		return json({ success: false, message }, { status: 502 });
	}
};

const streamKey: Handler = async (ctx) => {
	if (!signed(ctx)) return json({ success: false, message: 'Bad stream token' }, { status: 403 });
	const url = upstreamOf(ctx);
	if (!url) return json({ success: false, message: 'Missing key url' }, { status: 400 });
	try {
		return mediaResponse(
			await fetchKey(url, refererOf(ctx)),
			'application/octet-stream',
			'private, max-age=600'
		);
	} catch (err) {
		return json(
			{ success: false, message: err instanceof Error ? err.message : 'Key failed' },
			{ status: 502 }
		);
	}
};

const streamSubtitle: Handler = async (ctx) => {
	if (!signed(ctx)) return json({ success: false, message: 'Bad stream token' }, { status: 403 });
	const url = upstreamOf(ctx);
	if (!url) return json({ success: false, message: 'Missing subtitle url' }, { status: 400 });
	try {
		const res = await fetch(url, {
			headers: {
				'user-agent': MEDIA_HEADERS['user-agent'],
				referer: refererOf(ctx) ?? MEDIA_HEADERS.referer
			},
			signal: AbortSignal.timeout(15_000)
		});
		if (!res.ok) throw new Error(`subtitle ${res.status}`);
		const format = (ctx.url.searchParams.get('f') ?? 'srt').toLowerCase();
		return mediaResponse(toVtt(await res.text(), format), 'text/vtt; charset=utf-8');
	} catch (err) {
		return json(
			{ success: false, message: err instanceof Error ? err.message : 'Subtitle failed' },
			{ status: 502 }
		);
	}
};

/** Seek-preview sprite sheet, rewritten so the sprites load through this origin. */
const streamThumbnails: Handler = async (ctx) => {
	if (!signed(ctx)) return json({ success: false, message: 'Bad stream token' }, { status: 403 });
	const url = upstreamOf(ctx);
	if (!url) return json({ success: false, message: 'Missing sprite url' }, { status: 400 });
	try {
		const res = await fetch(url, {
			headers: { 'user-agent': MEDIA_HEADERS['user-agent'], referer: MEDIA_HEADERS.referer },
			signal: AbortSignal.timeout(15_000)
		});
		if (!res.ok) throw new Error(`thumbnails ${res.status}`);
		// Cue payloads are sprite paths, absolute on some hosts and relative on others.
		// The sheet URL carries no trailing slash but acts as a directory for its sprites.
		const base = new URL(url.endsWith('/') ? url : `${url}/`);
		// The thumbnail plugin walks the file two lines at a time, so header noise
		// (NOTE/STYLE/REGION blocks) is dropped and only cues remain.
		const raw = (await res.text()).replace(/\r/g, '').split('\n');
		const cues: string[] = [];
		for (const line of raw) {
			const text = line.trim();
			if (!text) continue;
			if (/^(NOTE|STYLE|REGION)\b/.test(text)) continue;
			cues.push(line);
		}
		const vtt = cues
			.map((line) => {
				const text = line.trim();
				if (!text || text.startsWith('#') || text.startsWith('WEBVTT') || text.includes('-->'))
					return line;
				const [href, hash = ''] = text.split('#', 2);
				const absolute = /^https?:\/\//i.test(href) ? href : new URL(href, base).toString();
				return `/api/v1/stream/thumb?${signQuery(b64(absolute))}${hash ? `#${hash}` : ''}`;
			})
			.join('\n');
		return mediaResponse(vtt, 'text/vtt; charset=utf-8', 'public, max-age=86400');
	} catch (err) {
		return json(
			{ success: false, message: err instanceof Error ? err.message : 'Sprite sheet failed' },
			{ status: 502 }
		);
	}
};

const streamThumb: Handler = async (ctx) => {
	if (!signed(ctx)) return json({ success: false, message: 'Bad stream token' }, { status: 403 });
	const url = upstreamOf(ctx);
	if (!url) return json({ success: false, message: 'Missing sprite url' }, { status: 400 });
	try {
		const { body, stream, type } = await fetchSegment(url, MEDIA_HEADERS.referer);
		const kind = type.startsWith('image/') ? type : 'image/jpeg';
		if (stream) return mediaStream(stream, kind, 'public, max-age=86400, immutable');
		return mediaResponse(body ?? new Uint8Array(), kind, 'public, max-age=86400, immutable');
	} catch (err) {
		return json(
			{ success: false, message: err instanceof Error ? err.message : 'Sprite failed' },
			{ status: 502 }
		);
	}
};

/** Range passthrough for progressive MP4 sources (same-origin playback). */
const streamMedia: Handler = async (ctx) => {
	if (!signed(ctx)) return json({ success: false, message: 'Bad stream token' }, { status: 403 });
	const url = upstreamOf(ctx);
	if (!url) return json({ success: false, message: 'Missing media url' }, { status: 400 });
	const range = ctx.request.headers.get('range');
	try {
		const referer = refererOf(ctx);
		const res = await fetch(url, {
			headers: {
				...MEDIA_HEADERS,
				...(referer ? { referer, origin: new URL(referer).origin } : {}),
				...(range ? { range } : {})
			},
			signal: AbortSignal.timeout(60_000)
		});
		const headers = new Headers({
			'content-type': res.headers.get('content-type') ?? 'video/mp4',
			'accept-ranges': 'bytes',
			'cache-control': 'private, max-age=600'
		});
		for (const name of ['content-range', 'content-length']) {
			const value = res.headers.get(name);
			if (value) headers.set(name, value);
		}
		return new Response(res.body, { status: res.status, headers });
	} catch (err) {
		return json(
			{ success: false, message: err instanceof Error ? err.message : 'Media failed' },
			{ status: 502 }
		);
	}
};

const scheduleHandler: Handler = async (ctx) => {
	const res = await scheduleHandlerLocal(ctx);
	// The grid changes once a day at most; let browsers and the CDN hold a copy.
	res.headers.set('cache-control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
	return res;
};

const ROUTES: [RegExp, Record<string, Handler>][] = [
	[/^\/stream\/sources$/, { GET: streamSources }],
	[/^\/stream\/providers$/, { GET: streamProviders }],
	[/^\/stream\/probe$/, { GET: streamProbe }],
	[/^\/stream\/resolve$/, { GET: streamResolve }],
	[/^\/stream\/availability$/, { GET: streamAvailability }],
	[/^\/stream\/status$/, { GET: streamStatus }],
	[/^\/stream\/diagnostics$/, { GET: streamDiagnostics }],
	[/^\/stream\/manifest$/, { GET: streamManifest }],
	[/^\/stream\/segment$/, { GET: streamSegment }],
	[/^\/stream\/key$/, { GET: streamKey }],
	[/^\/stream\/media$/, { GET: streamMedia }],
	[/^\/stream\/subtitle$/, { GET: streamSubtitle }],
	[/^\/stream\/thumbnails$/, { GET: streamThumbnails }],
	[/^\/stream\/thumb$/, { GET: streamThumb }],
	[/^\/user$/, { GET: getUser, PATCH: updateProfile, POST: updateProfile }],
	[/^\/user\/settings$/, { GET: getSettings, PATCH: patchSettings, POST: patchSettings }],
	[/^\/user\/profile$/, { PATCH: updateProfile, POST: updateProfile }],
	[/^\/user\/password$/, { POST: updatePassword }],
	[/^\/user\/email$/, { POST: changeEmail }],
	[/^\/user\/avatar$/, { POST: uploadAvatar }],
	[/^\/user\/banner$/, { POST: uploadBanner }],
	[/^\/user\/verify-email$/, { POST: resendVerificationForMe }],
	[/^\/user\/export$/, { GET: exportWatchlist }],
	[/^\/user\/import$/, { POST: importWatchlist }],
	[/^\/user\/sync$/, { GET: getSync, POST: postSync }],
	[/^\/user\/level-ups$/, { GET: levelUps }],
	[/^\/user\/ws-ticket$/, { GET: wsTicket }],
	[/^\/user\/shop\/claim$/, { POST: claimShop }],
	[
		/^\/user\/pfp-token$/,
		{
			GET: (ctx) => {
				authed(ctx);
				return ok({ success: true, token: uid(16) });
			}
		}
	],
	[/^\/profile\/([^/]+)$/, { GET: userProfile }],
	[/^\/auth\/google$/, { POST: googleLogin }],
	[/^\/auth\/login$/, { POST: login }],
	[/^\/auth\/signup$/, { POST: signup }],
	[/^\/auth\/human$/, { GET: humanChallenge, POST: humanVerify }],
	[/^\/registration$/, { GET: registrationInfo }],
	[/^\/auth\/logout$/, { POST: logout }],
	[/^\/test\/account-delete$/, { POST: testAccountDelete }],
	[/^\/test\/grant-selenite$/, { POST: testGrantSelenite }],
	[/^\/user\/anime-notify$/, { GET: getAnimeNotify, POST: setAnimeNotify }],
	[/^\/auth\/forgot-password$/, { POST: forgotPassword }],
	[/^\/auth\/reset-password$/, { POST: resetPassword }],
	[
		/^\/auth\/reset-password$/,
		{
			POST: (ctx) => {
				authed(ctx);
				return ok({ success: true });
			}
		}
	],
	[/^\/top\/anime$/, { GET: topAnime }],
	[/^\/anime\/list$/, { GET: listAnime }],
	[/^\/home\/latest-aired$/, { GET: homeLatest }],
	[/^\/home\/new-on-site$/, { GET: homeNew }],
	[/^\/home\/upcoming$/, { GET: homeUpcomingRows }],
	[/^\/home$/, { GET: homeBundle }],
	[/^\/anime\/comments\/([^/]+)\/([^/]+)$/, { GET: episodeComments }],
	[/^\/anime\/comment$/, { POST: postComment }],
	[/^\/anime\/comment\/like$/, { POST: likeComment }],
	[/^\/anime\/comment\/([^/]+)$/, { PATCH: commentEdit, DELETE: commentDelete }],
	[/^\/anime\/([^/]+)\/comments$/, { GET: animeComments }],
	[/^\/anime\/([^/]+)\/rating$/, { GET: animeRating }],
	[/^\/diag\/anilist$/, { GET: diagAniList }],
	[/^\/diag\/upstream$/, { GET: diagUpstream }],
	[/^\/diag\/store$/, { GET: diagStore }],
	[/^\/anime\/([^/]+)\/trailer$/, { GET: animeTrailer }],
	[/^\/anime\/([^/]+)\/characters$/, { GET: animeCharacters }],
	[/^\/anime\/([^/]+)\/recommendations$/, { GET: animeRecommendations }],
	[/^\/anime\/([^/]+)$/, { GET: animeDetail }],
	[/^\/search\/trending$/, { GET: trendingSearches }],
	[/^\/radio$/, { GET: getRadio }],
	[/^\/search\/filters$/, { GET: searchFilters }],
	[/^\/search\/users$/, { GET: searchUsers }],
	[/^\/search$/, { GET: searchHandler }],
	[
		/^\/search\/facets\/(characters|staff|studios)$/,
		{ GET: (ctx) => facetList(ctx.params.slug as 'characters' | 'staff' | 'studios')(ctx) }
	],
	[/^\/schedule$/, { GET: scheduleHandler }],
	[/^\/watch\/continue$/, { GET: continueWatching }],
	[/^\/watch\/lease$/, { POST: watchLease }],
	[/^\/watchlist$/, { GET: watchlistList, POST: watchlistUpsert, DELETE: watchlistRemove }],
	[
		/^\/watchlist\/([^/]+)$/,
		{ DELETE: watchlistRemove, PATCH: watchlistPatch, POST: watchlistPatch }
	],
	[/^\/status$/, { GET: statusBoard }],
	[/^\/public\/([^/]+)\/watchlist$/, { GET: publicWatchlist }],
	[/^\/public\/([^/]+)\/stats$/, { GET: publicStats }],
	[/^\/public\/([^/]+)\/xp$/, { GET: publicXp }],
	[/^\/public\/([^/]+)\/card$/, { GET: publicCard }],
	[/^\/public\/([^/]+)\/activity$/, { GET: publicActivity }],
	[/^\/public\/([^/]+)\/profile$/, { GET: publicProfile }],
	[/^\/lists$/, { GET: listsIndex, POST: listCreate }],
	[/^\/lists\/([^/]+)\/items$/, { POST: listItems, DELETE: listItems }],
	[/^\/lists\/([^/]+)$/, { GET: listDetail, PATCH: listUpdate, DELETE: listUpdate }],
	[/^\/watch\/([^/]+)\/presence$/, { POST: watchPresence }],
	[/^\/watch\/progress$/, { POST: postProgress, DELETE: deleteContinue }],
	[/^\/watch\/([^/]+)\/([^/]+)$/, { GET: watchData }],
	[/^\/watch\/([^/]+)$/, { GET: watchData }],
	[/^\/maintenance\/cleanup$/, { POST: cleanupHandler }],
	[/^\/maintenance\/reset-content$/, { POST: resetContent }],
	[/^\/community\/categories$/, { GET: communityCategories }],
	[/^\/community\/stats$/, { GET: communityStats }],
	[/^\/community\/trending-posts$/, { GET: communityTrending }],
	[/^\/community\/top-posts$/, { GET: topPosts }],
	[/^\/community\/unread-count$/, { GET: unreadCommunity }],
	[/^\/community\/mark-all-read$/, { POST: markCommunityRead }],
	[/^\/community\/posts$/, { GET: listPosts, POST: createPost }],
	[/^\/community\/posts\/([^/]+)$/, { GET: getPost, DELETE: deletePost, PATCH: editPost }],
	[/^\/community\/posts\/([^/]+)\/vote$/, { POST: votePost }],
	[/^\/community\/comments\/([^/]+)\/vote$/, { POST: voteComment }],
	[/^\/community\/posts\/([^/]+)\/comments$/, { GET: postComments }],
	[/^\/news$/, { GET: newsList }],
	[/^\/news\/([^/]+)\/comments$/, { GET: newsComments }],
	[/^\/news\/([^/]+)$/, { GET: newsDetail }],
	[/^\/notifications\/count$/, { GET: notificationCount }],
	[/^\/notifications\/vapid-public-key$/, { GET: vapidPublicKey }],
	[/^\/notifications\/subscribe$/, { POST: pushSubscribe }],
	[/^\/notifications\/unsubscribe$/, { DELETE: pushUnsubscribe }],
	[/^\/invites$/, { GET: inviteMine }],
	[/^\/invites\/claim$/, { POST: inviteClaim }],
	[/^\/invites$/, { GET: inviteMine }],
	[/^\/notifications\/mark-all-read$/, { POST: notificationsRead }],
	[/^\/notifications\/([^/]+)\/read$/, { POST: notificationReadOne }],
	[/^\/invites\/claim$/, { POST: inviteClaim }],
	[/^\/notifications\/delete$/, { POST: notificationDelete }],
	[/^\/notifications$/, { GET: notificationList }],
	[/^\/friends\/requests$/, { GET: friendRequests }],
	[/^\/friends\/presence-grant$/, { GET: presenceGrant }],
	[/^\/friends\/add$/, { POST: friendAdd }],
	[/^\/friends\/block$/, { POST: friendBlock }],
	[/^\/friends\/unblock$/, { POST: friendUnblock }],
	[/^\/friends\/accept$/, { POST: friendAccept }],
	[/^\/friends\/remove$/, { POST: friendRemove }],
	[/^\/friends$/, { GET: friendList }],
	[/^\/messages$/, { GET: conversations }],
	[/^\/messages\/thread$/, { GET: thread }],
	[/^\/messages\/send$/, { POST: sendMessage }],
	[/^\/watch2gether\/rooms$/, { GET: rooms }],
	[/^\/watch2gether\/create$/, { POST: createRoom }],
	[/^\/reports$/, { POST: createReport }],
	[/^\/watch2gether\/rooms\/([^/]+)$/, { GET: roomBySlug }],
	[/^\/watch2gether\/rooms\/([^/]+)\/join$/, { POST: roomJoin }],
	[/^\/watch2gether\/rooms\/([^/]+)\/leave$/, { POST: roomLeave }],
	[/^\/watch2gether\/rooms\/([^/]+)\/state$/, { GET: roomState }],
	[/^\/watch2gether\/rooms\/([^/]+)\/playback$/, { POST: roomSetPlayback }],
	[/^\/watch2gether\/rooms\/([^/]+)\/chat$/, { GET: roomChatGet, POST: roomChatPost }],
	[/^\/watch2gether\/rooms\/([^/]+)\/episode$/, { POST: roomSetEpisode }],
	[/^\/watch2gether\/rooms\/([^/]+)\/settings$/, { POST: roomSetSettings }],
	[/^\/watch2gether\/rooms\/([^/]+)\/queue$/, { POST: roomQueueAdd, DELETE: roomQueueRemove }],
	[/^\/watch2gether\/rooms\/([^/]+)\/react$/, { POST: roomReact }],
	[/^\/watch2gether\/rooms\/([^/]+)\/kick$/, { POST: roomKick }],
	[/^\/watch2gether\/rooms\/([^/]+)\/transfer$/, { POST: roomTransfer }],
	[/^\/watch2gether\/rooms\/([^/]+)\/end$/, { POST: roomEnd }],
	[/^\/chess\/tables$/, { GET: chessHall, POST: chessOpen }],
	[/^\/chess\/tables\/([^/]+)\/join$/, { POST: chessJoin }],
	[/^\/chess\/tables\/([^/]+)$/, { DELETE: chessClose }],
	[/^\/chess\/me$/, { GET: chessMine }],
	[/^\/chess\/games\/([^/]+)\/move$/, { POST: chessMove }],
	[/^\/chess\/games\/([^/]+)\/resign$/, { POST: chessResign }],
	[/^\/chess\/games\/([^/]+)\/draw$/, { POST: chessDraw }],
	[/^\/chess\/games\/([^/]+)$/, { GET: chessGame }],
	[/^\/shop$/, { GET: shop }],
	[/^\/frames$/, { GET: frames }],
	[/^\/nameplates$/, { GET: nameplates }],
	[/^\/profile-effects$/, { GET: effects }],
	[/^\/card\/claim$/, { GET: daily, POST: dailyClaim }],
	[/^\/quests$/, { GET: quests }],
	[/^\/user\/xp$/, { GET: xpOverview }],
	[/^\/quests\/claim$/, { POST: claimQuest }],
	[/^\/support\/tickets$/, { GET: tickets, POST: createTicket }],
	[/^\/requests\/$/, { GET: requestsMine }],
	[/^\/requests$/, { GET: requestsMine }],
	[/^\/requests\/browse$/, { GET: requestsPool }],
	[/^\/requests\/list$/, { GET: requestsPool }],
	[/^\/requests\/([^/]+)$/, { POST: requestAdd }],
	[/^\/admin\/users$/, { GET: adminUsers }],
	[/^\/admin\/users\/([^/]+)\/password$/, { POST: adminResetPassword }],
	[/^\/admin\/users\/([^/]+)\/role$/, { PATCH: adminSetRole, POST: adminSetRole }],
	[/^\/admin\/users\/([^/]+)\/ban$/, { POST: adminSetBan, DELETE: adminSetBan }],
	[/^\/admin\/users\/([^/]+)\/delete$/, { POST: adminDeleteUser, DELETE: adminDeleteUser }],
	[/^\/admin\/comments$/, { GET: adminComments }],
	[/^\/admin\/comments\/([^/]+)\/hide$/, { POST: adminHideComment }],
	[/^\/admin\/requests$/, { GET: adminRequests }],
	[/^\/admin\/requests\/([^/]+)\/settle$/, { POST: adminSettleRequest }],
	[/^\/admin\/backup$/, { GET: adminBackup }],
	[/^\/admin\/media$/, { GET: adminMedia, POST: adminAddMedia }],
	[/^\/admin\/media\/([^/]+)$/, { DELETE: adminDeleteMedia }],
	[/^\/admin\/quests$/, { GET: adminQuests, PUT: adminSaveQuests, POST: adminSaveQuests }],
	[/^\/admin\/site$/, { GET: adminSite, PUT: adminSaveSite, POST: adminSaveSite }],
	[/^\/admin\/registration$/, { PUT: adminSaveRegistration, POST: adminSaveRegistration }],
	[/^\/admin\/shop$/, { GET: adminShop, PUT: adminSaveShop, POST: adminSaveShop }],
	[/^\/site$/, { GET: siteNotice }],
	[/^\/admin\/export$/, { GET: adminExport }],
	[/^\/admin\/import$/, { POST: adminImport }],
	[/^\/maintenance$/, { POST: maintenance }],
	[/^\/guidelines$/, { GET: guidelines }],
	[/^\/site\/config$/, { GET: siteConfig }],
	[/^\/chat\/stream$/, { GET: chatStream }],
	[/^\/leaderboard$/, { GET: leaderboard }],
	[/^\/chat\/messages$/, { GET: chatMessages }],
	[/^\/chat\/send$/, { POST: chatSend }],
	[/^\/chat\/react$/, { POST: chatReact }],
	[/^\/stats\/online$/, { GET: onlineStats }],
	[/^\/avatar\/([^/]+)$/, { GET: avatarImage }],
	[/^\/contact$/, { POST: () => ok({ success: true }) }],
	[/^\/report$/, { POST: () => ok({ success: true }) }],
	[/^\/auth\/verify$/, { POST: verifyEmail, GET: verifyEmail }],
	[/^\/auth\/resend-verification$/, { POST: resendVerification }],
	[/^\/auth\/forgot$/, { POST: forgotPassword }],
	[/^\/auth\/reset$/, { POST: resetPassword }],
	[/^\/skip-times$/, { GET: skipTimes }],
	[/^\/health$/, { GET: () => new Response('Moved to /api/v1/health', { status: 404 }) }]
];

/**
 * Refuses a request that exceeds its policy. Runs before the handler so a flood
 * costs a map lookup instead of a database read, and answers with what the
 * client needs to back off: `Retry-After` and the remaining allowance.
 */
function throttled(request: Request, path: string, cookies: Cookies): Response | null {
	const policy = policyFor(request.method, path);
	if (!policy) return null;
	const who =
		policy.per === 'user'
			? (viewerId({ cookies, url: new URL(request.url), request, params: {} }) ??
				addressOf(request))
			: addressOf(request);
	const verdict = take(`${policy.scope}:${who}`, policy.limit, policy.windowMs);
	if (verdict.ok) return null;
	return json(
		{
			success: false,
			message: `Too many requests. Try again in ${verdict.retryAfterSecs}s.`,
			retry_after: verdict.retryAfterSecs
		},
		{
			status: 429,
			headers: {
				'retry-after': String(verdict.retryAfterSecs),
				'x-ratelimit-limit': String(policy.limit),
				'x-ratelimit-remaining': '0',
				'x-ratelimit-reset': String(verdict.resetSecs),
				'x-ratelimit-scope': policy.scope
			}
		}
	);
}

/**
 * Reads that cost a store round-trip and answer the same for everyone. Only these
 * are ever given a public cache header, and only when the caller carries no
 * session, so a personalised answer can never be stored against the URL.
 */
const PUBLIC_READS = [
	/^\/home(\/|$)/,
	/^\/news(\/|$)/,
	/^\/anime\/[^/]+$/,
	/^\/search$/,
	/^\/schedule(\/|$)/
];

const publicCacheFor = (path: string): string | null => {
	if (!PUBLIC_READS.some((re) => re.test(path))) return null;
	// Home changes as the catalogue moves; a minute of staleness is invisible.
	if (path.startsWith('/home'))
		return 'public, max-age=30, s-maxage=60, stale-while-revalidate=300';
	return 'public, max-age=30, s-maxage=120, stale-while-revalidate=300';
};

export async function dispatch(request: Request, url: URL, cookies: Cookies): Promise<Response> {
	const path = '/' + url.pathname.replace(/^\/api\/v1\/?/, '');
	const limited = throttled(request, path, cookies);
	if (limited) {
		console.log('[req]', request.method, path, 429);
		return limited;
	}

	// A retried write must not create the row twice. The key is the caller's; the
	// fingerprint is the request's, so reusing a key for a different payload is a
	// conflict instead of a replay of the wrong answer.
	const mutating = request.method !== 'GET' && request.method !== 'HEAD';
	const idemKey = mutating ? request.headers.get('idempotency-key') : null;
	let print = '';
	if (idemKey) {
		const raw = await request
			.clone()
			.text()
			.catch(() => '');
		print = fingerprint(request.method, path, raw);
		const check = checkIdempotency(idemKey, print);
		if (check.kind === 'replay') {
			return new Response(check.response.body, {
				status: check.response.status,
				headers: { 'content-type': check.response.contentType, 'x-idempotent-replay': '1' }
			});
		}
		if (check.kind === 'conflict') {
			return json(
				{ success: false, message: 'Idempotency-Key was already used for a different request' },
				{ status: 409 }
			);
		}
	}
	for (const [re, handlers] of ROUTES) {
		const match = re.exec(path);
		if (!match) continue;
		// Falling back to GET for an unmatched method made a wrong-method request look
		// like a success: a PATCH that reached a read handler answered 200 with the
		// current user, so a mutation the server never performed looked applied.
		const handler = handlers[request.method];
		if (!handler)
			return json(
				{ success: false, message: 'Method not allowed' },
				{ status: 405, headers: { Allow: Object.keys(handlers).join(', ') } }
			);
		const params: Record<string, string> = {};
		const keys = ['slug', 'episode', 'username'];
		match.slice(1).forEach((value, i) => {
			if (value !== undefined) params[keys[i] ?? `p${i}`] = value;
		});
		const started = Date.now();
		const mark = writeMark();
		try {
			const response = await handler({ cookies, url, request, params });
			console.log('[req]', request.method, path, response.status, Date.now() - started + 'ms');
			// Only a request that changed something waits for its commit. A read that flushed
			// anyway queued behind whatever write another request had in flight.
			if (writeMark() !== mark) await flush({ force: true });
			if (
				idemKey &&
				response.status < 500 &&
				!response.headers.get('content-type')?.includes('event-stream')
			) {
				const text = await response.clone().text();
				rememberIdempotency(idemKey, print, {
					status: response.status,
					body: text,
					contentType: response.headers.get('content-type') ?? 'application/json'
				});
			}
			// Views are written on a minute window; a read is when that window closes.
			flushViews();
			const cache = request.method === 'GET' ? publicCacheFor(path) : null;
			// A signed-in read must never land in a shared cache: a row its owner just
			// edited would otherwise come back stale from the edge until the TTL expired.
			const signedIn = Boolean(cookies?.get?.('session') || cookies?.get?.('project_r_token'));
			if (signedIn && request.method === 'GET' && !response.headers.has('cache-control')) {
				const personal = new Response(response.body, response);
				personal.headers.set('cache-control', 'private, no-store');
				return personal;
			}
			if (cache && !response.headers.has('cache-control') && !cookies.get('session')) {
				const cached = new Response(response.body, response);
				cached.headers.set('cache-control', cache);
				return cached;
			}
			return response;
		} catch (thrown) {
			// `error(401, …)` from a guard would otherwise reach SvelteKit and render the
			// HTML error page, which an API client cannot parse.
			const status = (thrown as { status?: number }).status ?? 500;
			const body = (thrown as { body?: { message?: string } }).body;
			const message = body?.message ?? (thrown as Error)?.message ?? 'Something went wrong';
			console.log('[req]', request.method, path, status, Date.now() - started + 'ms');
			if (writeMark() !== mark) await flush({ force: true });
			if (status >= 500) console.error('[api]', request.method, path, thrown);
			return json({ success: false, message }, { status });
		}
	}
	return json(
		{ success: false, message: `No route for ${request.method} ${path}` },
		{ status: 404 }
	);
}

/**
 * TMDB title logos, only when a key is configured. Upstream renders the
 * transparent logo png when TMDB has one and falls back to the text title.
 */
const tmdbKey = process.env.TMDB_API_KEY;
const logoCache = new Map<number, string | null>();

export async function titleLogo(tmdbId?: number | null): Promise<string | null> {
	if (!tmdbKey || !tmdbId) return null;
	if (logoCache.has(tmdbId)) return logoCache.get(tmdbId) ?? null;
	try {
		const res = await fetch(
			`https://api.themoviedb.org/3/tv/${tmdbId}/images?api_key=${tmdbKey}&include_image_language=en,null`
		);
		const data = await res.json();
		const logo = data?.logos?.find((l: any) => l.iso_639_1 === 'en') ?? data?.logos?.[0];
		// Rendered at most ~96 px tall in the hero and title rows; w300 is ample.
		const url = logo ? `https://image.tmdb.org/t/p/w300${logo.file_path}` : null;
		logoCache.set(tmdbId, url);
		return url;
	} catch {
		logoCache.set(tmdbId, null);
		return null;
	}
}
