---
name: an-embedded-jb-is-a-subpath-opt-in
description: The embedded React views build no `jb`, so an agent on a portal that embeds JBrowse has nothing to drive. If an embedder asks, ship `createAgentApi(viewState)` from a subpath export, returning an object with its own help and a vetted subset, never a global.
---

# An embedded `jb` is a subpath opt-in

`createJbApi` runs in only two places, Web's `JBrowse.tsx` and Desktop's
`handleMcpRequest.ts`. `@jbrowse/react-linear-genome-view2` and
`@jbrowse/react-circular-genome-view2` do not depend on `@jbrowse/app-core`, and
`@jbrowse/react-app2` depends on it but builds no `jb`.

**Shape**: a subpath export, as `makeWorkerInstance` is
(`./esm/agentApi`), so an embedder who skips it ships no extra bytes:

```js
import { createAgentApi } from '@jbrowse/react-linear-genome-view2/esm/agentApi'
const jb = createAgentApi(viewState)
```

- **Return an object; publish nothing.** Two embeds on one page would collide on
  `window.jb`, and the host page's own content is a prompt-injection surface
  JBrowse does not control. The host decides whether to expose it.
- **Its own `help` and a vetted subset.** The LGV session's `views` is
  `[self.view]`, so `loadSessionSpec` (no `setSession` there), `addView` and
  `layoutViews` do not hold. `JB_HELP` teaches all three.
- **Scope `waitReady` to the embed's root**: each embed renders its own
  `AppReadyMarker`.
- `pluginManager.setRootModel(stateTree)` in `createViewState.ts` already lets
  `sessionOf(pluginManager)` resolve, so the core needs no new plumbing.

**Waiting on**: an embedder asking for agent access; build it then, not before.
