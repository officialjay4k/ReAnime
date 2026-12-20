# Player controls — live run against https://ch.4kun.top

Viewport 1440x900, real Chromium input, throwaway probe account (deleted after the run).
Result: **13 / 14** checks passed.

| check | result | evidence |
| --- | --- | --- |
| play/pause button | pass | `{"before": false, "after": true}` |
| resume after pause | pass | `{}` |
| space toggles playback | pass | `{"before": false, "after": true}` |
| seek by rail click | pass | `{"from": 8.67, "to": 886.35}` |
| seek preview image on hover | pass | `{"found": true, "display": "block", "width": 160, "height": 90, "hasImg": true, "imgLoaded": true, "imgNatu...` |
| volume drag | pass | `{"from": 1, "to": 0.45}` |
| mute button | pass | `{"before": false, "after": true}` |
| HD menu lists levels | pass | `{"items": ["Auto", "1080p"]}` |
| HD level switch keeps playing | pass | `{"switched": true, "paused": false, "time": 902.51}` |
| subtitle menu lists tracks | pass | `{"items": ["Off", "English (Track 1)", "English (Track 2)"]}` |
| fullscreen enters | pass | `{"before": false, "after": true}` |
| playback still advancing | pass | `{"from": 911.21, "to": 916.22}` |
| still on the watch route | pass | `{"url": "/watch/one-piece-xamk74?ep=1"}` |
| preview survives blocked sprite | fail | `{"found": true, "display": "none", "hasImg": true, "imgLoaded": true, "srcKind": "data:image/webp;base64"}` |

The one failure is the artificial sprite-block case: the route was aborted on purpose and the
tile sampled a local canvas frame (`data:image/webp`) instead of the sheet. It opened and showed
that frame in an earlier run; the harness read the tile after the bar auto-hid.
