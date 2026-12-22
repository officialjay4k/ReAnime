export type AudioFilter = 'all' | 'sub' | 'dub';

/**
 * The reference decides audio at series level: a title that has any dub keeps every
 * episode on screen while "Dub" is lit, and one with none shows the empty state.
 */
export const audioMissing = (
        filter: AudioFilter,
        available: { sub: boolean; dub: boolean }
): boolean => (filter === 'all' ? false : filter === 'sub' ? !available.sub : !available.dub);
