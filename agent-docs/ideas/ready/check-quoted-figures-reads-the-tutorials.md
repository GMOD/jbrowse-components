---
name: check-quoted-figures-reads-the-tutorials
description: The website rule against numbers that assert a result has a checker, but `check-quoted-figures` only reads pages with a measurement block, none of them a tutorial; widening its scope to `tutorials/`, ratcheted per page, enforces the rule where the hand-copied run results are.
---

# `check-quoted-figures` reads the tutorials

[check-quoted-figures.ts](../../../website/scripts/check-quoted-figures.ts)
requires each `<number><unit>` in a page's prose to be in a cited source, but its
scope is pages with a measurement block, and no tutorial has one. Tutorials hold
the hand-copied run results the WEBSITE_WRITING rule is about.

- Put `website/docs/tutorials/` in scope; a page's own fences and its
  `scripts/build_*.sh` count as cited sources, which passes build parameters and
  fails results.
- Ratchet per page from a fresh count (2026-08-31: 48 in `population_cnv`, 46 in
  `population_genomics`, 32 in `dog10k_svs`, 0 in `methylation`).
- Captions read as prose: 36 of 371 carried a value, nearly all a window width, so
  the figure's spec counts as a source or the ratchet absorbs them.
