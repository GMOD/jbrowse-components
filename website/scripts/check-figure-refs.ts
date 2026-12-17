// Fails when a doc points at a figure the figure store does not have, or at a
// video the media store does not have.
//
//   node website/scripts/check-figure-refs.ts
//
// This is the backstop the store arrangement removed and never replaced. While
// figure bytes were tracked, a `<Figure src>` naming a file nobody had made was
// a missing path in `git status` and an obviously absent file in the tree. Now
// the bytes are gitignored and installed by `figures:pull`, so the ONLY record
// that a figure exists is its figures.lock line, and nothing checked a doc
// against it. Astro copies `static/` verbatim as its publicDir without
// consulting anything, so a doc naming a figure that was never pushed builds
// green, deploys green, and 404s in the reader's browser.
//
// Two live ways to reach that state, both quiet:
//
//   A regen nobody pushed. The figure is on the author's disk, so every local
//   build and every local review looks right, and the site serves nothing. The
//   sweep's NOT IN THE FIGURE STORE report is the warning. This is the gate.
//
//   A manifest line dropped by an unfiltered `figures push` from an incomplete
//   worktree. `push` now refuses that outright (see figures.ts), but the refusal
//   protects the writer's worktree, not a doc that starts naming a figure which
//   was already gone.
//
// Deliberately asks figures.lock rather than the filesystem: a checkout that has
// not pulled would answer "nothing is here" to every question, which is how the
// review baseline stayed dead for months. The manifest is the same answer on
// every machine, and `figures:pull` in the same CI job already proves the
// manifest's bytes are real.
//
// SCOPE, so nobody reads a green run as more than it is: hand-written <Figure>
// tags under website/docs, which is the same corpus check-captions.ts and
// audit-figures.ts walk. The tutorial cards and the home page derive their
// images into gitignored directories the store excludes, from sources named in
// their own generators rather than by a doc path. That is a different question,
// and those generators ask it themselves.
import { readFileSync } from 'node:fs'

import { docFiles, reportProblems } from './check-utils.ts'
import { readManifest } from './figure-paths.ts'
import { figureName, isDerivedFigure } from './figure-store.ts'
import { mediaRoot, readManifest as readMediaManifest } from './media-store.ts'
import { docRelative, docsDir } from './paths.ts'
import { videoEmbedsIn } from './video-spec-rules.ts'

// Same shape check-captions.ts scans for: every <Figure> in the corpus is a
// self-closing tag with a src attribute.
const figureRe = /<Figure\b[^>]*?\bsrc="([^"]*)"[^>]*?>/g

// Site-relative, always under /img, the one form remark-figure.ts turns into an
// <img>. Anything else (an absolute URL to another host, a data: URI) is not
// this file's business.
const IMG_PREFIX = '/img/'

// A <Video> is the same hazard as a <Figure>, reached by the same route: the
// bytes are gitignored, `figures:pull` installs what media.lock names, and astro
// copies static/ verbatim — so a clip that was filmed but never pushed builds
// green, deploys green, and 404s in the reader's browser. Checked here rather
// than in a script of its own because it is one question asked of two manifests.
//
// The POSTER is checked separately from the clip. An embed whose poster is
// missing still plays, so its failure is a black rectangle where the reader
// expected a picture, and nothing else would ever report it.
//
// The tags come from `videoEmbedsIn` rather than from a pattern of this file's
// own, which had already drifted from it: a `[^>]` scan loses a tag that wraps,
// and loses one whose caption holds an angle bracket — the corpus writes `<DEL>`
// in a caption today. A tag this file cannot see is a clip it never checks.
const VIDEO_PREFIX = '/media/'

const manifest = readManifest()
const known = new Set(manifest.keys())
const mediaManifest = readMediaManifest()

// name -> a path the manifest does have, for the near-miss hint below. A figure
// usually goes missing by extension or by directory, not by name, and saying
// which one exists turns "no such figure" into a one-line fix.
const byName = new Map<string, string>()
for (const path of known) {
  byName.set(figureName(path), path)
}

const problems: string[] = []
let checked = 0

for (const file of docFiles(docsDir)) {
  const text = readFileSync(file, 'utf8')
  for (const embed of videoEmbedsIn(text, docRelative(file))) {
    const src = embed.src
    if (!src.startsWith(VIDEO_PREFIX)) {
      continue
    }
    checked++
    // The poster the embed asks for, which is the derived `.jpg` only while the
    // tag does not name one of its own.
    const poster = embed.poster ?? src.replace(/\.mp4$/, '.jpg')
    for (const want of [src, poster].filter(u => u.startsWith(VIDEO_PREFIX))) {
      const path = `${mediaRoot}${want.slice(VIDEO_PREFIX.length - 1)}`
      if (!mediaManifest.has(path)) {
        const kind = want === src ? 'clip' : 'poster'
        problems.push(
          `${docRelative(file)}: <Video src="${src}"> names no ${kind} in media.lock (${path})` +
            '\n    Film it, then `pnpm figures:push --filter <name>` and commit media.lock.',
        )
      }
    }
  }
  figureRe.lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = figureRe.exec(text)) !== null) {
    const src = match[1]!
    if (!src.startsWith(IMG_PREFIX)) {
      continue
    }
    checked++
    const path = `website/static${src}`
    // a derived figure is regenerated by every build and stored by none
    if (
      known.has(path) ||
      isDerivedFigure(src.slice(IMG_PREFIX.length), 'website/static/img')
    ) {
      continue
    }
    const sameName = byName.get(figureName(path))
    problems.push(
      `${docRelative(file)}: <Figure src="${src}"> names no figure in figures.lock${
        sameName
          ? `\n    (the manifest has ${sameName}, so check the extension)`
          : '\n    Render it, then `pnpm figures:push --filter <name>` and commit figures.lock.'
      }`,
    )
  }
}

reportProblems(
  problems.length > 0
    ? [
        `${problems.length} doc figure/video reference(s) name nothing:`,
        ...problems,
      ]
    : [],
  `${checked} doc figure and video references all resolve (${manifest.size} figures, ${mediaManifest.size} media files in the store).`,
)
