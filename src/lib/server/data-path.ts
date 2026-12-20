/**
 * Resolve a file under `data/`.
 *
 * Locally the repo root is the working directory, but a serverless bundle runs
 * from its own root (`/var/task`) where `data/` only exists if the adapter was
 * told to include it. Try the plausible roots and cache the first hit.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const roots = [
	() => join(process.cwd(), 'data'),
	() => join(process.cwd(), '..', 'data'),
	() => join(process.cwd(), '..', '..', 'data'),
	() => fileURLToPath(new URL('../../../data', import.meta.url)),
	() => '/var/task/data'
];

const resolved = new Map<string, string>();

export function dataPath(name: string): string {
	const cached = resolved.get(name);
	if (cached) return cached;

	for (const root of roots) {
		let candidate: string;
		try {
			candidate = join(root(), name);
		} catch {
			continue;
		}
		try {
			if (existsSync(candidate)) {
				resolved.set(name, candidate);
				return candidate;
			}
		} catch {
			// No filesystem (Workers): the caller falls back to its bundled copy.
			break;
		}
	}

	// Nothing on disk: return the canonical path so the caller's error names it.
	return join(process.cwd(), 'data', name);
}
