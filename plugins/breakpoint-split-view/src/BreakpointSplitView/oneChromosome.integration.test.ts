import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'
import { when } from 'mobx'

import type { BreakpointViewModel } from './model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oneChromosome-'))
let files = 0
afterAll(() => {
  fs.rmSync(dir, { recursive: true })
})

function localFile(ext: string, lines: string[]) {
  const localPath = path.join(dir, `${files++}.${ext}`)
  fs.writeFileSync(localPath, [...lines, ''].join('\n'))
  return { localPath, locationType: 'LocalPathLocation' }
}

function calls(records: { pos: number; alt: string; end?: number }[]) {
  return {
    trackId: 'track',
    type: 'VariantTrack',
    name: 'track',
    assemblyNames: ['volvox'],
    adapter: {
      type: 'VcfAdapter',
      vcfLocation: localFile('vcf', [
        '##fileformat=VCFv4.3',
        '#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO',
        ...records.map(
          ({ pos, alt, end }, i) =>
            `ctgA\t${pos}\tv${i}\tA\t${alt}\t60\tPASS\t${end ? `END=${end}` : '.'}`,
        ),
      ]),
    },
  }
}

function call(pos: number, alt: string, end?: number) {
  return calls([{ pos, alt, end }])
}

function reads(records: string[][]) {
  return {
    trackId: 'track',
    type: 'AlignmentsTrack',
    name: 'track',
    assemblyNames: ['volvox'],
    adapter: {
      type: 'SamAdapter',
      samLocation: localFile('sam', [
        '@HD\tVN:1.6',
        '@SQ\tSN:ctgA\tLN:100000',
        ...records.map(([flag, pos, cigar, mate, ...tags]) =>
          ['read', flag, 'ctgA', pos, 60, cigar, mate, '*', '*', ...tags].join(
            '\t',
          ),
        ),
      ]),
    },
  }
}

async function open(trackConf: Record<string, unknown>, locs: string[]) {
  const session = createTestSession()
  session.addAssemblyConf(sequenceAssembly('volvox', { ctgA: 100_000 }))
  session.addTrackConf(trackConf)
  const view = (await session.launchView('BreakpointSplitView', {
    views: locs.map(loc => ({ assembly: 'volvox', loc, tracks: ['track'] })),
  })) as BreakpointViewModel
  view.setWidth(800)
  await when(
    () =>
      view.initialized &&
      view.views.every(row => {
        const d = row.tracks[0]?.displays[0] as
          | { svgReady?: boolean; viewportEmpty?: boolean }
          | undefined
        return !!d?.svgReady && !d.viewportEmpty
      }),
    { timeout: 20000 },
  )
  return view
}

function callRows(view: BreakpointViewModel) {
  return view.drawnVariantJunctionsByTrack
    .get('track')!
    .map(j => [j.near.level, j.farLevel])
}

function readRows(view: BreakpointViewModel) {
  return view.drawnConnectionsByTrack
    .get('track')!
    .map(({ connection: { e1, e2 } }) => [e1.level, e2.level])
}

const AT_EACH_END = ['ctgA:9000-11000', 'ctgA:14000-16000']
// as a launch opens on a call shorter than its windows: each centered on its
// own end, and both showing the whole call
const OVERLAPPING = ['ctgA:5000-15000', 'ctgA:10000-20000']
const ONE_WINDOW = ['ctgA:1-30000', 'ctgA:1-30000']

test.each([
  ['deletion', call(10_000, '<DEL>', 15_000), [0, 1], []],
  ['duplication', call(10_000, '<DUP>', 15_000), [0, 1], []],
  ['inversion', call(10_000, '<INV>', 15_000), [0, 1], []],
  ['breakend', call(10_000, 'A[ctgA:15000['), [0, 1], [[0, 0]]],
  ['breakend at the far end', call(15_000, ']ctgA:10000]A'), [1, 0], [[0, 0]]],
])(
  'a %s within one chromosome joins the panels centered on its two ends, and stays in one on a shared window',
  async (_name, conf, rows, inOneRow) => {
    for (const locs of [AT_EACH_END, OVERLAPPING]) {
      expect(callRows(await open(conf, locs))).toEqual([rows])
    }
    expect(callRows(await open(conf, ONE_WINDOW))).toEqual(inOneRow)
  },
  60000,
)

test.each([0, 1])(
  'a deletion still joins its two panels with row %i zoomed out past the other',
  async row => {
    const view = await open(call(10_000, '<DEL>', 15_000), OVERLAPPING)
    view.views[row]!.zoomTo(view.views[row]!.bpPerPx * 2.5)
    expect(callRows(view)).toEqual([[0, 1]])
  },
  60000,
)

test('a callset on two whole-assembly panels draws no connectors', async () => {
  const conf = calls(
    Array.from({ length: 700 }, (_, i) => ({
      pos: 1000 + i * 140,
      alt: '<DEL>',
      end: 1000 + i * 140 + 50 + ((i * 37) % 2000),
    })),
  )
  const view = await open(conf, ['ctgA', 'ctgA'])
  expect(view.variantJunctionsByTrack.get('track')).toHaveLength(700)
  expect(callRows(view)).toEqual([])
  view.views[1]!.zoomTo(view.views[1]!.bpPerPx * 0.99)
  expect(callRows(view).length).toBeLessThan(5)
}, 60000)

test('a deletion joins the two of three panels at its ends', async () => {
  const view = await open(call(10_000, '<DEL>', 15_000), [
    AT_EACH_END[0]!,
    'ctgA:12000-13000',
    AT_EACH_END[1]!,
  ])
  expect(callRows(view)).toEqual([[0, 2]])
}, 60000)

const PAIR = reads([
  ['65', '9700', '100M', '=\t15100\t5500'],
  ['129', '15100', '100M', '=\t9700\t-5500'],
])

// one read over an inversion of 10,000-15,000: the middle segment lies in both
// panels, and leaves each by its own end
const INVERSION = [
  ['0', '9501', '500M5500S', '*\t0\t0'],
  ['2064', '10001', '500S5000M500S', '*\t0\t0'],
  ['2048', '15001', '5500S500M', '*\t0\t0'],
]

test.each([
  ['read pair', PAIR, [[0, 1]]],
  [
    'split read over an inversion',
    reads(
      INVERSION.map((segment, i) => [
        ...segment,
        `SA:Z:${INVERSION.filter((_, j) => j !== i)
          .map(
            ([flag, pos, cigar]) =>
              `ctgA,${pos},${flag === '2064' ? '-' : '+'},${cigar},60,0;`,
          )
          .join('')}`,
      ]),
    ),
    [
      [0, 1],
      [0, 1],
    ],
  ],
])(
  'a %s within one chromosome joins the panels at its two ends',
  async (_name, conf, rows) => {
    for (const locs of [AT_EACH_END, OVERLAPPING]) {
      expect(readRows(await open(conf, locs))).toEqual(rows)
    }
    expect(readRows(await open(conf, ONE_WINDOW))).toEqual(
      rows.map(() => [0, 0]),
    )
  },
  60000,
)

test('a pair each panel joins on one line gets no connector', async () => {
  const view = await open(
    {
      ...PAIR,
      displays: [
        {
          type: 'LinearAlignmentsDisplay',
          displayId: 'track-LinearAlignmentsDisplay',
          unit: 'chain',
        },
      ],
    },
    ONE_WINDOW,
  )
  expect(view.connectorRows('track').every(r => r.linksReads)).toBe(true)
  await when(() => !!view.placedConnectionsByTrack.get('track')?.length, {
    timeout: 20000,
  })
  expect(readRows(view)).toEqual([])
}, 60000)

test.each([0, 1])(
  'with row %i minimized the other keeps its own connectors',
  async minimized => {
    const other = 1 - minimized
    for (const [conf, rowsOf] of [
      [PAIR, readRows],
      [call(10_000, 'A[ctgA:15000['), callRows],
    ] as const) {
      const view = await open(conf, ONE_WINDOW)
      view.views[minimized]!.tracks[0]!.setMinimized(true)
      expect(rowsOf(view)).toEqual([[other, other]])
    }
  },
  60000,
)
