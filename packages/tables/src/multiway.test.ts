import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import * as adapterCache from '@jbrowse/core/data_adapters/dataAdapterCache'
import { NO_VALUE_LABEL } from '@jbrowse/core/util/categoricalField'
import { cssColorToHex } from '@jbrowse/core/util/colorBits'
import { bandGroundColor, legendChipColor } from '@jbrowse/synteny-core'

import * as getFeatures from '../../../plugins/linear-comparative-view/src/MultiWaySyntenyDisplay/MultiWayGetFeatures.ts'
import { RIBBON_OPACITY } from '../../../plugins/linear-comparative-view/src/MultiWaySyntenyDisplay/ribbonPaint.ts'
import { createTablesEngine } from './index.ts'
import { ALL_VS_ALL, GENE_BLOCKS, STAR, SYRI } from './synteny.fixture.ts'

const keyChip = (color: string) =>
  cssColorToHex(legendChipColor(color, RIBBON_OPACITY, bandGroundColor()))

const engine = createTablesEngine()

function columnsAgree(table: Record<string, unknown[]>) {
  expect(new Set(Object.values(table).map(c => c.length)).size).toBe(1)
}

function rowsOf<T extends Record<string, unknown[]>>(
  table: T,
  where: number[],
) {
  return where.map(i =>
    Object.fromEntries(Object.entries(table).map(([k, v]) => [k, v[i]])),
  )
}

const column = (table: object, name: string) =>
  (table as Record<string, unknown[]>)[name]!

function indexes<T>(values: T[], test: (v: T) => boolean) {
  return values.flatMap((v, i) => (test(v) ? [i] : []))
}

const fasta = (name: string) => ({
  name,
  uri: pathToFileURL(path.resolve(`test_data/volvox/${name}.fa`)).href,
})

test('an all-vs-all PAF stacks a lane per genome, with ribbons down each gutter', async () => {
  const t = await engine.multiway(ALL_VS_ALL)
  for (const table of [t.lanes, t.segments, t.holes, t.blocks, t.ribbons]) {
    columnsAgree(table)
  }
  columnsAgree(t.alignments)
  expect(t.lanes.assembly).toEqual(['volvox', 'volvox_ins', 'volvox_del'])
  expect(t.lanes.anchor).toEqual([true, false, false])
  expect(t.lanes.chrom).toEqual(['ctgA', 'ctgA', 'ctgA'])
  expect(t.lanes.flipped).toEqual([false, false, false])
  expect(t.rowsVsAnchor).toBe(false)
  expect(t.tickInterval).toBe(10_000)
  expect(t.segments.start[0]).toBe(0)
  expect(t.segments.end[0]).toBe(50_001)
  expect(t.segments.x2[0]).toBe(800)

  expect(new Set(t.ribbons.gutter)).toEqual(new Set([0, 1]))
  expect(t.height).toBe(240)
  for (let i = 0; i < t.ribbons.gutter.length; i++) {
    const upper = t.ribbons.upperLane[i]!
    const lower = t.ribbons.lowerLane[i]!
    expect(upper).toBe(t.ribbons.gutter[i])
    expect(lower).toBe(t.ribbons.gutter[i]! + 1)
    expect(t.ribbons.yTop[i]).toBe(t.lanes.yBottom[upper])
    expect(t.ribbons.yBottom[i]).toBe(t.lanes.yTop[lower])
  }
  const tall = await engine.multiway({
    ...ALL_VS_ALL,
    display: { height: 900 },
  })
  expect(tall.height).toBe(900)
  expect(tall.lanes.yTop[2]).toBeGreaterThan(t.lanes.yTop[2]! * 3)
  const first = rowsOf(
    t.ribbons,
    indexes(t.ribbons.gutter, g => g === 0),
  )
  expect(first.map(r => [r.upperStart, r.upperEnd])).toEqual([
    [0, 31_198],
    [31_198, 50_001],
  ])
  expect(first.map(r => [r.lowerStart, r.lowerEnd])).toEqual([
    [0, 31_198],
    [35_998, 54_801],
  ])
  const second = rowsOf(
    t.ribbons,
    indexes(t.ribbons.gutter, g => g === 1),
  )
  expect(second.map(r => [r.upperStart, r.upperEnd])).toEqual([
    [0, 28_498],
    [38_158, 54_801],
  ])
  expect(second.map(r => r.lowerChrom)).toEqual(['ctgA', 'ctgA'])
  expect(new Set(t.ribbons.color)).toEqual(new Set(['#ff6347']))
  expect(t.ribbons.alpha[0]).toBeCloseTo(0.3, 2)

  const linked =
    t.ribbons.alignment[indexes(t.ribbons.gutter, g => g === 1)[0]!]!
  expect(t.alignments.assembly[linked]).toBe('volvox_ins')
  expect(t.alignments.mateAssembly[linked]).toBe('volvox_del')
  expect(column(t.alignments, 'identity')[linked]).toBe(1)
  expect(t.legend.label).toEqual([
    'Same orientation as lane above',
    'Lane sequence',
  ])
  expect(t.legendAlpha).toBe(1)
})

test('each segment, block and ribbon foot names the anchor region it is drawn on, in the order the regions are given', async () => {
  const early = { refName: 'ctgA', start: 0, end: 10_000 }
  const late = { refName: 'ctgA', start: 25_000, end: 50_001 }
  for (const regions of [
    [early, late],
    [late, early],
  ]) {
    const t = await engine.multiway({
      ...ALL_VS_ALL,
      anchor: { ...ALL_VS_ALL.anchor, regions },
    })
    const holds = (region: number, start: number, end: number) =>
      regions[region]!.start <= Math.min(start, end) &&
      Math.max(start, end) <= regions[region]!.end
    const onAnchor = (lanes: number[]) => indexes(lanes, lane => lane === 0)
    const offAnchor = (lanes: number[]) => indexes(lanes, lane => lane > 0)

    expect(onAnchor(t.segments.lane).map(i => t.segments.region[i])).toEqual([
      0, 1,
    ])
    const blocks = onAnchor(t.blocks.lane)
    expect(new Set(blocks.map(i => t.blocks.region[i]))).toEqual(
      new Set([0, 1]),
    )
    for (const i of blocks) {
      expect(
        holds(t.blocks.region[i]!, t.blocks.start[i]!, t.blocks.end[i]!),
      ).toBe(true)
    }
    const feet = onAnchor(t.ribbons.upperLane)
    expect(feet.length).toBeGreaterThan(0)
    for (const i of feet) {
      expect(
        holds(
          t.ribbons.upperRegion[i]!,
          t.ribbons.upperStart[i]!,
          t.ribbons.upperEnd[i]!,
        ),
      ).toBe(true)
    }
    expect(
      new Set([
        ...offAnchor(t.segments.lane).map(i => t.segments.region[i]),
        ...offAnchor(t.blocks.lane).map(i => t.blocks.region[i]),
        ...offAnchor(t.ribbons.upperLane).map(i => t.ribbons.upperRegion[i]),
        ...t.ribbons.lowerRegion,
      ]),
    ).toEqual(new Set([0]))
  }
  const crossing = await engine.multiway({
    ...ALL_VS_ALL,
    anchor: { ...ALL_VS_ALL.anchor, regions: [early, late] },
  })
  expect(new Set(crossing.ribbons.upperRegion)).toEqual(new Set([0, 1]))
})

test("a reversed anchor region's segment puts each base where its blocks and ribbon feet do", async () => {
  const {
    segments: s,
    blocks: b,
    ribbons: r,
  } = await engine.multiway({
    ...ALL_VS_ALL,
    anchor: {
      ...ALL_VS_ALL.anchor,
      regions: [{ refName: 'ctgA', start: 0, end: 50_001, reversed: true }],
    },
  })
  const k = s.lane.indexOf(0)
  const xOf = (bp: number) =>
    s.x1[k]! +
    ((bp - s.start[k]!) / (s.end[k]! - s.start[k]!)) * (s.x2[k]! - s.x1[k]!)
  expect([s.x1[k], s.x2[k]]).toEqual([800, 0])
  for (const i of indexes(b.lane, lane => lane === 0)) {
    expect(xOf(b.start[i]!)).toBeCloseTo(b.x1[i]!, 3)
    expect(xOf(b.end[i]!)).toBeCloseTo(b.x2[i]!, 3)
  }
  const feet = indexes(r.upperLane, lane => lane === 0)
  expect(feet.length).toBeGreaterThan(0)
  for (const i of feet) {
    expect(xOf(r.upperStart[i]!)).toBeCloseTo(r.upperX1[i]!, 3)
    expect(xOf(r.upperEnd[i]!)).toBeCloseTo(r.upperX2[i]!, 3)
  }
})

test("a lane's line stops at what it places, and at the end of its contig where its genome is given", async () => {
  const given = await engine.multiway({
    ...ALL_VS_ALL,
    assemblies: [fasta('volvox_del'), fasta('volvox_ins')],
  })
  const bare = await engine.multiway(ALL_VS_ALL)
  const del = (t: typeof bare) => indexes(t.segments.lane, l => l === 2)
  expect(del(bare).map(i => bare.segments.end[i])).toEqual([45_141])
  expect(del(given).map(i => given.segments.end[i])).toEqual([45_141])
  expect(given.segments.x2[del(given)[0]!]).toBeLessThan(800)
  await expect(
    engine.multiway({ ...ALL_VS_ALL, assemblies: [{ uri: 'x.fa' }] }),
  ).rejects.toThrow('each of assemblies names its genome in name')
})

test('an anchor locus through its genome is a window into its contig: blocks and ribbons reach past it, for the host to clip', async () => {
  const width = 800
  const locus = { refName: 'ctgA', start: 29_000, end: 33_000 }
  const bpPerPx = (locus.end - locus.start) / width
  const anchor = { assemblyName: 'volvox', regions: [locus], width }
  const framed = await engine.multiway({
    ...ALL_VS_ALL,
    anchor,
    assemblies: [fasta('volvox')],
  })
  const r = framed.ribbons
  columnsAgree(r)
  const feet = r.upperX1.map((x1, i) => [
    x1,
    r.upperX2[i]!,
    r.lowerX1[i]!,
    r.lowerX2[i]!,
  ])
  for (const xs of feet) {
    expect(Math.max(...xs)).toBeGreaterThan(0)
    expect(Math.min(...xs)).toBeLessThan(width)
  }
  expect(Math.min(...feet.flat())).toBeLessThan(0)
  expect(Math.max(...feet.flat())).toBeGreaterThan(width)
  for (const i of indexes(r.upperLane, lane => lane === 0)) {
    expect(
      Math.abs(r.upperStart[i]! - (locus.start + r.upperX1[i]! * bpPerPx)),
    ).toBeLessThanOrEqual(1)
    expect(
      Math.abs(r.upperEnd[i]! - (locus.start + r.upperX2[i]! * bpPerPx)),
    ).toBeLessThanOrEqual(1)
  }
  const anchorFeet = (t: typeof framed) =>
    indexes(t.ribbons.upperLane, lane => lane === 0).map(
      i => t.ribbons.upperStart[i]!,
    )
  expect(Math.min(...anchorFeet(framed))).toBeLessThan(locus.start)
  expect(r.alignment.every(a => a < framed.alignments.id.length)).toBe(true)
  const anchorBlocks = indexes(framed.blocks.lane, lane => lane === 0)
  expect(Math.min(...anchorBlocks.map(i => framed.blocks.x1[i]!))).toBeLessThan(
    0,
  )

  // the file states no contig length, so with no genome the window is the
  // whole frame, and every ribbon stops at its edges
  const bare = await engine.multiway({ ...ALL_VS_ALL, anchor })
  expect(Math.min(...anchorFeet(bare))).toBeGreaterThanOrEqual(locus.start)
})

test('the rows slot orders the lanes and keeps the ones it names', async () => {
  const swapped = await engine.multiway({
    ...ALL_VS_ALL,
    display: { rows: { sort: ['volvox_del'] } },
  })
  expect(swapped.lanes.assembly).toEqual(['volvox', 'volvox_del', 'volvox_ins'])
  const kept = await engine.multiway({
    ...ALL_VS_ALL,
    display: { rows: { kept: ['volvox_del'] } },
  })
  expect(kept.lanes.assembly).toEqual(['volvox', 'volvox_del'])
  expect(new Set(kept.ribbons.gutter)).toEqual(new Set([0]))
  const hidden = await engine.multiway({
    ...ALL_VS_ALL,
    hidden: ['volvox_ins'],
  })
  expect(hidden.lanes.assembly).toEqual(['volvox', 'volvox_del'])
  await expect(
    engine.multiway({
      ...ALL_VS_ALL,
      display: { rows: { kept: ['volvox_dl'] } },
    }),
  ).rejects.toThrow(
    'rows.kept names volvox_dl, which this file has no lane for; its lanes here are volvox, volvox_ins, volvox_del',
  )
})

test('an anchor region on a contig the file lacks says so', async () => {
  const t = await engine.multiway({
    ...ALL_VS_ALL,
    anchor: {
      ...ALL_VS_ALL.anchor,
      regions: [
        { refName: 'ctgA', start: 0, end: 50_001 },
        { refName: 'chrA', start: 0, end: 1000 },
      ],
    },
  })
  expect(t.missingContigs).toEqual([
    '',
    'chrA is not a contig of this file, whose contigs are ctgA',
  ])
  const empty = await engine.multiway({
    ...ALL_VS_ALL,
    anchor: {
      ...ALL_VS_ALL.anchor,
      regions: [{ refName: 'chrA', start: 0, end: 1000 }],
    },
    display: { rows: { kept: ['volvox_del'] } },
  })
  expect(empty.ribbons.alignment).toEqual([])
})

test('ribbons color by strand, keyed against the lane above', async () => {
  const t = await engine.multiway({
    ...ALL_VS_ALL,
    display: {
      ribbons: {
        encoding: { color: { field: 'strand' } },
        mark: { interpolate: 'bump' },
      },
    },
  })
  expect(t.config).toMatchObject({
    ribbons: {
      encoding: { color: { field: 'strand' } },
      mark: { interpolate: 'bump' },
      filter: [],
    },
  })
  expect(t.legend.label).toEqual([
    'Same orientation as lane above',
    'Lane sequence',
  ])
  expect(new Set(t.ribbons.color.map(keyChip))).toEqual(
    new Set([t.legend.color[0]]),
  )
})

test('SyRI calls color their ribbons, and a lane unaligned on both sides opens no hole', async () => {
  const t = await engine.multiway(SYRI)
  expect(t.lanes.assembly).toEqual(['Col-0', 'Ler', 'Cvi', 'Eri', 'Kyo', 'Sha'])
  expect(t.legend.label).toEqual([
    'SYN',
    'INV',
    'TRANS, INVTR',
    'DUP, INVDP',
    'Lane sequence',
  ])
  const syri = t.ribbons.alignment.map(a => column(t.alignments, 'syri')[a])
  const inverted = indexes(syri, s => s === 'INV')
  expect(inverted.length).toBeGreaterThan(0)
  expect(new Set(inverted.map(i => t.ribbons.color[i]))).toEqual(
    new Set(['#ffa500']),
  )
  for (const i of inverted) {
    expect(
      Math.sign(t.ribbons.upperEnd[i]! - t.ribbons.upperStart[i]!),
    ).not.toBe(Math.sign(t.ribbons.lowerEnd[i]! - t.ribbons.lowerStart[i]!))
  }
  // Cvi's one hole is 30.6 kb of Col-0 against 12.6 kb of its own sequence;
  // its centromere, 216 kb of its own against 280 kb, outweighs no deletion
  const cvi = indexes(t.segments.lane, l => l === 2)
  expect(cvi).toHaveLength(2)
  expect(t.segments.end[cvi[0]!]).toBe(15_426_914)
  expect(t.segments.start[cvi[1]!]).toBe(15_426_914)

  const pinned = await engine.multiway({
    ...SYRI,
    pins: [{ lane: 'Cvi', refName: 'Chr2' }],
  })
  expect(pinned.lanes.chrom[2]).toBe('Chr2')
  expect(t.lanes.chrom[2]).toBe('Chr1')

  const flipped = await engine.multiway({
    ...SYRI,
    pins: [{ lane: 'Cvi', refName: 'Chr1', flipped: !t.lanes.flipped[2] }],
  })
  expect(flipped.lanes.flipped[2]).toBe(!t.lanes.flipped[2])

  await expect(
    engine.multiway({
      ...SYRI,
      pins: { Cvi: { refName: 'Chr2' } } as unknown as [],
    }),
  ).rejects.toThrow('pins is a list')
})

test("the lane key's chips are its translucent inks as they show on the band's white ground", async () => {
  const t = await engine.multiway(SYRI)
  const chip = (label: string) => t.legend.color[t.legend.label.indexOf(label)]
  expect(chip('Lane sequence')).toBe('#8c8c8c')
  expect(t.legendAlpha).toBe(1)
})

test("an alignment lane's bar is inked as its key chip and blank across a hole, and the anchor draws a hairline", async () => {
  const t = await engine.multiway(SYRI)
  const chip = (label: string) => t.legend.color[t.legend.label.indexOf(label)]
  const anchor = indexes(t.segments.lane, l => l === 0)
  expect(anchor.map(i => t.segments.bar[i])).toEqual([false])
  expect(anchor.map(i => t.segments.color[i])).toEqual(['#e0e0e0'])
  const mates = indexes(t.segments.lane, l => l > 0)
  expect(new Set(mates.map(i => t.segments.bar[i]))).toEqual(new Set([true]))
  expect(new Set(mates.map(i => t.segments.color[i]))).toEqual(
    new Set([chip('Lane sequence')]),
  )
  expect(t.glyph.sequenceBarPx).toBe(3)

  const [before, after] = indexes(t.segments.lane, l => l === 2)
  expect(t.segments.x1[after!]).toBeGreaterThan(t.segments.x2[before!]!)
  expect(Object.values(t.holes).flat()).toEqual([])
})

test('a gene table joins a gene across a lane that lacks it', async () => {
  const t = await engine.multiway({
    ...GENE_BLOCKS,
    display: { ribbons: { encoding: { color: { field: 'strand' } } } },
  })
  expect(t.lanes.chrom).toEqual(['chr1', 'Pp1', 'Tc1'])
  expect(t.blocks.name.filter((_, i) => t.blocks.lane[i] === 1)).toEqual([
    'p1',
    'p2',
    'p4',
  ])
  const bridged = indexes(t.ribbons.bridge, b => b)
  expect(bridged.map(i => t.ribbons.group[i])).toEqual(['g3'])
  expect(t.ribbons.lowerLane[bridged[0]!]).toBe(2)
  expect(t.ribbons.alpha[bridged[0]!]).toBeLessThan(t.ribbons.alpha[0]!)
  const g2 = t.ribbons.group.indexOf('g2')
  expect(keyChip(t.ribbons.color[g2]!)).toBe(t.legend.color[1])
})

test('a star of pairwise files draws each lane against the anchor', async () => {
  const t = await engine.multiway(STAR)
  expect(t.rowsVsAnchor).toBe(true)
  expect(t.lanes.assembly).toEqual(['volvox', 'volvox_ins', 'volvox_del'])
  expect(new Set(t.ribbons.upperLane)).toEqual(new Set([0]))
  expect(new Set(t.ribbons.gutter)).toEqual(new Set([0, 1]))
})

test('a lane reading backwards against the anchor flips, its ribbons run straight, and its line stops at what it places', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'multiway-'))
  const file = path.join(dir, 'flip.paf')
  const row = (i: number, strand: string, mate: string, from: number) =>
    [
      'A#1#chr1',
      10_000,
      i * 2000,
      i * 2000 + 1000,
      strand,
      `${mate}#1#chr1`,
      10_000,
      from,
      from + 1000,
      1000,
      1000,
      60,
      'cg:Z:1000M',
    ].join('\t')
  writeFileSync(
    file,
    [0, 1, 2, 3, 4].map(i => row(i, '-', 'B', 9000 - i * 2000)).join('\n'),
  )
  const t = await engine.multiway({
    adapterConfig: {
      type: 'PAFAdapter',
      pafLocation: {
        uri: pathToFileURL(file).href,
        locationType: 'UriLocation',
      },
    },
    anchor: {
      assemblyName: 'A',
      regions: [{ refName: 'chr1', start: 0, end: 10_000 }],
      width: 800,
    },
    display: {
      ribbons: { encoding: { color: { field: 'strand' } } },
      rows: { sort: ['B'] },
    },
  })
  expect(t.lanes.assembly).toEqual(['A', 'B'])
  expect(t.lanes.flipped).toEqual([false, true])
  expect([t.segments.x1[1], t.segments.x2[1]]).toEqual([720, 0])
  expect(t.ribbons.upperX1).toEqual(t.ribbons.lowerX1)
  expect(t.legend.label).not.toContain('Same orientation as lane above')
  expect(new Set(t.ribbons.color.map(keyChip))).toEqual(
    new Set([t.legend.color[t.legend.label.indexOf('Inverted vs lane above')]]),
  )
  expect(new Set(t.ribbons.gutter)).toEqual(new Set([0]))
})

test("a measurement's no-value chip fades at the ribbons' opacity, as the display's does", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'multiway-'))
  const file = path.join(dir, 'novalue.paf')
  const row = (i: number) =>
    [
      'A#1#chr1',
      10_000,
      i * 2000,
      i * 2000 + 1000,
      '+',
      'B#1#chr1',
      10_000,
      i * 2000,
      i * 2000 + 1000,
      1000,
      1000,
      60,
      ...(i === 4 ? [] : [`score:f:${i / 4}`]),
    ].join('\t')
  writeFileSync(file, [0, 1, 2, 3, 4].map(row).join('\n'))
  const multiway = (opacity?: number) =>
    engine.multiway({
      adapterConfig: {
        type: 'PAFAdapter',
        pafLocation: {
          uri: pathToFileURL(file).href,
          locationType: 'UriLocation',
        },
        attributeColumns: ['score'],
      },
      anchor: {
        assemblyName: 'A',
        regions: [{ refName: 'chr1', start: 0, end: 10_000 }],
        width: 800,
      },
      display: {
        ribbons: {
          encoding: {
            color: { field: 'score' },
            ...(opacity === undefined ? {} : { opacity }),
          },
        },
      },
    })
  const noValue = (t: Awaited<ReturnType<typeof multiway>>) =>
    t.legend.color[t.legend.label.indexOf(NO_VALUE_LABEL)]!
  const faded = await multiway()
  const opaque = await multiway(1)
  expect(faded.legend.label).toContain(NO_VALUE_LABEL)
  expect(noValue(faded)).toBe(keyChip(noValue(opaque)))
  expect(noValue(faded)).not.toBe(noValue(opaque))
})

test('a sub-pixel ribbon fades as the display fades it', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'multiway-'))
  const file = path.join(dir, 'thin.paf')
  const row = (start: number, length: number) =>
    [
      'A#1#chr1',
      1_000_000,
      start,
      start + length,
      '+',
      'B#1#chr1',
      1_000_000,
      start,
      start + length,
      length,
      length,
      60,
      `cg:Z:${length}M`,
    ].join('\t')
  writeFileSync(file, [row(0, 100), row(500_000, 100_000)].join('\n'))
  const t = await engine.multiway({
    adapterConfig: {
      type: 'PAFAdapter',
      pafLocation: {
        uri: pathToFileURL(file).href,
        locationType: 'UriLocation',
      },
    },
    anchor: {
      assemblyName: 'A',
      regions: [{ refName: 'chr1', start: 0, end: 1_000_000 }],
      width: 800,
    },
  })
  const thin = t.ribbons.thin.indexOf(true)
  const wide = t.ribbons.thin.indexOf(false)
  expect(thin).toBeGreaterThanOrEqual(0)
  expect(wide).toBeGreaterThanOrEqual(0)
  expect(t.ribbons.alpha[thin]).toBeLessThan(t.ribbons.alpha[wide]! / 2)
})

const geneBed = (rows: string[]) => {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'genes-')), 'g.bed')
  writeFileSync(file, `${rows.join('\n')}\n`)
  return {
    type: 'BedAdapter',
    bedLocation: { uri: pathToFileURL(file).href, locationType: 'UriLocation' },
  }
}

describe('laneGenes', () => {
  const volvox = {
    type: 'Gff3Adapter',
    gffLocation: {
      uri: pathToFileURL(path.resolve('test_data/volvox/volvox.sort.gff3'))
        .href,
      locationType: 'UriLocation',
    },
  }

  test('puts each genome its own genes on its own lane, at the px its sequence is drawn at', async () => {
    const t = await engine.multiway({
      ...ALL_VS_ALL,
      laneGenes: {
        volvox,
        volvox_ins: geneBed([
          'ctgA\t1000\t3000\tone\t0\t+',
          'ctgA\t5000\t6000\ttwo\t0\t-',
        ]),
      },
    })
    columnsAgree(t.genes)
    columnsAgree(t.geneParts)
    expect(t.genesMissing).toEqual([])
    const ins = indexes(t.genes.lane, l => t.lanes.assembly[l] === 'volvox_ins')
    expect(rowsOf(t.genes, ins).map(g => [g.name, g.strand, g.start])).toEqual([
      ['one', 1, 1000],
      ['two', -1, 5000],
    ])
    const lane = t.lanes.assembly.indexOf('volvox_ins')
    const [seg] = rowsOf(
      t.segments,
      indexes(t.segments.lane, l => l === lane),
    ) as { start: number; x1: number }[]
    for (const g of rowsOf(t.genes, ins) as Record<string, number>[]) {
      const px = (bp: number) =>
        seg!.x1 + (bp - seg!.start) / t.lanes.bpPerPx[lane]!
      expect(g.x1).toBeCloseTo(px(g.start!), 0)
      expect(g.x2).toBeCloseTo(px(g.end!), 0)
      expect(g.yTop).toBeGreaterThanOrEqual(t.lanes.yTop[lane]!)
      expect(g.yBottom).toBeLessThanOrEqual(t.lanes.yBottom[lane]!)
    }
    expect(t.genes.name).toContain('EDEN')
    const eden = t.genes.name.indexOf('EDEN')
    const parts = indexes(t.geneParts.gene, g => g === eden)
    expect(new Set(parts.map(i => t.geneParts.part[i]))).toEqual(
      new Set(['full', 'thin', 'intron']),
    )
  })

  test('a lane with genes draws a hairline where one with none keeps its sequence bar', async () => {
    const bars = async (
      laneGenes?: Record<string, Record<string, unknown>>,
    ) => {
      const t = await engine.multiway({ ...ALL_VS_ALL, laneGenes })
      return Object.fromEntries(
        t.segments.lane.map((l, i) => [t.lanes.assembly[l], t.segments.bar[i]]),
      )
    }
    const bare = await bars()
    expect(bare.volvox_ins).toBe(true)
    expect(
      await bars({ volvox_ins: geneBed(['ctgA\t1000\t3000\tone\t0\t+']) }),
    ).toEqual({ ...bare, volvox_ins: false })
  })

  test('a flipped lane mirrors its genes', async () => {
    const at = async (flipped: boolean) => {
      const t = await engine.multiway({
        ...ALL_VS_ALL,
        pins: [
          { lane: 'volvox_ins', refName: 'ctgA', flipped, anchor: 'volvox' },
        ],
        laneGenes: { volvox_ins: geneBed(['ctgA\t20000\t22000\tone\t0\t+']) },
      })
      expect(t.lanes.flipped[1]).toBe(flipped)
      return t.genes.dir
    }
    expect(await at(false)).toEqual([1])
    expect(await at(true)).toEqual([-1])
  })

  test('names a lane whose gene file lacks its contig, and refuses a genome no lane draws', async () => {
    const t = await engine.multiway({
      ...ALL_VS_ALL,
      laneGenes: { volvox_ins: geneBed(['chr9\t1000\t3000\tone\t0\t+']) },
    })
    expect(t.genesMissing).toEqual(['volvox_ins'])
    expect(t.genes.lane).toEqual([])
    await expect(
      engine.multiway({ ...ALL_VS_ALL, laneGenes: { nope: volvox } }),
    ).rejects.toThrow('laneGenes names nope, which no lane draws')
  })

  test('keys the genes a field colors, in their own inks, and keys nothing for one color', async () => {
    const laneGenes = {
      volvox_ins: geneBed([
        'ctgA\t1000\t3000\tone\t0\t+',
        'ctgA\t5000\t6000\ttwo\t0\t-',
      ]),
    }
    const plain = await engine.multiway({ ...ALL_VS_ALL, laneGenes })
    expect(plain.geneLegend.label).toEqual([])
    const t = await engine.multiway({
      ...ALL_VS_ALL,
      laneGenes,
      display: {
        ...ALL_VS_ALL.display,
        encoding: {
          color: {
            field: 'name',
            scale: {
              type: 'ordinal',
              domain: ['two', 'one'],
              range: ['#0072b2', '#d55e00'],
            },
          },
        },
      },
    })
    expect(t.geneLegendTitle).toBe('Gene name')
    expect(t.geneLegend).toEqual({
      label: ['two', 'one'],
      color: ['#0072b2', '#d55e00'],
    })
    expect(t.genes.color.map(cssColorToHex)).toEqual(['#d55e00', '#0072b2'])
  })

  test('with none given the genes are empty and nothing else changes', async () => {
    const t = await engine.multiway(ALL_VS_ALL)
    expect(t.genes.lane).toEqual([])
    expect(t.geneParts.gene).toEqual([])
    expect(t.genesMissing).toEqual([])
  })
})

test('a span names a contig by the alias file’s name for it, where the sequence file has another', async () => {
  const aliases = path.join(
    mkdtempSync(path.join(tmpdir(), 'lane-aliases-')),
    'aliases.txt',
  )
  writeFileSync(aliases, 'one\tctgA\n')
  const t = await engine.multiway({
    ...ALL_VS_ALL,
    assemblies: [
      {
        ...fasta('volvox_ins'),
        refNameAliases: { uri: pathToFileURL(aliases).href },
      },
    ],
    display: {
      ...ALL_VS_ALL.display,
      rows: { spans: { volvox_ins: 'one:5,001-9,000' } },
    },
  })
  expect(t.warnings).toEqual([])
  const line = t.segments.lane.findIndex(
    lane => t.lanes.assembly[lane] === 'volvox_ins',
  )
  expect([t.segments.start[line], t.segments.end[line]]).toEqual([5000, 9000])
})

test('the anchor lane rows.spans fixes ends its line at its span, as a mate lane does', async () => {
  const t = await engine.multiway({
    ...ALL_VS_ALL,
    display: {
      ...ALL_VS_ALL.display,
      rows: {
        spans: { volvox: 'ctgA:1-20000', volvox_ins: 'ctgA:1-30000' },
      },
    },
  })
  const ends = Object.fromEntries(
    t.segments.lane.map((l, i) => [
      t.lanes.assembly[l],
      [t.segments.end[i], Math.round(t.segments.x2[i]!)],
    ]),
  )
  expect(ends.volvox).toEqual([
    20_000,
    Math.round(20_000 / t.lanes.bpPerPx[0]!),
  ])
  expect(ends.volvox_ins![0]).toBe(30_000)
})

test('each fetch carries the sequence of the assembly its regions lie on, and none where the caller gives none', async () => {
  const fetches = jest.spyOn(getFeatures, 'executeMultiWayFeatures')
  const carried = async (args: Parameters<typeof engine.multiway>[0]) => {
    fetches.mockClear()
    await engine.multiway(args)
    return fetches.mock.calls.map(([{ regions, sequenceAdapter }]) => [
      regions[0]!.assemblyName,
      /[^/]+\.fa(?=")/.exec(JSON.stringify(sequenceAdapter ?? {}))?.[0],
    ])
  }
  try {
    const assemblies = ['volvox', 'volvox_ins', 'volvox_del'].map(fasta)
    expect(await carried({ ...ALL_VS_ALL, assemblies })).toEqual([
      ['volvox', 'volvox.fa'],
      ['volvox_ins', 'volvox_ins.fa'],
    ])
    expect(await carried(ALL_VS_ALL)).toEqual([
      ['volvox', undefined],
      ['volvox_ins', undefined],
    ])
  } finally {
    fetches.mockRestore()
  }
})

test('the header and the contigs are read with the sequence the anchor fetch carries, so one instance of a source serves all three', async () => {
  const reads = jest.spyOn(adapterCache, 'getAdapter')
  try {
    await engine.multiway({
      ...ALL_VS_ALL,
      assemblies: ['volvox', 'volvox_ins', 'volvox_del'].map(fasta),
    })
    const { type } = ALL_VS_ALL.adapterConfig
    const sequences = reads.mock.calls
      .filter(([, , config]) => config?.type === type)
      .map(([, , , sequence]) => JSON.stringify(sequence ?? null))
    expect(sequences.length).toBeGreaterThan(2)
    // as text, since toEqual takes [undefined] for []
    expect(
      sequences.map(s => /volvox(_ins)?\.fa(?=")/.exec(s)?.[0] ?? 'none'),
    ).not.toContain('none')
  } finally {
    reads.mockRestore()
  }
})
