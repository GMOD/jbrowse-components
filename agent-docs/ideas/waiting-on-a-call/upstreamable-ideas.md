---
name: upstreamable-ideas
description: Extraction aims at other libraries copying JBrowse's patterns, so an extraction is finished only when the idea has a name outside its JBrowse spelling; an inventory of what travels, split by whether it needs genomics.
---

# Ideas worth upstreaming

Colin, 2026-08-19: the goal is "to make other libraries copy the ideas you value
the most. The failure case is good ideas dying with your code." Everything is
written down for agents in this repo, in a directory no build publishes, so the
ideas die in the repo, which is cheaper to fix.

- **Genomics visualization**: JBrowse's name carries. `hpmath`, `regionRegistry`,
  absolute-uint32 worker output, the backend ladder.
- **General programming**: the idea travels alone (a React Compiler issue, a MobX
  discussion). Worth writing:
  [mobx-state-patterns](../../mechanisms/mobx-state-patterns.md) and
  [green-checks-that-cannot-fail](../../mechanisms/green-checks-that-cannot-fail.md).

A package makes an idea citable and runnable, a writeup findable; neither works
alone. **The test for an extraction proposal
([lightweight-toolkit](lightweight-toolkit.md)): name the transferable idea and
the audience.** One that cannot is tidying. An idea that passed lives in
[mechanisms/](../../mechanisms/README.md); this file says what is still to write.
