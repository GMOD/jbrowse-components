---
name: url-params-consumed-but-not-applied
description: A `hubURL` beside `extendSession` is stripped from the address bar by a loader branch that never used it. The hub connects and the shorthand layers onto it through `hubLinkSpec`.
---

# Params consumed and then discarded

**Ruling**: connect the hub and layer the shorthand onto it through
`hubLinkSpec`, so the param is never dropped and no base is guessed.

`loadSessionByType` orders `extendDefaultSession && isJb1StyleSession` above
`isHubSession`, so `?hubURL=…&extendSession=true&loc=…` never connects the hub,
and `stripConsumedSessionParams` takes every `consumedParams` name out of the
address bar anyway, so a reload cannot recover it.
