/**
 * Watch2Gether lobby. The payload is reproduced from the rooms users actually
 * open here, so a fresh install lists an empty lobby rather than somebody else's.
 */
import { db, timeAgo } from '$lib/server/db';
import type { Room } from '$lib/server/db';
import { byId, episodesFor } from '$lib/server/store';

export interface LobbyRoom {
	animeBanner: string;
	animeCover: string;
	animeTitle: string;
	animeTitleRomaji?: string;
	createdAt: string;
	currentEpisode: string;
	dubbed: boolean;
	duration: number;
	hostId: string;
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
	visibility: 'public' | 'unlisted' | 'private';
	locked: boolean;
}

export const PER_PAGE = 12;

const statusOf = (room: Room): string => {
	if (room.ended_at || room.status === 'ended') return 'ended';
	if (room.status === 'live') return 'live';
	const playback = db().room_playback.find((p) => p.slug === room.slug);
	return playback?.playing ? 'live' : 'waiting';
};

const visibilityOf = (room: Room): 'public' | 'unlisted' | 'private' =>
	room.visibility ?? (room.is_public ? 'public' : 'unlisted');

const shape = (room: Room): LobbyRoom => {
	const anime = byId(room.anime_id);
	const host = db().users.find((u) => u.id === room.host_id);
	const episode = anime
		? episodesFor(anime).find(
				(ep) => ep.episode_id === room.episode_id || String(ep.number) === String(room.episode_id)
			)
		: undefined;
	return {
		animeBanner: anime?.banner_image || anime?.cover_image?.extra_large || '',
		animeCover: anime?.cover_image?.extra_large || '',
		animeTitle: anime?.title?.english || anime?.title?.romaji || '',
		animeTitleRomaji: anime?.title?.romaji,
		createdAt: room.created_at,
		currentEpisode: room.episode_id,
		dubbed: Boolean(episode?.dub),
		duration: room.duration ?? 0,
		hostId: room.host_id,
		hostAvatar: host?.pfp ?? '',
		hostUsername: host?.username ?? room.host_name ?? 'host',
		scheduledStart: null,
		status: statusOf(room),
		streamId: room.slug,
		subbed: true,
		title: room.name,
		viewers: room.participants,
		episodeLabel: episode ? `Episode ${episode.number}` : `Episode ${room.episode_id}`,
		starts: timeAgo(room.created_at),
		hostSub: room.description || undefined,
		joinLabel: 'Join room',
		visibility: visibilityOf(room),
		locked: Boolean(room.locked)
	};
};

/** Every room the lobby is allowed to show, newest first. */
export const roomCards = (): LobbyRoom[] =>
	db()
		.rooms.filter((r) => visibilityOf(r) === 'public')
		.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
		.map(shape);

export const lobby = (): LobbyRoom[] => roomCards();

export const bucket = (status: string) => {
	const s = status.trim().toLowerCase();
	if (s === 'live') return 'live';
	if (s === 'waiting') return 'waiting';
	if (s === 'ended') return 'ended';
	return 'all';
};

export function lobbyPage(tab: string, page: number) {
	const all = lobby();
	const rows = tab === 'all' ? all : all.filter((r) => bucket(r.status) === tab);
	const start = (page - 1) * PER_PAGE;
	return {
		rooms: rows.slice(start, start + PER_PAGE),
		total: rows.length,
		total_pages: Math.max(1, Math.ceil(rows.length / PER_PAGE))
	};
}
