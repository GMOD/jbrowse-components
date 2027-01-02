import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import Plugin from '@jbrowse/core/Plugin'
import PluginManager from '@jbrowse/core/PluginManager'
import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { BaseFeatureDataAdapter } from '@jbrowse/core/data_adapters/BaseAdapter'
import {
  READS_REFERENCE,
  clearAdapterCache,
} from '@jbrowse/core/data_adapters/dataAdapterCache'
import AdapterType from '@jbrowse/core/pluggableElementTypes/AdapterType'
import { SimpleFeature } from '@jbrowse/core/util'
import { ObservableCreate } from '@jbrowse/core/util/rxjs'
import { registerComparativeAdapters } from '@jbrowse/plugin-comparative-adapters/tables'

import CoreGetInfo from '../../../packages/core/src/rpc/methods/CoreGetInfo.ts'
import * as getFeatures from './MultiWaySyntenyDisplay/MultiWayGetFeatures.ts'
import { getMate } from './syntenyMate.ts'
import { multiwayTables } from './tables.ts'

import type { Feature } from '@jbrowse/core/util'
import type { AxisRegionArgs } from '@jbrowse/synteny-core'

function engine(capabilities: string[]) {
  class Adapters extends Plugin {
    name = 'Adapters'
    install(pluginManager: PluginManager) {
      registerComparativeAdapters(pluginManager)
    }
  }
  const pluginManager = new PluginManager([new Adapters()])
  pluginManager.createPluggableElements()
  pluginManager.configure()
  pluginManager
    .getAdapterType('PAFAdapter')
    .adapterCapabilities.push(...capabilities)
  return pluginManager
}

const SYRI = {
  adapterConfig: {
    type: 'PAFAdapter',
    pafLocation: {
      uri: pathToFileURL(path.resolve('test_data/syri/syri.paf')).href,
      locationType: 'UriLocation',
    },
  },
  anchor: {
    assemblyName: 'Col-0',
    regions: [{ refName: 'Chr1', start: 0, end: 30_427_671 }],
    width: 800,
  },
}

test('a source answering lane pairs on the anchor exports its lanes stacked by structure, as the display stacks them', async () => {
  const stacked = await multiwayTables(engine(['lanePairsOnAnchor']), SYRI)
  // densest first would read Kyo, Cvi, Sha, Eri, Ler
  expect(stacked.lanes.assembly).toEqual([
    'Col-0',
    'Kyo',
    'Eri',
    'Ler',
    'Cvi',
    'Sha',
  ])
  // such a source's ribbons join walks through shared nodes
  expect(stacked.legend.label).toContain('Same graph node, inverted')
})

test('a contig too narrow to draw beside the anchor leaves the structure order as it is', async () => {
  const paf = path.join(mkdtempSync(path.join(tmpdir(), 'narrow-')), 'n.paf')
  const lanes: [string, number, number][] = [
    ['l1', 0, 900_000],
    ['l2', 100_000, 1_000_000],
    ['l3', 0, 890_000],
    ['l4', 110_000, 1_000_000],
  ]
  writeFileSync(
    paf,
    lanes
      .map(([lane, start, end]) =>
        [
          `${lane}#1#ctg`,
          2_000_000,
          start,
          end,
          '+',
          'volvox#1#ctgA',
          1_000_000,
          start,
          end,
          end - start,
          end - start,
          60,
        ].join('\t'),
      )
      .join('\n'),
  )
  const stacked = async (ctgM: { refName: string; end: number }[]) => {
    const { lanes } = await multiwayTables(engine([]), {
      adapterConfig: {
        type: 'PAFAdapter',
        pafLocation: {
          uri: pathToFileURL(paf).href,
          locationType: 'UriLocation',
        },
      },
      anchor: {
        assemblyName: 'volvox',
        regions: [{ refName: 'ctgA', end: 1_000_000 }, ...ctgM].map(r => ({
          ...r,
          start: 0,
        })),
        width: 800,
      },
      display: { rows: { field: 'assembly', order: 'structure' } },
    })
    return lanes.assembly
  }
  const alone = await stacked([])
  expect(alone.map(lane => lane.slice(0, 2))).not.toEqual([
    'vo',
    'l1',
    'l2',
    'l3',
    'l4',
  ])
  expect(await stacked([{ refName: 'ctgM', end: 1000 }])).toEqual(alone)
})

test('with genome lanes the anchor exports first whatever rows.sort says', async () => {
  const sorted = await multiwayTables(engine(['lanePairsOnAnchor']), {
    ...SYRI,
    display: { rows: { sort: ['Kyo', 'Col-0', 'Sha'] } },
  })
  expect(sorted.lanes.assembly.slice(0, 3)).toEqual(['Col-0', 'Kyo', 'Sha'])
})

test('copy lanes export as the display draws them, rows.kept lifting the floor by any spelling', async () => {
  const copies = await multiwayTables(engine([]), {
    ...SYRI,
    display: { rows: { field: 'refName', sort: ['{Kyo}Chr1', 'Col-0'] } },
  })
  expect(copies.lanes.assembly.slice(0, 2)).toEqual(['{Kyo}Chr1', 'Col-0'])
  const kept = await multiwayTables(engine([]), {
    ...SYRI,
    display: { rows: { field: 'refName', kept: ['{Ler}chr3', '{Ler}Chr1'] } },
    laneAssemblyOf: name =>
      name === 'Ler'
        ? {
            regions: [],
            canonical: refName => (refName === 'chr3' ? 'Chr3' : refName),
          }
        : undefined,
  })
  expect(kept.lanes.assembly).toEqual(['Col-0', '{Ler}Chr1', '{Ler}Chr3'])
})

test('wheat beside barley draws its homoeologs as copy lanes and none of them as genome lanes', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'wheat-blocks-'))
  const file = (name: string, rows: (string | number)[][]) => {
    const p = path.join(dir, name)
    writeFileSync(p, `${rows.map(r => r.join('\t')).join('\n')}\n`)
    return { uri: pathToFileURL(p).href, locationType: 'UriLocation' }
  }
  const wheat = file(
    'wheat.bed',
    ['1A', '1B', '1D'].flatMap(chrom =>
      [1, 2].map(i => [chrom, i * 100, i * 100 + 50, `${chrom}g${i}`, 0, '+']),
    ),
  )
  const barley = file('barley.bed', [['1H', 100, 150, '1Hg1', 0, '+']])
  const on = (refName: string) => ({ refName, start: 0, end: 1000 })
  const tables = (
    field: 'auto' | 'assembly',
    columns = 4,
    regions = [on('1A')],
    displayedRegions = regions,
  ) =>
    multiwayTables(engine([]), {
      adapterConfig: {
        type: 'MCScanBlocksAdapter',
        mcscanBlocksLocation: file(
          `wheat${columns}.blocks`,
          [
            ['1Ag1', '1Bg1', '1Dg1', '1Hg1'],
            ['1Ag2', '1Bg2', '1Dg2', '.'],
          ].map(row => row.slice(0, columns)),
        ),
        genomeColumns: [
          { assemblyName: 'wheat', bedLocation: wheat },
          { assemblyName: 'wheat', bedLocation: wheat },
          { assemblyName: 'wheat', bedLocation: wheat },
          { assemblyName: 'barley', bedLocation: barley },
        ].slice(0, columns),
      },
      anchor: {
        assemblyName: 'wheat',
        regions,
        displayedRegions,
        width: 800,
      },
      display: { rows: { field } },
    })
  const copies = await tables('auto')
  expect(copies.lanes.assembly).toEqual([
    'wheat',
    '{wheat}1B',
    '{wheat}1D',
    '{barley}1H',
  ])
  const beside = await tables('auto', 4, [on('1A')], ['1A', '1B', '1D'].map(on))
  expect(beside.lanes.assembly.toSorted()).toEqual(
    copies.lanes.assembly.toSorted(),
  )
  expect(beside.ribbons.alignment).toHaveLength(copies.ribbons.alignment.length)
  const both = await tables('auto', 3, [on('1A'), on('1B')])
  expect(both.lanes.assembly.toSorted()).toEqual([
    'wheat',
    '{wheat}1A',
    '{wheat}1B',
    '{wheat}1D',
  ])
  const genomes = await tables('assembly')
  expect(genomes.lanes.assembly).toEqual(['wheat', 'barley'])
  expect(genomes.blocks.name).toEqual(['1Ag1', '1Hg1'])
  const alone = await tables('assembly', 3)
  expect(alone.lanes.assembly).toEqual(['wheat'])
  expect(new Set(alone.blocks.name)).toEqual(new Set(['1Ag1', '1Ag2']))
})

test('a lane whose window sits inside its deletion exports, the deletion large or small', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'deletion-paf-'))
  for (const bp of [5000, 12_000]) {
    const paf = path.join(dir, `${bp}.paf`)
    const end = 20_000 + bp
    writeFileSync(
      paf,
      `m1\t100000\t0\t20000\t+\tchr1\t1000000\t0\t${end}\t20000\t${end}\t60\tcg:Z:10000M${bp}D10000M\n`,
    )
    const { lanes } = await multiwayTables(engine([]), {
      adapterConfig: {
        type: 'PAFAdapter',
        assemblyNames: ['mate', 'anchor'],
        pafLocation: {
          uri: pathToFileURL(paf).href,
          locationType: 'UriLocation',
        },
      },
      anchor: {
        assemblyName: 'anchor',
        regions: [{ refName: 'chr1', start: 11_000, end: 12_000 }],
        width: 800,
      },
      display: { rows: { field: 'assembly' } },
    })
    expect(lanes.assembly).toEqual(['anchor', 'mate'])
  }
})

const pafAdapter = (...lines: string[]) => ({
  type: 'PAFAdapter',
  assemblyNames: ['mate', 'anchor'],
  pafLocation: {
    uri: pathToFileURL(pafOf(...lines)).href,
    locationType: 'UriLocation',
  },
})

const feetOf = ({ ribbons: r }: Awaited<ReturnType<typeof multiwayTables>>) =>
  r.kind.map((kind, i) => [
    kind,
    `${r.upperChrom[i]}:${r.upperStart[i]}-${r.upperEnd[i]}`,
    `${r.lowerChrom[i]}:${r.lowerStart[i]}-${r.lowerEnd[i]}`,
  ])

test.each([
  ['+', 'm1:12000-12000'],
  ['-', 'm1:8000-8000'],
])(
  'a skip painted across a window inside it exports at the base the %s lane has there',
  async (strand, foot) => {
    const tables = await multiwayTables(engine([]), {
      adapterConfig: pafAdapter(
        `m1\t100000\t0\t20000\t${strand}\tchr1\t1000000\t100000\t132000\t20000\t32000\t60\tcg:Z:12000M12000D8000M`,
      ),
      anchor: {
        assemblyName: 'anchor',
        regions: [{ refName: 'chr1', start: 113_000, end: 116_000 }],
        displayedRegions: [{ refName: 'chr1', start: 0, end: 1_000_000 }],
        width: 800,
      },
      display: {
        rows: { field: 'assembly' },
        ribbons: { indels: { encoding: { opacity: 1 } } },
      },
    })
    expect(feetOf(tables)).toEqual([['deletion', 'chr1:112000-117000', foot]])
  },
)

test('a ribbon of a lane stacked above the anchor is in the gutter under that lane', async () => {
  const { lanes, ribbons } = await multiwayTables(engine([]), {
    adapterConfig: pafAdapter(
      ...['p', 'q', 'r'].map(
        contig =>
          `${contig}\t100000\t0\t40000\t+\tchr1\t1000000\t0\t40000\t40000\t40000\t60\tcg:Z:40000M`,
      ),
    ),
    anchor: {
      assemblyName: 'anchor',
      regions: [{ refName: 'chr1', start: 0, end: 40_000 }],
      width: 800,
    },
    display: {
      rows: {
        field: 'refName',
        sort: ['{mate}p', '{mate}q', 'anchor', '{mate}r'],
      },
    },
  })
  expect(lanes.assembly).toEqual(['{mate}p', '{mate}q', 'anchor', '{mate}r'])
  expect(
    ribbons.gutter.map((gutter, i) => [
      gutter,
      ribbons.upperLane[i],
      ribbons.lowerLane[i],
      ribbons.bridge[i],
    ]),
  ).toEqual([
    [0, 0, 2, false],
    [1, 1, 2, false],
    [2, 2, 3, false],
  ])
})

// over 80 kb, from a source that draws each contig of a lane its row has room for
async function everyContigTables(rows: object, ...lines: string[]) {
  const pluginManager = engine(['lanePairsOnAnchor', 'headerLanes'])
  const Adapter = await pluginManager
    .getAdapterType('PAFAdapter')
    .getAdapterClass()
  const header = jest
    .spyOn(Adapter.prototype, 'getHeader')
    .mockImplementation(async () => ({
      anchorAssemblyName: 'anchor',
      lanesReadAgainstAnchor: true,
      lanesDrawEveryContig: true,
    }))
  try {
    return await multiwayTables(pluginManager, {
      adapterConfig: pafAdapter(...lines),
      anchor: {
        assemblyName: 'anchor',
        regions: [{ refName: 'chr1', start: 0, end: 80_000 }],
        width: 800,
      },
      display: { rows: { field: 'assembly', ...rows } },
    })
  } finally {
    header.mockRestore()
  }
}

test('a ribbon to the second contig on a lane names that contig, as its segment does', async () => {
  const tables = await everyContigTables(
    {},
    'p\t100000\t5000\t45000\t+\tchr1\t1000000\t0\t40000\t40000\t40000\t60\tcg:Z:40000M',
    'q\t100000\t1000\t27000\t-\tchr1\t1000000\t50000\t80000\t26000\t30000\t60\tcg:Z:10000M4000D16000M',
  )
  const { chrom, start, end } = tables.segments
  expect(chrom.map((c, i) => [c, start[i], end[i]])).toEqual([
    ['chr1', 0, 80_000],
    ['p', 5000, 45_000],
    ['q', 1000, 27_000],
  ])
  expect(feetOf(tables)).toEqual([
    ['skips', 'chr1:60000-64000', 'q:17000-17000'],
    ['match', 'chr1:0-40000', 'p:5000-45000'],
    ['match', 'chr1:50000-60000', 'q:27000-17000'],
    ['match', 'chr1:64000-80000', 'q:17000-1000'],
  ])
})

test('a contig with two skips, another past it, draws both and all it aligns, and a lane at a span is as it was', async () => {
  const at = async (rows: object) => {
    const { ribbons: r } = await everyContigTables(
      rows,
      'p\t100000\t0\t40000\t+\tchr1\t1000000\t0\t64000\t40000\t64000\t60\tcg:Z:20000M12000D12000M12000D8000M',
      'q\t100000\t1000\t11000\t+\tchr1\t1000000\t70000\t80000\t10000\t10000\t60\tcg:Z:10000M',
    )
    return r.kind.map((kind, i) => [
      kind,
      [r.upperX1[i], r.upperX2[i]].map(x => Math.round(x!)),
      [r.lowerX1[i], r.lowerX2[i]].map(x => Math.round(x!)),
    ])
  }
  expect(await at({})).toEqual([
    ['skips', [200, 320], [200, 320]],
    ['skips', [440, 560], [440, 560]],
    ['match', [0, 200], [0, 200]],
    ['match', [320, 440], [320, 440]],
    ['match', [560, 640], [560, 640]],
    ['match', [700, 800], [700, 800]],
  ])
  expect(await at({ spans: { mate: 'p:1-80000' } })).toEqual([
    ['skips', [200, 320], [200, 200]],
    ['skips', [440, 560], [320, 320]],
    ['match', [0, 200], [0, 200]],
    ['match', [320, 440], [200, 320]],
    ['match', [560, 640], [320, 400]],
  ])
})

test('a piece lane rows.kept names exports though the export names its pieces afresh', async () => {
  const pieces = await multiwayTables(engine([]), {
    ...SYRI,
    display: { rows: { field: 'piece', kept: ['{Kyo}Chr1[1]'] } },
  })
  const [anchor, ...lanes] = pieces.lanes.assembly
  expect(anchor).toBe('Col-0')
  expect(lanes.length).toBeGreaterThan(0)
  for (const lane of lanes) {
    expect(lane).toMatch(/^\{Kyo\}Chr1\[\d+\]$/)
  }
})

test('a piece the reader hid or flipped exports so though its first base lies outside the window', async () => {
  const at = (start: number, end: number, extra: object = {}) =>
    multiwayTables(engine(['lanePairsOnAnchor']), {
      ...SYRI,
      anchor: {
        ...SYRI.anchor,
        regions: [{ refName: 'Chr1', start, end }],
      },
      display: { rows: { field: 'piece' as const, kept: ['Kyo'] } },
      ...extra,
    })
  const near = await at(1_000_000, 1_200_000)
  const lane = near.lanes.assembly[1]!
  const far = await at(5_000_000, 5_200_000)
  expect(far.lanes.assembly).toHaveLength(2)
  expect(far.lanes.assembly).not.toContain(lane)
  const hidden = await at(5_000_000, 5_200_000, { hidden: [lane] })
  expect(hidden.lanes.assembly).toEqual(['Col-0'])
  const flipped = await at(5_000_000, 5_200_000, {
    pins: [{ lane, refName: 'Chr1', flipped: !far.lanes.flipped[1] }],
  })
  expect(flipped.lanes.flipped[1]).toBe(!far.lanes.flipped[1])
})

test('a reference-anchored file not declaring lane pairs on the anchor fails the export naming the missing pair', async () => {
  await expect(multiwayTables(engine([]), SYRI)).rejects.toThrow(
    /no alignments between "Eri" and "Ler"/,
  )
})

test('a star file, every genome aligned to the anchor alone, exports each lane against the anchor, fetching no lane pairs', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'star-paf-'))
  const starPaf = path.join(dir, 'star.paf')
  writeFileSync(
    starPaf,
    readFileSync(path.resolve('test_data/syri/syri.paf'), 'utf8')
      .split('\n')
      .filter(line => line.split('\t')[5]?.startsWith('Col-0#'))
      .join('\n'),
  )
  const fetches = jest.spyOn(getFeatures, 'executeMultiWayFeatures')
  try {
    const tables = await multiwayTables(engine([]), {
      ...SYRI,
      adapterConfig: {
        ...SYRI.adapterConfig,
        pafLocation: {
          uri: pathToFileURL(starPaf).href,
          locationType: 'UriLocation',
        },
      },
    })
    expect(new Set(tables.lanes.assembly)).toEqual(
      new Set(['Col-0', 'Cvi', 'Eri', 'Kyo', 'Ler', 'Sha']),
    )
    expect(
      fetches.mock.calls.map(([args]) => args.opts?.targetAssemblyName),
    ).toEqual(fetches.mock.calls.map(() => undefined))
  } finally {
    fetches.mockRestore()
  }
})

test('a track of more lanes than its height fits exports every lane', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'many-lane-paf-'))
  const manyPaf = path.join(dir, 'many.paf')
  const lerLines = readFileSync(path.resolve('test_data/syri/syri.paf'), 'utf8')
    .split('\n')
    .filter(line => line.startsWith('Ler#'))
  const lanes = Array.from({ length: 12 }, (_, i) => `L${i}`)
  writeFileSync(
    manyPaf,
    lanes
      .flatMap(lane => lerLines.map(line => line.replace(/^Ler#/, `${lane}#`)))
      .join('\n'),
  )
  const tables = await multiwayTables(engine([]), {
    ...SYRI,
    adapterConfig: {
      ...SYRI.adapterConfig,
      pafLocation: {
        uri: pathToFileURL(manyPaf).href,
        locationType: 'UriLocation',
      },
    },
    display: { height: 120 },
  })
  expect(new Set(tables.lanes.assembly)).toEqual(new Set(['Col-0', ...lanes]))
})

test('the exported ribbon key names the repeat color only where a ribbon draws an array record', async () => {
  const keyOf = async (arrayMate?: string) => {
    const real = getFeatures.executeMultiWayFeatures
    const spy = jest
      .spyOn(getFeatures, 'executeMultiWayFeatures')
      .mockImplementation(async args => {
        const features = await real(args)
        const at = features.findIndex(
          f => getMate(f)?.assemblyName === arrayMate,
        )
        return args.opts?.targetAssemblyName === undefined
          ? features.map((f, i) =>
              i === at
                ? new SimpleFeature({ ...f.toJSON(), type: 'array' })
                : f,
            )
          : features
      })
    try {
      const { legend } = await multiwayTables(engine(['lanePairsOnAnchor']), {
        ...SYRI,
        display: { rows: { sort: ['Kyo'] } },
      })
      return legend.label
    } finally {
      spy.mockRestore()
    }
  }
  // Kyo is the lane under the anchor; no gutter draws the anchor's own records
  // of a lane further down
  expect(await keyOf('Kyo')).toContain('Repeat, copies not paired')
  expect(await keyOf('Sha')).not.toContain('Repeat, copies not paired')
  expect(await keyOf()).not.toContain('Repeat, copies not paired')
})

test('the exported ribbon key names a value only the records between two lower lanes have', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'lane-pair-paf-'))
  const paf = path.join(dir, 'pairs.paf')
  const line = (query: string, target: string, kind: string) =>
    `${query}\t1000\t0\t1000\t+\t${target}\t1000\t0\t1000\t1000\t1000\t60\tkd:Z:${kind}`
  writeFileSync(
    paf,
    `${[line('B#1#c', 'A#1#c', 'first'), line('C#1#c', 'B#1#c', 'lower')].join(
      '\n',
    )}\n`,
  )
  const { legend, ribbons } = await multiwayTables(engine([]), {
    adapterConfig: {
      type: 'PAFAdapter',
      assemblyNames: ['A', 'B', 'C'],
      attributeColumns: ['kd'],
      pafLocation: {
        uri: pathToFileURL(paf).href,
        locationType: 'UriLocation',
      },
    },
    anchor: {
      assemblyName: 'A',
      regions: [{ refName: 'c', start: 0, end: 1000 }],
      width: 800,
    },
    display: {
      rows: {
        kept: ['B', 'C'],
        spans: { A: 'c:1-1000', B: 'c:1-1000', C: 'c:1-1000' },
      },
      ribbons: {
        encoding: {
          color: {
            field: 'kd',
            scale: {
              type: 'ordinal',
              domain: ['first', 'lower'],
              range: ['#ff0000', '#0000ff'],
            },
          },
        },
      },
    },
  })
  expect(ribbons.color).toEqual(['#ff0000', '#0000ff'])
  expect(legend.label.slice(0, 2)).toEqual(['first', 'lower'])
})

test('a failed lane-pair fetch fails the export instead of reading as no alignments', async () => {
  const real = getFeatures.executeMultiWayFeatures
  const spy = jest
    .spyOn(getFeatures, 'executeMultiWayFeatures')
    .mockImplementation(async args => {
      if (args.opts?.targetAssemblyName !== undefined) {
        throw new Error('pair fetch failed')
      }
      return real(args)
    })
  try {
    await expect(
      multiwayTables(engine(['lanePairsOnAnchor']), SYRI),
    ).rejects.toThrow('pair fetch failed')
  } finally {
    spy.mockRestore()
  }
})

test('a header that reads lanes against the anchor only when asked exports each lane against the anchor, fetching no lane pairs', async () => {
  const pluginManager = engine(['lanePairsOnAnchor', 'headerLanes'])
  const Adapter = await pluginManager
    .getAdapterType('PAFAdapter')
    .getAdapterClass()
  const header = jest
    .spyOn(Adapter.prototype, 'getHeader')
    .mockImplementation(async opts => ({
      anchorAssemblyName: 'Col-0',
      ...(typeof opts === 'object' &&
      opts !== null &&
      'readsLanesAgainstAnchor' in opts
        ? { lanesReadAgainstAnchor: opts.readsLanesAgainstAnchor }
        : {}),
    }))
  const real = getFeatures.executeMultiWayFeatures
  const fetches = jest
    .spyOn(getFeatures, 'executeMultiWayFeatures')
    .mockImplementation(args => real(args))
  try {
    const tables = await multiwayTables(pluginManager, SYRI)
    expect(tables.lanes.assembly[0]).toBe('Col-0')
    expect(tables.lanes.assembly.length).toBeGreaterThan(1)
    expect(
      fetches.mock.calls.map(([args]) => [
        args.opts?.targetAssemblyName,
        args.opts?.readsLanesAgainstAnchor,
      ]),
    ).toEqual(fetches.mock.calls.map(() => [undefined, true]))
  } finally {
    header.mockRestore()
    fetches.mockRestore()
  }
})

test('a graph source’s indel rows say what a walk does, in the color painted, where an alignment’s say deletion and insertion', async () => {
  const kinds = async (graph: boolean, ...more: string[]) => {
    const pluginManager = engine(graph ? ['lanePairsOnAnchor'] : [])
    const { ribbons } = await multiwayTables(pluginManager, {
      ...twoGenomes({
        rows: { field: 'assembly' },
        ribbons: { indels: { encoding: { opacity: 1 } } },
      }),
      adapterConfig: {
        type: 'PAFAdapter',
        assemblyNames: ['mate', 'anchor'],
        pafLocation: {
          uri: pathToFileURL(
            pafOf(
              'm1\t20000\t0\t18000\t+\tchr1\t1000000\t0\t17000\t15000\t20000\t60\tcg:Z:5000M2000D5000M3000I5000M',
              ...more,
            ),
          ).href,
          locationType: 'UriLocation',
        },
      },
    })
    return new Map(
      ribbons.kind.map((kind, i) => [
        kind,
        [ribbons.color[i], ribbons.alpha[i]],
      ]),
    )
  }
  const graph = await kinds(true)
  expect([...graph.keys()].sort()).toEqual(['adds', 'match', 'skips'])
  // #a020f0 and #ffff00 at the ribbons' 0.3 over white, drawn opaque
  expect(graph.get('skips')).toEqual(['#e2bcfa', 1])
  expect(graph.get('adds')).toEqual(['#ffffb2', 1])
  const alignment = ['deletion', 'insertion', 'match']
  expect([...(await kinds(false)).keys()].sort()).toEqual(alignment)
  // what another contig pairs is no skip of the genome's, and still a deletion
  const other =
    'm2\t9000\t0\t9000\t+\tchr1\t1000000\t1000\t10000\t9000\t9000\t60\tcg:Z:9000M'
  expect([...(await kinds(true, other)).keys()].sort()).toEqual([
    'adds',
    'match',
  ])
  expect([...(await kinds(false, other)).keys()].sort()).toEqual(alignment)
})

test('an indel long enough to cut a record at has its rows, as the picture has its shapes', async () => {
  const { ribbons } = await multiwayTables(engine([]), {
    ...twoGenomes({ ribbons: { indels: { encoding: { opacity: 1 } } } }),
    adapterConfig: {
      type: 'PAFAdapter',
      assemblyNames: ['mate', 'anchor'],
      pafLocation: {
        uri: pathToFileURL(
          pafOf(
            'm1\t20000\t0\t13000\t+\tchr1\t1000000\t0\t22000\t10000\t25000\t60\tcg:Z:5000M12000D3000I5000M',
          ),
        ).href,
        locationType: 'UriLocation',
      },
    },
  })
  expect([...ribbons.kind].sort()).toEqual([
    'deletion',
    'insertion',
    'match',
    'match',
  ])
})

test('and one between two lower lanes has its row', async () => {
  const paf = pafOf(
    'B#1#c\t22000\t0\t22000\t+\tA#1#c\t22000\t0\t22000\t22000\t22000\t60\tcg:Z:22000M',
    'C#1#c\t10000\t0\t10000\t+\tB#1#c\t22000\t0\t22000\t10000\t22000\t60\tcg:Z:5000M12000D5000M',
  )
  const { ribbons } = await multiwayTables(engine([]), {
    adapterConfig: {
      type: 'PAFAdapter',
      assemblyNames: ['A', 'B', 'C'],
      pafLocation: {
        uri: pathToFileURL(paf).href,
        locationType: 'UriLocation',
      },
    },
    anchor: {
      assemblyName: 'A',
      regions: [{ refName: 'c', start: 0, end: 22_000 }],
      width: 800,
    },
    display: {
      rows: {
        kept: ['B', 'C'],
        spans: { A: 'c:1-22000', B: 'c:1-22000', C: 'c:1-10000' },
      },
      ribbons: { indels: { encoding: { opacity: 1 } } },
    },
  })
  expect(
    ribbons.kind.map((kind, i) => [kind, ribbons.gutter[i]]),
  ).toContainEqual(['deletion', 1])
})

function pafOf(...lines: string[]) {
  const paf = path.join(mkdtempSync(path.join(tmpdir(), 'paf-')), 'records.paf')
  writeFileSync(paf, `${lines.join('\n')}\n`)
  return paf
}

test('an adapter that reads the reference has it from the tables as from the display, and answers both the same records', async () => {
  const sequence = { type: 'AnchorSequenceAdapter' }
  // skips 6 kb, which it leaves out where it can see that they are N
  let built = 0
  class CutAtNAdapter extends BaseFeatureDataAdapter {
    constructor(...args: ConstructorParameters<typeof BaseFeatureDataAdapter>) {
      super(...args)
      built++
    }

    async getRefNames() {
      return ['chr1']
    }

    getFeatures() {
      return ObservableCreate<Feature>(observer => {
        const record = (start: number, end: number, CIGAR: string) => {
          const bp = CIGAR.includes('D') ? end - start - 6000 : end - start
          const mateStart = start > 0 ? 5000 : 0
          observer.next(
            new SimpleFeature({
              uniqueId: `r${start}-${end}`,
              refName: 'chr1',
              assemblyName: 'anchor',
              start,
              end,
              strand: 1,
              CIGAR,
              mate: {
                assemblyName: 'mate',
                refName: 'm1',
                start: mateStart,
                end: mateStart + bp,
              },
            }),
          )
        }
        if (this.sequenceAdapterConfig?.type === sequence.type) {
          record(0, 5000, '5000M')
          record(11_000, 20_000, '9000M')
        } else {
          record(0, 20_000, '5000M6000D9000M')
        }
        observer.complete()
      })
    }
  }
  const pluginManagerOf = (capabilities: string[]) => {
    const pluginManager = new PluginManager()
    pluginManager.addAdapterType(
      () =>
        new AdapterType({
          name: 'CutAtNAdapter',
          configSchema: ConfigurationSchema(
            'CutAtNAdapter',
            {},
            { explicitlyTyped: true },
          ),
          getAdapterClass: () => Promise.resolve(CutAtNAdapter),
          adapterCapabilities: capabilities,
        }),
    )
    pluginManager.createPluggableElements()
    pluginManager.configure()
    return pluginManager
  }
  const { anchor } = twoGenomes()
  const adapterConfig = { type: 'CutAtNAdapter' }
  const fetches = jest.spyOn(getFeatures, 'executeMultiWayFeatures')
  const spansOf = async (capabilities: string[]) => {
    clearAdapterCache()
    built = 0
    fetches.mockClear()
    const pluginManager = pluginManagerOf(capabilities)
    const { alignments } = await multiwayTables(pluginManager, {
      adapterConfig,
      anchor,
      laneAssemblyOf: name =>
        name === 'anchor'
          ? {
              regions: [],
              canonical: refName => refName,
              sequenceAdapter: sequence,
            }
          : undefined,
    })
    const exported = alignments.start.map((start, i) => [
      start,
      alignments.end[i],
    ])
    // the display's call, its reference attached as the session holds it
    const assembly = {
      name: 'anchor',
      getRefNamesForAdapter: async () => ({ refNameMap: {} }),
      getSeqAdapterRefName: (refName: string) => refName,
    }
    pluginManager.rootModel = {
      session: {
        assemblyManager: {
          requireAssembly: async () => assembly,
          getCanonicalAssemblyName: (name: string) => name,
          confByName: new Map([
            [
              'anchor',
              { sequence: { adapter: anchorSequenceConf(sequence.type) } },
            ],
          ]),
        },
      },
    } as unknown as typeof pluginManager.rootModel
    const builtByTables = built
    clearAdapterCache()
    built = 0
    const header = new CoreGetInfo(pluginManager)
    await header.execute(
      (await header.serializeArguments({
        sessionId: 'display',
        adapterConfig,
        assemblyName: 'anchor',
      })) as unknown as Parameters<typeof header.execute>[0],
    )
    const method = new getFeatures.default(pluginManager)
    const { features } = await method.deserializeReturn(
      await method.execute(
        (await method.serializeArguments({
          sessionId: 'display',
          adapterConfig,
          regions: fetches.mock.calls[0]![0].regions,
        })) as unknown as Parameters<typeof method.execute>[0],
      ),
    )
    const drawn = features.map(f => [f.get('start'), f.get('end')])
    // the header and the records from one instance, whichever asks
    expect([builtByTables, built]).toEqual([1, 1])
    return { exported, drawn }
  }
  try {
    const cut = [
      [0, 5000],
      [11_000, 20_000],
    ]
    expect(await spansOf([READS_REFERENCE])).toEqual({
      exported: cut,
      drawn: cut,
    })
    expect(await spansOf([])).toEqual({
      exported: [[0, 20_000]],
      drawn: [[0, 20_000]],
    })
  } finally {
    fetches.mockRestore()
  }
})

function anchorSequenceConf(name: string) {
  return ConfigurationSchema(name, {}, { explicitlyTyped: true }).create({
    type: name,
  })
}

// a mate genome holding two copies of the window, on m1 and m2
function twoGenomes(
  display: Parameters<typeof multiwayTables>[1]['display'] = {},
  assemblyNames = ['mate', 'anchor'],
) {
  const paf = path.join(mkdtempSync(path.join(tmpdir(), 'two-')), 'two.paf')
  writeFileSync(
    paf,
    [
      'm1\t100000\t0\t20000\t+\tchr1\t1000000\t0\t20000\t20000\t20000\t60\tcg:Z:20000M',
      'm2\t100000\t0\t12000\t+\tchr1\t1000000\t2000\t14000\t12000\t12000\t60\tcg:Z:12000M',
      '',
    ].join('\n'),
  )
  return {
    adapterConfig: {
      type: 'PAFAdapter',
      assemblyNames,
      pafLocation: {
        uri: pathToFileURL(paf).href,
        locationType: 'UriLocation',
      },
    },
    anchor: {
      assemblyName: 'anchor',
      regions: [{ refName: 'chr1', start: 0, end: 20_000 }],
      width: 800,
    },
    display,
  }
}

test('a span naming the one mate genome exports that genome as one lane, its blocks on it', async () => {
  const copies = await multiwayTables(engine([]), twoGenomes())
  expect(copies.lanes.assembly).toEqual(['anchor', '{mate}m1', '{mate}m2'])
  const spanned = await multiwayTables(
    engine([]),
    twoGenomes({ rows: { spans: { mate: 'm1:5,001-9,000' } } }),
  )
  expect(spanned.lanes.assembly).toEqual(['anchor', 'mate'])
  expect(spanned.lanes.chrom).toEqual(['chr1', 'm1'])
  expect(spanned.blocks.lane).toContain(1)
})

test('the one mate a track lists exports its copies, whatever other lanes its source declares', async () => {
  const pluginManager = engine(['headerLanes'])
  const Adapter = await pluginManager
    .getAdapterType('PAFAdapter')
    .getAdapterClass()
  const header = jest
    .spyOn(Adapter.prototype, 'getHeader')
    .mockImplementation(async () => ({
      lanes: [{ name: 'mate' }, { name: 'other' }],
    }))
  try {
    const { lanes } = await multiwayTables(pluginManager, twoGenomes())
    expect(lanes.assembly).toEqual(['anchor', '{mate}m1', '{mate}m2'])
  } finally {
    header.mockRestore()
  }
})

test("a source's block runs to its last pair in the region, though the lane draws that pair past its edge", async () => {
  // the last pair is far along the mate, so the lane's frame leaves it out
  const pairs = Array.from({ length: 30 }, (_, i) =>
    i === 29 ? [380_000, 2_000_000] : [i * 10_000, 1_000_000 + i * 10_000],
  ).flatMap(([start, mateStart], i) =>
    ['Kyo', 'Ler'].map(
      assemblyName =>
        new SimpleFeature({
          uniqueId: `${assemblyName}${i}`,
          name: `g${i}`,
          assemblyName: 'Col-0',
          refName: 'Chr1',
          start: start!,
          end: start! + 5000,
          strand: 1,
          ...(assemblyName === 'Ler'
            ? {
                block: 'b0',
                blockStart: 0,
                blockEnd: 900_000,
                blockMateStart: 1_000_000,
                blockMateEnd: 2_600_000,
                blockStrand: 1,
              }
            : {}),
          mate: {
            assemblyName,
            refName: 'Chr1',
            start: mateStart!,
            end: mateStart! + 5000,
          },
        }),
    ),
  )
  const spy = jest
    .spyOn(getFeatures, 'executeMultiWayFeatures')
    .mockImplementation(async () => pairs)
  try {
    const { ribbons } = await multiwayTables(engine([]), {
      ...SYRI,
      anchor: {
        ...SYRI.anchor,
        regions: [{ refName: 'Chr1', start: 0, end: 400_000 }],
      },
      display: { rows: { sort: ['Ler'] } },
    })
    const band = ribbons.group.findIndex(group => group.startsWith('block:'))
    expect(ribbons.upperEnd[band]).toBe(385_000)
  } finally {
    spy.mockRestore()
  }
})

test('the rows settings the display warns of come back as warnings, and so do lane tracks', async () => {
  const warningsOf = async (
    display: Parameters<typeof twoGenomes>[0],
    names?: string[],
  ) => (await multiwayTables(engine([]), twoGenomes(display, names))).warnings
  expect(await warningsOf({})).toEqual([])
  expect(
    await warningsOf({
      rows: {
        tree: '((mate,anchor',
        spans: { mate: 'junk', maate: 'm1:1-100' },
      },
    }),
  ).toEqual([
    expect.stringContaining('rows.tree does not read as newick'),
    'rows.spans.mate: "junk" needs a start and an end, as in chr1:1,001-2,000',
    'rows.spans.maate: no assembly, and no lane of this track, is named maate',
  ])
  expect(
    await warningsOf({ rows: { spans: { anchor: 'chr9:1-100' } } }),
  ).toEqual([
    "rows.spans: the anchor's span on chr9 is in no displayed region, so the spanned rows draw nothing here",
  ])
  expect(
    await warningsOf({
      ribbons: { filter: [{ field: 'noSuchField', gte: 0.5 }] },
    }),
  ).toEqual([expect.stringContaining('The filter tests "noSuchField"')])
  const laneTracks: object = { laneTracks: [{ name: 'GC' }] }
  expect(await warningsOf(laneTracks)).toEqual([
    expect.stringMatching(/^laneTracks: /),
  ])
})

test('a span names a genome of the file its config does not list, though no alignment here places it', async () => {
  const { warnings, lanes } = await multiwayTables(
    engine(['lanePairsOnAnchor']),
    {
      ...SYRI,
      anchor: {
        ...SYRI.anchor,
        regions: [{ refName: 'Chr1', start: 1, end: 2 }],
      },
      display: { rows: { spans: { Ler: 'Chr1:1-100' } } },
    },
  )
  expect(lanes.assembly).toContain('Ler')
  expect(warnings).toEqual([])
})

test('a misspelled span is named over a source declaring its lanes too', async () => {
  const { warnings } = await multiwayTables(
    engine(['headerLanes']),
    twoGenomes({ rows: { spans: { maate: 'm1:1-100' } } }),
  )
  expect(warnings).toEqual([
    'rows.spans.maate: no assembly, and no lane of this track, is named maate',
  ])
})

test("each lane's color comes back, its own or its genome's", async () => {
  const { lanes } = await multiwayTables(
    engine([]),
    twoGenomes({ rows: { colors: { mate: 'red', '{mate}m2': 'blue' } } }),
  )
  expect(lanes.assembly).toEqual(['anchor', '{mate}m1', '{mate}m2'])
  expect(lanes.color).toEqual([null, 'red', 'blue'])
})

test('a lane keeps its hole on a reversed region whatever way the regions beside it face', async () => {
  const chr1 = { refName: 'chr1', start: 0, end: 100_000, reversed: true }
  const chr2 = { refName: 'chr2', start: 0, end: 100_000 }
  const drawn = async (
    regions: AxisRegionArgs[],
    displayedRegions = regions,
  ) => {
    const { lanes, segments } = await multiwayTables(engine([]), {
      adapterConfig: pafAdapter(
        ...['1', '2'].map(
          n =>
            `m${n}\t80000\t0\t80000\t+\tchr${n}\t100000\t0\t100000\t80000\t100000\t60\tcg:Z:30000M20000D50000M`,
        ),
      ),
      anchor: {
        assemblyName: 'anchor',
        regions,
        displayedRegions,
        width: regions.length * 1000,
      },
    })
    return segments.lane.map((lane, i) => [
      lanes.assembly[lane],
      segments.x1[i],
      segments.x2[i],
    ])
  }
  const m1 = [
    ['{mate}m1', 1000, 700],
    ['{mate}m1', 500, 0],
  ]
  const m2 = [
    ['{mate}m2', 1000, 1300],
    ['{mate}m2', 1500, 2000],
  ]
  const mates = (rows: unknown[][]) =>
    rows.filter(([lane]) => lane !== 'anchor')
  expect(mates(await drawn([chr1]))).toEqual(m1)
  expect(mates(await drawn([chr1], [chr1, chr2]))).toEqual(m1)
  expect(mates(await drawn([chr1, chr2]))).toEqual([...m1, ...m2])
})
