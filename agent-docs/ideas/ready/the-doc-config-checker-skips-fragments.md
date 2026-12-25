---
name: the-doc-config-checker-skips-fragments
description: The docs' config checker reads only whole-config fences, so a display fragment, JSON in a table cell or a session fence can teach a removed display while every docs gate stays green.
---

# The doc config checker skips fragments

`check-config-blocks.ts` fails on an unregistered type (it kept only schema
errors until December 2026, and `variant_track.md` taught `LDDisplay` for a month
after its removal). It still reads only a fence that is a whole track, assembly
or config. Unread:

- **Anything that is not a whole config**: display and `marks` fragments, JSON in
  a table cell, session fences, commented JSON.
- **The CLI README**, regenerated only on prepack.
- **What a build script writes** (`build_circular_synteny.sh` and siblings).

`#config` `#example` fences and TypeScript config literals are checked
(`assertExamplesValidate`, `scripts/inTreeConfigLiterals.test.ts`).
