/**
 * Playback preferences live in one JSON object under `project_r_prefs`, one key
 * at a time, and an absent key means the switch is off. The shape is the one
 * reanime.cz writes, so a browser that has visited both sites keeps its answer.
 *
 * `project_r_settings` is this build's older single blob. It is read as a
 * fallback and rewritten alongside, so a device that answered before the split
 * does not lose its choices.
 */

export interface PlaybackPrefs {
        autoPlay: boolean;
        autoNext: boolean;
        skipIntro: boolean;
        skipOutro: boolean;
        defaultLang: 'english' | 'japanese';
        /** The sync threshold is a device answer too: the site keeps it in the blob. */
        syncPercentage: number;
        /** The row a viewer last played, per audio: a server id is only valid inside
         *  the row it was picked in, so `HD-6` from H-SUB must not be replayed on SUB. */
        servers?: Record<string, string>;
        /** The track picked inside the H-SUB row. */
        audioTrack?: string;
}

export const PLAYBACK_DEFAULTS: PlaybackPrefs = {
        // A fresh guest lands with auto play and auto next already on: the reference's
        // toolbar reads "Disable Auto Play" before the visitor touches anything.
        autoPlay: true,
        autoNext: true,
        skipIntro: false,
        skipOutro: false,
        defaultLang: 'japanese',
        syncPercentage: 80
};

const PREFS_KEY = 'project_r_prefs';
const LEGACY_KEY = 'project_r_settings';

type LegacyBlob = Partial<{
        autoPlay: boolean;
        autoNext: boolean;
        skipIntro: boolean;
        skipOutro: boolean;
        preferDub: boolean;
}>;

function readJson<T>(key: string): T | null {
        if (typeof localStorage === 'undefined') return null;
        try {
                const raw = localStorage.getItem(key);
                return raw ? (JSON.parse(raw) as T) : null;
        } catch {
                return null;
        }
}

function writeJson(key: string, value: unknown) {
        if (typeof localStorage === 'undefined') return;
        try {
                localStorage.setItem(key, JSON.stringify(value));
        } catch {}
}

/** `defaultLang` names the audio to prefer: english is the dub, japanese the sub.
 *  The old blob stored the same answer as a "prefer dub" boolean. */
function fromLegacy(blob: LegacyBlob | null): Partial<PlaybackPrefs> {
        if (!blob) return {};
        const out: Partial<PlaybackPrefs> = {};
        for (const key of ['autoPlay', 'autoNext', 'skipIntro', 'skipOutro'] as const) {
                if (typeof blob[key] === 'boolean') out[key] = blob[key] as boolean;
        }
        if (typeof blob.preferDub === 'boolean') out.defaultLang = blob.preferDub ? 'english' : 'japanese';
        return out;
}

/** Only the keys a visitor answered; a key that was never touched stays absent. */
function answered(): Partial<PlaybackPrefs> {
        const stored = readJson<Partial<PlaybackPrefs>>(PREFS_KEY);
        if (stored) return stored;
        return fromLegacy(readJson<LegacyBlob>(LEGACY_KEY));
}

/** Lifts answers out of the old single blob once, so the next read has one home. */
export function migrateLegacyPlayback() {
        if (typeof localStorage === 'undefined') return;
        if (localStorage.getItem(PREFS_KEY) !== null) return;
        const legacy = fromLegacy(readJson<LegacyBlob>(LEGACY_KEY));
        if (Object.keys(legacy).length) writeJson(PREFS_KEY, legacy);
}

export function readPlaybackPrefs(): PlaybackPrefs {
        return { ...PLAYBACK_DEFAULTS, ...answered() };
}

export function writePlaybackPref<K extends keyof PlaybackPrefs>(key: K, value: PlaybackPrefs[K]) {
        const next = { ...answered(), [key]: value };
        writeJson(PREFS_KEY, next);
        const named: keyof PlaybackPrefs = key;
        // Only the switches and the audio answer have a home in the old blob.
        if (named === 'syncPercentage' || named === 'servers' || named === 'audioTrack') return next;
        const legacy = readJson<LegacyBlob>(LEGACY_KEY) ?? {};
        if (key === 'defaultLang') legacy.preferDub = value === 'english';
        else legacy[key as 'autoPlay' | 'autoNext' | 'skipIntro' | 'skipOutro'] = value as boolean;
        writeJson(LEGACY_KEY, legacy);
        return next;
}
