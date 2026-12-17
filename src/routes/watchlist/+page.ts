import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, url }) => {
	const folder = url.searchParams.get('folder') ?? 'All';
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
