/**
 * The `/api/v1` surface, mirrored from the endpoints the site's own client
 * calls. Path shapes are copied; several endpoints answer only for a signed-in
 * user, exactly as upstream does.
 *
 * Route table and evidence for each entry: docs/reanime-notes/ENDPOINTS.md.
 */
import { json, error, type Cookies } from '@sveltejs/kit';
import { hlsUrl, embedSource, serversFor, placeholderLadder } from '$lib/server/streams';
import {
	fetchManifest,
	fetchSegment,
	fetchKey,
	toVtt,
	resolveStreams,
	PROVIDERS,
	decode,
	MEDIA_HEADERS
} from '$lib/server/anivexa';
import { clearartFor } from '$lib/hero-art';
import logos from '../../../data/logos.json';
import topOrder from '../../../data/top-anime.json';
import {
	db,
	save,
	uid,
	publicUser,
	selfUser,
	timeAgo,
	timeAgoLong,
	verifyPassword,
	hashPassword,
	levelFromXp,
	xpForLevel,
	tierFor,
	MAX_LEVEL,
	defaultSettings,
	COLLECTIONS,
	type User,
	type WatchlistEntry
} from './db';
import { randomBytes } from 'node:crypto';
import { DEFAULT_AVATAR } from '$lib/avatar';
import { xpPage } from './xp';
import trendingOrder from '../../../data/trending-order.json';
import scheduleData from '../../../data/schedule.json';
import leaderboardMirror from '../../../data/leaderboard.json';
import communityMirror from '../../../data/community.json';
import usersMirror from '../../../data/users.json';
import requestsMirror from '../../../data/requests.json';
import commentsMirror from '../../../data/comments.json';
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
	createSession,
	destroySession,
	grantXp,
	rankFor,
	titleFor,
	type Anime
} from './store';
import {
	latestAiredItem,
	homeLatestAired,
	homeNewOnSite,
	homeUpcoming,
	baseItem,
	newOnSitePayload,
	upcomingPayload
} from './home';
import { bumpViews, feedArticle, feedArticles } from './news-feed';
import { mirrorCards, mirrorArticle, mirrorTabs } from './news-mirror';
import {
	addRequest,
	myRequests,
	pool,
	poolTotals,
	requestState,
	settleRequests,
	type RequestSort
} from './requests';
import { availability } from './availability';
import { searchCatalog } from './search-catalog';
import { filterVocabulary, facetCounts, facetValues } from './filters';
import { animeFor, relatedFor } from './anime-detail';
import { remoteRelated, resolveAnime as resolveRemoteAnime } from './anime-resolve';
import { QUESTS, claimDaily, dailyState } from './economy';
import { lobbyPage } from './w2g';
import { SHOP, SHOP_ITEMS, SLOT_OF, findItem } from './shop';
import { chat } from './chat';
import { sendMail, verificationEmail, resetEmail } from './mail';
import { rateLimit, clientKey } from './ratelimit';
import { challenge, solutionValid, issueToken, tokenValid } from './human';
import { notify } from './notify';
import { pgEnabled, currentVersion } from './pg';

type Ctx = { cookies: Cookies; url: URL; request: Request; params: Record<string, string> };
type Handler = (ctx: Ctx) => Response | Promise<Response>;

const ok = (data: unknown, status = 200) => json(data as object, { status });
const authed = (ctx: Ctx): User => {
	const session = currentUser(ctx.cookies);
	if (!session) throw error(401, 'Not signed in');
	return session.user;
};

/* ---------------------------------------------------------------- catalog -- */

const cardShape = (a: Anime) => ({
	anime_id: a.anime_id,
	title: a.title,
	cover_image: a.cover_image,
	banner_image: a.banner_image,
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
	subbed: a.subbed,
	dubbed: a.dubbed,
	average_score: a.average_score,
	mal_score: a.mal_score,
	popularity: a.popularity,
	rating: a.rating,
	can_watch: a.can_watch,
	can_request: a.can_request
});

const homeLatest: Handler = (ctx) => {
	const limit = Number(ctx.url.searchParams.get('limit') ?? 12);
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
	const limit = Number(ctx.url.searchParams.get('limit') ?? 12);
	const cursor = ctx.url.searchParams.get('cursor');
	const page = homeNewOnSite(limit, cursor);
	return ok({
		data: page.data.map(newOnSitePayload),
		has_more: page.has_more,
		next_cursor: page.next_cursor
	});
};

const homeUpcomingRows: Handler = (ctx) => {
	const limit = Number(ctx.url.searchParams.get('limit') ?? 12);
	const cursor = ctx.url.searchParams.get('cursor');
	const page = homeUpcoming(limit, cursor);
	return ok({
		data: page.data.map(upcomingPayload),
		has_more: page.has_more,
		next_cursor: page.next_cursor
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

const login: Handler = async (ctx) => {
	const body = await ctx.request.json().catch(() => ({}));
	const identifier = String(body.identifier ?? '')
		.trim()
		.toLowerCase();
	const password = String(body.password ?? '');
	const user = db().users.find(
		(u) => u.email.toLowerCase() === identifier || u.username.toLowerCase() === identifier
	);
	if (!user || !verifyPassword(password, user.password)) {
		return json({ message: 'Invalid email or password', success: false }, { status: 401 });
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
	const token = createSession(user.id);
	setSessionCookie(ctx, token);
	return ok({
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

const humanChallenge: Handler = () => ok({ success: true, ...challenge() });

const humanVerify: Handler = async (ctx) => {
	const body = await ctx.request.json().catch(() => ({}));
	const chal = String(body.challenge ?? '');
	if (!solutionValid(chal, String(body.nonce ?? ''))) {
		return json({ success: false, message: 'Human check failed' }, { status: 400 });
	}
	return ok({ success: true, token: issueToken(chal), challenge: chal });
};

const signup: Handler = async (ctx) => {
	const body = await ctx.request.json().catch(() => ({}));
	const email = String(body.email ?? '')
		.trim()
		.toLowerCase();
	const username = String(body.username ?? '').trim();
	const password = String(body.password ?? '');
	const code = String(body.code ?? '').trim();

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
	const invite = process.env.SIGNUP_CODE;
	if (invite && code !== invite) {
		return json({ message: 'That invite code is not valid', success: false }, { status: 403 });
	}
	if (!email.includes('@') || username.length < 3 || password.length < 6) {
		return json({ message: 'Check the form and try again', success: false }, { status: 400 });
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
		role: 'User',
		created_at: new Date().toISOString(),
		xp: 0,
		level: 1,
		selenite: 250,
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
		badges: ['newcomer'],
		streak: 0,
		last_claim: null,
		claimed_quests: [],
		email_verified: false,
		verify_token: verifyToken,
		verify_expires: new Date(Date.now() + DAY).toISOString()
	};
	db().users.push(user);

	const mail = verificationEmail(username, verifyToken);
	const sent =
		process.env.MAIL_DISABLED === '1'
			? false
			: await sendMail(email, mail.subject, mail.html, mail.text);
	const devFallback =
		process.env.MAIL_DISABLED === '1' ||
		(process.env.NODE_ENV !== 'production' && !process.env.RESEND_API_KEY);
	if (!sent && !devFallback) {
		// Never let a mail outage turn into an unverified open door.
		db().users = db().users.filter((u) => u.id !== user.id);
		return json(
			{
				message: 'We could not send the confirmation email. Try again in a minute.',
				success: false
			},
			{ status: 502 }
		);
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
		const token = createSession(user.id);
		setSessionCookie(ctx, token);
		return ok({ message: 'Account created', token, user_id: user.id, role: 'User', success: true });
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
	const session = createSession(user.id);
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
		if (!sent) console.info('[auth] reset link ->', user.reset_token);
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

const health: Handler = async () => {
	const started = Date.now();
	let dbOk = true;
	if (pgEnabled()) {
		try {
			await currentVersion();
		} catch {
			dbOk = false;
		}
	}
	return json({
		status: dbOk ? 'UP' : 'DOWN',
		ok: dbOk,
		database: pgEnabled() ? 'postgres' : 'json',
		latency_ms: Date.now() - started,
		uptime_s: Math.round(process.uptime()),
		users: db().users.length
	});
};

const logout: Handler = (ctx) => {
	const session = currentUser(ctx.cookies);
	if (session) destroySession(session.token);
	ctx.cookies.delete('project_r_token', { path: '/' });
	return ok({ message: 'Logged out', success: true });
};

/* ------------------------------------------------------------------- user -- */

const getUser: Handler = (ctx) => {
	const session = currentUser(ctx.cookies);
	if (!session) return json({ success: false, user: null }, { status: 401 });
	return ok({
		success: true,
		session: { sessionId: uid(10), userId: session.user.id },
		user: selfUser(session.user)
	});
};

const getSettings: Handler = (ctx) => {
	const user = authed(ctx);
	return ok(user.settings);
};

const patchSettings: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	user.settings = { ...user.settings, ...body };
	if (typeof body.zoom === 'number') user.settings.zoom = body.zoom;
	save();
	return ok({ success: true, settings: user.settings });
};

const updateProfile: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	if (typeof body.username === 'string' && body.username.trim()) {
		const name = body.username.trim();
		if (!/^[A-Za-z0-9]{3,10}$/.test(name))
			return ok({ success: false, message: 'Username must be 3-10 letters or numbers' }, 400);
		if (db().users.some((u) => u.id !== user.id && u.username.toLowerCase() === name.toLowerCase()))
			return ok({ success: false, message: 'That username is taken' }, 409);
		user.username = name;
	}
	if (typeof body.display_name === 'string') user.display_name = body.display_name.slice(0, 32);
	if (typeof body.bio === 'string') user.bio = body.bio.slice(0, 500);
	if (typeof body.website === 'string') user.website = body.website;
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

const getSync: Handler = (ctx) => {
	authed(ctx);
	return ok({ success: true, anilist: false, mal: false, interval: 30 });
};

const postSync: Handler = (ctx) => {
	authed(ctx);
	return ok({ success: true });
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
	const username = ctx.params.username;
	const user = db().users.find((u) => u.username.toLowerCase() === username.toLowerCase());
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
const statusBoard: Handler = (ctx) => {
	authed(ctx);
	const started = Date.now() - Math.round(process.uptime() * 1000);
	const services = [
		{ name: 'Web', status: 'up', uptime: 100 },
		{ name: 'API', status: 'up', uptime: 100 },
		{ name: 'Streaming', status: 'up', uptime: 99.98 },
		{ name: 'Community', status: 'up', uptime: 99.99 },
		{ name: 'Search', status: 'up', uptime: 100 }
	];
	return ok({
		status: 'UP',
		since: new Date(started).toISOString(),
		updatedAt: new Date().toISOString(),
		services,
		incidents: []
	});
};

const topAnime: Handler = (ctx) => {
	const period = ctx.url.searchParams.get('period') ?? 'today';
	const limit = Number(ctx.url.searchParams.get('limit') ?? 10);
	const key = period === 'week' ? 'week' : period === 'month' ? 'month' : 'day';
	// The snapshot is either a flat `{ "<period>:<limit>": [slug] }` map or the
	// cached board payload the leaderboard sync writes (`{ day: { data: [...] } }`).
	const snapshot = topOrder as unknown as Record<string, any>;
	const cached = snapshot[key]?.data;
	const mirroredTop: string[] = Array.isArray(cached)
		? cached
				.map((row: any) => row.anime_id ?? row.id)
				.filter(Boolean)
				.slice(0, limit)
		: (snapshot[`${period}:${limit}`] ?? []);
	const pin = mirroredTop.length
		? mirroredTop
		: ((trendingOrder[key as keyof typeof trendingOrder] ?? []) as string[]);
	const byId = new Map(catalog().anime.map((a) => [a.anime_id, a]));
	const head = pin.map((id) => byId.get(id)).filter(Boolean) as Anime[];
	const headIds = new Set(head.map((a) => a.anime_id));
	const rest = ranked(periodBucket(period), limit + head.length).filter(
		(a) => !headIds.has(a.anime_id)
	);
	return ok({ cached: true, period, data: [...head, ...rest].slice(0, limit).map(cardShape) });
};

const listAnime: Handler = (ctx) => {
	const kind = ctx.url.searchParams.get('kind') ?? 'trending';
	const limit = Number(ctx.url.searchParams.get('limit') ?? 12);
	return ok({ kind, data: bucket(kind, limit).map(cardShape) });
};

const animeDetail: Handler = async (ctx) => {
	// Upstream answers with the flat anime object itself, not an envelope.
	const mirrored = animeFor(ctx.params.slug);
	if (mirrored) return json(mirrored);
	const anime =
		resolveAnime(ctx.params.slug) ??
		(await resolveRemoteAnime(ctx.params.slug)) ??
		searchCatalog().anime.find((a) => a.anime_id === ctx.params.slug);
	if (!anime) return json({ error: 'Anime not found' }, { status: 404 });
	const store = db();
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
		episodes: episodesFor(anime),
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
		watchlist:
			store.watchlist.find(
				(w) => w.anime_id === anime.anime_id && w.user_id === currentUser(ctx.cookies)?.user.id
			)?.status ?? null
	});
};

const animeRating: Handler = (ctx) => {
	const anime = byId(ctx.params.slug);
	if (!anime) return json({ success: false }, { status: 404 });
	const dist = [
		{ stars: 5, count: Math.round(anime.popularity / 140) },
		{ stars: 4, count: Math.round(anime.popularity / 220) },
		{ stars: 3, count: Math.round(anime.popularity / 520) },
		{ stars: 2, count: Math.round(anime.popularity / 1400) },
		{ stars: 1, count: Math.round(anime.popularity / 2600) }
	];
	return ok({
		success: true,
		average: anime.average_score,
		total: dist.reduce((n, d) => n + d.count, 0),
		distribution: dist
	});
};

const animeCharacters: Handler = (ctx) => {
	const mirrored =
		relatedFor(ctx.params.slug)?.characters ?? remoteRelated(ctx.params.slug)?.characters;
	if (!mirrored) return json({ success: false }, { status: 404 });
	return json(mirrored);
};

const animeRecommendations: Handler = (ctx) => {
	const mirrored =
		relatedFor(ctx.params.slug)?.recommendations ?? remoteRelated(ctx.params.slug)?.recommendations;
	if (mirrored) return json(mirrored);
	const anime = byId(ctx.params.slug) ?? resolveAnime(ctx.params.slug);
	if (!anime) return json({ success: false }, { status: 404 });
	const data = catalog()
		.anime.filter(
			(a) => a.anime_id !== anime.anime_id && a.genres.some((g) => anime.genres.includes(g))
		)
		.sort((a, b) => b.popularity - a.popularity)
		.slice(0, 12)
		.map(cardShape);
	return ok({ success: true, data });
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

const searchHandler: Handler = (ctx) => {
	const started = Date.now();
	const q = ctx.url.searchParams.get('q') ?? '';
	// The original coerces a missing or non-positive limit back to 20.
	const asked = Number(ctx.url.searchParams.get('limit') ?? 20);
	const limit = Number.isFinite(asked) && asked > 0 ? asked : 20;
	// The app paginates with `?page=`, the endpoint also takes an explicit offset.
	const page = Math.max(1, Number(ctx.url.searchParams.get('page') ?? 1) || 1);
	const explicit = ctx.url.searchParams.get('offset');
	const offset = explicit !== null ? Math.max(0, Number(explicit) || 0) : (page - 1) * limit;
	const results = search(q, {
		genre: ctx.url.searchParams.get('genre') ?? undefined,
		tag: ctx.url.searchParams.get('tag') ?? undefined,
		character: ctx.url.searchParams.get('character') ?? undefined,
		staff: ctx.url.searchParams.get('staff') ?? undefined,
		year: ctx.url.searchParams.get('year') ?? undefined,
		format: ctx.url.searchParams.get('format') ?? undefined,
		status: ctx.url.searchParams.get('status') ?? undefined,
		season: ctx.url.searchParams.get('season') ?? undefined,
		country: ctx.url.searchParams.get('country') ?? undefined,
		audio: ctx.url.searchParams.get('audio') ?? undefined,
		rating: ctx.url.searchParams.get('rating') ?? undefined,
		studio: ctx.url.searchParams.get('studio') ?? undefined,
		sort: ctx.url.searchParams.get('sort') ?? undefined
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

const searchFilters: Handler = () => ok({ success: true, ...filterVocabulary() });

const searchUsers: Handler = (ctx) => {
	const q = (ctx.url.searchParams.get('q') ?? '').toLowerCase();
	const limit = Number(ctx.url.searchParams.get('limit') ?? 5);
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

const SCHEDULE_SLIM_KEYS = [
	'anime_id',
	'title',
	'format',
	'episode_number',
	'episode_date',
	'air_type',
	'delayed_until',
	'episodes_total'
] as const;

const slimEpisode = (e: Record<string, unknown>) => {
	const out: Record<string, unknown> = {};
	for (const key of SCHEDULE_SLIM_KEYS) out[key] = e[key];
	return out;
};

const scheduleHandler: Handler = (ctx) => {
	const week = String(Number(ctx.url.searchParams.get('week') ?? 0));
	const store = scheduleData.weeks as Record<string, any>;
	const payload = store[week] ?? store['0'];
	if (!payload) return ok({ success: false, schedule: [] });
	const timezone = ctx.url.searchParams.get('tz') ?? payload.timezone ?? 'UTC';
	if (ctx.url.searchParams.get('slim') === '1') {
		return ok({
			success: true,
			schedule: (payload.schedule ?? []).map((d: any) => ({
				date: d.date,
				day: d.day,
				episodes: (d.episodes ?? []).map(slimEpisode)
			})),
			timezone,
			week: payload.week,
			week_start: payload.week_start,
			week_end: payload.week_end,
			year: payload.year
		});
	}
	return ok({ ...payload, timezone });
};

/* ----------------------------------------------------------------- watch -- */

const continueWatching: Handler = (ctx) => {
	const user = authed(ctx);
	const limit = Number(ctx.url.searchParams.get('limit') ?? 10);
	const rows = db()
		.progress.filter((p) => p.user_id === user.id && byId(p.anime_id))
		.sort((a, b) => +new Date(b.updated_at) - +new Date(a.updated_at));
	return ok({
		data: rows.slice(0, limit).map((p) => {
			const anime = byId(p.anime_id);
			return {
				anime: anime ? cardShape(anime) : null,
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

const postProgress: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	const store = db();
	const existing = store.progress.find(
		(p) =>
			p.user_id === user.id &&
			p.anime_id === body.animeId &&
			p.episode_id === String(body.episodeId)
	);
	const row = {
		id: existing?.id ?? uid(),
		user_id: user.id,
		anime_id: String(body.animeId),
		episode_id: String(body.episodeId ?? '1'),
		current_time: Number(body.currentTime ?? 0),
		duration: Number(body.duration ?? 1440),
		server: String(body.server ?? 'HD-1'),
		language: (body.language === 'dub' ? 'dub' : 'sub') as 'sub' | 'dub',
		updated_at: new Date().toISOString()
	};
	if (existing) Object.assign(existing, row);
	else store.progress.push(row);
	grantXp(user, 2);
	return ok({ success: true, progress: row });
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
		anime: anime ? cardShape(anime) : null
	};
};

/** The list a viewer sees: their own rows, optionally narrowed to one folder. */
function watchlistPayload(rows: WatchlistEntry[], url: URL) {
	const folder = url.searchParams.get('folder') ?? url.searchParams.get('status') ?? 'All';
	const sort = url.searchParams.get('sort') ?? 'updated';
	const query = (url.searchParams.get('q') ?? '').trim().toLowerCase();
	const limit = Math.max(1, Math.min(500, Number(url.searchParams.get('limit') ?? 100) || 100));
	const offset = Math.max(0, Number(url.searchParams.get('offset') ?? 0) || 0);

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
	if (body.score !== undefined) row.score = score;
	if (body.progress !== undefined) {
		const total = episodesFor(resolveAnime(animeId) ?? ({ episodes: [] } as never)).length;
		row.progress = Math.max(0, Math.min(total || 100000, Number(body.progress) || 0));
	}
	if (body.notes !== undefined) row.notes = String(body.notes).slice(0, 2000);
	if (body.rewatch_count !== undefined)
		row.rewatch_count = Math.max(0, Number(body.rewatch_count) || 0);
	row.updated_at = now;
	if (!existing) store.watchlist.push(row);
	grantXp(user, 2);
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
	if (body.is_private !== undefined) row.is_private = Boolean(body.is_private);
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

const publicWatchlist: Handler = (ctx) => {
	const owner = publicOwner(ctx);
	if (!owner) {
		const mirrored = (usersMirror as Record<string, any>)[ctx.params.slug.toLowerCase()];
		if (!mirrored) return json({ error: 'User not found' }, { status: 404 });
		if (mirrored.private)
			return json({ error: "This user's watchlist is private" }, { status: 403 });
		return ok({ items: [], hasMore: false, total: 0 });
	}
	if (owner.isPrivate) return json({ error: "This user's watchlist is private" }, { status: 403 });
	const rows = db().watchlist.filter((w) => w.user_id === owner.id && !w.is_private);
	return ok(watchlistPayload(rows, ctx.url));
};

const publicXp: Handler = (ctx) => {
	const owner = publicOwner(ctx);
	if (!owner) {
		const mirrored = (usersMirror as Record<string, any>)[ctx.params.slug.toLowerCase()];
		if (!mirrored) return json({ error: 'User not found' }, { status: 404 });
		return ok({
			bestStreak: 0,
			level: mirrored.level,
			maxLevel: MAX_LEVEL,
			streakDays: 0,
			xp: Math.round(mirrored.xp / 100),
			xpIntoLevel: Math.round(mirrored.xp / 100),
			xpLevelCost: Math.round((mirrored.xpMax || xpForLevel(mirrored.level) * 100) / 100)
		});
	}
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
	if (!owner) {
		const mirrored = (usersMirror as Record<string, any>)[ctx.params.slug.toLowerCase()];
		if (!mirrored) return json({ error: 'User not found' }, { status: 404 });
		const level = mirrored.level;
		return ok({
			success: true,
			user: {
				username: mirrored.username,
				displayName: mirrored.displayName || mirrored.username,
				pfp: mirrored.pfp,
				avatarFrame: '',
				nameplate: '',
				bio: '',
				role: 'User',
				joinDate: mirrored.joined ? new Date(mirrored.joined).toISOString() : '',
				joined: mirrored.joined
			},
			rank: rankFor(level),
			title: titleFor(level),
			tier: tierFor(level),
			xp: {
				level,
				into: mirrored.xp,
				need: mirrored.xpMax || xpForLevel(level),
				maxLevel: MAX_LEVEL
			},
			counts: mirrored.counts,
			friends: mirrored.friends,
			private: mirrored.private
		});
	}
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

const watchData: Handler = async (ctx) => {
	// The watch route only addresses ids that carry the catalog suffix; anything
	// else is reported by the page as an unknown title, exactly like upstream.
	if (!/-[a-z0-9]{6}$/i.test(String(ctx.params.slug ?? '')))
		return json({ error: 'could not extract anime ID from identifier' }, { status: 400 });
	const anime = resolveAnime(ctx.params.slug);
	if (!anime) return ok({ success: true, anime: null, episodes: [], servers: [], subtitles: [] });
	const eps = episodesFor(anime);
	const user = currentUser(ctx.cookies)?.user;
	const lang = ctx.url.searchParams.get('lang') === 'dub' ? 'dub' : 'sub';
	const requested = ctx.params.episode ?? ctx.url.searchParams.get('ep');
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
	return ok({
		success: true,
		anime: card,
		episode,
		episodes: eps,
		hls: hlsUrl(card.anime_id, episodeNumber, lang),
		hlsFallback: placeholderLadder,
		embed: embedSource(
			{ id: card.anime_id, title: card.title.user_preferred || card.title.romaji },
			ep,
			lang
		),
		watching: db().progress.filter((p) => p.anime_id === anime.anime_id).length,
		servers: await serversFor(card.anime_id, episodeNumber, lang, anime.anilist_id),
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
		prev: eps.find((e) => e.number === Number(ep) - 1) ?? null
	});
};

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

const postShape = (
	p: (typeof db)['prototype'] extends never ? never : ReturnType<typeof db>['posts'][number]
) => {
	const author = db().users.find((u) => u.id === p.user_id);
	return {
		id: p.id,
		title: p.title,
		content: p.content,
		author: author?.username ?? 'deleted',
		author_display_name: author?.display_name ?? author?.username ?? 'deleted',
		author_id: p.user_id,
		author_avatar: (author?.pfp ?? '').replace('/api/v1/user/pfp-token', ''),
		author_frame: author?.avatarFrame ?? '',
		author_plate: author?.nameplate ?? '',
		author_aura: author?.level ?? 1,
		author_level: author?.level ?? 1,
		author_rn_class: author?.rn_class ?? '',
		author_rn_color: author?.rn_color ?? '',
		author_rn_delay: author?.rn_delay ?? '',
		author_rt_class: author?.rt_class ?? '',
		author_rt_color: author?.rt_color ?? '',
		author_rt_delay: author?.rt_delay ?? '',
		author_rt_title: author?.rt_title ?? '',
		content_html: p.content_html ?? '',
		cover: postCover(p),
		author_role: author?.role ?? 'User',
		category: p.category,
		category_id: p.category_id,
		flair: p.flair,
		votes: p.votes,
		user_vote: 0,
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
	const expected = process.env.MAINTENANCE_TOKEN ?? 'reanime-demo-cleanup';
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

/** Idempotently provision the documented demo account as a real login. */
const ensureDemo: Handler = async (ctx) => {
	const expected = process.env.MAINTENANCE_TOKEN ?? 'reanime-demo-cleanup';
	const body = await ctx.request.json().catch(() => ({}) as Record<string, unknown>);
	const token = String((body as any)?.token ?? ctx.url.searchParams.get('token') ?? '');
	if (token !== expected) return json({ success: false, message: 'forbidden' }, { status: 403 });

	const store = db();
	const email = 'demo@reanime.local';
	const existing = store.users.find((u) => u.email.toLowerCase() === email);
	if (existing) {
		existing.password = hashPassword('demo1234');
		existing.email_verified = true;
		existing.verify_token = null;
		save();
		return ok({ success: true, created: false, username: existing.username });
	}

	const user: User = {
		id: uid(10),
		username: 'demo',
		display_name: 'Demo',
		email,
		password: hashPassword('demo1234'),
		role: 'User',
		created_at: new Date().toISOString(),
		xp: 0,
		level: 1,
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
		email_verified: true
	};
	store.users.push(user);
	save();
	return ok({ success: true, created: true, username: user.username });
};

const cleanupHandler: Handler = async (ctx) => {
	const expected = process.env.MAINTENANCE_TOKEN ?? 'reanime-demo-cleanup';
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
	const limit = Number(ctx.url.searchParams.get('limit') ?? 5);
	const rank = (p: any) => (typeof p.top_order === 'number' ? p.top_order : 1e6);
	const live = [...db().posts].sort((a: any, b: any) => rank(a) - rank(b) || b.votes - a.votes);
	// With no posts written here yet the mirrored front page of the community
	// keeps the home rail populated with threads that really exist upstream.
	const rows = live.length ? live.map(postShape) : ((communityMirror.topPosts ?? []) as any[]);
	return ok({
		posts: rows.slice(0, limit),
		window: ctx.url.searchParams.get('window') ?? '48h'
	});
};

const communityCategories: Handler = () => ok({ categories: communityMirror.categories });

const communityStats: Handler = () =>
	ok({ online_count: communityMirror.stats.online_count, members: communityMirror.stats.members });

const communityTrending: Handler = (ctx) => {
	const limit = Number(ctx.url.searchParams.get('limit') ?? 5);
	const rows = (communityMirror.trending ?? []).slice(0, limit).map((post: any) => ({
		...post,
		cover: post.image || postCover(post)
	}));
	return ok({ posts: rows });
};

const listPosts: Handler = (ctx) => {
	const page = Number(ctx.url.searchParams.get('page') ?? 1);
	const limit = Number(ctx.url.searchParams.get('limit') ?? 10);
	const offset = Number(ctx.url.searchParams.get('offset') ?? (page - 1) * limit);
	const perPage = Number(ctx.url.searchParams.get('limit') ?? 16);
	const mirroredFeed = communityMirror.posts as Record<string, Record<string, any>>;
	const feedSort = ctx.url.searchParams.get('sort') ?? 'hot';
	const feedPages = mirroredFeed[feedSort] ?? mirroredFeed.hot;
	const feedBatch = feedPages?.[String(offset)];
	if (feedBatch?.posts?.length) {
		const feedRows = (feedBatch.posts as any[]).map((post) => ({
			...post,
			cover: post.media?.[0]?.url ?? postCover(post)
		}));
		return ok({ hasMore: Boolean(feedBatch.hasMore), posts: feedRows, total: feedRows.length, page });
	}
	const live = [...db().posts].sort(
		(a, b) =>
			Number(b.pinned) - Number(a.pinned) || +new Date(b.created_at) - +new Date(a.created_at)
	);
	const all = live.map(postShape);
	if (!all.length) {
		const mirrored = communityMirror.posts as Record<string, Record<string, any>>;
		const sort = ctx.url.searchParams.get('sort') ?? 'hot';
		const pages = mirrored[sort] ?? mirrored.hot;
		const batch = pages[String(page)];
		if (batch) {
			const rows = (batch.posts as any[]).map((post) => ({
				...post,
				cover: post.media?.[0]?.url ?? postCover(post)
			}));
			return ok({ hasMore: Boolean(batch.hasMore), posts: rows, total: rows.length, page });
		}
	}
	const slice = all.slice((page - 1) * perPage, page * perPage);
	return ok({
		hasMore: page * perPage < all.length,
		posts: slice,
		total: all.length,
		page,
		totalPages: Math.max(1, Math.ceil(all.length / perPage))
	});
};

const getPost: Handler = (ctx) => {
	const post = db().posts.find((p) => p.slug === ctx.params.slug || p.id === ctx.params.slug);
	if (post) return ok({ success: true, post: postShape(post) });
	const mirrored = (communityMirror.details as Record<string, any>)[ctx.params.slug];
	if (!mirrored) return json({ success: false }, { status: 404 });
	return ok({
		success: true,
		post: { ...mirrored.post, cover: mirrored.post.cover || postCover(mirrored.post) }
	});
};

const postComments: Handler = (ctx) => {
	const local = db().comments.filter(
		(c) =>
			c.target_type === 'post' &&
			(c.target_id === ctx.params.slug ||
				c.target_id === db().posts.find((p) => p.slug === ctx.params.slug)?.id)
	);
	const rows = local.map(commentShape);
	const live = {
		success: true,
		comments: rows,
		total: rows.length,
		page: 1,
		totalPages: 1
	};
	// Upstream keeps the thread JSON behind a session; the mirrored copy fills in.
	const mirrored = (commentsMirror as unknown as Record<string, any>)[`post:${ctx.params.slug}`];
	if (!rows.length && !mirrored?.length) {
		const detail = (communityMirror.details as Record<string, any>)[ctx.params.slug];
		if (detail?.comments?.length) {
			const detailRows = [].concat(detail.comments).map(upstreamCommentShape);
			return ok({ ...live, comments: detailRows, total: detailRows.length });
		}
	}
	return ok(mirroredThread(`post:${ctx.params.slug}`, live));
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
	const post = {
		id: uid(),
		title,
		content,
		category: String(body.category ?? 'General'),
		category_id: 1,
		flair: String(body.flair ?? 'Discussion'),
		user_id: user.id,
		votes: 0,
		comments: 0,
		views: 0,
		created_at: new Date().toISOString(),
		pinned: false,
		locked: false,
		spoiler: Boolean(body.spoiler),
		slug
	};
	db().posts.push(post);
	grantXp(user, 15);
	return ok({ success: true, post: postShape(post) });
};

const unreadCommunity: Handler = () =>
	ok({ unread_count: db().comments.filter((c) => !c.hidden).length });
const markCommunityRead: Handler = () => ok({ success: true });

/* --------------------------------------------------------------- comments -- */

const commentEdit: Handler = async (ctx) => {
	const user = authed(ctx);
	const row = db().comments.find((c) => c.id === ctx.params.id);
	if (!row) throw error(404, 'Comment not found');
	if (row.user_id !== user.id && user.role === 'User') throw error(403, 'Not your comment');
	const body = (await ctx.request.json().catch(() => ({}))) as { body?: string };
	const text = String(body.body ?? '').trim();
	if (!text) throw error(400, 'Comment cannot be empty');
	row.body = text;
	row.edited_at = new Date().toISOString();
	save();
	return ok({ success: true, comment: commentShape(row) });
};

const commentDelete: Handler = (ctx) => {
	const user = authed(ctx);
	const store = db();
	const idx = store.comments.findIndex((c) => c.id === ctx.params.id);
	if (idx < 0) throw error(404, 'Comment not found');
	const row = store.comments[idx];
	if (row.user_id !== user.id && user.role === 'User') throw error(403, 'Not your comment');
	store.comments.splice(idx, 1);
	store.comments
		.filter((c) => c.parent_id === row.id)
		.forEach((c) => {
			store.comments.splice(store.comments.indexOf(c), 1);
		});
	save();
	return ok({ success: true });
};

const commentShape = (c: ReturnType<typeof db>['comments'][number]) => {
	const user = db().users.find((u) => u.id === c.user_id);
	return {
		id: c.id,
		body: c.body,
		parent_id: c.parent_id,
		likes: c.likes,
		created_at: c.created_at,
		time: timeAgo(c.created_at),
		pinned: c.pinned,
		hidden: c.hidden,
		spoiler: c.spoiler,
		author: user?.username ?? 'deleted',
		author_id: c.user_id,
		author_avatar: user?.pfp ?? '',
		author_frame: user?.avatarFrame ?? '',
		author_plate: user?.nameplate ?? '',
		author_level: user?.level ?? 1,
		author_role: user?.role ?? 'User'
	};
};

/** Maps a row captured off an upstream thread (any target type) onto our shape. */
const upstreamCommentShape = (c: any) => ({
	id: c.id,
	body: c.body ?? c.content ?? '',
	parent_id: c.parent_id ?? null,
	likes: Number(c.votes ?? c.likes ?? 0),
	created_at: c.created_at ?? null,
	time: c.time ?? '',
	pinned: Boolean(c.pinned),
	hidden: false,
	spoiler: Boolean(c.spoiler),
	author: c.author_display_name || c.handle || c.author || 'deleted',
	author_id: c.authorId || c.handle || c.author || '',
	author_avatar: c.avatar || c.authorPfp || c.author_avatar || '',
	author_frame: c.authorFrame || c.author_frame || '',
	author_plate: c.authorPlate || c.author_plate || '',
	author_level: Number(c.level ?? c.author_level ?? 1),
	author_role: c.rank ? `${c.rank} rank` : (c.author_role ?? 'User')
});

/** Serves a mirrored thread when nobody has written to it locally yet. */
const mirroredThread = (key: string, live: { total: number } & Record<string, any>) => {
	const rows: any[] = (commentsMirror as unknown as Record<string, any[]>)[key] ?? [];
	if (live.total || !rows.length) return live;
	const mapped = rows.map(upstreamCommentShape);
	const totals = (commentsMirror as Record<string, any>).__totals ?? {};
	const total = Number(totals[key] ?? mapped.length);
	return {
		success: true,
		comments: mapped,
		total,
		page: 1,
		totalPages: Math.max(1, Math.ceil(total / mapped.length))
	};
};

const commentsFor = (targetType: string, targetId: string, page = 1) => {
	const all = db()
		.comments.filter((c) => c.target_type === targetType && c.target_id === targetId && !c.hidden)
		.sort(
			(a, b) =>
				Number(b.pinned) - Number(a.pinned) || +new Date(b.created_at) - +new Date(a.created_at)
		);
	const perPage = 24;
	return {
		success: true,
		comments: all.slice((page - 1) * perPage, page * perPage).map(commentShape),
		total: all.length,
		page,
		totalPages: Math.max(1, Math.ceil(all.length / perPage))
	};
};

const episodeComments: Handler = (ctx) => {
	const key = `${ctx.params.slug}:${ctx.params.episode}`;
	const page = Number(ctx.url.searchParams.get('page') ?? 1);
	return ok(mirroredThread(key, commentsFor('episode', key, page)));
};

const animeComments: Handler = (ctx) => {
	const episode = ctx.url.searchParams.get('episode');
	const page = Number(ctx.url.searchParams.get('page') ?? 1);
	const key = episode ? `${ctx.params.slug}:${episode}` : ctx.params.slug;
	return ok(mirroredThread(key, commentsFor(episode ? 'episode' : 'anime', key, page)));
};

const postComment: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	const targetType = String(body.targetType ?? 'episode');
	const targetId = String(body.targetId ?? '');
	if (!body.body || !targetId)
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
	if (targetType === 'post') {
		const post = db().posts.find((p) => p.id === targetId);
		if (post)
			notify(
				post.user_id,
				'community',
				'New comment',
				`${user.username} replied to your post`,
				`/community/${post.id}`,
				user.pfp || null,
				user.id
			);
	} else if (targetType === 'episode' && c.parent_id) {
		const parent = db().comments.find((x) => x.id === c.parent_id);
		if (parent)
			notify(
				parent.user_id,
				'community',
				'New reply',
				`${user.username} replied to your comment`,
				`/watch/${targetId}`,
				user.pfp || null,
				user.id
			);
	}
	grantXp(user, 5);
	return ok({ success: true, comment: commentShape(c) });
};

const likeComment: Handler = async (ctx) => {
	authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	const c = db().comments.find((x) => x.id === body.id);
	if (!c) return json({ success: false }, { status: 404 });
	c.likes += body.like === false ? -1 : 1;
	save();
	return ok({ success: true, likes: c.likes });
};

/* ------------------------------------------------------------------ news -- */

const newsList: Handler = async (ctx) => {
	const page = Number(ctx.url.searchParams.get('page') ?? 1);
	const perPage = 32;
	const mirrored = mirrorCards();
	if (mirrored.length) {
		return ok({
			success: true,
			data: mirrored.slice((page - 1) * perPage, page * perPage),
			tabs: mirrorTabs(),
			total: mirrored.length,
			page,
			totalPages: Math.max(1, Math.ceil(mirrored.length / perPage))
		});
	}
	const articles = await feedArticles();
	const rows = articles.map((entry) => ({
		slug: entry.slug,
		title: entry.title,
		desc: entry.excerpt,
		image: entry.image,
		hero: entry.image,
		byline: entry.source,
		category: entry.category,
		source: entry.source,
		published_at: entry.published_at,
		excerpt: entry.excerpt,
		body: entry.body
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
	const mirrored = mirrorArticle(ctx.params.slug);
	if (mirrored) {
		const related = mirrored.related.map((rel) => {
			const id = rel.href.replace(/^\/anime\//, '');
			const anime = animeFor(id);
			return {
				...rel,
				slug: id,
				score: anime?.score ?? null,
				year: anime?.year ?? null,
				format: anime?.format ?? null,
				episodes: anime?.episodes ?? null,
				genres: anime?.genres ?? []
			};
		});
		return ok({
			success: true,
			article: { ...mirrored, related, views: bumpViews(mirrored.slug) }
		});
	}
	const article = await feedArticle(ctx.params.slug);
	if (!article) return json({ success: false }, { status: 404 });
	return ok({ success: true, article: { ...article, views: bumpViews(article.slug) } });
};

const newsComments: Handler = (ctx) =>
	ok(
		mirroredThread(
			`news:${ctx.params.slug}`,
			commentsFor('news', ctx.params.slug, Number(ctx.url.searchParams.get('page') ?? 1))
		)
	);

/* --------------------------------------------------------- notifications -- */

const notificationCount: Handler = (ctx) => {
	const user = currentUser(ctx.cookies)?.user;
	if (!user) return ok({ success: true, anime: 0, community: 0, friends: 0, system: 0, total: 0 });
	const mine = db().notifications.filter((n) => n.user_id === user.id && !n.read);
	return ok({
		success: true,
		anime: mine.filter((n) => n.folder === 'anime').length,
		community: mine.filter((n) => n.folder === 'community').length,
		friends: mine.filter((n) => n.folder === 'friends').length,
		system: mine.filter((n) => n.folder === 'system').length,
		total: mine.length
	});
};

const notificationList: Handler = (ctx) => {
	const user = authed(ctx);
	const folder = ctx.url.searchParams.get('folder');
	const rows = db()
		.notifications.filter((n) => n.user_id === user.id && (!folder || n.folder === folder))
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
				cover_image: (n as any).image ?? anime?.cover_image?.large ?? null,
				label: n.folder === 'anime' ? 'Episode' : n.folder === 'community' ? 'Reply' : 'System'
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

const notificationsRead: Handler = (ctx) => {
	const user = authed(ctx);
	db().notifications.forEach((n) => {
		if (n.user_id === user.id) n.read = true;
	});
	save();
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
	const name = (id: string) => store.users.find((u) => u.id === id)?.username ?? 'unknown';
	return ok({
		success: true,
		incoming: store.friendships
			.filter((f) => f.to_id === user.id && f.status === 'pending')
			.map((f) => ({ id: f.id, from: name(f.from_id), from_id: f.from_id, at: f.created_at })),
		outgoing: store.friendships
			.filter((f) => f.from_id === user.id && f.status === 'pending')
			.map((f) => ({ id: f.id, to: name(f.to_id), to_id: f.to_id, at: f.created_at }))
	});
};

const friendList: Handler = (ctx) => {
	const user = authed(ctx);
	const store = db();
	const friends = store.friendships
		.filter((f) => f.status === 'accepted' && (f.from_id === user.id || f.to_id === user.id))
		.map((f) => {
			const other = store.users.find((u) => u.id === (f.from_id === user.id ? f.to_id : f.from_id));
			return other ? { ...publicUser(other), online: true, activity: 'Watching ONE PIECE' } : null;
		})
		.filter(Boolean);
	return ok({ success: true, friends, total: friends.length });
};

const friendAdd: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	const target = db().users.find((u) => u.username === body.username);
	if (!target) return json({ success: false, message: 'No such user' }, { status: 404 });
	db().friendships.push({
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
	return ok({ success: true, messages: msgs });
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

const rooms: Handler = ({ url }) => {
	const tab = url.searchParams.get('tab') ?? 'all';
	const page = Math.max(1, Number(url.searchParams.get('page') ?? 1));
	const slice = lobbyPage(tab, page);
	const mine = db().rooms.filter((r) => r.host_id && r.id.startsWith('room-'));
	void mine;
	return ok({
		success: true,
		data: { page, rooms: slice.rooms, total: slice.total, total_pages: slice.total_pages }
	});
};

const createRoom: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	const animeId = String(body.anime_id ?? '');
	const name = String(body.name ?? 'Watch party').slice(0, 60);
	const slug = `${name
		.toLowerCase()
		.replace(/[^\w\s-]/g, '')
		.trim()
		.replace(/\s+/g, '-')}-${uid(3)}`;
	const room = {
		id: uid(),
		slug,
		name,
		host_id: user.id,
		anime_id: animeId,
		episode_id: String(body.episode_id ?? '1'),
		is_public: body.is_public !== false,
		password: body.password ? String(body.password) : null,
		participants: 1,
		created_at: new Date().toISOString()
	};
	db().rooms.push(room);
	save();
	return ok({ success: true, room });
};

const roomBySlug: Handler = (ctx) => {
	const room = db().rooms.find((r) => r.slug === ctx.params.slug);
	if (!room) return json({ success: false }, { status: 404 });
	const anime = byId(room.anime_id);
	return ok({
		success: true,
		room: { ...room, time: timeAgo(room.created_at) },
		anime: anime ? cardShape(anime) : null
	});
};

/* ------------------------------------------------------------------ shop -- */

const shop: Handler = (ctx) => {
	const session = currentUser(ctx.cookies);
	const user = session?.user ?? null;
	const claims = user ? db().shop_claims.filter((c) => c.user_id === user.id) : [];
	const owned = claims.map((c) => {
		const item = findItem(c.item_id);
		return { type: item?.type ?? 'frame', id: c.item_id };
	});
	return ok({
		...SHOP,
		now: new Date().toISOString(),
		success: true,
		items: SHOP_ITEMS,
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
	ok({ success: true, frames: SHOP_ITEMS.filter((i) => i.type === 'frame') });
const nameplates: Handler = () =>
	ok({ success: true, nameplates: SHOP_ITEMS.filter((i) => i.type === 'nameplate') });
const effects: Handler = () =>
	ok({ success: true, effects: SHOP_ITEMS.filter((i) => i.type === 'profile_effect') });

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
			return new Set(
				data.progress
					.filter((p) => p.user_id === userId && todayOf(p.updated_at))
					.map((p) => `${p.anime_id}:${p.episode_id}`)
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
	grantXp(user, 25);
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

const QUEUE_PAGE_SIZE = 24;
const queueCache = new Map<string, any[]>();

/** Mirrored queue rows, one upstream page per entry; pages the sync script did
 *  not prefetch are read from upstream's public browse route and cached. */
const queueRows = async (sort: RequestSort, page: number): Promise<any[]> => {
	const key: string = sort === 'recent' ? 'newest' : sort;
	const mirrorPages = (requestsMirror as any).tabs?.[key] as any[][] | undefined;
	const prefetched = mirrorPages?.[page - 1];
	if (prefetched) return prefetched;
	const cacheKey = `${key}:${page}`;
	const cached = queueCache.get(cacheKey);
	if (cached) return cached;
	const url = `https://reanime.cz/api/v1/requests/browse?page=${page}${
		key === 'count' ? '' : `&sort=${key}`
	}`;
	try {
		const res = await fetch(url, { headers: { accept: 'application/json' } });
		if (!res.ok) return [];
		const body = await res.json();
		const rows = (body.requests ?? []) as any[];
		queueCache.set(cacheKey, rows);
		return rows;
	} catch {
		return [];
	}
};

const queueRow = (row: any) => ({ ...row, count: row.pending, requested: false });

const mirrorQueuePage = async (ctx: Ctx, sort: RequestSort, q: string) => {
	const page = Math.max(1, Number(ctx.url.searchParams.get('page') ?? 1) || 1);
	if (q) {
		const all: any[] = [];
		for (let p = 1; p <= 40; p++) {
			const rows = await queueRows(sort, p);
			if (!rows.length) break;
			all.push(...rows);
		}
		const needle = q.toLowerCase();
		const hits = all.filter((row) => String(row.title ?? '').toLowerCase().includes(needle));
		const start = (page - 1) * QUEUE_PAGE_SIZE;
		return ok({
			success: true,
			anime_count: hits.length,
			pending_total: hits.reduce((sum, row) => sum + Number(row.pending ?? 0), 0),
			page,
			has_more: start + QUEUE_PAGE_SIZE < hits.length,
			requests: hits.slice(start, start + QUEUE_PAGE_SIZE).map(queueRow)
		});
	}
	const rows = await queueRows(sort, page);
	return ok({
		success: true,
		anime_count: (requestsMirror as any).titles,
		pending_total: (requestsMirror as any).pending,
		page,
		has_more: rows.length >= QUEUE_PAGE_SIZE,
		requests: rows.map(queueRow)
	});
};

const requestsBrowse: Handler = (ctx) => {
	const sort = (ctx.url.searchParams.get('sort') ?? 'count') as RequestSort;
	const q = (ctx.url.searchParams.get('q') ?? '').trim();
	if (!db().requests.length) return mirrorQueuePage(ctx, sort, q);
	return requestsPool(ctx);
};

const requestsPool: Handler = (ctx) => {
	// Reading the pool is where the release sweep runs: a title whose air date
	// has passed is settled, its requests turn SOLVED and the askers get told.
	settleRequests();
	const sort = (ctx.url.searchParams.get('sort') ?? 'most') as RequestSort;
	const q = (ctx.url.searchParams.get('q') ?? '').trim();
	if (!db().requests.length) return mirrorQueuePage(ctx, sort, q);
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

const chessTables: Handler = () =>
	ok({
		success: true,
		tables: [
			{
				id: uid(4),
				host: 'ferrari',
				rating: 1420,
				time_control: '10+0',
				seats: 1,
				status: 'waiting',
				created_at: new Date().toISOString()
			},
			{
				id: uid(4),
				host: 'nana',
				rating: 1210,
				time_control: '5+3',
				seats: 0,
				status: 'playing',
				created_at: new Date().toISOString()
			}
		]
	});

const chessQueue: Handler = () => ok({ success: true, queued: false, position: 0, waiting: 3 });

const leaderboard: Handler = (ctx) => {
	// Range is the selector the board carries: day / week / month. Anything the
	// store has no timestamp for (total XP, lifetime views) stays lifetime.
	const range = ctx.url.searchParams.get('range') ?? 'week';
	const span = range === 'day' ? 86_400_000 : range === 'month' ? 30 * 86_400_000 : 7 * 86_400_000;
	const since = Date.now() - span;
	const inRange = (iso?: string | null) => !iso || Date.parse(iso) >= since;

	// A member with no XP has not done anything yet; ranking them is noise.
	const rankedUsers = db()
		.users.filter((u) => u.xp > 0)
		.sort((a, b) => b.xp - a.xp);
	const nameOf = (u: User) => u.display_name || u.username;

	const podium = rankedUsers.slice(0, 3).map((u, i) => ({
		order: i + 1,
		rank: i + 1,
		name: nameOf(u),
		xp: u.xp.toLocaleString('en-US'),
		avatar: u.pfp || ''
	}));

	const contenders = rankedUsers.slice(3, 10).map((u, i) => ({
		href: `/@${u.username}`,
		rank: i + 4,
		name: nameOf(u),
		xp: u.xp.toLocaleString('en-US'),
		lvl: String(u.level),
		avatar: u.pfp || ''
	}));

	const liveComments = [...db().comments]
		.filter((c) => !c.hidden)
		.sort((a, b) => b.likes - a.likes)
		.slice(0, 5)
		.map((c, i) => {
			const author = db().users.find((u) => u.id === c.user_id);
			return {
				rank: i + 1,
				author: author?.username ?? 'deleted',
				avatar: author?.pfp || '',
				ago: timeAgo(c.created_at),
				body: c.body.slice(0, 160),
				likes: String(c.likes),
				dislikes: '0',
				replies: String(db().comments.filter((r) => r.parent_id === c.id).length),
				href: c.target_type === 'post' ? `/community/${c.target_id}` : `/watch/${c.target_id}`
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
		.sort((a, b) => b[1] - a[1])
		.slice(0, 5)
		.map(([animeId], i) => cardFor(animeId, i));
	// Nothing watched yet on a fresh deploy: the board still leads with the
	// catalogue's most popular titles rather than rendering empty.
	const fallbackAnime = liveAnime.length
		? liveAnime
		: searchCatalog()
				.anime.filter((a) => a.popularity > 0)
				.sort((a, b) => b.popularity - a.popularity)
				.slice(0, 5)
				.map((a, i) => cardFor(a.anime_id, i));
	const topAnime = fallbackAnime;

	// A fresh deploy has no members of its own, so the board falls back to the
	// public snapshot of the same three sections.
	const mirrored = (leaderboardMirror as Record<string, any>)[range];
	// The board is global: members of this deployment rank alongside the public
	// snapshot, so a fresh install still shows a full top ten.
	const xpLabel = (n: number) => n.toLocaleString('en-US');
	const snapshot = ((mirrored?.ranking?.entries ?? []) as any[]).map((u) => ({
		username: u.username,
		name: u.name || u.username,
		avatar: u.avatar,
		frame: u.frame,
		plate: u.plate,
		level: u.level,
		xp: Number(u.xp ?? 0) * 100
	}));
	const members = rankedUsers.map((u) => ({
		username: u.username,
		name: nameOf(u),
		avatar: u.pfp || '',
		frame: u.avatarFrame ?? '',
		plate: u.nameplate ?? '',
		level: u.level,
		xp: u.xp
	}));
	const seen = new Set(members.map((m) => m.username.toLowerCase()));
	const combined = [
		...members,
		...snapshot.filter((s) => !seen.has(String(s.username).toLowerCase()))
	]
		.sort((a, b) => b.xp - a.xp)
		.slice(0, 25)
		.map((u, i) => ({ ...u, rank: i + 1 }));

	const mirroredComments = ((mirrored?.comments?.entries ?? []) as any[]).map((c) => ({
		rank: c.rank,
		author: c.name || c.username,
		handle: c.username,
		avatar: c.avatar,
		frame: c.frame,
		plate: c.plate,
		ago: timeAgo(c.postedAt),
		body: c.text,
		likes: String(c.upvotes ?? 0),
		dislikes: String(c.dislikes ?? 0),
		replies: String(c.replies ?? 0),
		href: c.href
	}));

	if (mirrored) {
		return ok({
			success: true,
			leaderboard: combined.map((u) => ({
				rank: u.rank,
				username: u.username,
				display_name: u.name,
				pfp: u.avatar,
				level: u.level,
				xp: xpLabel(u.xp),
				frame: u.frame,
				plate: u.plate
			})),
			podium: combined.slice(0, 3).map((u) => ({
				order: u.rank,
				rank: u.rank,
				name: u.name,
				xp: xpLabel(u.xp),
				avatar: u.avatar,
				frame: u.frame,
				plate: u.plate
			})),
			contenders: combined.slice(3, 10).map((u) => ({
				href: `/@${u.username}`,
				rank: u.rank,
				name: u.name,
				xp: xpLabel(u.xp),
				lvl: String(u.level),
				avatar: u.avatar,
				frame: u.frame,
				plate: u.plate
			})),
			top_comments: topComments.length ? topComments : mirroredComments,
			top_anime: topAnime.length
				? topAnime
				: ((mirrored.anime?.entries ?? []) as any[]).slice(0, 20).map((a) => ({
						href: `/anime/${a.slug}`,
						cover: a.cover,
						rank: String(a.rank),
						score: Number(a.rating ?? 0).toFixed(1),
						title: a.title,
						desc: a.description,
						episodes: a.episodes || null,
						views: a.views ?? 0,
						saves: a.saves ?? 0,
						comments: 0
					})),
			period: range,
			limit: 10
		});
	}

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
		top_comments: topComments,
		top_anime: topAnime,
		period: 'week',
		limit: 10
	});
};

const chatMessages: Handler = (ctx) => {
	const since = Number(ctx.url.searchParams.get('since') ?? 0);
	const all = chat.history();
	const messages = since > 0 ? all.filter((m) => m.seq > since) : all;
	return ok({
		success: true,
		messages,
		online: chat.onlineCount,
		seq: all.length ? all[all.length - 1].seq : 0
	});
};

const chatSend: Handler = async (ctx) => {
	const user = authed(ctx);
	const body = await ctx.request.json().catch(() => ({}));
	const text = String(body.text ?? '').trim();
	if (!text) return json({ success: false, message: 'Empty message' }, { status: 400 });
	return ok({ success: true, message: chat.send(user, text) });
};

const chatReact: Handler = (ctx) => {
	authed(ctx);
	return ok({ success: true });
};

const onlineStats: Handler = () => {
	const data = db();
	const cutoff = Date.now() - 10 * 60 * 1000;
	const recent = (row: any) =>
		new Date(row.updated_at ?? row.created_at ?? row.at ?? 0).getTime() > cutoff;
	const live = new Set(data.sessions.filter(recent).map((s: any) => s.user_id ?? s.userId));
	const watching = new Set(data.progress.filter(recent).map((p: any) => p.user_id ?? p.userId));
	return ok({
		success: true,
		online: live.size,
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

const upstream = (ctx: { url: URL }) => {
	const raw = ctx.url.searchParams.get('u');
	if (!raw) return null;
	try {
		const decoded = decode(raw);
		const parsed = new URL(decoded);
		return /^https?:$/.test(parsed.protocol) ? parsed.toString() : null;
	} catch {
		return null;
	}
};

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

const refererOf = (ctx: { url: URL }) => {
	const raw = ctx.url.searchParams.get('r');
	return raw ? decode(raw) : undefined;
};

const streamManifest: Handler = async (ctx) => {
	const url = upstream(ctx);
	if (!url) return json({ success: false, message: 'Missing stream url' }, { status: 400 });
	const key = ctx.url.searchParams.get('k');
	try {
		const manifest = await fetchManifest(url, key ? decode(key) : undefined, refererOf(ctx));
		return mediaResponse(manifest, 'application/vnd.apple.mpegurl', 'private, max-age=60');
	} catch (err) {
		return json(
			{ success: false, message: err instanceof Error ? err.message : 'Manifest failed' },
			{ status: 502 }
		);
	}
};

const streamSegment: Handler = async (ctx) => {
	const url = upstream(ctx);
	if (!url) return json({ success: false, message: 'Missing segment url' }, { status: 400 });
	try {
		const { body, type } = await fetchSegment(url, refererOf(ctx));
		return mediaResponse(body, type, 'public, max-age=86400, immutable');
	} catch (err) {
		return json(
			{ success: false, message: err instanceof Error ? err.message : 'Segment failed' },
			{ status: 502 }
		);
	}
};

const streamKey: Handler = async (ctx) => {
	const url = upstream(ctx);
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
	const url = upstream(ctx);
	if (!url) return json({ success: false, message: 'Missing subtitle url' }, { status: 400 });
	try {
		const res = await fetch(url, {
			headers: { 'user-agent': 'Mozilla/5.0', referer: refererOf(ctx) ?? 'https://flixcloud.cc/' },
			signal: AbortSignal.timeout(15_000)
		});
		if (!res.ok) throw new Error(`subtitle ${res.status}`);
		const text = await res.text();
		const format = (ctx.url.searchParams.get('f') ?? 'srt').toLowerCase();
		return mediaResponse(toVtt(text, format), 'text/vtt; charset=utf-8');
	} catch (err) {
		return json(
			{ success: false, message: err instanceof Error ? err.message : 'Subtitle failed' },
			{ status: 502 }
		);
	}
};

/** What the player asks for: the playable source list for one episode. */
const streamSources: Handler = async (ctx) => {
	const anilist = ctx.url.searchParams.get('anilist') ?? ctx.url.searchParams.get('id') ?? '';
	const ep = ctx.url.searchParams.get('ep') ?? '1';
	const lang = ctx.url.searchParams.get('lang') === 'dub' ? 'dub' : 'sub';
	const resolved = await resolveStreams(anilist, ep, lang);
	if (!resolved) return ok({ success: true, provider: null, sources: [] });
	return ok({
		success: true,
		provider: resolved.provider,
		sources: resolved.sources.map((source) => ({
			id: source.id,
			provider: source.provider,
			server: source.server,
			label: source.label,
			type: source.type,
			language: source.language,
			url: source.url,
			subtitles: source.subtitles
		}))
	});
};

/** Range passthrough for progressive MP4 sources (same-origin playback). */
const streamMedia: Handler = async (ctx) => {
	const url = upstream(ctx);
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

const streamProviders: Handler = () => ok({ success: true, providers: PROVIDERS });

const ROUTES: [RegExp, Record<string, Handler>][] = [
	[/^\/stream\/sources$/, { GET: streamSources }],
	[/^\/stream\/manifest$/, { GET: streamManifest }],
	[/^\/stream\/segment$/, { GET: streamSegment }],
	[/^\/stream\/media$/, { GET: streamMedia }],
	[/^\/stream\/key$/, { GET: streamKey }],
	[/^\/stream\/subtitle$/, { GET: streamSubtitle }],
	[/^\/stream\/providers$/, { GET: streamProviders }],
	[/^\/user$/, { GET: getUser }],
	[/^\/user\/settings$/, { GET: getSettings, PATCH: patchSettings, POST: patchSettings }],
	[/^\/user\/profile$/, { PATCH: updateProfile, POST: updateProfile }],
	[/^\/user\/password$/, { POST: updatePassword }],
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
	[/^\/auth\/login$/, { POST: login }],
	[/^\/auth\/signup$/, { POST: signup }],
	[/^\/auth\/human$/, { GET: humanChallenge, POST: humanVerify }],
	[/^\/auth\/logout$/, { POST: logout }],
	[
		/^\/auth\/forgot-password$/,
		{ POST: () => ok({ success: true, message: 'If that account exists, a code has been sent.' }) }
	],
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
	[/^\/anime\/comments\/([^/]+)\/([^/]+)$/, { GET: episodeComments }],
	[/^\/anime\/comment$/, { POST: postComment }],
	[/^\/anime\/comment\/like$/, { POST: likeComment }],
	[/^\/anime\/comment\/([^/]+)$/, { PATCH: commentEdit, DELETE: commentDelete }],
	[/^\/anime\/([^/]+)\/comments$/, { GET: animeComments }],
	[/^\/anime\/([^/]+)\/rating$/, { GET: animeRating }],
	[/^\/anime\/([^/]+)\/characters$/, { GET: animeCharacters }],
	[/^\/anime\/([^/]+)\/recommendations$/, { GET: animeRecommendations }],
	[/^\/anime\/([^/]+)$/, { GET: animeDetail }],
	[/^\/search\/trending$/, { GET: trendingSearches }],
	[/^\/search\/filters$/, { GET: searchFilters }],
	[/^\/search\/users$/, { GET: searchUsers }],
	[/^\/search$/, { GET: searchHandler }],
	[
		/^\/search\/facets\/(characters|staff|studios)$/,
		{ GET: (ctx) => facetList(ctx.params.slug as 'characters' | 'staff' | 'studios')(ctx) }
	],
	[/^\/schedule$/, { GET: scheduleHandler }],
	[/^\/watch\/continue$/, { GET: continueWatching }],
	[/^\/watchlist$/, { GET: watchlistList, POST: watchlistUpsert, DELETE: watchlistRemove }],
	[
		/^\/watchlist\/([^/]+)$/,
		{ DELETE: watchlistRemove, PATCH: watchlistPatch, POST: watchlistPatch }
	],
	[/^\/status$/, { GET: statusBoard }],
	[/^\/public\/([^/]+)\/watchlist$/, { GET: publicWatchlist }],
	[/^\/public\/([^/]+)\/xp$/, { GET: publicXp }],
	[/^\/public\/([^/]+)\/card$/, { GET: publicCard }],
	[/^\/public\/([^/]+)\/profile$/, { GET: publicProfile }],
	[/^\/lists$/, { GET: listsIndex, POST: listCreate }],
	[/^\/lists\/([^/]+)\/items$/, { POST: listItems, DELETE: listItems }],
	[/^\/lists\/([^/]+)$/, { GET: listDetail, PATCH: listUpdate, DELETE: listUpdate }],
	[/^\/watch\/progress$/, { POST: postProgress, DELETE: deleteContinue }],
	[/^\/watch\/([^/]+)\/([^/]+)$/, { GET: watchData }],
	[/^\/watch\/([^/]+)$/, { GET: watchData }],
	[/^\/maintenance\/cleanup$/, { POST: cleanupHandler }],
	[/^\/maintenance\/reset-content$/, { POST: resetContent }],
	[/^\/maintenance\/ensure-demo$/, { POST: ensureDemo }],
	[/^\/community\/categories$/, { GET: communityCategories }],
	[/^\/community\/stats$/, { GET: communityStats }],
	[/^\/community\/trending-posts$/, { GET: communityTrending }],
	[/^\/community\/top-posts$/, { GET: topPosts }],
	[/^\/community\/unread-count$/, { GET: unreadCommunity }],
	[/^\/community\/mark-all-read$/, { POST: markCommunityRead }],
	[/^\/community\/posts$/, { GET: listPosts, POST: createPost }],
	[/^\/community\/posts\/([^/]+)$/, { GET: getPost }],
	[/^\/community\/posts\/([^/]+)\/comments$/, { GET: postComments }],
	[/^\/news$/, { GET: newsList }],
	[/^\/news\/([^/]+)\/comments$/, { GET: newsComments }],
	[/^\/news\/([^/]+)$/, { GET: newsDetail }],
	[/^\/notifications\/count$/, { GET: notificationCount }],
	[/^\/invites$/, { GET: inviteMine }],
	[/^\/invites\/claim$/, { POST: inviteClaim }],
	[/^\/invites$/, { GET: inviteMine }],
	[/^\/notifications\/mark-all-read$/, { POST: notificationsRead }],
	[/^\/invites\/claim$/, { POST: inviteClaim }],
	[/^\/notifications\/delete$/, { POST: notificationDelete }],
	[/^\/notifications$/, { GET: notificationList }],
	[/^\/friends\/requests$/, { GET: friendRequests }],
	[/^\/friends\/presence-grant$/, { GET: presenceGrant }],
	[/^\/friends\/add$/, { POST: friendAdd }],
	[/^\/friends$/, { GET: friendList }],
	[/^\/messages$/, { GET: conversations }],
	[/^\/messages\/thread$/, { GET: thread }],
	[/^\/messages\/send$/, { POST: sendMessage }],
	[/^\/watch2gether\/rooms$/, { GET: rooms }],
	[/^\/watch2gether\/create$/, { POST: createRoom }],
	[/^\/watch2gether\/rooms\/([^/]+)$/, { GET: roomBySlug }],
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
	[/^\/requests\/browse$/, { GET: requestsBrowse }],
	[/^\/requests\/list$/, { GET: requestsPool }],
	[/^\/requests\/([^/]+)$/, { POST: requestAdd }],
	[/^\/admin\/quests$/, { GET: adminQuests, PUT: adminSaveQuests, POST: adminSaveQuests }],
	[/^\/admin\/export$/, { GET: adminExport }],
	[/^\/admin\/import$/, { POST: adminImport }],
	[/^\/guidelines$/, { GET: guidelines }],
	[/^\/site\/config$/, { GET: siteConfig }],
	[/^\/chat\/stream$/, { GET: chatStream }],
	[/^\/chess\/tables$/, { GET: chessTables }],
	[/^\/chess\/queue$/, { GET: chessQueue }],
	[/^\/leaderboard$/, { GET: leaderboard }],
	[/^\/chat\/messages$/, { GET: chatMessages }],
	[/^\/chat\/send$/, { POST: chatSend }],
	[/^\/chat\/react$/, { POST: chatReact }],
	[/^\/stats\/online$/, { GET: onlineStats }],
	[/^\/contact$/, { POST: () => ok({ success: true }) }],
	[/^\/report$/, { POST: () => ok({ success: true }) }],
	[/^\/auth\/verify$/, { POST: verifyEmail, GET: verifyEmail }],
	[/^\/auth\/resend-verification$/, { POST: resendVerification }],
	[/^\/auth\/forgot$/, { POST: forgotPassword }],
	[/^\/auth\/reset$/, { POST: resetPassword }],
	[/^\/health$/, { GET: health }]
];

export async function dispatch(request: Request, url: URL, cookies: Cookies): Promise<Response> {
	const path = '/' + url.pathname.replace(/^\/api\/v1\/?/, '');
	for (const [re, handlers] of ROUTES) {
		const match = re.exec(path);
		if (!match) continue;
		const handler = handlers[request.method] ?? handlers.GET;
		if (!handler) return json({ success: false, message: 'Method not allowed' }, { status: 405 });
		const params: Record<string, string> = {};
		const keys = ['slug', 'episode', 'username'];
		match.slice(1).forEach((value, i) => {
			if (value !== undefined) params[keys[i] ?? `p${i}`] = value;
		});
		return handler({ cookies, url, request, params });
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
		const url = logo ? `https://image.tmdb.org/t/p/w500${logo.file_path}` : null;
		logoCache.set(tmdbId, url);
		return url;
	} catch {
		logoCache.set(tmdbId, null);
		return null;
	}
}
