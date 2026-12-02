---
name: a-first-web-agent-eval-baseline
description: "v5 ships window.jb, and the browser eval (scripts/agent-evals/webAgentEval.ts) has never run an agent. Record one baseline, sonnet on the dev set with and without --guide, so the release can quote a Web number and the parked jb changes have one to beat."
metadata:
  area: agent-evals
  category: ready
  order: 3
  first_move: "`pnpm --filter @jbrowse/web build`, sign in to the Claude extension in Chrome, then `node scripts/agent-evals/webAgentEval.ts --set dev --model sonnet --out ~/agent-evals/web-dev-sonnet` and again with `--guide`"
---

# A first Web agent eval baseline

JBrowse Web 5.0 publishes `window.jb`, and Desktop's MCP eval (`pnpm eval:mcp`)
has a kept baseline. The browser twin, `scripts/agent-evals/webAgentEval.ts`,
was built (521f33ec94: "the browser eval has not run an agent yet") and no Web
number is recorded anywhere. Everything parked for Web is measured against
nothing until one exists: the embedded `jb`
(`ideas/waiting-on-a-call/an-embedded-jb-is-a-subpath-opt-in.md`) and the `jb`
surface A/Bs (`ideas/waiting-on-a-number/jb-surface-changes-awaiting-the-eval-matrix.md`).

- **Two arms**: the default system prompt, which says `window.jb` exists, and
  `--guide`, which appends `website/docs/agents_live_model.md`. A no-hint arm
  needs code: the hint is hard-coded in `systemPromptFor`.
- **Size**: the dev set holds 25 Web tasks (one is `desktopOnly`), so 50
  sessions. That separates arms only by about 20 points; add `--runs 2` if they
  land close.
- **Where**: the laptop, one session at a time. It needs a signed-in Chrome on
  a display and a direct `claude` login, and it takes over the connected
  browser while it runs.
- **Keep the output.** The driver writes to tmpdir unless `--out` says
  otherwise; Desktop's eval keeps its runs under `~/agent-evals`, so put these
  there too.
- Do not tune `jb.help` or the guide on what it finds in the held-out or
  tutorial sets (`scripts/agent-evals/CLAUDE.md`).

## Done when

Both arms' runs sit under `~/agent-evals`, and the two parked ideas above quote
each arm's pass rate, calls, errored calls, turns and dollars.
