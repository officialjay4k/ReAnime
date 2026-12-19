# Community composer — observed behaviour (2026-12-19)

Captured live against reanime.cz/community while signed in, at 1440×1100, with all
`POST` traffic intercepted so nothing was published upstream.

## Entry point

The feed card above the tabs holds a rounded muted row: avatar, a
`pointer-events-none` pill reading `Create a post...`, then three icon buttons —
`Create a post with an image`, `Create a post with a link`, `Search posts`.
Clicking the pill (or the image/link buttons) swaps the row for the composer card.
The trigger row is gone while the composer is open.

## Card

```
div.relative z-20 overflow-hidden rounded-xl border border-primary/20 bg-card shadow-lg shadow-primary/5
  div.space-y-6 p-6
    div.flex items-center gap-3
      a.transition-transform hover:scale-110 > avatar 32px, ring-2 ring-background
      span.text-sm font-bold text-muted-foreground "Posting in"
      button[aria-haspopup=menu][aria-expanded]
        h-7 rounded-full border-dashed border-border bg-muted/30 px-3 text-[0.8rem]
        span.font-bold {community} + chevron 14px
    div.space-y-3
      input  px-0 py-2 text-3xl font-black tracking-tight
             placeholder "Give your post a title..."   (autofocus, no maxlength)
      textarea min-h-[160px] resize-none p-0 text-lg leading-relaxed
             placeholder "Share your thoughts, theories, or questions..."
  div.flex items-center justify-between gap-2 border-t border-border/40 bg-muted/30 px-3 py-2
    div.no-scrollbar flex flex-1 items-center gap-1 overflow-x-auto     ← toolbar
    div.flex shrink-0 items-center gap-2  → Cancel, Post
```

Toolbar buttons are `rounded p-1.5 text-muted-foreground hover:bg-background/80
hover:text-foreground`. `aria-label` order, exactly:

| # | label | effect observed |
|---|-------|-----------------|
| 1 | `Bold` | wraps selection in `**…**` |
| 2 | `Italic` | wraps selection in `_…_` |
| 3 | `Inline Spoiler` | wraps selection in `\|\|…\|\|` |
| 4 | `Insert Image` | image insert tool |
| 5 | `Reference a Post` | reference insert tool |
| 6 | `Add a Poll` | poll insert tool |
| 7 | `Tag Anime` | anime tag insert tool |
| 8 | `Whole Post Spoiler` | toggles a whole-post spoiler. Textarea value did **not** change and no `aria-pressed` is exposed; right after clicking it the Post button read `disabled`, so the effect could not be confirmed (see UNKNOWN below). |
| 9 | `Toggle Preview` | replaces the textarea with rendered markdown (`**bold**` → `<strong>`), button highlighted while on |

There is no Underline tool in the shipped build. Markdown is written straight into
the same textarea — the editor is not `contenteditable`.

Footer buttons: `Cancel` (`h-9 rounded-full px-4 font-medium text-muted-foreground
hover:text-foreground lg:px-5 text-[0.8rem]`), `Post` (same shape,
`bg-primary text-primary-foreground`, `font-bold`). `Post` is `disabled` until both
title and body are non-empty — typing works, `input.value = …` alone did not flip it.

## Community picker

`button[data-slot=dropdown-menu-trigger]` with `aria-haspopup="menu"`.
Menu: `role="menu"`, `z-50 min-w-32 rounded-lg bg-popover p-1 shadow-md
ring-1 ring-foreground/10`, slide-in from top. Items are the seven communities; the
current one is prefixed with a check mark (`✓ General`, `News`, `Recommendations`,
`Art & Media`, `Discussion`, `Help & Support`, `Feedback`). Choosing one updates the
pill text.

## Submit

```
POST /api/v1/community/posts
{"title":"…","content":"…","category":"discussion","images":[],"flair":"Discussion","pinned":false}
```

`category` is the community as a lowercase slug, `flair` the display name. On success
the client shows a toast reading `Post created successfully!`.

## Our implementation

`src/routes/community/+page.svelte` reproduces the card, the picker and all nine
tools with the same aria-labels; `wrap()` writes the same markdown, `Toggle Preview`
renders through `renderMarkdown`, and submit sends the identical payload.
`src/lib/server/api.ts` normalises the incoming slug back to the display name so feed
filters keep working.

### UNKNOWN

`Whole Post Spoiler`'s real effect. After clicking it upstream left the textarea value
untouched and disabled `Post`; four attempts (typing after the click, clicking with a
selection, clicking with focus in the title, clicking twice) all reproduced only the
disabled state, never a wrapped body or a changed payload. We therefore implement it
as a toggle that wraps the whole body in `||…||` at submit time and exposes
`aria-pressed`.
