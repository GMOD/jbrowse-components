#!/usr/bin/env node
// Bump versions, write the changelog and blog post, commit, push, wait for Push
// to go green on that commit, then tag. CI publishes from the tag.
//
//   pnpm release <patch|minor|major> [--skip-ci-check]
//   pnpm release --version 5.0.0-beta.1     # explicit target, incl. prereleases
//   pnpm release minor --dry-run            # render everything, write nothing
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  DRAFTS_DIR,
  REPO,
  formatDiffstat,
  releaseDraftPaths,
  releasePostFilename,
  releaseTimestamp,
  renderReleasePost,
} from './releaseBlog.ts'
import { autofixOf, failedJobs, onlyMissedRunners } from './releaseCi.ts'
import {
  isPrerelease,
  nextVersion,
  parseReleaseArgs,
} from './releaseVersion.ts'
import { workspaceManifests } from './releaseWorkspaces.ts'

import type { ReleaseStats } from './releaseBlog.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const VERSION_SOURCE = 'plugins/alignments/package.json'

process.chdir(ROOT)

const run = (command: string, args: string[]) =>
  execFileSync(command, args, { stdio: 'inherit' })

const capture = (command: string, args: string[]) =>
  execFileSync(command, args, { encoding: 'utf8' }).trim()

// For a step whose output is only interesting when it fails. The format step is
// the one: it echoes a 65-path command line, which in a dry run buries the
// rendered post the run exists to show, and in a real release buries the commit
// and push.
function runQuiet(command: string, args: string[], what: string) {
  console.log(`${what}...`)
  try {
    execFileSync(command, args, { encoding: 'utf8', stdio: 'pipe' })
  } catch (e) {
    const { stdout, stderr } = e as { stdout?: string; stderr?: string }
    throw new Error(`${what} failed:\n${stdout ?? ''}${stderr ?? ''}`, {
      cause: e,
    })
  }
}

const CONFIG_SCHEMA =
  'products/jbrowse-cli/src/commands/validate/configSchema.generated.ts'

const readJson = (file: string) => JSON.parse(fs.readFileSync(file, 'utf8'))

// The `version.ts` files the release regenerates, alongside the manifests
// workspaceManifests names. One function because the clean check and the writer
// are two halves of one claim about what a release touches, and a release that
// found them out of step would have already written half of it.
const versionFiles = () =>
  capture('git', ['ls-files', '*/src/version.ts']).split('\n').filter(Boolean)

// The pages whose install commands name `@next` on a prerelease and not on a
// stable release, which makes them part of the version bump.
const installPages = () =>
  capture('git', [
    'grep',
    '-l',
    '^<!-- BEGIN GENERATED TUTORIAL_INSTALL',
    '--',
    'website/docs',
  ]).split('\n')

function assertReleasableTree() {
  if (capture('git', ['rev-parse', '--abbrev-ref', 'HEAD']) !== 'main') {
    throw new Error('Current branch is not main, please switch to main branch')
  }
  // --tags as well as main: generate-changelog.sh dates its boundary from the
  // previous release tag's commit, so that tag has to be in this checkout.
  // Auto-follow would usually bring it along with main, but "usually" is not
  // something to discover halfway through a release.
  run('git', ['fetch', '--tags', 'origin', 'main', 'next'])
  const behind = capture('git', [
    'rev-list',
    '--left-only',
    '--count',
    'origin/main...main',
  ])
  if (behind !== '0') {
    throw new Error(
      'main is not up to date with origin/main. Please pull and try again',
    )
  }
  // The release commit is pushed to next, which refuses it if next is ahead.
  const unmerged = capture('git', ['rev-list', '--count', 'main..origin/next'])
  if (unmerged !== '0') {
    throw new Error(
      `origin/next has ${unmerged} commit(s) main lacks. Wait for its Push run to move main, pull, and try again`,
    )
  }
  assertReleasePathsClean()
}

// Only the paths a release writes, rather than the whole worktree.
//
// A bare `git status --short` was both too strict and beside the point: it
// counts untracked files, so in a worktree several agents share anybody's
// scratch file blocked the release, for a reason with nothing to do with it.
// What actually matters is narrower — `git commit -- <paths>` takes the working
// tree at exactly these paths, so an uncommitted edit to one of them is the
// only thing that can ride into the release commit under its message, or be
// destroyed by the release overwriting it.
//
// The drafts directory is included whole: the release deletes the draft it
// consumes, and deleting an uncommitted file is not recoverable.
function assertReleasePathsClean() {
  const paths = [
    'CHANGELOG.md',
    'website/blog',
    DRAFTS_DIR,
    ...workspaceManifests(ROOT),
    ...versionFiles(),
    ...installPages(),
    CONFIG_SCHEMA,
    'website/static/schema',
    'scripts/configSlotPaths.v*.txt',
  ]
  const dirty = capture('git', [
    'status',
    '--porcelain',
    '--untracked-files=no',
    '--',
    ...paths,
  ])
  if (dirty !== '') {
    throw new Error(
      `These are files the release writes, and they have uncommitted changes:\n${dirty}\n` +
        'Commit or discard them and try again. Anything else in the worktree is fine.',
    )
  }
}

// `git tag` refuses to overwrite, but it runs *after* the commit, so hitting
// that leaves a release commit sitting on main with no tag and no way to
// re-run — the second attempt sees a dirty-free tree whose versions are
// already bumped and cuts a second commit. Checked up front instead, on both
// sides: a tag pushed by someone else is just as fatal, and only shows up when
// the push at the end is rejected.
function assertTagFree(tag: string) {
  if (capture('git', ['tag', '--list', tag]) !== '') {
    throw new Error(
      `Tag ${tag} already exists locally. Delete it (git tag -d ${tag}) or pick another version.`,
    )
  }
  if (capture('git', ['ls-remote', '--tags', 'origin', `refs/tags/${tag}`])) {
    throw new Error(`Tag ${tag} is already on origin — ${tag} is released.`)
  }
}

// Trust push.yml's result on this commit instead of re-running lint+tests
// locally: faster, and it covers far more than this script ever did.
function assertCiGreen(head: string) {
  console.log(`Checking CI status for ${head.slice(0, 9)}...`)
  // gh exits non-zero when the SHA is unknown to GitHub, which is the common
  // case of "you haven't pushed yet" — report that rather than letting the raw
  // "Command failed: gh api …" surface.
  let raw: string
  try {
    raw = capture('gh', [
      'api',
      `repos/${REPO}/commits/${head}/check-runs`,
      '--paginate',
      '--jq',
      '.check_runs[] | "\\(.status)\\t\\(.conclusion // "")\\t\\(.name)\\t\\(.id)"',
    ])
  } catch {
    throw new Error(
      `Could not read CI status for ${head.slice(0, 9)} — is it pushed to origin? Push it and let CI run, or pass --skip-ci-check.`,
    )
  }
  const checks = raw
    .split('\n')
    .filter(Boolean)
    .map(line => {
      const [status, conclusion = '', name = '', id = ''] = line.split('\t')
      return { status, conclusion, name, id }
    })

  if (checks.length === 0) {
    throw new Error(
      `No CI checks found for ${head.slice(0, 9)}. Wait for CI to start, or pass --skip-ci-check.`,
    )
  }
  const list = (cs: { name: string }[], mark: string) =>
    cs.map(c => `  ${mark} ${c.name}`).join('\n')
  const failed = failedJobs(checks)
  if (failed.length > 0) {
    throw new Error(`CI is not green on main:\n${list(failed, '✗')}`)
  }
  const pending = checks.filter(c => c.status !== 'completed')
  if (pending.length > 0) {
    throw new Error(`CI is still running on main:\n${list(pending, '…')}`)
  }
  console.log(`  ✓ ${checks.length} checks green`)
}

const POLL_MS = 15_000
const APPEAR_MS = 5 * 60_000
const GH_ATTEMPTS = 4

function ciWaitMs() {
  const raw = process.env.CI_WAIT_MINUTES
  const minutes = raw === undefined || raw === '' ? 60 : Number(raw)
  if (!Number.isFinite(minutes) || minutes <= 0) {
    throw new Error(
      `CI_WAIT_MINUTES="${raw}" is not a positive number of minutes`,
    )
  }
  return minutes * 60_000
}

function assertGhAuthed() {
  try {
    capture('gh', ['auth', 'status'])
  } catch {
    throw new Error(
      'gh is not authenticated, and the release reads CI through it. Run gh auth login, or pass --skip-ci-check.',
    )
  }
}

const sleep = (ms: number) =>
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

function latestPushRun(sha: string) {
  const raw = capture('gh', [
    'api',
    `repos/${REPO}/actions/runs?head_sha=${sha}`,
    '--jq',
    '.workflow_runs[] | select(.name == "Push") | "\\(.id)\t\\(.status)\t\\(.conclusion // "")\t\\(.html_url)"',
  ])
  const [id, status, conclusion, url] = raw.split('\n')[0]?.split('\t') ?? []
  return { id, status, conclusion, url }
}

function jobsOfRun(id: string) {
  return capture('gh', [
    'api',
    `repos/${REPO}/actions/runs/${id}/jobs`,
    '--paginate',
    '--jq',
    '.jobs[] | "\\(.id)\t\\(.conclusion // "")\t\\(.name)"',
  ])
    .split('\n')
    .map(line => {
      const [id = '', conclusion = '', name = ''] = line.split('\t')
      return { id, conclusion, name }
    })
}

// A failed `git push` can still have landed: in a linked worktree the pre-push
// hook commits what its fixers changed on top and pushes that itself, and the
// outer push then fails as a non-fast-forward. Returns the commit to tag, never
// read from HEAD, which another session can move while the hook runs.
function landedCommit(releaseSha: string) {
  try {
    run('git', ['fetch', 'origin', 'next'])
    run('git', ['merge-base', '--is-ancestor', releaseSha, 'origin/next'])
  } catch {
    return undefined
  }
  const log = capture('git', [
    'log',
    '--format=%H %P\t%s',
    `${releaseSha}..origin/next`,
  ])
  return autofixOf(releaseSha, log) ?? releaseSha
}

function isOnOriginMain(sha: string) {
  try {
    run('git', ['merge-base', '--is-ancestor', sha, 'origin/main'])
    return true
  } catch {
    return false
  }
}

// Tags only after Push is green on the release commit itself: Publish and
// Release start on the tag and cannot un-ring it. assertCiGreen checks the
// commit before the version bump; this checks the one that gets tagged. When
// another session pushes on top of it meanwhile, Push runs on their commit only,
// or supersedes this one's pending run, and main moving past this one is the
// answer.
function waitForPushCi(sha: string, waitMs: number) {
  const short = sha.slice(0, 9)
  const started = Date.now()
  let announced: string | undefined
  let ghFailures = 0
  for (;;) {
    let latest: ReturnType<typeof latestPushRun>
    let superseded = false
    try {
      latest = latestPushRun(sha)
      if (!latest.id || latest.conclusion === 'cancelled') {
        run('git', ['fetch', '-q', 'origin', 'next', 'main'])
        superseded = capture('git', ['rev-parse', 'origin/next']) !== sha
      }
      ghFailures = 0
    } catch (e) {
      ghFailures += 1
      if (ghFailures >= GH_ATTEMPTS) {
        throw new Error(
          `Reading Push on ${short} failed ${GH_ATTEMPTS} times in a row`,
          { cause: e },
        )
      }
      sleep(POLL_MS)
      continue
    }
    const { id, status, conclusion, url } = latest
    if (superseded && isOnOriginMain(sha)) {
      console.log(`  ✓ main moved past ${short} with a later commit`)
      return
    }
    if (status === 'completed' && !superseded) {
      if (
        conclusion !== 'success' &&
        !(conclusion === 'failure' && id && onlyMissedRunners(jobsOfRun(id)))
      ) {
        throw new Error(`Push concluded ${conclusion} on ${short}: ${url}`)
      }
      console.log(`  ✓ Push passed on ${short}: ${url}`)
      return
    }
    if (id && announced !== id) {
      console.log(`Waiting for Push on ${short}: ${url}`)
      announced = id
    }
    const waited = Date.now() - started
    if (!id && !superseded && waited > APPEAR_MS) {
      throw new Error(`No Push run appeared for ${short} in 5 minutes.`)
    }
    if (waited > waitMs) {
      throw new Error(
        `Push is still ${status ?? 'not started'} on ${short} after ${waitMs / 60_000} minutes: ${url}`,
      )
    }
    sleep(POLL_MS)
  }
}

// A prerelease ships packages and binaries but is not "the release": it gets no
// blog post (so no announcement, and releasenotes.ts finds nothing for the
// GitHub release body), no CHANGELOG entry, so
// the draft waits for the stable release.
//
// Split read-then-write on purpose. Both of these can fail — a missing draft, a
// gh that isn't authenticated — and the write half is followed immediately by a
// commit, tag and push, so a throw *between* writes leaves the tree half
// released: the changelog written, the draft deleted, no post. Everything that
// can fail is done here, before the first byte is written.
function readReleaseDocs(releaseTag: string, changelogSince: string[]) {
  const paths = releaseDraftPaths(releaseTag)
  if (!fs.existsSync(paths.notes)) {
    throw new Error(
      `No blogpost draft found at ${paths.notes}, please write one.\n` +
        'A release that stopped after its commit has used its draft and lacks only the tag.',
    )
  }
  const review = `${DRAFTS_DIR}/${releaseTag}.review.md`
  if (fs.existsSync(review)) {
    throw new Error(
      `${review} still holds findings against the draft. Work them in and delete it first.`,
    )
  }
  const notes = fs.readFileSync(paths.notes, 'utf8')
  // Also a check-docs validator, so this normally passed hours ago — but
  // --skip-ci-check exists, and this is the last moment a broken figure path
  // or a duplicated `## Downloads` can still be fixed.
  console.log('Checking the drafts...')
  run('node', ['website/scripts/check-release-drafts.ts'])

  const override = fs.existsSync(paths.changelog)
  const changelog = override
    ? fs.readFileSync(paths.changelog, 'utf8').trim()
    : capture('scripts/generate-changelog.sh', changelogSince)
  console.log(
    override
      ? `Using the hand-written changelog at ${paths.changelog}`
      : 'Generated the changelog from merged PRs',
  )
  // The figures the draft asked the release to compute, resolved here with
  // everything else that can fail and before the first byte is written.
  //
  // The boundary is the last STABLE tag reachable from HEAD, not the version in
  // the tree: a stable release cut from a beta series would otherwise measure
  // itself against its own last beta and report a fraction of the release. The
  // same reason changelogSince above falls through to `releases/latest` there.
  const stats = notes.includes('${DIFFSTAT}')
    ? {
        DIFFSTAT: formatDiffstat(
          capture('git', [
            'diff',
            '--shortstat',
            `${capture('git', [
              'describe',
              '--tags',
              '--abbrev=0',
              '--match',
              'v[0-9]*',
              '--exclude',
              '*-*',
              'HEAD',
            ])}..HEAD`,
          ]),
        ),
      }
    : {}

  // Both are consumed, so neither can be mistaken for a pending release.
  const consumed = [paths.notes, ...(override ? [paths.changelog] : [])]
  // A draft that was never committed is the one file here with no copy
  // anywhere: the release deletes it, and `git rm`-by-hand is not what happens
  // — `fs.rmSync` is. It would also abort the commit that names it, since a
  // pathspec commit refuses a path git has never heard of, so the failure would
  // land after the delete rather than before it.
  //
  // assertReleasePathsClean cannot catch this: it passes --untracked-files=no
  // so that a scratch file in a shared worktree doesn't block a release, which
  // is right for every other path it checks and exactly wrong for this one.
  // Drafts are committed for review anyway — check-release-drafts gates them in
  // CI — so this normally passes.
  for (const file of consumed) {
    if (capture('git', ['ls-files', '--', file]) === '') {
      throw new Error(
        `${file} is not committed, and the release deletes the draft it consumes.\n` +
          `Commit it first: git add ${file}`,
      )
    }
  }
  return { consumed, notes, changelog, stats }
}

// Everything below writes through this, reading from the repo and writing under
// `destDir`. For a real release destDir is the repo; for --dry-run it is a
// throwaway directory, and that one substitution is the *entire* difference
// between the two runs. Nothing downstream branches on which one it is, so a
// dry run exercises the same renderer, the same JSON serialization and the same
// file list rather than a parallel description of them.
const writeUnder = (destDir: string, relPath: string, contents: string) => {
  const target = path.join(destDir, relPath)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, contents)
}

// `written` and `deleted` are kept apart so the format step can name only files
// that exist and the commit can name both — `git commit -- <paths>` takes the
// working tree at those paths, which is what stages the consumed draft's
// deletion.
function writeReleaseDocs({
  consumed,
  notes,
  changelog,
  stats,
  releaseTag,
  date,
  datetime,
  destDir,
}: {
  consumed: string[]
  notes: string
  changelog: string
  stats: ReleaseStats
  releaseTag: string
  date: string
  datetime: string
  destDir: string
}) {
  const post = path.join('website/blog', releasePostFilename(releaseTag, date))
  writeUnder(
    destDir,
    'CHANGELOG.md',
    `${changelog}\n\n${fs.readFileSync('CHANGELOG.md', 'utf8')}`,
  )
  writeUnder(
    destDir,
    post,
    renderReleasePost({
      template: fs.readFileSync('scripts/blog_template.txt', 'utf8'),
      tag: releaseTag,
      date: datetime,
      notes,
      changelog,
      stats,
    }),
  )
  return {
    written: ['CHANGELOG.md', post],
    deleted: consumed,
    post,
  }
}

function bumpVersions(version: string, destDir: string) {
  const manifests = workspaceManifests(ROOT)
  for (const manifest of manifests) {
    writeUnder(
      destDir,
      manifest,
      `${JSON.stringify({ ...readJson(manifest), version }, null, 2)}\n`,
    )
  }
  // Regenerated, so they can't drift from the package.json versions above
  const versions = versionFiles()
  for (const file of versions) {
    writeUnder(destDir, file, `export const version = '${version}'\n`)
  }
  console.log(
    `  ${manifests.length} packages and ${versions.length} version.ts files -> ${version}`,
  )
  return [...manifests, ...versions]
}

// What a dry run has to show is the bytes that would be committed, not an
// approximation of them — so it prints the post *after* the same `pnpm format`
// the real path runs, and the post is the artifact with no second chance.
// `docs` and `bumped` are handed in as the two sets the writers already return,
// rather than re-derived from the combined list by extension — the first
// attempt at that filter listed the version.ts files individually and then
// counted them again in the bulk line.
function reportDryRun({
  destDir,
  releaseTag,
  docs,
  bumped,
  deleted,
  post,
  skipCiCheck,
}: {
  destDir: string
  releaseTag: string
  docs: string[]
  bumped: string[]
  deleted: string[]
  post?: string
  skipCiCheck: boolean
}) {
  const rule = '─'.repeat(72)
  if (post) {
    console.log(`\n${rule}\n${post}\n${rule}`)
    console.log(fs.readFileSync(path.join(destDir, post), 'utf8').trimEnd())
    console.log(rule)
  }
  // The docs are named because each one is a decision someone made; the
  // manifests and version.ts files are counted because they are all one edit.
  console.log(
    `\nWould commit ${docs.length + bumped.length + deleted.length} files:`,
  )
  for (const file of docs) {
    console.log(`  + ${file}`)
  }
  console.log(
    `  + ${bumped.length} package.json and version.ts files -> ${releaseTag.slice(1)}`,
  )
  for (const file of deleted) {
    console.log(`  - ${file}`)
  }
  console.log(
    `\nWould then push the commit to next, ${skipCiCheck ? '' : 'wait for Push to go green on it, '}tag ${releaseTag} and push the tag.`,
  )
  console.log(`Rendered tree left at ${destDir} — nothing in the repo changed.`)
}

function main() {
  const { skipCiCheck, explicitVersion, level, dryRun } = parseReleaseArgs(
    process.argv.slice(2),
  )

  // A dry run still runs every check. The point is to see what a release would
  // produce *and* that it would be allowed to, which is why it does not relax
  // the clean-tree, tag-free or green-CI gates — --skip-ci-check already exists
  // for the slow one.
  if (dryRun) {
    console.log('Dry run — the repo will not be modified\n')
  }

  assertReleasableTree()

  const previousVersion: string = readJson(VERSION_SOURCE).version
  const version = nextVersion({ previousVersion, level, explicitVersion })
  const releaseTag = `v${version}`
  const prerelease = isPrerelease(version)
  console.log(
    `Releasing ${releaseTag}${prerelease ? ' (prerelease)' : ''} (from ${previousVersion})`,
  )

  // Before the CI check, which is the slow one: an already-released version is
  // a local lookup and the commonest way to mistype a release.
  assertTagFree(releaseTag)
  if (version === previousVersion) {
    throw new Error(
      `The tree is already at ${version} and ${releaseTag} is not tagged, so an earlier release stopped after its commit and lacks only the tag.\n` +
        `Find it with git log --grep '^${releaseTag}$', and push it to next if it never got there. Once Push is green on it and main contains it: git tag -a ${releaseTag} -m ${releaseTag} <sha> && git push origin ${releaseTag}`,
    )
  }

  const waitMs = skipCiCheck ? 0 : ciWaitMs()
  if (skipCiCheck) {
    console.log(
      'Skipping the CI status check and the wait for Push (--skip-ci-check)',
    )
  } else {
    assertGhAuthed()
    assertCiGreen(capture('git', ['rev-parse', 'HEAD']))
  }

  // The tag the changelog is generated against. The version in the tree names
  // the tag this release is cut from, exactly — and unlike the script's own
  // `releases/latest` default it is right even when the previous release's
  // GitHub draft has not been published yet, where `releases/latest` silently
  // reaches back one further and re-lists a changelog that already shipped.
  //
  // A prerelease base is the exception: v5.0.0-beta.2 would scope the stable
  // v5.0.0 changelog to the last beta window. Fall through to `releases/latest`
  // there, which skips prereleases and so names the last stable release.
  const changelogSince = isPrerelease(previousVersion)
    ? []
    : [`v${previousVersion}`]

  const { date, datetime } = releaseTimestamp(new Date())

  // Read (and so fail) before installing, which is the slow step.
  const docs = prerelease
    ? undefined
    : readReleaseDocs(releaseTag, changelogSince)

  // `pnpm format` below runs out of node_modules; keep it matching the lockfile.
  // A dry run formats too, but out of whatever node_modules is already here —
  // it must not be the step that decides a release is slow enough to skip.
  if (!dryRun) {
    run('pnpm', ['install', '--frozen-lockfile'])
    // Again, since another session may have edited one during the install.
    assertReleasePathsClean()
  }

  if (docs) {
    console.log('Writing release docs...')
  } else {
    console.log('  skipping blog post and changelog')
  }
  const destDir = dryRun
    ? fs.mkdtempSync(path.join(os.tmpdir(), 'jbrowse-release-'))
    : ROOT
  const rendered = docs
    ? writeReleaseDocs({ ...docs, releaseTag, date, datetime, destDir })
    : undefined
  const bumped = bumpVersions(version, destDir)

  // generateConfigManifest.ts embeds the tree's version in the schema's
  // description and its `$id`/site path, both read off
  // jbrowse-web/package.json — which bumpVersions just moved. Real releases
  // only: the generator has no destDir of its own, so it reads and writes
  // REPO_ROOT directly, and running it in a dry run would touch the real
  // tree the whole run promises not to.
  if (!dryRun) {
    runQuiet(
      'node',
      ['scripts/generateConfigManifest.ts'],
      'Regenerating the config schema manifest',
    )
    runQuiet(
      'node',
      ['website/scripts/api-docs/markers.ts', 'Tutorial install'],
      "Regenerating the tutorials' install commands",
    )
    if (!prerelease) {
      runQuiet(
        'node',
        ['scripts/check-config-slot-paths.ts', '--freeze'],
        'Freezing the config slot paths this release ships',
      )
    }
  }
  const major = version.split('.')[0]
  const regenerated = dryRun
    ? []
    : [
        CONFIG_SCHEMA,
        `website/static/schema/v${major}/config.json`,
        ...installPages(),
        ...(prerelease ? [] : [`scripts/configSlotPaths.v${major}.txt`]),
      ]

  const written = [...(rendered?.written ?? []), ...bumped, ...regenerated]
  const deleted = rendered?.deleted ?? []

  // Named paths, not a bare format + `git add .`. The clean-tree check ran
  // minutes ago, before the install and the format; in a worktree several
  // people or agents share, a sweep here lands their in-flight edits under the
  // release commit.
  //
  // oxfmt directly rather than `pnpm format`, whose postformat hook runs
  // `prettier --write` over every .astro in the repo. A release writes .md,
  // .json and .ts and never an .astro, so that pass can only do one thing here:
  // reformat a website file the release was not asked to touch. In a dry run it
  // would do it *in the repo*, since the hook ignores the paths and runs from
  // the repo root — the one step that is not redirected by destDir, in a run
  // whose whole promise is that nothing in the repo changes.
  //
  // CI publishes from the tag. The website deploy is not tied to this commit
  // message: update-docs.yml runs on release publish.
  runQuiet(
    'pnpm',
    ['exec', 'oxfmt', ...written.map(f => path.join(destDir, f))],
    'Formatting',
  )

  if (dryRun) {
    reportDryRun({
      destDir,
      releaseTag,
      docs: rendered?.written ?? [],
      bumped,
      deleted,
      post: rendered?.post,
      skipCiCheck,
    })
    return
  }

  // Deleted only now, and only for real: everything above is recoverable up to
  // this point, and a dry run must leave the draft where it found it.
  for (const file of deleted) {
    fs.rmSync(file)
  }
  // Staged first because a pathspec commit refuses a path git does not already
  // know, and the blog post is a brand-new file on every release — naming it in
  // `git commit -- <paths>` alone fails with "pathspec ... did not match any
  // file(s) known to git", after the versions are bumped and the draft is
  // deleted. (Not a silent skip: git aborts the whole commit.)
  //
  // Staging exactly these paths does not widen what the commit takes. `git
  // commit -- <paths>` still builds its tree from HEAD plus the working tree at
  // those paths and ignores the index, so in a shared checkout another agent's
  // staged work stays staged and uncommitted, which is the property this form
  // was chosen for.
  run('git', ['add', '--', ...written, ...deleted])
  run('git', ['commit', '--message', releaseTag, '--', ...written, ...deleted])
  let releaseSha = capture('git', ['rev-parse', 'HEAD'])
  try {
    run('git', ['push', 'origin', `${releaseSha}:refs/heads/next`])
  } catch (e) {
    const landed = landedCommit(releaseSha)
    if (landed === undefined) {
      throw new Error(
        `Push failed (${e instanceof Error ? e.message : e}).\n` +
          `${releaseTag} is committed LOCALLY as ${releaseSha.slice(0, 9)} and untagged. Do not re-run pnpm release.\n` +
          'Check that commit out on a branch in a clean worktree, where the pre-push hook fixes what it found stale.\n' +
          'There, rebase onto whatever landed and push:\n' +
          '  git fetch origin next && git rebase origin/next && git push origin HEAD:refs/heads/next\n' +
          `then, once Push is green and main has moved to it, tag the commit that was pushed: git tag -a ${releaseTag} -m ${releaseTag} <sha> && git push origin ${releaseTag}\n` +
          `If the rebase gave it a new sha, main here still holds the old one. While that is the tip of main: git reset --keep ${releaseSha.slice(0, 9)}^ && git merge --ff-only <sha>\n` +
          'To abandon the release instead, run only that reset.',
        { cause: e },
      )
    }
    console.log(`The push landed; tagging ${landed.slice(0, 9)}.`)
    releaseSha = landed
  }
  if (!skipCiCheck) {
    try {
      waitForPushCi(releaseSha, waitMs)
      // A run that failed only for want of a runner passes the wait above, but
      // it leaves main where it was.
      run('git', ['fetch', 'origin', 'main'])
      if (!isOnOriginMain(releaseSha)) {
        throw new Error('Push did not move main to the release commit.')
      }
    } catch (e) {
      throw new Error(
        `${e instanceof Error ? e.message : e}\n` +
          `${releaseTag} is PUSHED as ${releaseSha.slice(0, 9)} and untagged. Do not re-run pnpm release.\n` +
          "If Push failed on it and needs a fix, push that with PUSH_ONTO_RED=1, and once main has moved to the fix, tag the fix's commit in place of this one.\n" +
          'If Push flaked, re-run it. Once Push is green and main contains the commit, tag it:\n' +
          `  git tag -a ${releaseTag} -m ${releaseTag} ${releaseSha} && git push origin ${releaseTag}`,
        { cause: e },
      )
    }
  }
  run('git', ['tag', '-a', releaseTag, '-m', releaseTag, releaseSha])
  run('git', ['push', 'origin', releaseTag])

  console.log(`✓ Released ${releaseTag}`)
}

try {
  main()
} catch (e) {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
}
