// Artplayer, hls.js and the libass plugin are only needed once a player mounts.
// Artplayer and hls come from the bundle (dynamic import, so the rest of the
// site never pays for them); the libass plugin is a script tag because it
// expects window.Artplayer at evaluation time.

import type ArtplayerType from 'artplayer';
import type HlsType from 'hls.js';

type WindowWithPlayer = Window & {
Hls?: typeof HlsType;
Artplayer?: typeof ArtplayerType;
artplayerPluginLibass?: any;
};

const LIBASS_PLUGIN_URL = '/libass/artplayer-plugin-libass.legacy.js';

const loaded = new Set<string>();

function inject(src: string): Promise<void> {
if (loaded.has(src)) return Promise.resolve();
const existing = document.querySelector<HTMLScriptElement>(`script[data-ch-lib="${src}"]`);
if (existing) {
return new Promise((resolve) => {
if (existing.dataset.chLoaded === '1') resolve();
else existing.addEventListener('load', () => resolve(), { once: true });
existing.addEventListener('error', () => resolve(), { once: true });
});
}
return new Promise((resolve) => {
const script = document.createElement('script');
script.src = src;
script.async = true;
script.dataset.chLib = src;
// A missing plugin must not stop the player: Artplayer alone still plays.
script.onload = () => {
script.dataset.chLoaded = '1';
loaded.add(src);
resolve();
};
script.onerror = () => resolve();
document.head.appendChild(script);
});
}

let pending: Promise<void> | null = null;

/** Resolves once Hls, Artplayer and the libass plugin are on `window`. */
export function loadPlayerLibs(): Promise<void> {
const w = window as WindowWithPlayer;
if (w.Artplayer && w.Hls) return Promise.resolve();
if (pending) return pending;
pending = Promise.all([import('artplayer'), import('hls.js')])
.then(([artplayer, hls]) => {
w.Artplayer = (artplayer as any).default ?? artplayer;
w.Hls = (hls as any).default ?? hls;
// The plugin reads window.Artplayer when it evaluates, so it waits.
return inject(LIBASS_PLUGIN_URL);
})
.then(() => undefined);
return pending;
}
