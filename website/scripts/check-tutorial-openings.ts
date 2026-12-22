// Every tutorial shows its result above the first `##`.
// `openings-without-a-result.txt` lists the pages still to convert, and only
// shrinks.
//
// Run: `pnpm check-tutorial-openings`.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { docFiles, reportProblems } from './check-utils.ts'
import { docRelative, docsDir } from './paths.ts'
import { openingShowsResult } from './tutorial-openings.ts'

const listName = 'openings-without-a-result.txt'
const listed = new Set(
  readFileSync(join(import.meta.dirname, listName), 'utf8')
    .split('\n')
    .filter(Boolean),
)
const pages = docFiles(join(docsDir, 'tutorials'))
const bare = new Set(
  pages
    .filter(file => !openingShowsResult(readFileSync(file, 'utf8')))
    .map(file => docRelative(file)),
)
const errors = [
  ...[...bare]
    .filter(page => !listed.has(page))
    .map(
      page =>
        `${page}: put the finished <Figure> or <Video> above the first "##"`,
    ),
  ...[...listed]
    .filter(page => !bare.has(page))
    .map(
      page =>
        `${page}: opens on its result or is gone; drop it from ${listName}`,
    ),
]
reportProblems(
  errors,
  `${pages.length - bare.size} of ${pages.length} tutorials open on their result.`,
)
