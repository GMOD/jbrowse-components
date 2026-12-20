import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'
import { when } from 'mobx'

import type { BreakpointViewModel } from './model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

// The overlay draws a junction for a record a panel's display shows, read off
// the display's `junctionRecords`, so whatever hides a record in the track
// hides its curve: a field predicate, a site field tested off genotypes, a
// hidden section, the columns layout's dropping of uncalled sites. It used to
// refetch the records through a filter rebuilt from the display, which drifted
// from it each time the display gained a way to hide one.
const assembly = sequenceAssembly('volvox', { ctgA: 10_000 })

// One VCF line per record, with two samples, so the display reads genotypes
// and tests its site fields off them.
function breakend(
  id: string,
  pos: number,
  FILTER: string,
  ALT = 'A[ctgA:5000[',
  genotypes = ['0/1', '0/0'],
) {
  return [
    'ctgA',
    pos,
    id,
    'A',
    ALT,
    60,
    FILTER,
    'SVTYPE=BND',
    'GT',
    ...genotypes,
  ].join('\t')
}

const RECORDS = [breakend('pass', 100, 'PASS'), breakend('low', 300, 'LowQual')]

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'overlayFilters-'))
let files = 0
afterAll(() => {
  fs.rmSync(dir, { recursive: true })
})

function callsConf(display: Record<string, unknown>, lines = RECORDS) {
  // a file per call: the adapter cache keys on the path
  const vcf = path.join(dir, `${files++}.vcf`)
  fs.writeFileSync(
    vcf,
    [
      '##fileformat=VCFv4.3',
      '#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\tFORMAT\tS1\tS2',
      ...lines,
      '',
    ].join('\n'),
  )
  return {
    trackId: 'calls',
    type: 'VariantTrack',
    name: 'calls',
    assemblyNames: ['volvox'],
    adapter: {
      type: 'VcfAdapter',
      vcfLocation: { localPath: vcf, locationType: 'LocalPathLocation' },
    },
    displays: [
      {
        type: 'LinearVariantDisplay',
        displayId: 'calls-LinearVariantDisplay',
        ...display,
      },
    ],
  }
}

// each drawn junction as the names (VCF IDs) of the records behind it
async function junctionsOf(
  trackConf: Record<string, unknown>,
  // what the user does to each row's display once it opens
  act?: (display: unknown) => void,
) {
  const session = createTestSession()
  session.addAssemblyConf(assembly)
  session.addTrackConf(trackConf)
  const view = (await session.launchView('BreakpointSplitView', {
    views: [
      { assembly: 'volvox', loc: 'ctgA:1-1000' },
      { assembly: 'volvox', loc: 'ctgA:4500-5500' },
    ],
  })) as BreakpointViewModel
  view.setWidth(800)
  await when(() => view.initialized, { timeout: 20000 })
  for (const row of view.views) {
    await row.launchTrack('calls')
    act?.(row.tracks[0]!.displays[0])
  }
  await when(
    () =>
      view.views.every(row => {
        const d = row.tracks[0]?.displays[0] as {
          svgReady?: boolean
          viewportEmpty?: boolean
        }
        return !!d.svgReady && !d.viewportEmpty
      }),
    { timeout: 20000 },
  )
  return view.variantJunctionsByTrack.get('calls')!.map(c => c.map(r => r.name))
}

test('a record predicate hides the curve of the record it hides', async () => {
  expect(
    await junctionsOf(
      callsConf({ filter: [{ field: 'FILTER', equal: 'PASS' }] }),
    ),
  ).toEqual([['pass']])
}, 60000)

// The refetch read no genotype, so it had to leave the site fields out or
// find them missing and hide every breakend; the display tests them.
test('a site field hides the curves of the sites it hides', async () => {
  expect(
    await junctionsOf(
      callsConf({
        filter: [
          { field: 'FILTER', equal: 'PASS' },
          { field: 'minorAlleleFrequency', gte: 0.1 },
        ],
      }),
    ),
  ).toEqual([['pass']])
  expect(
    await junctionsOf(
      callsConf({ filter: [{ field: 'minorAlleleFrequency', gte: 0.4 }] }),
    ),
  ).toEqual([])
}, 60000)

test('a hidden records section draws no curve', async () => {
  expect(
    await junctionsOf(
      callsConf({
        records: { facet: { field: 'FILTER', hidden: ['LowQual'] } },
      }),
    ),
  ).toEqual([['pass']])
}, 60000)

// Columns keep only the sites some sample calls, as the matrix does.
test('the columns layout draws no curve for a site no sample calls', async () => {
  const features = [
    RECORDS[0]!,
    breakend('uncalled', 300, 'PASS', undefined, ['./.', './.']),
  ]
  expect(
    await junctionsOf(callsConf({ variantLayout: 'columns' }, features)),
  ).toEqual([['pass']])
  expect(await junctionsOf(callsConf({}, features))).toEqual([
    ['pass'],
    ['uncalled'],
  ])
}, 60000)

// A reciprocal pair is one junction, drawn once from both its records, and
// still drawn when the track hides one of them.
test('a breakend pair draws once, from either record shown', async () => {
  const features = [
    breakend('there', 100, 'PASS', 'A[ctgA:5000['),
    breakend('back', 5000, 'LowQual', ']ctgA:100]A'),
  ]
  expect(await junctionsOf(callsConf({}, features))).toEqual([
    ['there', 'back'],
  ])
  expect(
    await junctionsOf(
      callsConf({ filter: [{ field: 'FILTER', equal: 'LowQual' }] }, features),
    ),
  ).toEqual([['back']])
}, 60000)

// A variant track may lead with a mark display. It draws a curve for a record
// one of its marks draws, by the test its "Save track data" applies: its
// filter, dotted paths included, its hidden sections and its hidden keys.
function markConf(display: Record<string, unknown>) {
  return {
    ...callsConf({}),
    displays: [
      {
        type: 'LinearMarkDisplay',
        displayId: 'calls-LinearMarkDisplay',
        ...display,
      },
    ],
  }
}

test.each([
  [{ filter: [{ field: 'FILTER', equal: 'PASS' }] }, [['pass']]],
  [{ filter: [{ field: 'INFO.SVTYPE', equal: 'BND' }] }, [['pass'], ['low']]],
  [{ facet: { field: 'FILTER', hidden: ['LowQual'] } }, [['pass']]],
  // one instance per sample, each standing for its record
  [
    {
      transform: [{ type: 'flatten', field: 'samples', key: 'sample' }],
      rows: { field: 'sample' },
    },
    [['pass'], ['low']],
  ],
])(
  'a mark display set to %j draws the curves of the records it draws',
  async (display, expected) => {
    expect(await junctionsOf(markConf(display))).toEqual(expected)
  },
  60000,
)

// A step over the whole fetch (here a running count that a plain SNV ahead of
// the breakends takes a place in) keeps the same set for the curves as for
// the panel: counted over the breakends alone, 'low' would be second and keep
// its curve.
test('a mark display draws the curves of the records its window step keeps', async () => {
  const conf = markConf({
    marks: [
      {
        mark: 'rect',
        transform: [
          { type: 'window', frame: [null, 0], ops: [{ op: 'count', as: 'n' }] },
          { type: 'filter', expr: "jexl:get(feature,'n') <= 2" },
        ],
      },
    ],
  })
  const features = [breakend('snv', 50, 'PASS', 'G'), ...RECORDS]
  expect(
    await junctionsOf({ ...conf, adapter: callsConf({}, features).adapter }),
  ).toEqual([['pass']])
}, 60000)

test('a mark display draws no curve for a record its key hides', async () => {
  const conf = markConf({
    marks: [
      {
        mark: 'rect',
        encoding: { color: { field: 'FILTER', scale: { type: 'ordinal' } } },
      },
    ],
  })
  expect(
    await junctionsOf(conf, display => {
      ;(
        display as { toggleCategory: (f: string, v: string[]) => void }
      ).toggleCategory('FILTER', ['LowQual'])
    }),
  ).toEqual([['pass']])
}, 60000)
