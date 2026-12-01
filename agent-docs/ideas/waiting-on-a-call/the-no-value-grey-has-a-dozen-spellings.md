---
name: the-no-value-grey-has-a-dozen-spellings
description: About a dozen grey constants across plugins mean "neutral, no value, reference or rule", each a fixed light-theme value; a few named neutrals in palette.ts with dark counterparts would replace them. Waits on the merge list and captures.
---

# The no-value grey has a dozen spellings

Greys meaning "neutral, no value, reference or rule", each fixed in both themes:
`NO_CATEGORY_COLOR` `#afafaf`, `MISCONFIGURED_COLOR` `#808080`
(`util/color/index.ts`), `UNCOLORED_ROW` `#999` (wiggle), `REFERENCE_COLOR` `#ccc`
(variants), `RIBBON_GREY` `rgb(130,130,130)` (multi-way), `DEFAULT_RULE_COLOR`
`rgb(120,120,120)` (display-ui), `NO_RUNS` `grey[400]` (TandemRepeatPanel), the
sequence track's `FALLBACK_FILL` and `BORDER_COLOR`, and `plotExamples.ts`'s
transcript steps.

Name the meanings in `palette.ts` with dark values: `noValue`
(`NO_CATEGORY_COLOR`, `UNCOLORED_ROW`, `RIBBON_GREY`, `NO_RUNS`), `referenceCell`,
`rule`. `MISCONFIGURED_COLOR` stays its own sentinel; the ramp and border greys
stay local. Deciding it: which are the same statement; captures light and dark
(a merge shifts up to 30 L*); a worker-baked color needs its dark value resolved
on the main thread (ADR-202). See
[dark-theme-palette-gaps](dark-theme-palette-gaps.md).
