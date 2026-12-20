---
name: a-featurefield-expression-is-checked-where-it-is-written
description: The feature display names a plot's bad `jexl:` expression in its notices (`plotJexlProblems`), but other displays, `jbrowse validate` and the config editor do not, so a typo surfaces only when a worker compiles it. Lift the walk into the base display and into validate.
---

# A featureField expression is checked where it is written

A `featureField` slot's type is a plain string, so `jbrowse validate` and the
config editor pass a bad `jexl:` expression. The feature display names one
(`plotJexlProblems` over `jexlProblems`); elsewhere the worker finds it, except the
multi-way `text`, which logs and falls back to the name (`geneTextOf`).

The fix: lift the plot walk into `BaseDisplayModel.configProblemsOf`, and parse
each `jexl:` string with core's jexl in `validate` and report only a syntax error
(`jexlProblems`' `check` would call every plugin function, and `get` under a bare
jexl, `no function`).

**Ruling: build both.** `jbrowse validate` is the check an agent runs on a config
it wrote, and a syntax error it passes reaches the user only from a worker, or
never for the multi-way `text`. Syntax is all `validate` can vouch for, since
the CLI loads no plugins and so knows no plugin's registered functions; a worker
already puts an unknown function's error on the track.

The walk covers `filter` lists too. The variant display sends its `jexl:`
filter entries to the worker uncompiled, so a malformed one fails only there,
as the track's error.
