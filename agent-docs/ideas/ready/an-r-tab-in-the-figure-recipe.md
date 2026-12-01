---
name: an-r-tab-in-the-figure-recipe
description: A recipe derives Notebook (Python) and Embed (React) tabs from the session spec, and nothing derives R. `JBrowseRApp()` takes `createApp`'s options verbatim, so the snippet is the notebook one in R once an R reader can fetch a hosted config with its relative URIs stamped.
---

# An R tab in the figure recipe

`website/src/lib/spec-recipe/` derives Notebook (Python) and Embed (React) tabs
from a session spec, and no R. `JBrowseRApp()` (`~/src/JBrowseR/R/app.R`) takes
`createApp`'s options, so the snippet is the Python one with `list()` literals.

- Check how a JBrowseR user loads a hosted `config.json`; `jsonlite::read_json`
  leaves relative URIs against the page, and JBrowseR exports no `fetch_hub`
  twin. Add one if there is none.
- Add `rSnippet` beside `pythonSnippet` and a panel after Notebook. A JSON array
  of strings may need `list("a", "b")`, since jsonlite scalarizes length one.
  `needsPlugin` carries over.
- Run one generated snippet in R before landing, and point
  `check-embedding-docs.ts` at it.

A derived ggjbrowse tab is larger (it has no session-spec reader) and not
proposed.
