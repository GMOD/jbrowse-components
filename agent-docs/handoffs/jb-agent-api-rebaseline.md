---
name: jb-agent-api-rebaseline
description: "The jb agent API plan reconciled from seven reviews and an eval-transcript study: re-baseline both hosts on the fixed harness, then batch 1 (one jb.* dialect, clip-proof describeSlots, listTracks by assembly, unknown keys reported in returns), then the A/Bs. Read before changing jbApi.ts, JB_HELP or the agent evals."
---

# The jb agent API: re-baseline, then batch 1

The design stays: code over the raw model, helpers only where the model fails
silently, a declarative spec for building. What changes is delivery on Web,
host parity, and silent-failure reports.

## State (2026-12-04)

- **Harness fixed** (`a4221ee23c`): each Desktop run opens its task's `config`
  as Web does; a failed call is charged to the route at the error's position;
  Web summaries carry routes plus clipped, blocked and `jb.help` read counts;
  the Web agent may read jbrowse.org/jb2/docs in a new tab.
- **Baseline, sonnet, after that commit:** Desktop dev 24/26
  (`~/agent-evals/2026-12-04-desktop-dev-sonnet`; `color-by-strand` grader
  wants `color.field`, the agent wrote working jexl; `nonexistent-track` was a
  covered window that never measured). Desktop tutorials: 1 task, stopped for
  budget. Web: not run.
- **Stale `If-Range`, fixed** (`8c16d73d4d`, docs `2be2f8bb84`; on local
  main, unpushed): a re-uploaded jbrowse.org file plus a cached partial copy
  made Chromium send `If-Range` with the old ETag, and S3 answered 200 with the
  whole file. `generic-filehandle2` 2.6.0 re-asks a 200 to a range request with
  `cache: 'reload'`; 2.7.0 defaults every request to `cache: 'no-cache'`, so a
  heuristically fresh old index or data range is revalidated rather than paired
  with the new file. `@gmod/range-cache-filehandle` 2.1.0 refuses a range whose
  Content-Range total contradicts the size it recorded, rather than splicing two
  copies. All three are published; Chrome repro in
  `~/jb-ifrange-2026-12-04/repro.mjs`. Declined: the Cache API (`cache.put`
  refuses a 206, so validation would be rebuilt by hand) and a jbrowse.org
  `Cache-Control` header (the client fix works on any server; the header leaves
  older versions' gap reads failing anyway). `serving_data.md` says a file can
  be replaced in place with no cache headers.
- **Known limits of that fix:** a same-size re-upload slips past the size
  check; a file that legitimately grows while open errors until the page
  reloads; revisits pay one `304` round trip per read the HTTP cache used to
  answer alone.

## Resume the baseline

- Run Desktop and Web from current main: the filehandle bump revalidates the
  cache, so `~/.config/@jbrowse/desktop/Cache/Cache_Data` needs clearing only
  for an older build. The Desktop dev 24/26 predates the bump; compare scores
  across it, not wall times.
- Keep part of the Desktop window uncovered: a fully covered window stops
  getting frames here, and its views stay `initializing`.
- `node products/jbrowse-desktop/test/mcpAgentEval.ts --model sonnet --set tutorials --out ~/agent-evals/<date>-desktop-tutorials-sonnet`, then
  `node scripts/agent-evals/webAgentEval.ts --set dev` and `--set tutorials`
  on a fresh `pnpm --filter @jbrowse/web build`, Chrome tab left active.
- Compare Web with Desktop `--no-docs`; drop sessions filed `INVALID-*`.

## Batch 1 (lands on reading, then one full-grid run)

- `jb.pluginManager` getter, and `jb.*` only in `JB_HELP`, jb's error text,
  the tool description, the guide, `agents_recipes.md` and `urlparams.md`
  (Desktop bare args stay: 62 grader uses in `tasks.ts`). Bare forms throw on
  Web; Desktop calls are 196 `jb.session` to 165 bare `session.`.
- `describeSlots` fits one 1,000-char result (top-level keys, a path to drill
  in); a `no-slot` key names the slot that owns it (`lanes` → `rows.sort`).
  Four tp53 failures never saw `rows`.
- `listTracks` search matches assembly and type, its "showing N of M" note
  first. Two synteny failures filtered a capped list of 12,130 tracks.
- `addTrack` returns its settings report; jb's report hints `launchTrack`
  beside `display-type` (core's toast unchanged).
- Desktop page-error sink that keeps a copy for the envelope.
- Name an initializing view as one (`jbApi.ts` settle note, assembly error).
- Cut positional `getFeatures` (14 calls, all haiku) and `addTrack` taking a
  trackId as `location` (0 uses); retire
  `ideas/waiting-on-a-number/ablate-the-jb-spellings-agents-stumbled-on.md`.
- The three `setSession` bugs in `ideas/ready/`.
- `JB_HELP` split into sections; `jb.docs(topic)` serves one, under 1,000
  chars, on both hosts.
- Guide: Chrome clips at exactly 1,000 chars then `[TRUNCATED]`; minified
  function source comes back `[BLOCKED: Cookie/query string data]`, long
  alphanumeric runs `[BLOCKED: Base64 encoded data]`, so never `String(fn)`;
  catalog configs are plain JSON; the lazy-view recipe uses `jb.addView`.
- Reconcile `products/jbrowse-desktop/electron/mcp/README.md` ("never port to
  web") with `window.jb`; fix `todo/a-first-web-agent-eval-baseline.md`.
- Add `--disable-renderer-backgrounding` to `mcpHarness.ts` `launchApp`.
- File: `navToLocString` on a gene search that finds nothing leaves the view
  at chr1:1..1,678 with no error.

## Needs a number

- `jb.help` shrunk to the contract, the clip warning, helper names and the
  topic list (A/B by patching `window.jb.help` through `pageBridge.ts`).
- A Web result envelope (`jb.run`), or "end with `await jb.waitReady()`".
- `applyDisplaySettings({ type })` switching display type; `jb.view()`
  returning a lone synteny view over its rows; keeping `setSession`.

## Declined

- `applyDisplaySettings` throwing on an unknown key: the `unapplied` keys
  were settings living elsewhere, which a pointer fixes and a throw does not.
- `jb.json`, an options-object convention, helpers for adapter probing or
  lazy view types: nothing in the record asks for them.
