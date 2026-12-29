// What a notebook figure's run read, as a key: the page's python fence, the
// spec's setup, requirements and click. The renderer records the key with each
// committed figure in notebook-figures.json, and check-specs fails once the page
// no longer matches it, so a notebook figure is always the page's own code.
// Kept free of the capture's browser imports, which check-specs does not load.
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import type { NotebookSpec } from './screenshot-spec-types.ts'

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
)

export const NOTEBOOK_RUN_KEYS = path.join(
  repoRoot,
  'website/scripts/notebook-figures.json',
)

// The last ```python fence under the `## heading` of a docs page, up to the
// next `## `.
export function notebookFence(doc: string, heading: string) {
  const lines = fs
    .readFileSync(path.join(repoRoot, 'website/docs', doc), 'utf8')
    .split('\n')
  const start = lines.indexOf(`## ${heading}`)
  const end = lines.findIndex((line, i) => i > start && line.startsWith('## '))
  const section = lines.slice(start + 1, end === -1 ? undefined : end)
  const open = section.lastIndexOf('```python')
  const close = section.indexOf('```', open + 1)
  if (start === -1 || open === -1 || close === -1) {
    throw new Error(`no python fence under "## ${heading}" in ${doc}`)
  }
  return section.slice(open + 1, close).join('\n')
}

export function notebookRunKey(spec: NotebookSpec) {
  return createHash('sha256')
    .update(
      JSON.stringify({
        fence: notebookFence(spec.doc, spec.heading),
        setup: spec.setup,
        requirements: spec.requirements,
        click: spec.click,
      }),
    )
    .digest('hex')
    .slice(0, 16)
}

export function readNotebookRunKeys(): Record<string, string> {
  return fs.existsSync(NOTEBOOK_RUN_KEYS)
    ? JSON.parse(fs.readFileSync(NOTEBOOK_RUN_KEYS, 'utf8'))
    : {}
}

export function recordNotebookRunKey(spec: NotebookSpec) {
  const keys = { ...readNotebookRunKeys(), [spec.name]: notebookRunKey(spec) }
  const sorted = Object.fromEntries(
    Object.entries(keys).sort(([a], [b]) => a.localeCompare(b, 'en')),
  )
  fs.writeFileSync(NOTEBOOK_RUN_KEYS, `${JSON.stringify(sorted, null, 2)}\n`)
}
