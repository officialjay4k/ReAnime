/** Props the vendored v1 player accepts, in the shape our watch page can build. */

export interface SubtitleTrack {
	url: string;
	label: string;
	lang: string;
}

export interface SkipSpan {
	start: number;
	end: number;
}

export interface PlayerV1Props {
	streamUrl: string;
	isMp4?: boolean;
	audio?: 'sub' | 'dub';
	subtitles?: SubtitleTrack[];
	intro?: SkipSpan | null;
	outro?: SkipSpan | null;
	/** Sprite VTT for the seek preview; the player paints tiles from it. */
	thumbnails?: string;
	autoPlay?: boolean;
	autoSkip?: boolean;
	autoNext?: boolean;
	initialTime?: number;
	userId?: string;
	maxHeight?: number;
	onProgress?: (time: number, immediate?: boolean) => void;
	onTimeUpdate?: (time: number, duration: number) => void;
	onEnded?: (position: number, duration: number) => void;
	onError?: () => void;
}

/** Our resolver's subtitle rows carry a format field; libass only needs url/label/lang. */
export function toV1Subtitles(
	tracks: { url?: string; label?: string; lang?: string; format?: string }[] | undefined
): SubtitleTrack[] {
	return (tracks ?? [])
		.filter((track) => Boolean(track?.url))
		.map((track) => ({
			url: String(track.url),
			label: String(track.label ?? track.lang ?? 'Subtitles'),
			lang: String(track.lang ?? 'en')
		}));
}

/** `kind` on our sources is 'hls' | 'mp4'; the v1 player takes a boolean. */
export function isMp4Source(kind: string | undefined): boolean {
	return kind === 'mp4';
}
