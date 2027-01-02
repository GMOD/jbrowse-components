// A whole-genome figure leaves out the alignments too short to see, as the view
// does, and keeps the off-screen marks the view keeps.
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { createTablesEngine } from './index.ts'

const GENOME = 100_000_000

function row(start: number, length: number, target = 'ctgB') {
  const end = start + length
  return `ctgA\t${GENOME}\t${start}\t${end}\t+\t${target}\t${GENOME}\t${start}\t${end}\t${length}\t${length}\t60`
}

const paf = path.join(mkdtempSync(path.join(tmpdir(), 'short-')), 'rows.paf')
writeFileSync(
  paf,
  [
    row(0, 50_000_000),
    row(55_000_000, 20_000_000),
    // its other end is on a sequence the figure does not show
    row(78_000_000, 20_000_000, 'ctgC'),
    ...Array.from({ length: 400 }, (_, i) => row(i * 200_000, 300)),
  ].join('\n'),
)

function figure(declutter: boolean) {
  return createTablesEngine().synteny({
    adapterConfig: {
      type: 'PAFAdapter',
      pafLocation: {
        uri: pathToFileURL(paf).href,
        locationType: 'UriLocation',
      },
      queryAssembly: 'a',
      targetAssembly: 'b',
    },
    query: {
      regions: [{ refName: 'ctgA', start: 0, end: GENOME }],
      width: 800,
    },
    target: {
      regions: [{ refName: 'ctgB', start: 0, end: GENOME }],
      width: 800,
    },
    view: { render: { declutter } },
  })
}

test('a figure draws the long alignments, and all of them when asked', async () => {
  expect(new Set((await figure(true)).ribbons.alignment).size).toBe(2)
  expect(new Set((await figure(false)).ribbons.alignment).size).toBe(402)
})

test('a long alignment with its other end off the figure keeps its mark', async () => {
  const { offscreen } = await figure(true)
  const at = offscreen.mateChrom.indexOf('ctgC')
  expect(offscreen.drawn[at]).toBe(true)
})
