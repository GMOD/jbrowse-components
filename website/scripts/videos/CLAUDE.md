# Video tours

What a clip is for: `agent-docs/reference/WEBSITE_WRITING.md` §"Videos".

- Set only a spec's height: the tallest state in the run's FRAMES report plus
  the 100 px caption strip, at most 1080. The run fails a frame that cuts the
  views off, or that has more than 140 px under its tallest view, drawer or menu
  (`video-frame-rules.ts`). A dialog is centred above the strip and its paper
  gets the frame less 164 px, so a frame holds a P px dialog from P + 164 to P +
  244 px; a dialog that scrolls inside its paper fails the run.
- **One view on screen at the payoff**, or side-by-side panes; the run fails two
  views stacked in one column there, and a session that opens stacked. A
  launched view may stand under or beside the one it came from, stacked or past
  the frame, for 8 s of film; by then the tour has closed the old view or
  shortened the new one.
- A `say` or `goal` fits one caption line: about 105 characters at 1920, 80 at
  1500 (`captionMaxChars`).
- **The last repaints of a clip do not reach the file.** Make anything the last
  frame needs true well before it. A backgrounded tab films one frozen frame
  (`probe-clip-motion.ts`).
- A `say` goes up when its step starts, so the meaning goes on a `delay` after
  the result has drawn. Write it from frames pulled either side of the beat.
- Anchor a rubberband `drag` by locus, and a drag on a UI handle by selector.
- **A display over its density gate still reports `ready`**: wait on
  `{ type: 'waitForText', text: 'Too many features', hidden: true }`. Opening
  the track selector zooms every row out about 25%.
- A menu toggle, a `type` into an Autocomplete or a `hover: { text }` on a
  canvas can act on nothing: `agent-docs/reference/DRIVING_THE_APP.md` §"Steps
  that report success and act on nothing".
- **An absolute `url` drives the hosted release**, which publishes no
  `data-display-*`, so every display gate passes unread. Gate it on a positive
  `readyText`, and prefer a relative `url` with the remote config.
- A route that leaves JBrowse gets a harness step (`opensTab`), not a UX change.
