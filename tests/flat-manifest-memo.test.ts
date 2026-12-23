import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchManifest = vi.fn();
vi.mock('../src/lib/server/anivexa', () => ({ fetchManifest }));

const { flattenManifest } = await import('../src/lib/server/flat-manifest');

const MASTER = ['#EXTM3U', '#EXT-X-STREAM-INF:BANDWIDTH=900000', 'variant-720.m3u8'].join('\n');
const MEDIA = [
	'#EXTM3U',
	'#EXT-X-TARGETDURATION:4',
	'#EXTINF:4,',
	'seg-1.ts',
	'#EXT-X-ENDLIST'
].join('\n');
const OPEN = ['#EXTM3U', '#EXT-X-TARGETDURATION:4', '#EXTINF:4,', 'seg-1.ts'].join('\n');

const variantUrl = (name: string) =>
	`/api/v1/stream/manifest?u=${Buffer.from(`https://cdn.example/${name}/index-720.m3u8`).toString('base64url')}`;

const masterFor = (name: string) =>
	['#EXTM3U', '#EXT-X-STREAM-INF:BANDWIDTH=900000', variantUrl(name)].join('\n');

describe('flattenManifest memo', () => {
	beforeEach(() => {
		fetchManifest.mockReset();
	});

	it('answers a repeated resolve without touching upstream again', async () => {
		fetchManifest.mockResolvedValueOnce(masterFor('ep1')).mockResolvedValueOnce(MEDIA);
		const url = 'https://cdn.example/ep1/master.m3u8?token=one';
		const first = await flattenManifest(url);
		expect(first.flat).toBe(true);
		expect(first.manifest).toBe(MEDIA);
		fetchManifest.mockClear();
		const second = await flattenManifest('https://cdn.example/ep1/master.m3u8?token=two');
		expect(second.manifest).toBe(MEDIA);
		expect(fetchManifest).not.toHaveBeenCalled();
	});

	it('does not memo a playlist that can still grow', async () => {
		fetchManifest.mockResolvedValueOnce(masterFor('ep2')).mockResolvedValueOnce(OPEN);
		const url = 'https://cdn.example/ep2/master.m3u8';
		expect((await flattenManifest(url)).manifest).toBe(OPEN);
		fetchManifest.mockResolvedValueOnce(masterFor('ep2')).mockResolvedValueOnce(OPEN);
		expect((await flattenManifest(url)).manifest).toBe(OPEN);
		expect(fetchManifest).toHaveBeenCalledTimes(4);
	});

	it('does not memo a master it could not flatten', async () => {
		fetchManifest.mockResolvedValueOnce(MASTER);
		const url = 'https://cdn.example/ep3/master.m3u8';
		expect((await flattenManifest(url)).flat).toBe(false);
		fetchManifest.mockResolvedValueOnce(MASTER);
		expect((await flattenManifest(url)).flat).toBe(false);
		expect(fetchManifest).toHaveBeenCalledTimes(2);
	});
});
