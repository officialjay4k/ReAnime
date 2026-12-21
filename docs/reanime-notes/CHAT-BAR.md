# Bottom chat bar — what the reference does (brief for the next pass)

Captured 2026-12-21 on `https://reanime.cz/@itzjay4kTV` signed in. Screenshots:
`chatbar-1440.png` (collapsed), `chat-open-1440.png` (page with the bar at the bottom).
Raw probes: `chatbar-probe.json`, `chatbar.json`, `chat-open.json`.

## Structure

```
.gc-root                     --gc-bar-offset, --gc-sx/--gc-sy (scale), --gc-ty
├ .gc-scrim                  click-away layer
├ .gc-matte  .gc-frame       decoration
└ .gc-floor                  the bar itself
  └ .gc-inner
    └ .gc-main
      ├ .gc-log               message list (empty until the room subscribes)
      └ .gc-compose
        ├ .gc-av.gc-av-me     own avatar, with .gc-av-fb fallback initial
        └ .gc-field           the input
```

The trigger that expands the room is a `.ct-tool` button inside `.gc-floor`. In a
headless capture the root sits at `y=1799` with `height: 0` until the room mounts, so the
message list has to be captured after the WebSocket subscribes, not on first paint.

## Copy that is confirmed

- Placeholder: `Say something to the room…` (U+2026, not three dots)
- Collapsed bar: one recent message, then `<n> here` at the far right
- Chat rules panel (`.gc-rules-panel`) opens from the room and lists the automod rules with
  an `I agree` button and a `Full guidelines` link

## Our state

`src/lib/components/ChatDock.svelte` already uses the same class names
(`gc-root`, `gc-floor`, `gc-inner`, `gc-main`, `gc-log`, `gc-compose`, `gc-av`, `gc-field`,
`gc-rules-panel`) and the same scoped-style hash `c-87anbi`, because the CSS came from the
same bundle. What is left is behaviour: the expanded room's message rows
(avatar, username, time-ago, body, image attachments, like / dislike / reply), the emoji
and image buttons, the send arrow, the hover states, and the `No messages yet` empty state.

## Next steps

1. Capture the room with messages: open the page, wait for the WebSocket, then dump
   `.gc-log` children with their computed styles.
2. Diff those rows against ours and rewrite the row component.
3. Verify hover, empty and error states at 390 / 768 / 1440, then push.
