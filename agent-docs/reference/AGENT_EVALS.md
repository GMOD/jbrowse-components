---
name: agent-evals
description: How the agent evals grade the jb surface, the config docs and the skills, what selfCheck proves, and which task sets not to tune on. Read before changing jb, jb.help, the agent docs or the skills, or adding an eval task.
audience: internal
kind: operations
---

# Agent evals

Each driver's header comment says what it runs and needs:
`products/jbrowse-desktop/test/mcpAgentEval.ts` (`pnpm --filter @jbrowse/desktop
eval:mcp`) and, under `scripts/agent-evals/`, `webAgentEval.ts`,
`chatAgentEval.ts` and `configDocsEval.ts`. They grade the **end state**, never
the transcript. Tasks for the first three live in `tasks.ts`.

## A grader has to be proven before an agent meets it

`pnpm check-eval-graders` needs a `jbrowse-web` build and no agent. For each task
with a `grade` it requires the grader to fail the untouched state, then runs the
task's `solution` and requires the grader to pass. A task without a `solution`,
or one that opens a hosted `config`, is checked against the baseline only, so
prove a hosted one with `hostedCheck.ts` or on Desktop.

## Sets

Read the dev score against `--set heldout` (phrased apart from the docs) and
`--set tutorials` (does what a website tutorial does, on its hosted data). Do not
tune `jb.help` or the live-model guide on them, or they become dev tasks.

A negative task passes by declining: `nonexistent-track` and `unknown-setting`
fail an agent that invents a track or reports a setting it could not write.

## The agents that count

The target is sonnet and opus at their best, so a weaker model is not the
yardstick and a fix only a weak model needs is not wanted. When the dev set
saturates on sonnet, add harder tasks rather than a weaker model. A workaround
in `jb` that exists because an agent stumbled is evidence to test, not a
fixture: hide it and compare pass rate, turns and dollars on opus and sonnet.
`agent-docs/ideas/waiting-on-a-number/ablate-the-jb-spellings-agents-stumbled-on.md` lists
the two to try first.
