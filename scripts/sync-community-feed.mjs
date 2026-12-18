import { readFile, writeFile } from 'node:fs/promises';

const UPSTREAM = 'https://reanime.cz';
const SORTS = ['new', 'hot', 'top'];
const PAGES = Number(process.argv[2] ?? 10);
const PER_PAGE = 10;

const path = 'data/community.json';
const mirror = JSON.parse(await readFile(path, 'utf8'));
const feed = {};

async function fetchSort(sort, offset) {
	const url = `${UPSTREAM}/api/v1/community/posts?sort=${sort}&category=all&limit=${PER_PAGE}&offset=${offset}`;
	const res = await fetch(url, { headers: { accept: 'application/json' } });
	if (!res.ok) return null;
	return res.json();
}

for (const sort of SORTS) {
	feed[sort] = {};
	for (let index = 0; index < PAGES; index += 1) {
		const offset = index * PER_PAGE;
		const body = await fetchSort(sort, offset);
		if (!body?.posts?.length) break;
		const posts = await Promise.all(
			body.posts.map(async (post) => {
				const images = (post.images ?? []).map((image) =>
					typeof image === 'string' ? { url: image } : image
				);
				const media = (post.media ?? []).map((entry) =>
					typeof entry === 'string' ? { url: entry } : entry
				);
				if (!images.length && !media.length) {
					const res = await fetch(`${UPSTREAM}/api/v1/community/posts/${post.slug}`, {
						headers: { accept: 'application/json' }
					}).catch(() => null);
					if (res?.ok) {
						const detail = await res.json().catch(() => null);
						const found = detail?.post?.images ?? detail?.post?.media ?? [];
						if (found.length) {
							images.push(...found.map((entry) => (typeof entry === 'string' ? { url: entry } : entry)));
						}
					}
				}
				return { ...post, images, media };
			})
		);
		feed[sort][String(offset)] = { posts, hasMore: Boolean(body.hasMore) };
		console.log(`${sort} offset ${offset}: ${posts.length} posts`);
		if (!body.hasMore) break;
	}
}

const pinnedSource = feed.new['0']?.posts ?? [];
const pinned = pinnedSource.filter((post) => post.pinned);
if (pinned.length) mirror.trending = pinned.slice(0, 8);
mirror.posts = feed;
mirror.feedSyncedAt = new Date().toISOString();
await writeFile(path, `${JSON.stringify(mirror, null, '\t')}\n`);
console.log(`saved ${Object.keys(feed).length} sorts, pinned ${pinned.length}`);
