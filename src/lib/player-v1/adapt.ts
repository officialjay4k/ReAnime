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
	/** Languages of the renditions the manifest carries, reported after it parses. */
	onAudioTracks?: (langs: string[]) => void;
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
	/** Still shown under the chrome until playback starts. */
	poster?: string;
	onProgress?: (time: number, immediate?: boolean) => void;
	onTimeUpdate?: (time: number, duration: number) => void;
	onEnded?: (position: number, duration: number) => void;
	onError?: () => void;
	/** Reports the element's state plus the viewer's play intent, which survives a
	 *  source swap that pauses an unbuffered element. */
	onPlaybackStateChange?: (position: number, isPlaying: boolean, intent: boolean) => void;
	/** Called when the source has produced no frame after a grace period. */
	onstall?: () => void;
}

/** Our resolver's subtitle rows carry a format field; libass only needs url/label/lang. */
export function toV1Subtitles(
	tracks: { url?: string; label?: string; lang?: string; format?: string }[] | undefined
): SubtitleTrack[] {
	const rank = (track: { label?: string; lang?: string }) => {
		const key = `${track.lang ?? ''} ${track.label ?? ''}`.toLowerCase();
		if (/\b(en|eng|english)\b/.test(key)) return 0;
		if (/\b(ja|jp|jpn|japanese)\b/.test(key)) return 2;
		return 1;
	};
	// The player opens on the first track, and the provider's order put Arabic first on a
	// release that ships English, so English is sorted to the front before the player sees it.
	return (tracks ?? [])
		.filter((track) => Boolean(track?.url))
		.map((track, index) => ({ track, index }))
		.sort((a, b) => rank(a.track) - rank(b.track) || a.index - b.index)
		.map(({ track }) => ({
			url: String(track.url),
			label: String(track.label ?? track.lang ?? 'Subtitles'),
			lang: String(track.lang ?? 'en')
		}));
}

/** `kind` on our sources is 'hls' | 'mp4'; the v1 player takes a boolean. */
export function isMp4Source(kind: string | undefined): boolean {
	return kind === 'mp4';
}
