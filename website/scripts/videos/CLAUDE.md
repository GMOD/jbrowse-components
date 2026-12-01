# Video tours

What a clip is for: `agent-docs/reference/WEBSITE_WRITING.md` §"Videos".

- Set only a spec's height. Size it from `video-report.ts`, which measures the
  tallest state, and keep the payoff above the last 100 px, where the caption
  sits.
- **The last repaints of a clip do not reach the file.** Make anything the last
  frame needs true well before it. A backgrounded tab films one frozen frame
  (`probe-clip-motion.ts`).
- A `say` goes up when its step starts, so the meaning goes on a `delay` after
  the result has drawn. Write it from frames pulled either side of the beat.
- A radio menu item leaves its menu open over its result; close it with
  `leaveMenu(row)`. Put `cut` on the wait, not the click. Anchor a `drag` by
  locus.
- **A display over its density gate still reports `ready`**: wait on
  `{ type: 'waitForText', text: 'Too many features', hidden: true }`. Opening
  the track selector zooms every row out about 25%.
- An action can write a second setting, so a later click can change nothing and
  report success; a radio already selected before the click is the tell.
- A `type` into an Autocomplete or a `hover: { text }` on a canvas can act on
  nothing: `agent-docs/reference/FIGURE_CAPTURE.md`.
- **An absolute `url` drives the hosted release**, which publishes no
  `data-display-*`, so every display gate passes unread. Gate it on a positive
  `readyText`, and prefer a relative `url` with the remote config.
- A route that leaves JBrowse gets a harness step (`opensTab`), not a UX change.
