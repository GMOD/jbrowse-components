---
name: agent-evals
description: How the agent evals grade the jb surface, the config docs and the skills, what selfCheck proves, the held-out split, and the route report. Read before changing jb, jb.help, the agent docs or the skills, or adding an eval task.
audience: internal
kind: operations
---

# Agent evals

Two evals run a real `claude -p` session per task and grade the **session
state** afterwards, never the transcript:

- `pnpm --filter @jbrowse/desktop eval:mcp` drives JBrowse Desktop over its MCP
  server (`products/jbrowse-desktop/test/mcpAgentEval.ts`).
- `scripts/agent-evals/webAgentEval.ts` drives JBrowse Web through Claude in
  Chrome.

Tasks live in `scripts/agent-evals/tasks.ts`, all against the volvox baseline.

## A grader has to be proven before an agent meets it

`pnpm check-eval-graders` needs a `jbrowse-web` build and no agent. For each
task it stages the baseline, requires the grader to fail the untouched state,
then runs the task's `solution` and requires the grader to pass. A grader that
passes the baseline passes an agent that did nothing; a task without a
`solution` is checked against the baseline only. Mark a task Web cannot do
`desktopOnly`.

## Sets

`--set dev` (default) runs the tasks the docs were tuned against. `--set
heldout` runs tasks marked `heldOut`, phrased apart from the docs. Read the dev
score against them; do not tune `jb.help` or the live-model guide on them, or
they become dev tasks.

`--set tutorials` runs the tasks marked `tutorial`: a request to do what a
named website tutorial does, on its hosted data, so a run needs the network.
They are the harder set the dev tasks saturate without, and they ask whether an
agent can follow a tutorial at all. Their graders open `hg38` and `hs1` from
genomes.jbrowse.org, which `selfCheck.ts` on Web cannot, so a new one is proven
on Desktop against both a correct end state and the volvox baseline.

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
