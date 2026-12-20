# Vendored libass assets

The v1 player renders ASS/SSA subtitles through libass. v1 fetched these at
runtime from jsdelivr and from `flixcloud.cc`; they are pinned here so playback
has no third-party runtime dependency and the versions cannot drift under us.

| file | source | version |
| --- | --- | --- |
| `subtitles-octopus-worker.js` | `libass-wasm` (jsdelivr) | 4.1.0 |
| `subtitles-octopus-worker.wasm` | `libass-wasm` (jsdelivr) | 4.1.0 |
| `artplayer-plugin-libass.legacy.js` | `flixcloud.cc/artplayer-new/` (`?v=104`) | 104 |
| `roboto-latin-400.woff2` | `@fontsource/roboto` (jsdelivr) | latin-400 |

The plugin's built-in worker path was rewritten from the cdnjs URL to
`/libass/subtitles-octopus-worker.js`. The legacy (non-WASM) worker is not
vendored: the plugin only asks for it when `WebAssembly` is missing.

If these files cannot be served, the player falls back to the browser's native
`<track>` renderer (see `src/lib/player-v1/playerLibs.ts`).
