export type Folder = 'community' | 'anime' | 'system';

export type Row = {
	id: string;
	folder?: string;
	title?: string;
	body?: string;
	label?: string;
	kind?: string;
	href?: string;
	cover_image?: string;
	created_at?: string;
	read?: boolean;
};

/** Friend requests arrive in the `friends` folder but the panel files them under System. */
export const folderOf = (row: Row): Folder =>
	row.folder === 'friends' ? 'system' : ((row.folder ?? 'community') as Folder);

export const rowsIn = (rows: Row[], folder: Folder): Row[] =>
	rows.filter((row) => folderOf(row) === folder);

export const hasUnread = (rows: Row[], folder: Folder): boolean =>
	rowsIn(rows, folder).some((row) => !row.read);

/**
 * The panel opens on a folder that has something to say. A member whose only
 * unread notices are system ones was being shown an empty Community tab, which
 * read as "you have three unread" above an empty list. The reference capture has
 * Anime selected while the notice count was anime-shaped, so the unread folder
 * wins over the default.
 */
export function openingFolder(rows: Row[], current: Folder, order: readonly Folder[]): Folder {
	if (hasUnread(rows, current)) return current;
	const busy = order.find((folder) => hasUnread(rows, folder));
	if (busy) return busy;
	return rowsIn(rows, current).length ? current : (order.find((f) => rowsIn(rows, f).length) ?? current);
}
