import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), 'utf8');

describe('installable web app', () => {
	const manifest = JSON.parse(read('static/manifest.json')) as {
		name: string;
		short_name: string;
		start_url: string;
		display: string;
		icons: { src: string; sizes: string; purpose?: string }[];
	};

	it('carries the fields a browser needs to offer an install', () => {
		expect(manifest.name).toBe('CloudHub');
		expect(manifest.short_name).toBe('CloudHub');
		expect(manifest.start_url).toBe('/');
		expect(manifest.display).toBe('standalone');
	});

	it('lists 192 and 512 icons, and a maskable one', () => {
		const sizes = manifest.icons.map((icon) => icon.sizes);
		expect(sizes).toContain('192x192');
		expect(sizes).toContain('512x512');
		expect(manifest.icons.some((icon) => icon.purpose === 'maskable')).toBe(true);
	});

	it('points every icon at a file that exists at the size it claims', async () => {
		for (const icon of manifest.icons) {
			const path = join(root, 'static', icon.src);
			expect(existsSync(path), `${icon.src} is missing`).toBe(true);
			const [width, height] = icon.sizes.split('x').map(Number);
			const meta = await sharp(path).metadata();
			expect([meta.width, meta.height], `${icon.src} is not ${icon.sizes}`).toEqual([width, height]);
		}
	});

	it('registers the worker from the document shell', () => {
		const html = read('src/app.html');
		expect(html).toContain('/manifest.json');
		expect(html).toContain("navigator.serviceWorker.register('/sw.js')");
		// Never in dev: a worker in front of Vite's module graph serves yesterday's code.
		expect(html).toContain("host === 'localhost'");
	});
});

describe('service worker', () => {
	const source = read('static/sw.js');

	it('never caches the API', () => {
		expect(source).toContain("url.pathname.startsWith('/api/')");
	});

	it('serves navigations from the network first', () => {
		// A cached document asks for asset hashes from a build that is gone.
		expect(source).toContain("request.mode === 'navigate'");
		const navigateBlock = source.slice(source.indexOf("request.mode === 'navigate'"));
		expect(navigateBlock.indexOf('fetch(request)')).toBeLessThan(navigateBlock.indexOf('caches.match'));
	});

	it('caches only immutable build output, fonts and cosmetics', () => {
		expect(source).toContain('/^\\/_app\\/immutable\\//');
		expect(source).not.toMatch(/pathname\.startsWith\('\/watch/);
	});

	it('has an offline page to fall back to', () => {
		expect(source).toContain("'/offline.html'");
		expect(existsSync(join(root, 'static/offline.html'))).toBe(true);
	});
});
