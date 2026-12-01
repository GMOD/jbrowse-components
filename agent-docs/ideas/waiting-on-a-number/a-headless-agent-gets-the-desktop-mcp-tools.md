---
name: a-headless-agent-gets-the-desktop-mcp-tools
description: A `jb2capture mcp` serving Desktop's four MCP tools to an agent with no display (cloud, CI), against today's routes of a headless browser MCP driving window.jb or a @jbrowse/capture script. Waits on eval runs of the generic route.
---

# A headless agent gets the Desktop MCP tools

A headless agent today drives `window.jb` through a generic browser MCP (a fresh
`claude -p` with Playwright MCP built, counted and screenshotted a volvox view in
7-8 calls for ~$0.22, polling for `window.jb` first), or writes a
`@jbrowse/capture` script.

**Proposal**: `jb2capture mcp`, a stdio server holding one page from `openJBrowse`
and answering Desktop's `run_javascript`, `screenshot`, `open` and `docs`. It adds
the envelope the evals were tuned on (built in Desktop's renderer by
`handleMcpRequest.ts`), a screenshot on the readiness contract, and offline docs.

Costs: a second server's descriptions and evals unless `toolDefinitions.ts` and the
envelope move to a shared package; an SDK or `jsonLines.ts` dependency in capture
(ADR-101); no file access, so a local file needs serving (ADR-253).

**The number**: run `scripts/agent-evals` through headless Playwright MCP and
compare pass rate, calls and dollars with `pnpm eval:mcp`. Build only the part the
gap names.
