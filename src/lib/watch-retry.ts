/**
 * Whether a failed resolve is worth asking again.
 *
 * A resolver answer of 4xx is final — the title is not there, the episode is out of range —
 * and retrying it is pure spinner time. 429 is the one 4xx that changes by itself, and a
 * status of 0 is a timeout or a dropped connection, which a retry often fixes.
 */
export function resolveRetryable(status: number): boolean {
	if (!status) return true;
	if (status === 429) return true;
	return !(status >= 400 && status < 500);
}
