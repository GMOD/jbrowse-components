# Agent evals

Each driver's header says what it runs; Desktop's is
`products/jbrowse-desktop/test/mcpAgentEval.ts`; the build and attach rules are
in `products/jbrowse-desktop/electron/mcp/README.md`.

- **Do not tune `jb.help` or the live-model guide on `--set heldout` or
  `--set tutorials`**, or they become dev tasks.
- **Prove a grader before an agent meets it**: `pnpm check-eval-graders` needs
  each grader to fail the untouched state and pass after the task's `solution`.
  A task opening a hosted `config` is proven with `hostedCheck.ts`.
- The target is sonnet and opus at their best. A fix only a weaker model needs
  is not wanted; when the dev set saturates, add harder tasks.
