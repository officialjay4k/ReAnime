/**
 * Watch2Gether lobby, mirrored from `GET https://ch.4kun.top/api/v1/watch2gether/rooms`
 * plus the rendered lobby DOM (viewer counts, host avatars, "Starts" labels).
 */
import catalogue from '../../../data/w2g-rooms.json';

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

export const LOBBY: LobbyRoom[] = catalogue.rooms as LobbyRoom[];

export const PER_PAGE = 12;

export const bucket = (status: string) => {
	const s = status.trim().toLowerCase();
	if (s === 'live') return 'live';
	if (s === 'waiting') return 'waiting';
	if (s === 'ended') return 'ended';
	return 'all';
};

export function lobbyPage(tab: string, page: number) {
	const rows = tab === 'all' ? LOBBY : LOBBY.filter((r) => bucket(r.status) === tab);
	const start = (page - 1) * PER_PAGE;
	return {
		rooms: rows.slice(start, start + PER_PAGE),
		total: rows.length,
		total_pages: Math.max(1, Math.ceil(rows.length / PER_PAGE))
	};
}
