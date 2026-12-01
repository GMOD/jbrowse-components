---
name: mcp-docs-site-pages-and-always-load
description: "Two MCP-surface changes sit unlanded on branch `keep/mcp-eval-baseline`: the docs tool serving tutorial and guide pages, and `alwaysLoad` on the four tools (about 2 KB in every Claude Code session). Each waits on an agent eval against the kept baseline."
---

# MCP docs site pages and alwaysLoad

Two commits wait on `keep/mcp-eval-baseline` (tip bfc77fbb8c) for an A/B against
the kept baseline ([AGENT_EVALS](../../reference/AGENT_EVALS.md)):

- **a09c6a197f**: the docs tool serves `tutorial:<slug>` and `guide:<slug>`. Main
  has since gained a `tutorials` topic (06ea493408) that overlaps.
- **bfc77fbb8c**: `alwaysLoad` on all four tools, ~2 KB in every Claude Code
  session.

**The number**: pass rate, turns and dollars on sonnet and opus. The variant-server
matrix is gone and has to be rebuilt (about 400 sessions; size it to the weekly
limit), with a visible window until
[a-desktop-view-under-xvfb-never-measures](../ready/a-desktop-view-under-xvfb-never-measures.md).
