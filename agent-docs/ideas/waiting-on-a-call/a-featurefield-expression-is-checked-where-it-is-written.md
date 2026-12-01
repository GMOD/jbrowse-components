---
name: a-featurefield-expression-is-checked-where-it-is-written
description: The feature display names a plot's bad `jexl:` expression in its notices (`plotJexlProblems`), but other displays, `jbrowse validate` and the config editor do not, so there a typo surfaces only when a worker compiles it. Waits on a user asking.
---

# A featureField expression is checked where it is written

A `featureField` slot's type is a plain string, so `jbrowse validate` and the
config editor pass a bad `jexl:` expression. The feature display names one
(`plotJexlProblems` over `jexlProblems`); elsewhere the worker finds it, except the
multi-way `text`, which logs and falls back to the name (`geneTextOf`).

The fix: lift the plot walk into `BaseDisplayModel.configProblemsOf`, and run
`jexlProblems` against a bare jexl in `validate`. It waits on a user asking: the
CLI loads no plugins, so it could vouch for syntax only, and the loud readers
already put the error on the track.
