/**
 * The Christmas overlay paints its ice shards and frost bands from bitmaps the
 * original generates at runtime. We draw equivalents on a canvas: fern-like
 * crystals creeping in from the edges for the shard sheet, and a feathered
 * vignette for the frost blanket.
 */

function rng(seed: number) {
	let s = seed >>> 0;
	return () => {
		s = (s * 1664525 + 1013904223) >>> 0;
		return s / 4294967296;
	};
}

function branch(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	angle: number,
	len: number,
	depth: number,
	rand: () => number
) {
	if (depth <= 0 || len < 2) return;
	const ex = x + Math.cos(angle) * len;
	const ey = y + Math.sin(angle) * len;
	ctx.beginPath();
	ctx.moveTo(x, y);
	ctx.lineTo(ex, ey);
	ctx.stroke();
	const kids = 2;
	for (let i = 0; i < kids; i++) {
		const side = i === 0 ? -1 : 1;
		const nextAngle = angle + side * (0.5 + rand() * 0.35);
		const nextLen = len * (0.62 + rand() * 0.14);
		branch(ctx, ex, ey, nextAngle, nextLen, depth - 1, rand);
	}
	if (depth <= 2) {
		// feathery barbs along the branch
		for (let i = 1; i <= 3; i++) {
			const t = i / 4;
			const bx = x + (ex - x) * t;
			const by = y + (ey - y) * t;
			const bl = len * 0.22;
			ctx.beginPath();
			ctx.moveTo(bx, by);
			ctx.lineTo(bx + Math.cos(angle + 0.9) * bl, by + Math.sin(angle + 0.9) * bl);
			ctx.moveTo(bx, by);
			ctx.lineTo(bx + Math.cos(angle - 0.9) * bl, by + Math.sin(angle - 0.9) * bl);
			ctx.stroke();
		}
	}
	branch(ctx, ex, ey, angle + (rand() - 0.5) * 0.25, len * 0.7, depth - 1, rand);
}

function iceSheet(w: number, h: number): HTMLCanvasElement {
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(320, Math.round(w));
	canvas.height = Math.max(240, Math.round(h));
	const ctx = canvas.getContext('2d');
	if (!ctx) return canvas;
	const rand = rng(canvas.width * 7919 + canvas.height);
	const max = Math.max(canvas.width, canvas.height);
	ctx.lineCap = 'round';
	ctx.lineJoin = 'round';

	const cluster = (x: number, y: number, angle: number, scale: number) => {
		ctx.save();
		ctx.strokeStyle = 'rgba(235, 248, 255, 0.72)';
		ctx.lineWidth = Math.max(1, 2.4 * scale);
		ctx.shadowColor = 'rgba(180, 225, 255, 0.85)';
		ctx.shadowBlur = 22 * scale;
		branch(ctx, x, y, angle, max * 0.16 * scale, 4, rand);
		ctx.restore();
	};

	const spots = 26;
	for (let i = 0; i < spots; i++) {
		const t = rand();
		const edge = Math.floor(rand() * 4);
		const scale = 0.6 + rand() * 1.1;
		const inset = -max * 0.03;
		let x = 0;
		let y = 0;
		let angle = 0;
		if (edge === 0) {
			x = t * canvas.width;
			y = inset;
			angle = Math.PI / 2;
		} else if (edge === 1) {
			x = canvas.width - inset;
			y = t * canvas.height;
			angle = Math.PI;
		} else if (edge === 2) {
			x = t * canvas.width;
			y = canvas.height - inset;
			angle = -Math.PI / 2;
		} else {
			x = inset;
			y = t * canvas.height;
			angle = 0;
		}
		cluster(x, y, angle + (rand() - 0.5) * 0.5, scale);
	}

	// frost speckles in the middle so the glass reads as cold everywhere
	for (let i = 0; i < 220; i++) {
		const r = rand() * 1.8 + 0.4;
		ctx.beginPath();
		ctx.fillStyle = `rgba(255, 255, 255, ${0.15 + rand() * 0.55})`;
		ctx.arc(rand() * canvas.width, rand() * canvas.height, r, 0, Math.PI * 2);
		ctx.fill();
	}
	return canvas;
}

function frostSheet(w: number, h: number): HTMLCanvasElement {
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(320, Math.round(w));
	canvas.height = Math.max(240, Math.round(h));
	const ctx = canvas.getContext('2d');
	if (!ctx) return canvas;
	const rand = rng(canvas.width * 104729 + canvas.height);
	const band = Math.min(canvas.width, canvas.height) * 0.26;
	const grad = ctx.createRadialGradient(
		canvas.width / 2,
		canvas.height / 2,
		Math.min(canvas.width, canvas.height) * 0.25,
		canvas.width / 2,
		canvas.height / 2,
		Math.max(canvas.width, canvas.height) * 0.72
	);
	grad.addColorStop(0, 'rgba(150, 205, 255, 0.05)');
	grad.addColorStop(0.55, 'rgba(150, 205, 255, 0.22)');
	grad.addColorStop(1, 'rgba(210, 238, 255, 0.72)');
	ctx.fillStyle = grad;
	ctx.fillRect(0, 0, canvas.width, canvas.height);

	// feather inward from the border with soft needles
	ctx.lineCap = 'round';
	for (let i = 0; i < 340; i++) {
		const edge = i % 4;
		const t = rand();
		let x = 0;
		let y = 0;
		let angle = 0;
		if (edge === 0) {
			x = t * canvas.width;
			y = 0;
			angle = Math.PI / 2;
		} else if (edge === 1) {
			x = canvas.width;
			y = t * canvas.height;
			angle = Math.PI;
		} else if (edge === 2) {
			x = t * canvas.width;
			y = canvas.height;
			angle = -Math.PI / 2;
		} else {
			x = 0;
			y = t * canvas.height;
			angle = 0;
		}
		const len = rand() * band * 1.4;
		ctx.beginPath();
		ctx.strokeStyle = `rgba(255, 255, 255, ${0.05 + rand() * 0.22})`;
		ctx.lineWidth = 0.8 + rand() * 1.8;
		ctx.moveTo(x, y);
		ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
		ctx.stroke();
	}
	return canvas;
}

export type XmasTextures = { ice: string; frost: string };

const sheets = new Map<string, Promise<XmasTextures>>();
const ORDER: string[] = [];
const MAX_SHEETS = 3;

const encode = (canvas: HTMLCanvasElement) =>
	new Promise<string>((resolve) => {
		canvas.toBlob((blob) => {
			resolve(blob ? URL.createObjectURL(blob) : canvas.toDataURL('image/png'));
		}, 'image/png');
	});

/**
 * Both sheets are drawn and encoded once per viewport size. Encoding runs through
 * toBlob so the PNG compression happens off the main thread; the previous data URL
 * path froze the toggle for a few hundred milliseconds every time it was switched.
 */
export function prepareTextures(w: number, h: number): Promise<XmasTextures> {
	const key = `${Math.round(w)}x${Math.round(h)}`;
	const cached = sheets.get(key);
	if (cached) return cached;
	const job = (async () => ({
		ice: await encode(iceSheet(w, h)),
		frost: await encode(frostSheet(w, h))
	}))();
	sheets.set(key, job);
	ORDER.push(key);
	while (ORDER.length > MAX_SHEETS) {
		const gone = ORDER.shift();
		const stale = gone ? sheets.get(gone) : undefined;
		sheets.delete(gone as string);
		void stale?.then((t) => {
			URL.revokeObjectURL(t.ice);
			URL.revokeObjectURL(t.frost);
		});
	}
	return job;
}
