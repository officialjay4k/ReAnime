/**
 * Title clearart (transparent logo pngs) for the hero carousel.
 * Captured from the upstream home payload; upstream resolves these through TMDB
 * (`/tv/{id}/images`) and the public TMDB image CDN serves them.
 */
export const CLEARART: Record<string, string> = {
	'one piece': 'https://image.tmdb.org/t/p/w300/9F7daAmibx8ZHTE17CdM5FAwiHE.png',
	overgeared: 'https://image.tmdb.org/t/p/w300/ki2DwqPbI2LcWeOQrq7dtaDIHFB.png',
	'the laid-off cheat-granting mage enjoys a second lease on life':
		'https://image.tmdb.org/t/p/w300/3UXqEDcf2LRe5EOohSUyCC9Kq3E.png',
	'black clover season 2': 'https://image.tmdb.org/t/p/w300/kujoFVeajvCrhlpqhW48s9EYIgm.png',
	"the world's strongest witch": 'https://image.tmdb.org/t/p/w300/dJV02YybQWx1RhhEwZdTLOPy1FB.png',
	'black clover': 'https://image.tmdb.org/t/p/w300/kujoFVeajvCrhlpqhW48s9EYIgm.png',
	'naruto: shippuden': 'https://image.tmdb.org/t/p/w300/mAybxG37oAfGSnmJyBKfqbIHEec.png',
	'sasaki and peeps season 2': 'https://image.tmdb.org/t/p/w300/wtdVpvYlnwARmdJesDEk88IQh8M.png',
	bleach: 'https://image.tmdb.org/t/p/w300/b4y5PKqoW21tjv4N0ZbzyGwzxJn.png',
	naruto: 'https://image.tmdb.org/t/p/w300/ukMQmLf4I2Hjp8fmCVLMHe7MAhn.png',
	'The Apothecary Diaries Season 3':
		'https://image.tmdb.org/t/p/w300/6JpmIe9cJcbG6hecyN6ml8AG6RC.png',
	'Nia Liston': 'https://image.tmdb.org/t/p/w300/rOqrplgINFfugqgXzsTmXzP0Pye.png',
	'Hello, I am a Witch and my Crush Wants me to Make a Love Potion':
		'https://image.tmdb.org/t/p/w300/gs3Bye2v8vyebYB6eM9Ql3q82iD.png'
};

const norm = (value: string) => value.trim().toLowerCase();

export function clearartFor(titles: (string | null | undefined)[]): string | null {
	for (const title of titles) {
		if (!title) continue;
		const hit = CLEARART[norm(title)];
		if (hit) return hit;
	}
	for (const title of titles) {
		if (!title) continue;
		const key = Object.keys(CLEARART).find((candidate) => norm(title).startsWith(candidate));
		if (key) return CLEARART[key];
	}
	return null;
}
