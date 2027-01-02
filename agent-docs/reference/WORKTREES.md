---
name: worktrees
description: How do a fresh worktree's install, rebasing, landing, pushing and worktree removal work when several agents share one checkout, and which git steps and CI reds mislead? Read before landing a branch, resolving a rebase conflict, pushing main or removing a worktree.
audience: internal
kind: operations
---

# Worktrees and landing

Several agents share one primary checkout and its local `main`. Each works in
`.claude/worktrees/<name>`, which `.claude/hooks/setup-worktree.sh` cuts from
local `main` and installs; the branch lands on `main` as a fast-forward. Local
`main` runs ahead of `origin/main` until someone pushes.

The hooks refuse the loud mistakes and explain themselves when they fire:
`.claude/hooks/refuse-commands.sh` (`git stash`, a piped `git merge`, removing a
worktree that holds commits `main` lacks) and `.githooks/pre-merge-commit`. What
follows is what nothing refuses.

## A fresh worktree

- **Run one cheap jest file before trusting any gate.** `Cannot find module
  'babel-jest'` means the install failed while tsc, verify and autogen still run
  normally; `~/.claude/worktree-hook.log` says `WARN: pnpm install failed`. Run
  `pnpm install --frozen-lockfile`. If a rebase over a dependency bump leaves it
  missing and every install answers "Already up to date", `rm -rf node_modules`
  and `CI=true pnpm install --frozen-lockfile`.
- **A hand-made worktree is not an installed one**: `git worktree add` installs
  nothing. Run `pnpm install --frozen-lockfile` rather than symlinking the
  primary's `node_modules`, whose relative `@jbrowse/*` links resolve back to the
  primary's sources.
- **`TS2307` on a `@jbrowse/*` subpath is a missing link, never a missing
  build.** A rebase that picks up a new workspace package leaves the install
  behind; `pnpm install` fixes it in seconds. A plain dependency bump does the
  same without `TS2307`: the worktree typechecks against the old package and
  reports errors the bump fixed. It cannot be a stale `esm/`, since workspace
  exports point at `src`; the exception is jbrowse-img's CLI from source, which
  needs `pnpm build` (`products/jbrowse-img/src/resolve.ts`).
- **The gitignored corpora are absent:** `website/static/img`,
  `website/static/media`, `products/jbrowse-img/img` and
  `products/jbrowse-web/browser-tests/__snapshots__`. Symlink the primary's
  (`ln -s <primary>/website/static/img website/static/img`) or `pnpm
  figures:pull`. Without them pre-push skips the figure-dependent generators.
- **Write a probe into your worktree.** An untracked file in the primary, such
  as a `website/scripts/tmp-probe-*.ts`, enters every session's `pnpm verify`.

## Capturing figures from a worktree

- **A branch that changes no app source captures against the primary's build**
  with `generate-screenshots.ts --port <n>`, which proxies everything but
  `/test_data/` and serves that from the worktree. The server must answer Range
  (`createTestServer` from `packages/browser-test-utils/src/server.ts` with the
  primary's `jbrowseWebRoot` and `repoRoot`); a `build/` assembled from symlinks
  404s and the run dies with `no census on the page at all`.
- **Publish from the worktree root** ([HOSTING.md](HOSTING.md) §"Figure and
  media stores").

## Working beside other sessions

- **Claim a handoff item before building it**, since nothing marks one taken.
  `git fetch` and re-read the handoff on `origin/main`, check `git worktree
  list` for a worktree named for the item and `git log --since='3 hours'` for
  commits on its files, and land the handoff's shrink with the first commit of
  the work.
- **Commit by path in any shared tree** (`git commit --only -- <paths>`): the
  index holds other sessions' staged renames and probes, and a bare `git add
  -A` commits them. A hook's "Finished on N files" larger than yours is the
  tell.

## Rebasing and conflicts

- **Rebase onto local `main`, never `origin/main`** while `origin/main..main` is
  non-empty, or the branch cannot fast-forward. Repair a wrong one with `git
  rebase --onto main <last replayed main commit>`.
- **Read `git reflog -3 main` before rebasing a waiting branch.** If another
  session reset `main` onto a rebased copy (`reset: moving to …`), a plain
  rebase replays their commits; use `git rebase --onto main <old-main-tip>`.
- **`git reset --soft main` to squash WIP stages a revert** of whatever landed on
  `main` since you rebased; files you never touched in `git status` are the
  tell. Reset to the sha you branched from (reflog's `rebase (start)` entry),
  commit, then rebase.
- **Take `--theirs` for generated files only.** Taken for a `.slang` it
  reverts the shader work that landed on `main` with no marker left, and `pnpm
  gen:shaders` regenerates the reverted source cleanly; only `pnpm typecheck`
  sees it. Script the sweep to match `\.generated\.(ts|json)$` and abort on
  anything else.
- **A clean rebase can still lose work.** A duck-typed field mirroring a symbol
  `main` deleted raises neither a conflict nor a tsc error, and a whole-file
  `git apply -3` of a branch's diff over a test file `main` refilled keeps only
  the branch's tests. Grep the symbols your diff adds against the rebased tree,
  read `git log --oneline <branch>..main`, and compare per-file test counts
  (`git show main:<f> | grep -cE "^\s*(test|it)\("`).

## Landing

- **Land one branch at a time**: rebase onto local `main`, re-verify, land,
  remove. Landing overlapping shader branches one after another still needs a
  `pnpm typecheck` on `main` after the last.
- **A rebase or `merge --ff-only` runs no pre-commit hook, and a rebased
  branch's repo-wide gates move while its scoped suites stay green.** Lint green
  on every original commit can be red on the result (an unused import left by a
  conflict). After the last rebase run `pnpm verify` (`--all` after changing a
  widely read type: type-aware oxlint then flags redundant casts in files you
  never opened); for a stale branch, `pnpm verify --full`, `pnpm autogen
  --check` and `pnpm gen:shaders`. A branch merged from parallel slice agents
  also reddens suites no slice owns: jbrowse-web `schemaTests`, a `publicApi`
  snapshot, a CLI test.
- **A failed CI step hides the steps after it, and `needs:` jobs show
  `skipped`.** In `.github/workflows/push.yml`, "Build and pack artifacts" runs
  `check-declaration-leaks` before `check-extension-point-reachability`, and
  the two component-test jobs need its packed artifacts. Run the rest of the
  job's `steps:` locally after a fix; read `gh run view --json jobs` for skipped
  jobs.
- **Send the merge alone and read its result before any cleanup.** `main` moves
  between calls, so `--ff-only` refuses often, and a removal that runs past a
  refused merge loses the worktree. A refusal means not landed: check `git log
  main` for the branch tip, rebase, retry.
- **Check the primary's branch with `git status -sb` first.** HEAD there can be
  another agent's fresh branch at `main`'s tip, so `merge --ff-only` lands on
  their branch. When it is not `main`, `git -C <primary> fetch -q . <branch>:main`
  moves `main` as a fast-forward (and refuses while `main` is checked out
  anywhere); post-merge does not run for it.
- **Re-read `git log -1 main` right before landing.** An agent can commit on
  `main` and reset it away; a rebase in that window makes the commit your
  ancestor and your landing restores it.
- **Edit, `--amend`, `rebase` and `reset --hard` only in your worktree.** An
  edit in the primary blocks every landing that touches the file, and the checks
  of a push or a release from there read it. Run full suites in your worktree
  too; one in the primary spans other landings.
- **Landing is publishing.** Any session's push carries every commit on local
  `main`, so finish verification first. Before a push, read `git log
  origin/main..main`; the pusher owns the red it carries.

## Pushing

- **Push to `next`, from your clean worktree** (`git push origin
  HEAD:refs/heads/next`). `push.yml` runs there, and its `promote` job
  fast-forwards `origin/main` once every job passes, then deploys; `origin/main`
  stays put until then. In a clean worktree pre-push fixes what is stale,
  commits that and pushes it. In the primary, or a worktree with tracked edits
  open, it writes no source file: it reports what is stale, blocks, and prints
  the commands that fix it. Run their last one, `git merge --ff-only push-<sha>`
  in the primary: without the autofix, its `main` has diverged from `next`.
- **When `next` is red, `main` has not moved.** Push the fix on top of `next`
  with `PUSH_ONTO_RED=1`, or re-run a flaked job: `gh run rerun <id> --failed`
  runs `promote` again too. Re-run only the newest run: re-running an older one
  cancels a newer run that is still pending, and its commit then waits for the
  next push.
- **`[update docs only]` anywhere in the last commit's message, its body
  included, skips every job.** `promote` then refuses to move `main` over
  anything but docs. Describe the marker in other words in a commit message.
- **A long pre-push drops the GitHub SSH connection** ("Connection to github.com
  closed by remote host", exit 141, nothing pushed), since git connects before
  the hook runs. Push with `GIT_SSH_COMMAND="ssh -o ServerAliveInterval=20 -o
  ServerAliveCountMax=60"`.

- **The pre-push hook's fixes are not tested.** It commits what its linters,
  formatter and `autogen --fix-stale` rewrote, and only `build:esm` and
  whole-tree oxlint run after them, so a fix that breaks website types
  (`.dataset` on a `querySelector` `Element`) or a jsdom test (`CSS.escape`)
  lands unread. After a push whose hook reported fixes, re-run the touched
  suites and `pnpm --filter @jbrowse/website-astro typecheck`, then repair so
  the rule has nothing left to fix (`querySelector<HTMLElement>`), since a
  revert is re-fixed on the next push.

## Removing a worktree

Each new worktree's setup hook sweeps the old ones (`scripts/worktreeSweep.ts`):
one under `.claude/worktrees` goes, with its branch, once every commit is on
`main` (a rebased copy counts), nothing is uncommitted, no process or Claude
session is in it, six hours have passed since its last use, and it holds no
ignored file that exists nowhere else. A detached one, as a reviewer leaves,
goes on the same terms landed or not. `~/.claude/worktree-hook.log` has a line per worktree, with the sha a
removed branch was at (`git branch <name> <sha>` restores it) or why one stayed.
`git worktree lock <path>` keeps one.

**Remove your own worktree when you are done with it, without asking**:
`pnpm worktree-triage --drop <path>` takes it, landed or not, and any worktree
inside it. Commits `main` lacks stay on their branch, or under `refs/swept/` for a
detached one. It refuses over uncommitted files, a rebase stopped partway, an
only copy, or another session or process in it. Another
session's worktree is left to the sweep, which `pnpm worktree-triage --remove`
runs now.

`pnpm worktree-triage` classifies each worktree and explains its columns
(`--branches` adds recent branches with no worktree); re-derive it rather than
trusting a written list.

- **Read a dirty worktree's uncommitted diff against its commits** before landing
  the committed half: the uncommitted work can replace the design the commits
  hold.
- **`git worktree remove` takes the gitignored files with it**, browser-test
  goldens in `__snapshots__` included, and nothing downstream notices a lost
  golden. Push them first (`products/jbrowse-web/CLAUDE.md`).
- **`git branch -d` refuses a rebased branch that was ever pushed.** That is no
  reason for `-D`: merged into local `main` is not on `origin`, so deleting the
  remote branch can leave no remote copy.

## A worktree directory can vanish

Another session can remove a worktree directory mid-task. The commits survive on
the branch (`git log <branch>`); `git worktree prune` and `git worktree add
<path> <branch>` recover it.

- **Git does not error, it retargets.** The cwd survives as an unregistered
  directory inside the primary's tree, so every later `git` call answers for the
  primary and `main`: `../../../` prefixes in `git status`, commits you never
  made in `git log`.
- **Before a mutating git command, `git rev-parse --git-dir` must end in
  `.git/worktrees/<name>`.** A bare `.git` there means the commit lands on
  `main`.
