---
name: config-guides-need-screenshots
description: "Most config guides have no figure, and the bedMethyl section's figure shows one 5mC subtrack where its text promises 5mC and 5hmC. Add one figure per config recipe where the snippet draws something, and find a sample with measurable 5hmC for the bedMethyl one."
metadata:
  area: website-docs
  category: ready
  order: 4
  first_move: "list `website/docs/config_guides/*.md` with zero `<Figure`, then pick the recipes in synteny_track, hic_track, maf_track, customizing_feature_colors and alignments_track that draw something and add a `website/scripts/specs/` spec for each"
---

# Config guides need screenshots

A 2026-12-14 count: 26 of 37 config guides have no figure and five more have
one. Auth, login and deploy pages need none. The gap is the guides whose
snippet draws something: `synteny_track` (586 lines), `hic_track`, `maf_track`,
`customizing_feature_colors`, `alignments_track`, and `variant_track` and
`quantitative_track` with one each. SNRPN in the bedMethyl section is the
odd one out, not the pattern. One figure per recipe, a spec each, locus chosen
to show what the config changes. WEBSITE_WRITING.md and the figure-store notes
in `website/CLAUDE.md` apply.

**The bedMethyl figure.** `methylation/hg002_snrpn_bedmethyl` shows one `m`
subtrack, and the section's text now says so. A two-subtrack 5mC and 5hmC figure
needs a sample with real 5hmC. HG002 (a lymphoblastoid line) has none: over the
SNRPN HP1 window 5hmC averages 1.1% against 73% for 5mC, and no 20 kb window
genome-wide with coverage averages above 7%. Brain or neuron ONT data with
`modkit pileup` output is the candidate. Cut a region, host it under
`jbrowse.org/demos/methylation/`, add a `MultiQuantitativeTrack` to
`test_data/config_demo.json`, and point the spec at it.
