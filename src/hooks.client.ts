/**
 * Recover a visitor from a chunk that no longer exists.
 *
 * When a worker is replaced while a browser still holds the old document, the
 * chunks that document names can answer 404 and the page dies on a module that
 * will never load. Nothing on the client can fetch the missing file, but the
 * *new* document names files that do exist, so one reload is the whole fix.
 *
 * It is guarded twice: only a module-loading failure triggers it, and only once
 * per minute, so a genuinely broken build cannot become a reload loop.
 */
const CHUNK_FAILURE =
	/Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Loading chunk [\w-]+ failed|ChunkLoadError/i;

const RELOAD_KEY = 'reanime:chunk-reload-at';
const COOLDOWN_MS = 60_000;

function reloadForFreshChunks(reason: unknown) {
	const text = reason instanceof Error ? `${reason.name} ${reason.message}` : String(reason ?? '');
	if (!CHUNK_FAILURE.test(text)) return;

	const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
	if (Date.now() - last < COOLDOWN_MS) {
		console.error('[boot] a chunk is still missing after a reload', text);
		return;
	}
	sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
	// `location.reload()` may re-use the cached document; asking for the path again
	// with a cache-busting parameter is what actually reaches the current build.
	const url = new URL(location.href);
	url.searchParams.set('_r', String(Date.now()));
	location.replace(url.toString());
}

if (typeof window !== 'undefined') {
	window.addEventListener('unhandledrejection', (event) => reloadForFreshChunks(event.reason));
	// A module script that fails to load fires `error` on the element itself, and
	// those do not bubble, so the listener has to be in the capture phase.
	window.addEventListener(
		'error',
		(event) => {
			const target = event.target as HTMLElement | null;
			if (target?.tagName === 'SCRIPT')
				reloadForFreshChunks(`${target.getAttribute('src') ?? ''} failed`);
		},
		true
	);
}
