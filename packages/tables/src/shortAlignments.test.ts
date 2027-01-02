// A whole-genome figure leaves out the alignments too short to see, as the view
// does, and keeps the off-screen marks the view keeps.
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { createTablesEngine } from './index.ts'

const GENOME = 100_000_000

function row(start: number, length: number, target = 'ctgB', query = 'ctgA') {
  const end = start + length
  return `${query}\t${GENOME}\t${start}\t${end}\t+\t${target}\t${GENOME}\t${start}\t${end}\t${length}\t${length}\t60`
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
    ...Array.from({ length: 5 }, (_, i) => row(i * 6000, 5000, 'ctgB', 'ctgS')),
  ].join('\n'),
)

function figure(declutter: boolean, picked?: string[]) {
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
      regions: [
        { refName: 'ctgA', start: 0, end: GENOME },
        ...(picked ? [{ refName: 'ctgS', start: 0, end: 33_000 }] : []),
      ],
      width: 800,
    },
    target: {
      regions: [{ refName: 'ctgB', start: 0, end: GENOME }],
      width: 800,
    },
    view: {
      render: { declutter },
      ...(picked
        ? {
            encoding: {
              color: {
                field: 'query',
                scale: { domain: picked, unknown: '#e0e0e0' },
              },
            },
          }
        : {}),
    },
  })
}

test('a figure draws the long alignments, and all of them when asked', async () => {
  const short = await figure(true)
  expect(new Set(short.ribbons.alignment).size).toBe(2)
  expect(short.shortAlignments).toEqual({ hidden: 400, total: 402 })
  const all = await figure(false)
  expect(new Set(all.ribbons.alignment).size).toBe(402)
  expect(all.shortAlignments).toEqual({ hidden: 0, total: 402 })
})

test('a figure draws whole a small contig it picks out, and a chromosome under the floor', async () => {
  const drawn = async (...picked: string[]) => {
    const { shortAlignments, ribbons } = await figure(true, picked)
    return [shortAlignments.hidden, new Set(ribbons.alignment).size]
  }
  expect(await drawn('ctgA')).toEqual([405, 2])
  expect(await drawn('ctgS')).toEqual([400, 7])
  expect(await drawn('ctgA', 'ctgS')).toEqual([400, 7])
})

test('a long alignment with its other end off the figure keeps its mark', async () => {
  const { offscreen } = await figure(true)
  const at = offscreen.mateChrom.indexOf('ctgC')
  expect(offscreen.drawn[at]).toBe(true)
})
