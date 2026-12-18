/**
 * Filesystem side of the in-process edge (`/media/<key>`).
 *
 * The Cloudflare worker reads the same keys out of R2; this module lets a plain
 * Node or Vercel deployment serve a ladder from disk without a second service.
 * `STREAM_MEDIA_DIR` points at the media root; the in-repo placeholder and the
 * built client directory are searched as fallbacks.
 */
import type { Dirent } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { masterFromKeys } from '../../../workers/stream/src/lib';

export function mediaRoots(): string[] {
	const configured = process.env.STREAM_MEDIA_DIR?.trim();
	return [
		...(configured ? [resolve(configured)] : []),
		resolve('static/streams'),
		resolve('build/client/streams')
	];
}

export async function resolveMediaFile(key: string): Promise<string | null> {
	for (const root of mediaRoots()) {
		const full = resolve(root, key);
		if (full === root || !full.startsWith(`${root}${sep}`)) continue;
		try {
			const info = await stat(full);
			if (info.isFile()) return full;
		} catch {
			/* try the next root */
		}
	}
	return null;
}

/**
 * Build `<prefix>/master.m3u8` from the rendition folders next to it. Mirrors
 * the worker so an operator can publish an episode as `720p/…`, `360p/…`.
 */
export async function synthesiseMaster(key: string): Promise<string | null> {
	const prefix = key.slice(0, key.length - 'master.m3u8'.length);
	for (const root of mediaRoots()) {
		const dir = resolve(root, prefix);
		if (dir !== root && !dir.startsWith(`${root}${sep}`)) continue;
		let entries: Dirent[];
		try {
			entries = await readdir(dir, { withFileTypes: true });
		} catch {
			continue;
		}
		const keys = entries
			.filter((entry) => entry.isDirectory())
			.map((entry) => `${prefix}${entry.name}/index.m3u8`);
		let index: unknown = null;
		if (entries.some((entry) => entry.isFile() && entry.name === 'index.json')) {
			try {
				index = JSON.parse(await readFile(join(dir, 'index.json'), 'utf8'));
			} catch {
				index = null;
			}
		}
		const master = masterFromKeys(prefix, keys, index);
		if (master) return master;
	}
	return null;
}
