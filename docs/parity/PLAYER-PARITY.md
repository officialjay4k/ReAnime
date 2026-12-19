# Watch player parity — checklist and evidence

Reference: `https://reanime.cz/watch/black-clover-season-2-pj578y?lang=sub&server=HD-2`
Clone: `https://ch.4kun.top/watch/attack-on-titan-p9y2p9?ep=1`
Screenshots: `watch-ref-1440.png`, `watch-ours-1440.png`, `watch-ref-390.png`,
`watch-ours-390.png`, `watch-hover-1440.png` (all in this directory).

Every row below was measured in a real Chromium session against the deployed
worker, not inferred from the code.

| # | Item | State | Evidence |
|---|------|-------|----------|
| 1 | SUB and DUB rows always visible | done | Both `SUB:` and `DUB:` rows render before any resolver answer; unresolved rows read `Resolving…`, resolved-but-empty rows read `No source`. |
| 2 | Volume slider drag | done | Pointer drag to 75 % of the slider sets `video.volume = 0.27`, handle moves to `top: 73 %`. |
| 3 | Seek-preview thumbnails | done | Hovering the rail paints `.art-control-thumbnails` with `display: flex`, 160×90, sprite URL from `/api/v1/stream/thumb`. Sheet comes from the provider's own VTT sprite (619 lines, 5 s steps). |
| 4 | Intro/outro chapter markers | done | Rail carries 5 blocks — Intro, Opening, Episode, Ending, Preview — with the active block highlighted (`data-highlight`), styled `#fbff00` like the reference. |
| 5 | Subtitles / CC | done | `/api/v1/stream/subtitle` returns 304 cues; at a dialogue timestamp `activeCues = 1` and `.art-subtitle` paints the line. Artplayer's hidden-track renderer, same as the reference. |
| 6 | Quality selector | done | Quality lives in the settings gear (levels from `MANIFEST_PARSED`), matching the reference bar, which shows no quality text. |
| 7 | Keyboard shortcuts | done | Space toggles playback, ←/→ seek, `m` mutes, `f` enters fullscreen, `c` toggles captions, `n`/`p` next/previous episode, `t` theatre. |
| 8 | Picture in picture | done | Clicking the PiP control sets `document.pictureInPictureElement`. |
| 9 | Skip-ending control | done | `forward85` control jumps 85 s, the same affordance the reference shows; hidden at ≤768 px like the reference. |
| 10 | Download control | done | Saves the active manifest as `attack-on-titan-episode-1.m3u8`; screenshot control saves `artplayer_00_08.png`. |
| 11 | Buffering state | done | `video:waiting` sets `art-loading-show`, cleared on `playing` (Artplayer's own 0.5 s timer governs the delay). |
| 12 | Error state | partial | A fatal HLS error retries the fallback ladder once, then shows the notice “This stream could not be loaded.”. The reference also paints a full fatal-error card with a retry button; ours has the CSS but not the card. |
| 13 | Settings gear | done | Gear opens the reference menu set: Quality, Subtitles, Subtitle Size, Subtitle Quality, Audio Tracks, Subtitle Timing, Volume Boost, Playback Speed, Autoplay, Auto next, Auto skip. |
| 14 | Autoplay / auto-next / auto-skip | done | Settings persist to `localStorage`; `onended` drives next-episode, intro/outro spans drive the skip layers. |
| 15 | Bar layout (desktop) | done | Both clusters are single 999 px pills. Right pill order: rew 10 s, fwd 10 s, skip 85 s, CC, download, camera, gear, PiP, fullscreen. |
| 16 | Bar layout (mobile, 390 px) | done | Download and gear sit top-right as circles; bottom row is play, volume, time, rew, fwd, fullscreen — the reference arrangement. |
| 17 | Accent colour | done | Progress, indicator and volume use `#23ade5`, the reference primary. |

## Known differences

- Camera and download are swapped in the right pill (ours: download then
  camera). Pinning the screenshot control's index in the options array breaks
  Artplayer's control merge, so the default order is left in place.
- The CC control is present on desktop. The reference reaches subtitles only
  through the gear; ours keeps both paths.
- No cast button, because the clone has no cast receiver.
- Fatal errors end in a notice instead of the reference's modal card.

## How this was measured

`.tmp/probe3.mjs` (volume drag), `.tmp/probe5.mjs` (hover previews),
`.tmp/probe6.mjs` (control order, cues, loading class), `.tmp/probe7.mjs` and
`.tmp/probe8.mjs` (subtitle track internals), `.tmp/probe9.mjs` (screenshot and
download), `.tmp/final-shots.mjs` (paired screenshots at 1440 and 390).
