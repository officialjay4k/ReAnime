/** Copy for the activity trace, shared by the server count and the client's paging. */
export const FOLDER_VERB: Record<string, string> = {
        Planning: 'Plans to watch',
        Watching: 'Started watching',
        Rewatching: 'Rewatching',
        Completed: 'Completed',
        Paused: 'Paused',
        Dropped: 'Dropped'
};

export const FOLDER_COLOUR: Record<string, string> = {
        Planning: '#f59e0b',
        Watching: 'var(--primary)',
        Rewatching: '#38bdf8',
        Completed: '#22c55e',
        Paused: '#a1a1aa',
        Dropped: '#f87171'
};

export const KIND_VERB: Record<string, string> = {
        episode: 'Watched',
        comment: 'Commented on',
        post: 'Posted',
        rating: 'Rated'
};

export const MONTHS = [
        'Jan',
        'Feb',
        'Mar',
        'Apr',
        'May',
        'Jun',
        'Jul',
        'Aug',
        'Sep',
        'Oct',
        'Nov',
        'Dec'
];

export type RangeKey = '30d' | '90d' | '1y' | 'all';

export interface Tile {
        label: string;
        value: string;
        unit?: string;
        delta?: { text: string; dir: 'up' | 'down' | 'flat' };
        sub?: string;
        /** Rendered as text instead of a figure, e.g. "Best streak". */
        hidden?: boolean;
}

export interface HeatCell {
        col: number;
        row: number;
        level: number;
        title: string;
}

export interface Heat {
        cols: number;
        cells: HeatCell[];
        months: { col: number; label: string }[];
        summary: string;
        aria: string;
}

export interface Punch {
        cells: number[];
        max: number;
        empty: boolean;
        days: string[];
        hours: string[];
}

export interface MonthBar {
        label: string;
        minutes: number;
        episodes: number;
        pct: number;
}

export interface FeedItem {
        time: string;
        iso: string;
        verb: string;
        colour: string;
        href: string;
        title: string;
        cover: string;
}

export interface FeedDay {
        label: string;
        items: FeedItem[];
}

export interface Event {
        at: string;
        kind: 'episode' | 'list' | 'comment' | 'post';
        animeId?: string;
        episode?: string;
        folder?: string;
        seconds?: number;
}

export interface ActivityPayload {
        header: {
                level: number;
                into: number;
                need: number;
                streak: number;
                bestStreak: number;
        };
        library: { total: number; rows: { label: string; value: number; pct: number; colour: string }[] };
        ranges: Record<RangeKey, { note: string | null; tiles: Tile[] }>;
        year: Heat;
        half: Heat;
        punch: Punch;
        months: { n: number; bars: MonthBar[]; yLabels: { at: number; text: string }[]; peak: { label: string; text: string } | null };
        genres: { name: string; episodes: number; pct: number }[];
        top: {
                slug: string;
                title: string;
                cover: string;
                episodes: number;
                total: number;
                minutes: number;
                pct: number;
                sub: string;
        }[];
        feed: { days: FeedDay[]; hasMore: boolean };
        season: { rows: { name: string; value: string; pct: number }[] } | null;
        allTime: {
                memberSince: string;
                watchTime: string;
                episodes: number;
                anime: number;
                completed: number;
                bestStreak: number;
                xp: string;
        };
}

/** "56h 18m" / "18m" / "0m" — the reference never prints a bare hour count. */
export function durationText(minutes: number): string {
        const total = Math.max(0, Math.round(minutes));
        const h = Math.floor(total / 60);
        const m = total % 60;
        if (!h) return `${m}m`;
        return `${h}h ${m}m`;
}
