---
name: mcp-2026-07-28-adoption-points
description: The MCP 2026-07-28 spec targets HTTP fleets, so the desktop stdio server stays on 2025-06-18. Claude clients now support Tasks and MCP Apps; whether to adopt Tasks for long jobs and an MCP App embedding a live view is the open call.
---

# MCP 2026-07-28: what to adopt, what to ignore

The desktop server speaks 2025-06-18, hand-rolled (`electron/mcp/stdioServer.ts`
says why). The 2026-07-28 spec makes the core stateless for HTTP fleets; an
`initialize` request selects legacy semantics for a stdio process, so staying put
is the decision and v2 is additive later. Unchecked: whether Claude Code
negotiates Tasks with a legacy stdio server, and whether Claude Desktop renders
an App from one. One session answers both.

- **Tasks** (`io.modelcontextprotocol/tasks`) is the "park the promise on
  `globalThis`" rule the docs teach in prose for a call that outlives
  `timeoutMs`. A `jb.job(name, fn)` / `jb.jobs()` pair would own it in code and
  map onto the extension.
- **MCP Apps**: `@jbrowse/react-app2` already embeds the app, so an App serving
  a live view replaces screenshot-and-describe. Claude Desktop and web host
  Apps.
- **`SERVER_INSTRUCTIONS`** moves to an optional `server/discover`; survivable,
  since the `run_javascript` description names the first doc to read.
- **Recorded, not planned**: `undeliveredNotifications` tracks delivery in a
  module-level `WeakMap`, so two clients steal each other's toasts; keying by
  consumer needs an identity the bridge lacks.
