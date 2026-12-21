/**
 * Who a comment belongs to.
 *
 * A row written here always names a local account. A row carried in from another
 * site names its author in a snapshot and has no account behind it, so nobody can
 * be shown as its writer and nobody can edit or delete it. Both the store's purge
 * and the thread query ask this one question, so the rule cannot drift between them.
 */
export interface CommentAuthorship {
	user_id?: string | null;
	author_snapshot?: { username?: string | null } | null;
}

export function isAttributed(comment: CommentAuthorship): boolean {
	return Boolean(comment.user_id);
}

export function attributedOnly<T extends CommentAuthorship>(rows: readonly T[]): T[] {
	return rows.filter(isAttributed);
}
