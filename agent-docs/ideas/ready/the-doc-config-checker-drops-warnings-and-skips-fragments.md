---
name: the-doc-config-checker-drops-warnings-and-skips-fragments
description: The docs' config checker keeps only schema errors and reads only whole-config fences, so docs can teach removed displays or session settings the app drops while every docs gate stays green.
---

# The doc config checker drops warnings and skips fragments

Docs can teach removed displays or dropped settings while every gate is green:

- **Warnings**: `check-config-blocks.ts` reports only `p.level === 'error'`, and an
  unregistered display type is a warning. `variant_track.md` taught `LDDisplay` a
  month after its removal.
- **Anything that is not a whole config**: display and `marks` fragments, JSON in
  a table cell, session fences, commented JSON.
- **The CLI README**, regenerated only on prepack.
- **What a build script writes** (`build_circular_synteny.sh` and siblings).

`#config` `#example` fences and TypeScript config literals are checked
(`assertExamplesValidate`, `scripts/inTreeConfigLiterals.test.ts`). First count:
run `validateBlock` with warnings kept. Mostly real means one line and a short
allowlist; mostly noise means promoting the unregistered-type warning alone.
