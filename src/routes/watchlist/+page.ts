import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, url, parent }) => {
	const folder = url.searchParams.get('folder') ?? 'All';
	// Server-side the layout already knows whether there is a session; a guest asking
	// for a folder they cannot have is a 401 and an empty shell behind it.
	const { user } = await parent();
	if (!user) {
		return { entries: [], folders: [], folderCounts: { All: 0 }, folder, signedIn: false };
	}
	const res = await fetch(`/api/v1/watchlist?folder=${encodeURIComponent(folder)}&limit=500`).catch(
		() => null
	);
	if (!res || !res.ok) {
		return {
			entries: [],
			folders: [],
			folderCounts: { All: 0 },
			folder,
			signedIn: res?.status !== 401
		};
	}
	const body = await res.json();
	return {
		entries: body.data ?? [],
		folders: body.folders ?? [],
		folderCounts: body.folderCounts ?? { All: 0 },
		folder,
		signedIn: true
	};
};
