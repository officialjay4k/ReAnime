import type { Friendship } from '$lib/server/db';

/** The single row that links two members, whichever way it was first written. */
export const pairOf = (rows: Friendship[], a: string, b: string): Friendship | undefined =>
	rows.find((f) => (f.from_id === a && f.to_id === b) || (f.from_id === b && f.to_id === a));

export type Ask = 'self' | 'friend' | 'accept' | 'pending';

/**
 * What pressing "add friend" means for a pair.
 * `accept` is a mutual ask: the other side already wrote the row.
 */
export const askKind = (row: Friendship | undefined, meId: string, targetId: string): Ask => {
	if (meId === targetId) return 'self';
	if (!row) return 'pending';
	if (row.status === 'accepted') return 'friend';
	return row.to_id === meId ? 'accept' : 'pending';
};

/** Only the member who was asked can accept, and only while it is pending. */
export const canAccept = (row: Friendship | undefined, meId: string): row is Friendship =>
	!!row && row.status === 'pending' && row.to_id === meId;
