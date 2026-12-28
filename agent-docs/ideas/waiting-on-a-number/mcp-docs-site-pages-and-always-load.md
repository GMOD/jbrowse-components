---
name: mcp-docs-site-pages-and-always-load
description: "Two MCP-surface changes sit unlanded as two local commits: the docs tool serving tutorial and guide pages, and `alwaysLoad` on the four tools (about 2 KB in every Claude Code session). Each waits on a Desktop agent eval against main."
---

# MCP docs site pages and alwaysLoad

Two local commits, cut 2026-09-30 and needing a rebase, wait for an A/B against
main on the Desktop eval
(`products/jbrowse-desktop/test/mcpAgentEval.ts`):

- **a09c6a197f**: the docs tool serves `tutorial:<slug>` and `guide:<slug>`. Main
  has since gained a `tutorials` topic (06ea493408) that overlaps.
- **bfc77fbb8c**: `alwaysLoad` on all four tools, ~2 KB in every Claude Code
  session.

**The number**: pass rate, turns and dollars on sonnet and opus, one run per arm
on a Desktop build of each, as the 2026-12-09 `jb` cut comparison ran
(`~/projects/agents/agent-evals/2026-12-09-desktop-*`); size the opus arm to the weekly limit.
