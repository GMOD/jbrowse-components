---
name: a-first-web-agent-eval-baseline
description: "v5 ships window.jb, and the browser eval (scripts/agent-evals/webAgentEval.ts) has run only hand-picked rounds, all before the harness fix of a4221ee23c. Record one dev-set baseline, sonnet with and without --guide, so the release can quote a Web number and the parked jb changes have one to beat."
metadata:
  area: agent-evals
  category: ready
  order: 5
  first_move: "`pnpm --filter @jbrowse/web build`, sign in to the Claude extension in Chrome, then `node scripts/agent-evals/webAgentEval.ts --set dev --model sonnet --out ~/projects/agents/agent-evals/<date>-web-dev-sonnet` and again with `--guide`"
---

# A first Web agent eval baseline

JBrowse Web 5.0 publishes `window.jb`, and Desktop's MCP eval (`pnpm eval:mcp`)
has a kept baseline. The browser twin, `scripts/agent-evals/webAgentEval.ts`,
has run only hand-picked rounds (`~/projects/agents/agent-evals/2026-10-21-web-chrome-*`,
`2026-10-28-web-chrome-*`), all before `a4221ee23c` changed how a run starts
and what it counts, and the one dev-set run since was stopped partway
(`2026-12-04-web-dev-sonnet-PARTIAL-stopped`), so no dev-set Web number exists. Everything parked for Web
is measured against nothing until one does: the embedded `jb`
(`ideas/waiting-on-someone-else/an-embedded-jb-is-a-subpath-opt-in.md`) and the `jb`
surface A/Bs (`ideas/waiting-on-a-number/jb-surface-changes-awaiting-the-eval-matrix.md`).

What a run is, from the driver's header and code:

- **Start**: each task opens in the page at its own hosted `config`, or at
  volvox with the baseline spec when it names none, as Desktop's eval does.
- **Two arms**: the default system prompt says `window.jb` exists and to read
  `jb.help`, and allows the docs site in a new tab; `--guide` appends
  `website/docs/agents_live_model.md`. A no-hint arm needs code: the hint is
  hard-coded in `systemPromptFor`.
- **Counted**: per run, javascript, navigate, screenshot and errored calls,
  results Chrome clipped (`[TRUNCATED]`) or blocked (`[BLOCKED: ...]`),
  `jb.help` reads, turns, seconds and dollars. `summary.json` adds each `jb`
  route's calls and the errors charged to it.
- **Size**: `selectTasks('dev', '', 'web')` drops the `desktopOnly` tasks. Two
  arms of one run each separate only by about 20 points; add `--runs 2` if
  they land close.
- **Where**: the laptop, one session at a time. It needs a signed-in Chrome on
  a display with the JBrowse tab left active, a fresh build, and a direct
  `claude` login, and it takes over the connected browser while it runs.
- **Keep the output.** The driver writes to tmpdir unless `--out` says
  otherwise; put the runs under `~/projects/agents/agent-evals` beside Desktop's. Drop sessions
  filed under `INVALID-*`.
- Compare with Desktop run `--no-docs`, the condition closest to a browser
  agent's.
- **Desktop again, on a fresh desktop build.** Its sonnet baselines predate
  the `jb` changes of 2026-12-04 (one `jb.*` dialect, `jb.docs` topics,
  path-form `describeSlots`, `addTrack` settings reports and synteny bands,
  the search-picker report): dev 24/26
  (`~/projects/agents/agent-evals/2026-12-04-desktop-dev-sonnet`) and tutorials 37/47
  (`…-desktop-tutorials-sonnet`, 37/44 measured: the two `nv-` HG002 tasks
  named a trackId the hub has since merged, and `fx-lct-figure` ran in a
  hidden window). Compare scores, not wall times. Keep part of the window
  uncovered, and check that no task reports a hidden window.
- Do not tune `jb.help` or the guide on what it finds in the held-out or
  tutorial sets (`scripts/agent-evals/CLAUDE.md`).

## Done when

Both arms' runs and the Desktop re-runs sit under `~/projects/agents/agent-evals`, and the two
parked ideas above quote each arm's pass rate, calls, errored, clipped and
blocked calls, turns and dollars.
