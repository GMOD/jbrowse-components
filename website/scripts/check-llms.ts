// Validates the raw-markdown surface built for LLM/agent consumption:
//   - every docs-collection page has an emitted /docs/<slug>.md (introduction
//     -> index.md), so the emit-raw-markdown build hook can't silently drift
//     from the content loader's id/slug rules (src/content.config.ts).
//   - every link in the emitted /llms.txt resolves to one of those files, so a
//     doc restructure or a new sidebar entry can't leave a dead index link.
//   - every docs link inside an emitted page reaches a page of the site, since
//     the site answers a missing one with its 404 page and status 200.
//
// Operates on dist/ (run `pnpm build` first), like check-links. In CI this runs
// in the `buildwebsite` job right after the build. Run: `pnpm check-llms`.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { docId, slugFilename } from '../src/lib/doc-slug.ts'
import {
  assertBaseMatches,
  docFiles,
  isFile,
  parseFrontmatter,
  reportProblems,
  walkFiles,
} from './check-utils.ts'
import { distDir, docRelative, docsDir } from './paths.ts'

// The emitted filename for a source doc, derived through the site's own
// id/slug rules (src/lib/doc-slug.ts) rather than a third copy of them — the
// point of this check is that the build hook agrees with the content loader,
// which a reimplementation here could only weaken.
function emittedSlug(file: string): string {
  const fm = parseFrontmatter(readFileSync(file, 'utf8')) ?? {}
  return slugFilename(docId(docRelative(file), fm.slug))
}

if (!isFile(join(distDir, 'llms.txt'))) {
  console.error('dist/ not built (no llms.txt) — run `pnpm build` first.')
  process.exit(1)
}

const problems: string[] = []

// CLAUDE.md is excluded from the docs collection (content.config.ts).
const expectedSlugs = docFiles(docsDir).map(emittedSlug)
const missing = expectedSlugs.filter(
  slug => !isFile(join(distDir, 'docs', `${slug}.md`)),
)
if (missing.length > 0) {
  problems.push(
    `${missing.length} doc(s) have no emitted /docs/<slug>.md (emit-raw-markdown hook):`,
    ...missing.map(slug => `  docs/${slug}.md`),
    '',
  )
}

// Each llms.txt link is `](https://…/docs/<path>.md)`; capture the site-relative
// /docs/... part so the check is origin-independent.
const llms = readFileSync(join(distDir, 'llms.txt'), 'utf8')
const deadLinks = [
  ...llms.matchAll(/\]\((?:https?:\/\/[^)]*)?(\/docs\/[^)]*\.md)\)/g),
]
  .map(match => match[1]!)
  .filter(docsPath => !isFile(join(distDir, docsPath)))
if (deadLinks.length > 0) {
  problems.push(
    `${deadLinks.length} llms.txt link(s) do not resolve to an emitted file:`,
    ...deadLinks.map(path => `  ${path}`),
    '',
  )
}

const deadPageLinks = expectedSlugs
  .filter(slug => !missing.includes(slug))
  .flatMap(slug =>
    [
      ...readFileSync(join(distDir, 'docs', `${slug}.md`), 'utf8').matchAll(
        /\]\((?:https?:\/\/jbrowse\.org\/jb2)?(\/docs\/[^)#?\s]*|\.\.?\/[^)\s]*)/g,
      ),
    ]
      .map(match => match[1]!)
      .filter(
        href =>
          !isFile(join(distDir, href)) &&
          !isFile(join(distDir, href, 'index.html')),
      )
      .map(href => `  docs/${slug}.md → ${href}`),
  )
if (deadPageLinks.length > 0) {
  problems.push(
    `${deadPageLinks.length} link(s) inside the raw markdown pages reach no page:`,
    ...new Set(deadPageLinks),
    '',
  )
}

// Section headings must be unique — standalone top-level pages once each emitted
// their own duplicate "## General" (sidebarSections now merges them).
const headings = [...llms.matchAll(/^## (.+)$/gm)].map(match => match[1]!)
const dupeHeadings = headings.filter((h, i) => headings.indexOf(h) !== i)
if (dupeHeadings.length > 0) {
  problems.push(
    `${dupeHeadings.length} duplicate llms.txt section heading(s): ${[...new Set(dupeHeadings)].join(', ')}`,
    '',
  )
}

// Every doc page advertises its raw markdown via <link rel="alternate"
// type="text/markdown" href="…/docs/<slug>.md"> (BaseLayout). Confirm each of
// those hrefs resolves to an emitted file.
const BASE = process.env.SITE_BASE_PATH || '/jb2'
assertBaseMatches(distDir, BASE)
const ALTERNATE =
  /<link\b[^>]*rel="alternate"[^>]*type="text\/markdown"[^>]*href="([^"]+)"/g
const badAlternates = walkFiles(distDir, name =>
  name.endsWith('.html'),
).flatMap(html =>
  [...readFileSync(html, 'utf8').matchAll(ALTERNATE)]
    .map(match => match[1]!.replace(/^https?:\/\/[^/]+/, ''))
    .filter(href => href.startsWith(`${BASE}/`))
    .map(href => href.slice(BASE.length))
    .filter(docsPath => !isFile(join(distDir, docsPath)))
    .map(docsPath => ({ html: html.slice(distDir.length + 1), docsPath })),
)
if (badAlternates.length > 0) {
  problems.push(
    `${badAlternates.length} <link rel="alternate"> href(s) do not resolve:`,
    ...badAlternates.map(({ html, docsPath }) => `  ${html} → ${docsPath}`),
    '',
  )
}

reportProblems(
  problems,
  `All ${expectedSlugs.length} docs emitted as raw markdown; llms.txt and rel=alternate links resolve.`,
)
