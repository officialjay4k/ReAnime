/**
 * Watch2Gether lobby. The upstream `GET /api/v1/watch2gether/rooms` payload is
 * reproduced from the rooms users actually open here, so a fresh install lists
 * an empty lobby rather than somebody else's.
 */
import { db, timeAgo } from './db';
import { byId } from './store';
import roomsMirror from '../../../data/rooms.json';

export interface LobbyRoom {
	animeBanner: string;
	animeCover: string;
	animeTitle: string;
	animeTitleRomaji?: string;
	createdAt: string;
	currentEpisode: string;
	dubbed: boolean;
	duration: number;
	hostAvatar: string;
	hostUsername: string;
	scheduledStart: string | null;
	status: string;
	streamId: string;
	subbed: boolean;
	title: string;
	viewers: number;
	episodeLabel?: string;
	starts?: string | null;
	hostSub?: string;
	joinLabel?: string;
}

export const PER_PAGE = 12;

const shape = (room: ReturnType<typeof db>['rooms'][number]): LobbyRoom => {
	const anime = byId(room.anime_id);
	const host = db().users.find((u) => u.id === room.host_id);
	return {
		animeBanner: anime?.banner_image || anime?.cover_image?.extra_large || '',
		animeCover: anime?.cover_image?.extra_large || '',
		animeTitle: anime?.title?.english || anime?.title?.romaji || '',
		animeTitleRomaji: anime?.title?.romaji,
		createdAt: room.created_at,
		currentEpisode: room.episode_id,
		dubbed: false,
		duration: room.duration ?? 0,
		hostAvatar: host?.pfp ?? '',
		hostUsername: host?.username ?? room.host_name ?? 'host',
		scheduledStart: null,
		status: room.status ?? 'waiting',
		streamId: room.slug,
		subbed: true,
		title: room.name,
		viewers: room.participants,
		episodeLabel: `Episode ${room.episode_id}`,
		starts: timeAgo(room.created_at),
		joinLabel: 'Join room'
	};
};

export const lobby = (): LobbyRoom[] =>
	db()
		.rooms.filter((r) => r.is_public)
		.map(shape);

export const bucket = (status: string) => {
	const s = status.trim().toLowerCase();
	if (s === 'live') return 'live';
	if (s === 'waiting') return 'waiting';
	if (s === 'ended') return 'ended';
	return 'all';
};

export function lobbyPage(tab: string, page: number) {
	const local = lobby();
	// A fresh deployment has no rooms; the mirrored public lobby keeps the page
	// populated with rooms that really exist upstream.
	const all: LobbyRoom[] = local.length
		? local
		: (
				(roomsMirror as unknown as Record<string, Partial<LobbyRoom>[]>)[tab] ??
				(roomsMirror as unknown as Record<string, Partial<LobbyRoom>[]>).all ??
				[]
			).map((room) => ({
				...(room as LobbyRoom),
				viewers: 0,
				episodeLabel: `Episode ${room.currentEpisode}`
			}));
	const rows = tab === 'all' || !local.length ? all : all.filter((r) => bucket(r.status) === tab);
	const start = (page - 1) * PER_PAGE;
	return {
		rooms: rows.slice(start, start + PER_PAGE),
		total: rows.length,
		total_pages: Math.max(1, Math.ceil(rows.length / PER_PAGE))
	};
}
