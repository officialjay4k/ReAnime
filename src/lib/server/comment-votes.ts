export type Vote = 1 | -1 | 0;

/** Voting the way you already voted clears it; voting the other way flips it. */
export const resolveVote = (prev: Vote, want: Vote): Vote => (want === 0 || want === prev ? 0 : want);

/** `likes` counts likes only, so a dislike arriving or leaving must not move it. */
export const nextLikeCount = (likes: number, prev: Vote, next: Vote): number =>
	Math.max(0, likes + (next === 1 ? 1 : 0) - (prev === 1 ? 1 : 0));
