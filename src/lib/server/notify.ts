import { db, save, uid, type Notification } from '$lib/server/db';

/** Append a notification for a user and persist. Self-notifications are skipped. */
export function notify(
	userId: string,
	folder: Notification['folder'],
	title: string,
	body: string,
	href: string,
	image?: string | null,
	actorId?: string,
	listFolder?: string
): void {
	if (!userId || (actorId && actorId === userId)) return;
	db().notifications.unshift({
		id: uid(8),
		user_id: userId,
		folder,
		title,
		body,
		href,
		created_at: new Date().toISOString(),
		read: false,
		image: image ?? null,
		...(actorId ? { actor_id: actorId } : {}),
		...(listFolder ? { list_folder: listFolder } : {})
	});
	// Every notification rides in the one state document, so an unbounded list is paid
	// for on every read and every write. Six hundred is months of history for a member.
	if (db().notifications.length > 600) db().notifications.length = 600;
	save();
}
