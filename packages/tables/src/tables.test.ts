import { resolvePalette } from '@jbrowse/core/ui/palette'
import { cssColorToHex } from '@jbrowse/core/util/colorBits'

import { alignmentColors, createTablesEngine } from './index.ts'
import {
  ARABIDOPSIS_METHYLATED,
  BAM,
  CRAM,
  DOG_VCF,
  GFF3,
  LONG_READS,
  METHYLATED,
  NO_QUALITIES,
  OVERLAP,
  PAIRED_INVERSION,
  READ_GROUPS,
  SIGNED_BIGWIG,
  SPLICED,
  SPLIT_INVERSION_GAP,
  SV_READS,
  WGBS_READS,
  WIDE_RNASEQ,
} from './volvox.fixture.ts'

import type { AlignmentTables } from './index.ts'

const engine = createTablesEngine()

test('a BAM region comes back as the display lays it out', async () => {
  const { reads, mismatches, gaps, coverage } = await engine.alignments(BAM)
  const n = reads.start.length
  expect(n).toBe(982)
  for (const column of Object.values(reads)) {
    expect(column).toHaveLength(n)
  }
  // no two reads on one row overlap, the pileup's packing
  const byRow = new Map<number, [number, number][]>()
  for (let i = 0; i < n; i++) {
    const row = byRow.get(reads.row[i]!) ?? []
    row.push([reads.start[i]!, reads.end[i]!])
    byRow.set(reads.row[i]!, row)
  }
  for (const spans of byRow.values()) {
    spans.sort((a, b) => a[0] - b[0])
    for (let i = 1; i < spans.length; i++) {
      expect(spans[i]![0]).toBeGreaterThanOrEqual(spans[i - 1]![1])
    }
  }
  // every mismatch and gap sits inside the read it names
  for (let i = 0; i < mismatches.position.length; i++) {
    const r = mismatches.read[i]!
    expect(mismatches.position[i]).toBeGreaterThanOrEqual(reads.start[r]!)
    expect(mismatches.position[i]).toBeLessThan(reads.end[r]!)
  }
  expect(new Set(mismatches.base)).toEqual(new Set(['A', 'C', 'G', 'T']))
  expect(gaps.type.every(t => t === 'deletion')).toBe(true)
  expect(Math.max(...coverage.depth)).toBeGreaterThan(20)
})

test('a read’s id is its record’s: one per read where mates share a name, and the same in another call', async () => {
  const pairs = (await engine.alignments(PAIRED_INVERSION)).reads
  expect(new Set(pairs.name).size).toBeLessThan(pairs.name.length)
  expect(new Set(pairs.id).size).toBe(pairs.id.length)
  const { reads } = await engine.alignments(BAM)
  expect(new Set(reads.id).size).toBe(reads.id.length)
  const record = (t: typeof reads, i: number) =>
    `${t.name[i]} ${t.start[i]} ${t.end[i]}`
  const recordOf = new Map(reads.id.map((id, i) => [id, record(reads, i)]))
  const later = (
    await engine.alignments({ ...BAM, region: { ...BAM.region, start: 3000 } })
  ).reads
  const shared = later.id.flatMap((id, i) =>
    recordOf.has(id) ? [[recordOf.get(id), record(later, i)]] : [],
  )
  expect(shared.length).toBeGreaterThan(100)
  for (const [before, after] of shared) {
    expect(after).toBe(before)
  }
})

test('a CRAM gives the tables its BAM gives', async () => {
  const [bam, cram] = await Promise.all([
    engine.alignments(BAM),
    engine.alignments(CRAM),
  ])
  const reads = (t: typeof bam) =>
    t.reads.name.map(
      (name, i) =>
        `${name} ${t.reads.start[i]} ${t.reads.end[i]} ${t.reads.row[i]}`,
    )
  const mismatches = (t: typeof bam) =>
    Array.from(
      t.mismatches.position,
      (p, i) =>
        `${p} ${t.mismatches.base[i]} ${t.reads.name[t.mismatches.read[i]!]}`,
    ).sort()
  expect(reads(cram).sort()).toEqual(reads(bam).sort())
  expect(mismatches(cram)).toEqual(mismatches(bam))
})

test('the colors are the display\u2019s, one per base', () => {
  const colors = alignmentColors()
  expect(Object.keys(colors.bases).sort()).toEqual(['A', 'C', 'G', 'N', 'T'])
  for (const color of [
    colors.read,
    colors.skip,
    colors.deletion,
    colors.insertion,
    colors.softclip,
    colors.hardclip,
    colors.coverage,
  ]) {
    expect(color).toMatch(/^(#|rgb)/)
  }
})

test('a mismatch\u2019s frequency is its base\u2019s share of the depth there', async () => {
  const { mismatches, coverage } = await engine.alignments(BAM)
  const count = new Map<string, number>()
  mismatches.position.forEach((p, i) => {
    const k = `${p} ${mismatches.base[i]}`
    count.set(k, (count.get(k) ?? 0) + 1)
  })
  const depthAt = new Map(
    Array.from(coverage.start, (s, i) => [s, coverage.depth[i]!] as const),
  )
  mismatches.position.forEach((p, i) => {
    const depth = depthAt.get(p)
    if (depth) {
      expect(mismatches.frequency[i]).toBeCloseTo(
        Math.min(1, count.get(`${p} ${mismatches.base[i]}`)! / depth),
      )
    }
  })
  const inside = (p: number) => p >= BAM.region.start && p < BAM.region.end
  expect(
    mismatches.frequency.filter(
      (f, i) => f > 0 && inside(mismatches.position[i]!),
    ).length,
  ).toBe(mismatches.position.filter(p => depthAt.get(p)).length)
})

test('a key spells each color as the reads do, whatever CSS the config wrote', async () => {
  const hex = /^#[0-9a-f]{6}$/
  for (const color of [
    { field: 'tags.RG' },
    {
      field: 'strand',
      scale: { range: ['hsl(120, 100%, 25%)', 'RGB(0, 0, 255)'] },
    },
    { field: 'strand', scale: { range: ['#FF0000', '#0000FF'] } },
  ]) {
    const t = await engine.alignments({
      ...READ_GROUPS,
      display: { encoding: { color } },
    })
    const painted = new Set(t.reads.color)
    expect(t.legend.color.length).toBeGreaterThan(1)
    for (const c of [...t.legend.color, ...painted]) {
      expect(c).toMatch(hex)
    }
    for (const c of t.legend.color) {
      expect(painted).toContain(c)
    }
  }
})

test('reads paint as the display\u2019s color object paints them, with its key', async () => {
  const plain = await engine.alignments(BAM)
  expect(new Set(plain.reads.color).size).toBe(1)
  expect(plain.reads.color[0]).toMatch(/^#[0-9a-f]{6}$/)
  expect(plain.legend.label).toEqual(['Reads'])

  const strand = await engine.alignments({
    ...BAM,
    display: { encoding: { color: { field: 'strand' } } },
  })
  const painted = (t: typeof strand, s: number) =>
    new Set(t.reads.color.filter((_, i) => t.reads.strand[i] === s))
  const [fwd] = painted(strand, 1)
  const [rev] = painted(strand, -1)
  expect(painted(strand, 1).size).toBe(1)
  expect(painted(strand, -1).size).toBe(1)
  expect(fwd).not.toEqual(rev)
  expect(strand.legend).toEqual({
    label: ['Forward strand', 'Reverse strand'],
    color: [fwd, rev],
  })
  expect(strand.legendTitle).toBe('Read colors')

  const written = await engine.alignments({
    ...BAM,
    display: {
      encoding: {
        color: {
          field: 'strand',
          scale: { range: ['#ff0000', '#0000ff'] },
          legend: { title: 'Mine' },
        },
      },
    },
  })
  expect([...painted(written, 1)]).toEqual(['#ff0000'])
  expect([...painted(written, -1)]).toEqual(['#0000ff'])
  expect(written.legendTitle).toBe('Mine')

  // a threshold key lists every bin, reads in it or not, highest first
  const mapq = await engine.alignments({
    ...BAM,
    display: { encoding: { color: { field: 'mapq' } } },
  })
  expect(mapq.legendTitle).toBe('Mapping quality')
  expect(mapq.legend.label[0]).toMatch(/^MAPQ 30\+/)
  expect(mapq.legend.label.length).toBe(4)
  for (const color of new Set(mapq.reads.color)) {
    expect(mapq.legend.color).toContain(color)
  }
  expect(mapq.ramps).toEqual([])
})

test('with the pileup hidden the read key keys nothing, as the display keys nothing', async () => {
  const t = await engine.alignments({
    ...BAM,
    display: {
      pileup: { show: false },
      encoding: { color: { field: 'strand' } },
    },
  })
  expect(t.reads.start).toHaveLength(0)
  expect(t.legend).toEqual({ label: [], color: [] })
})

test('a read’s level is its value as the color’s scale.domain names it', async () => {
  const plain = await engine.alignments(BAM)
  expect(new Set(plain.reads.level)).toEqual(new Set(['']))

  const strand = await engine.alignments({
    ...BAM,
    display: { encoding: { color: 'strand' } },
  })
  strand.reads.level.forEach((level, i) => {
    expect(level).toBe(`${strand.reads.strand[i]}`)
  })

  const mapq = await engine.alignments({
    ...BAM,
    display: { encoding: { color: 'mapq' } },
  })
  mapq.reads.level.forEach((level, i) => {
    expect(level).toBe(`${mapq.reads.mapq[i]}`)
  })

  const pairs = await engine.alignments({
    ...PAIRED_INVERSION,
    display: {
      encoding: {
        color: {
          field: 'insertSizeAndOrientation',
          scale: { type: 'ordinal', domain: ['RR'], range: ['#123456'] },
        },
      },
    },
  })
  expect(new Set(pairs.reads.level)).toEqual(new Set(['normal', 'LL', 'RR']))
  pairs.reads.level.forEach((level, i) => {
    expect(pairs.reads.color[i] === '#123456').toBe(level === 'RR')
  })
})

test('normalInsertSize pins the band for the reads and the connections, beside a recolored orientation', async () => {
  const pinned = await engine.alignments({
    ...PAIRED_INVERSION,
    display: {
      normalInsertSize: { min: 1, max: 2 },
      readConnections: { show: true },
      encoding: {
        color: {
          field: 'insertSizeAndOrientation',
          scale: { domain: ['RR'], range: ['#123456'] },
        },
      },
    },
  })
  expect(new Set(pinned.reads.level)).toEqual(new Set(['long', 'LL', 'RR']))
  pinned.reads.level.forEach((level, i) => {
    expect(pinned.reads.color[i] === '#123456').toBe(level === 'RR')
  })
  expect(pinned.arcs.level).toContain('long')
  expect(pinned.arcs.level).not.toContain('normal')
  expect(pinned.legend.label).toContain('Long insert (> 2 bp)')
  expect(pinned.arcLegend.label).toContain('Long insert (> 2 bp)')
})

test('a ramp keys a color bar: a linear MAPQ, under the color title, and base quality', async () => {
  const t = await engine.alignments({
    ...BAM,
    display: {
      encoding: {
        color: {
          field: 'mapq',
          scale: { type: 'linear', domainMin: 0, domainMax: 30 },
        },
      },
      pileup: {
        bases: { show: true, encoding: { color: { field: 'baseQuality' } } },
      },
    },
  })
  expect(t.ramps.map(r => r.title)).toEqual(['Base quality', 'Mapping quality'])
  expect(t.legendTitle).toBe('Read colors')
  const mapq = t.ramps[1]!
  expect(mapq.minLabel).toBe('0')
  expect(mapq.maxLabel).toMatch(/^≥?30$/)
  expect(mapq.color[0]).not.toBe(mapq.color.at(-1))
  expect(mapq.color).toContain(t.reads.color[0])
  expect((await engine.alignments(BAM)).qualities.position).toHaveLength(0)
})

test('per-base quality paints each aligned base on its read through the ramp', async () => {
  const t = await engine.alignments({
    ...METHYLATED,
    display: {
      pileup: {
        bases: { show: true, encoding: { color: { field: 'baseQuality' } } },
      },
    },
  })
  const q = t.qualities
  expect(q.position.length).toBeGreaterThan(1000)
  const outside = q.position.filter((position, i) => {
    const read = q.read[i]!
    return position < t.reads.start[read]! || position >= t.reads.end[read]!
  })
  expect(outside).toEqual([])
  const colorsOf = new Map<number, Set<string>>()
  q.score.forEach((score, i) => {
    colorsOf.set(score, (colorsOf.get(score) ?? new Set()).add(q.color[i]!))
  })
  expect([...colorsOf.values()].every(colors => colors.size === 1)).toBe(true)
  const scores = [...colorsOf.keys()].sort((a, b) => a - b)
  expect(scores[0]).toBeLessThan(10)
  expect(scores.at(-1)).toBeGreaterThan(30)
  expect(colorsOf.get(scores[0]!)).not.toEqual(colorsOf.get(scores.at(-1)!))
})

test('a base with no quality paints the plain read fill, keyed as unavailable', async () => {
  const t = await engine.alignments({
    ...NO_QUALITIES,
    display: {
      pileup: {
        bases: { show: true, encoding: { color: { field: 'baseQuality' } } },
      },
    },
  })
  expect(t.qualities.position.length).toBeGreaterThan(0)
  expect(t.legend.label).toContain('Base quality unavailable')
  const unavailable =
    t.legend.color[t.legend.label.indexOf('Base quality unavailable')]
  expect(new Set(t.qualities.color)).toEqual(new Set([unavailable]))
  expect(t.reads.color).toContain(unavailable)
})

test('the display\u2019s filter list keeps the reads it keeps', async () => {
  const all = await engine.alignments(BAM)
  const reverse = await engine.alignments({
    ...BAM,
    display: { filter: [{ field: 'flags.REVERSE', equal: true }] },
  })
  expect(reverse.reads.strand.every(s => s === -1)).toBe(true)
  expect(reverse.reads.name.length).toBeGreaterThan(0)
  expect(reverse.reads.name.length).toBeLessThan(all.reads.name.length)
})

test('a mark\u2019s fade is its share of the depth, zeroed under the display\u2019s threshold', async () => {
  const { mismatches, gaps, insertions, clips } =
    await engine.alignments(LONG_READS)
  for (const table of [mismatches, gaps, insertions, clips]) {
    expect(table.fade.length).toBe(table.read.length)
    expect(table.fade.every(f => f >= 0 && f <= 1)).toBe(true)
  }
  mismatches.fade.forEach((fade, i) => {
    expect(fade).toBeLessThanOrEqual(mismatches.frequency[i]! + 1 / 255)
  })
  // sequencing errors on a 20-deep long-read pileup sit under the threshold
  expect(insertions.fade.filter(f => f === 0).length).toBeGreaterThan(0)
  expect(mismatches.fade.filter(f => f === 0).length).toBeGreaterThan(0)
  // the short reads' shared variants clear it
  const short = await engine.alignments(BAM)
  expect(short.mismatches.fade.filter(f => f > 0).length).toBeGreaterThan(0)
})

test('insertions and clips sit on their reads', async () => {
  const { reads, insertions, clips } = await engine.alignments(LONG_READS)
  expect(insertions.position.length).toBeGreaterThan(0)
  insertions.position.forEach((p, i) => {
    const r = insertions.read[i]!
    expect(p).toBeGreaterThanOrEqual(reads.start[r]!)
    expect(p).toBeLessThanOrEqual(reads.end[r]!)
    expect(insertions.length[i]).toBeGreaterThan(0)
    expect(insertions.sequence[i]).toHaveLength(insertions.length[i]!)
  })
  expect(new Set(clips.type)).toEqual(new Set(['soft', 'hard']))
  clips.type.forEach((_, i) => {
    const r = clips.read[i]!
    expect([reads.start[r], reads.end[r]]).toContain(clips.position[i])
    expect(clips.length[i]).toBeGreaterThan(0)
  })
})

test('junctions are the skips merged, each with its support', async () => {
  const { gaps, junctions } = await engine.alignments(SPLICED)
  const skips = new Set(
    gaps.type.flatMap((t, i) =>
      t === 'skip' ? [`${gaps.start[i]}-${gaps.end[i]}`] : [],
    ),
  )
  expect(junctions.start.length).toBe(skips.size)
  junctions.start.forEach((start, i) => {
    expect(skips.has(`${start}-${junctions.end[i]}`)).toBe(true)
    expect(junctions.count[i]).toBeGreaterThan(0)
    expect([1, -1, 0]).toContain(junctions.strand[i])
  })
  // the motif is read under a junction whose ends the region's sequence covers
  expect(junctions.motif.filter(Boolean).length).toBeGreaterThan(0)
  for (const m of junctions.motif) {
    expect(m === '' || m === 'non-canonical' || m.endsWith('(canonical)')).toBe(
      true,
    )
  }
  const total = junctions.count.reduce((a, b) => a + b, 0)
  expect(total).toBe(gaps.type.filter(t => t === 'skip').length)
})

test('the coverage band covers the region and no more, its reads reaching past it', async () => {
  const { region } = BAM
  const t = await engine.alignments(BAM)
  expect(Math.min(...t.reads.start)).toBeLessThan(region.start)
  expect(Math.max(...t.reads.end)).toBeGreaterThan(region.end)
  expect(t.coverage.start[0]).toBe(region.start)
  expect(t.coverage.end.at(-1)).toBe(region.end)
  expect(t.coverage.end.reduce((a, b) => Math.max(a, b), 0)).toBe(region.end)
  // each stack inside the region is the one a wider read stacks there
  const wide = await engine.alignments({
    ...BAM,
    region: { refName: 'ctgA', start: 0, end: 7000 },
  })
  const inside = (p: number) => p >= region.start && p < region.end
  for (const name of [
    'alleleCoverage',
    'interbaseCoverage',
    'indicators',
  ] as const) {
    expect(Array.from(t[name].position)).toEqual(
      Array.from(wide[name].position).filter(inside),
    )
  }
  expect(t.alleleCoverage.position.length).toBeGreaterThan(0)
})

test('a band the display hides leaves its tables empty', async () => {
  const empty = (table: Record<string, ArrayLike<unknown>>) =>
    Object.values(table).every(column => column.length === 0)
  const shown = await engine.alignments(SPLICED)
  expect(
    empty(shown.coverage) || empty(shown.reads) || empty(shown.junctions),
  ).toBe(false)
  const noCoverage = await engine.alignments({
    ...SPLICED,
    display: { coverage: { show: false } },
  })
  for (const table of [
    noCoverage.coverage,
    noCoverage.alleleCoverage,
    noCoverage.interbaseCoverage,
    noCoverage.indicators,
  ]) {
    expect(empty(table)).toBe(true)
  }
  expect(noCoverage.reads.start).toEqual(shown.reads.start)
  const noAlleles = await engine.alignments({
    ...SPLICED,
    display: { coverage: { alleles: { show: false } } },
  })
  expect(empty(noAlleles.alleleCoverage)).toBe(true)
  expect(noAlleles.coverage.depth).toEqual(shown.coverage.depth)
  expect(noAlleles.interbaseCoverage).toEqual(shown.interbaseCoverage)
  const noPileup = await engine.alignments({
    ...SPLICED,
    display: { pileup: { show: false }, junctions: { show: false } },
  })
  expect(empty(noPileup.reads)).toBe(true)
  expect(empty(noPileup.gaps)).toBe(true)
  expect(empty(noPileup.junctions)).toBe(true)
  expect(noPileup.coverage.depth).toEqual(shown.coverage.depth)
})

test('pileup.mismatches.show off drops what the display drops: mismatches, insertions and deletions, not skips or clips', async () => {
  const shown = await engine.alignments(LONG_READS)
  const hidden = await engine.alignments({
    ...LONG_READS,
    display: { pileup: { mismatches: { show: false } } },
  })
  expect(shown.mismatches.position.length).toBeGreaterThan(0)
  expect(shown.insertions.position.length).toBeGreaterThan(0)
  expect(shown.gaps.type).toContain('deletion')
  expect(hidden.mismatches.position).toHaveLength(0)
  expect(hidden.insertions.position).toHaveLength(0)
  expect(hidden.gaps.type).not.toContain('deletion')
  expect(hidden.clips).toEqual(shown.clips)
  expect(hidden.reads.start).toEqual(shown.reads.start)
  const spliced = await engine.alignments(SPLICED)
  const splicedHidden = await engine.alignments({
    ...SPLICED,
    display: { pileup: { mismatches: { show: false } } },
  })
  const skips = (gaps: typeof spliced.gaps) =>
    Object.fromEntries(
      Object.entries(gaps).map(([name, column]) => [
        name,
        Array.from(column as ArrayLike<unknown>).filter(
          (_, i) => gaps.type[i] === 'skip',
        ),
      ]),
    )
  expect(spliced.gaps.type).toContain('skip')
  expect(splicedHidden.gaps).toEqual(skips(spliced.gaps))
})

test('base modifications paint under the modifications layer, keyed with the reads', async () => {
  const plain = await engine.alignments(METHYLATED)
  expect(plain.modifications.position.length).toBe(0)
  const { reads, modifications, legend } = await engine.alignments({
    ...METHYLATED,
    display: {
      pileup: {
        bases: { show: true, encoding: { color: { field: 'modifications' } } },
      },
    },
  })
  const n = modifications.position.length
  expect(n).toBeGreaterThan(100)
  for (const column of Object.values(modifications)) {
    expect(column).toHaveLength(n)
  }
  expect(new Set(modifications.type)).toEqual(new Set(['m']))
  expect(new Set(modifications.name)).toEqual(new Set(['5mC']))
  expect(new Set(modifications.context)).toEqual(new Set(['']))
  modifications.position.forEach((p, i) => {
    const r = modifications.read[i]!
    expect(p).toBeGreaterThanOrEqual(reads.start[r]!)
    expect(p).toBeLessThan(reads.end[r]!)
    expect(modifications.probability[i]).toBeGreaterThanOrEqual(0.1)
    expect(modifications.opacity[i]).toBeGreaterThanOrEqual(0.1)
    expect(modifications.opacity[i]).toBeLessThanOrEqual(1)
    expect(modifications.color[i]).toMatch(/^#[0-9a-f]{6}$/)
  })
  expect(legend.label).toContain('5mC')
  const bodies = (strand: number) =>
    new Set(reads.color.filter((_, i) => reads.strand[i] === strand))
  expect(bodies(1).size).toBe(1)
  expect(bodies(-1).size).toBe(1)
  expect(bodies(1)).not.toEqual(bodies(-1))
  expect(new Set(reads.level)).toEqual(new Set(['']))
  expect(legend.label).toEqual(
    expect.arrayContaining(['Read, forward strand', 'Read, reverse strand']),
  )

  const calls = await engine.alignments({
    ...METHYLATED,
    display: {
      pileup: {
        bases: {
          show: true,
          encoding: { color: { field: 'modifications' } },
          unmodified: { show: true },
        },
      },
    },
  })
  expect(calls.modifications.unmodified.filter(Boolean).length).toBeGreaterThan(
    0,
  )
  expect(calls.modifications.name).toContain('Unmodified 5mC')
})

function contextsUnder(
  fixture: typeof ARABIDOPSIS_METHYLATED | typeof WGBS_READS,
  field: 'modifications' | 'bisulfite',
  context?: string[],
) {
  return engine.alignments({
    ...fixture,
    display: {
      pileup: {
        bases: {
          show: true,
          encoding: { color: { field } },
          unmodified: { show: true },
          ...(context
            ? { filter: [{ field: 'context', oneOf: context }] }
            : {}),
        },
      },
    },
  })
}

function callsIn(t: AlignmentTables, level: string) {
  const { position, read, context } = t.modifications
  return new Set(
    Array.from(position).flatMap((p, i) =>
      context[i] === level ? [`${t.reads.id[read[i]!]} ${p}`] : [],
    ),
  )
}

test('a methylation call names its cytosine context, the view\u2019s one level included', async () => {
  const cpg = await contextsUnder(ARABIDOPSIS_METHYLATED, 'modifications')
  const chg = await contextsUnder(ARABIDOPSIS_METHYLATED, 'modifications', [
    'CHG',
  ])
  const nonCpg = await contextsUnder(ARABIDOPSIS_METHYLATED, 'modifications', [
    'CHG',
    'CHH',
  ])
  const all = await contextsUnder(ARABIDOPSIS_METHYLATED, 'modifications', [
    'CG',
    'CHG',
    'CHH',
  ])
  expect(new Set(cpg.modifications.context)).toEqual(new Set(['CG']))
  expect(new Set(chg.modifications.context)).toEqual(new Set(['CHG']))
  expect(new Set(nonCpg.modifications.context)).toEqual(new Set(['CHG', 'CHH']))
  // every call under All is a 5mC or 5hmC one at a cytosine the read
  // settles, so each is named
  expect(new Set(all.modifications.type)).toEqual(new Set(['m', 'h']))
  expect(new Set(all.modifications.context)).toEqual(
    new Set(['CG', 'CHG', 'CHH']),
  )
  expect(callsIn(cpg, 'CG').size).toBe(cpg.modifications.position.length)
  expect(callsIn(chg, 'CHG').size).toBe(chg.modifications.position.length)
  expect(callsIn(cpg, 'CG').size).toBeGreaterThan(100)
  expect(callsIn(chg, 'CHG').size).toBeGreaterThan(100)
  expect(callsIn(cpg, 'CG')).toEqual(callsIn(all, 'CG'))
  expect(callsIn(chg, 'CHG')).toEqual(callsIn(all, 'CHG'))
})

test('bisulfite names each call\u2019s context on both strands', async () => {
  const strandsOf = (t: AlignmentTables, level: string) =>
    new Set(
      t.modifications.read
        .filter((_, i) => t.modifications.context[i] === level)
        .map(r => t.reads.strand[r]),
    )
  const cpg = await contextsUnder(WGBS_READS, 'bisulfite')
  expect(new Set(cpg.modifications.context)).toEqual(new Set(['CG']))
  expect(strandsOf(cpg, 'CG')).toEqual(new Set([1, -1]))
  const all = await contextsUnder(WGBS_READS, 'bisulfite', ['CG', 'CHG', 'CHH'])
  for (const level of ['CG', 'CHG', 'CHH']) {
    expect(strandsOf(all, level)).toEqual(new Set([1, -1]))
  }
})

test('the coverage band\u2019s stacks are the worker\u2019s: alleles, and modification states under the layer', async () => {
  const { mismatches, alleleCoverage, coverage } = await engine.alignments(BAM)
  expect(alleleCoverage.position.length).toBeGreaterThan(0)
  const sites = new Set(mismatches.position)
  const depthAt = new Map(
    Array.from(coverage.start, (s, i) => [s, coverage.depth[i]!] as const),
  )
  alleleCoverage.position.forEach((p, i) => {
    expect(sites.has(p)).toBe(true)
    expect('ACGTN').toContain(alleleCoverage.base[i])
    expect(alleleCoverage.from[i]).toBeLessThan(alleleCoverage.to[i]!)
    expect(alleleCoverage.to[i]).toBeLessThanOrEqual(1 + 1e-6)
    expect(alleleCoverage.depth[i]).toBeCloseTo(depthAt.get(p)!, 3)
  })
  const { modificationCoverage } = await engine.alignments({
    ...METHYLATED,
    display: {
      pileup: {
        bases: {
          show: true,
          encoding: { color: { field: 'modifications' } },
          unmodified: { show: true },
        },
      },
    },
  })
  expect(modificationCoverage.position.length).toBeGreaterThan(0)
  expect(new Set(modificationCoverage.color).size).toBe(2)
  modificationCoverage.from.forEach((from, i) => {
    expect(from).toBeLessThan(modificationCoverage.to[i]!)
    expect(modificationCoverage.to[i]).toBeLessThanOrEqual(1 + 1e-6)
    expect(modificationCoverage.opacity[i]).toBeGreaterThan(0)
  })
})

test('the interbase histogram counts the reads\u2019 insertions and clips, and the indicators mark where they pile up', async () => {
  const types = new Set<string>()
  let indicated = 0
  // ctgA 39308 holds 3 insertions and a soft clip at 11x, an indicator only
  // when the clips count toward the insertions' share
  const svSites = {
    ...SV_READS,
    region: { refName: 'ctgA', start: 39000, end: 47000 },
  }
  for (const fixture of [PAIRED_INVERSION, LONG_READS, svSites]) {
    const { insertions, clips, coverage, interbaseCoverage, indicators } =
      await engine.alignments(fixture)
    const expected = new Map<string, number>()
    const total = new Map<number, number>()
    const bump = (position: number, type: string) => {
      if (position >= fixture.region.start && position < fixture.region.end) {
        const key = `${position} ${type}`
        expected.set(key, (expected.get(key) ?? 0) + 1)
        total.set(position, (total.get(position) ?? 0) + 1)
      }
    }
    insertions.position.forEach(p => {
      bump(p, 'insertion')
    })
    clips.position.forEach((p, i) => {
      bump(p, clips.type[i] === 'soft' ? 'softclip' : 'hardclip')
    })
    const counted = new Map<string, number>()
    const stackTop = new Map<number, number>()
    interbaseCoverage.position.forEach((p, i) => {
      const from = interbaseCoverage.from[i]!
      expect(from).toBe(stackTop.get(p) ?? 0)
      stackTop.set(p, interbaseCoverage.to[i]!)
      counted.set(
        `${p} ${interbaseCoverage.type[i]}`,
        interbaseCoverage.to[i]! - from,
      )
      types.add(interbaseCoverage.type[i]!)
    })
    expect(counted).toEqual(expected)

    // an indicator stands where 4 events or more outnumber 30% of the deeper
    // flanking depth, at 8 reads or more, in its most common type's color
    const depthAt = (bp: number) => {
      const i = coverage.start.findIndex(
        (s, j) => s <= bp && bp < coverage.end[j]!,
      )
      return i === -1 ? 0 : coverage.depth[i]!
    }
    const shown = new Set(indicators.position)
    for (const [p, n] of total) {
      const depth = Math.max(depthAt(p - 1), depthAt(p))
      expect(shown.has(p)).toBe(depth >= 8 && n >= 4 && n > depth * 0.3)
    }
    indicators.position.forEach((p, i) => {
      const own = expected.get(`${p} ${indicators.type[i]}`)!
      for (const type of ['insertion', 'softclip', 'hardclip']) {
        expect(own).toBeGreaterThanOrEqual(expected.get(`${p} ${type}`) ?? 0)
      }
    })
    indicated += indicators.position.length
  }
  expect(types).toEqual(new Set(['insertion', 'softclip', 'hardclip']))
  expect(indicated).toBeGreaterThan(0)
})

test('the coverage band\u2019s depth axis is the display\u2019s: nice-rounded over every section, under coverage.encoding.y', async () => {
  const plain = await engine.alignments(BAM)
  const peak = Math.max(...plain.coverage.depth)
  const [min, max] = plain.coverageScale.domain
  expect(min).toBe(0)
  // a 32-read peak rounds up to 35, and a 45 px band labels its two ends
  expect(peak).toBe(32)
  expect(max).toBe(35)
  expect(plain.coverageScale.ticks).toEqual([0, 35])

  const pinned = await engine.alignments({
    ...BAM,
    display: { coverage: { encoding: { y: { scale: { domainMax: 15 } } } } },
  })
  expect(pinned.coverageScale.domain).toEqual([0, 15])

  const log = await engine.alignments({
    ...BAM,
    display: { coverage: { encoding: { y: { scale: { type: 'log' } } } } },
  })
  expect(log.coverageScale.type).toBe('log')
  expect(log.coverageScale.domain[0]).toBe(1)

  // 0 asks for the constant the domain gives, which the display resolves
  const symlog = await engine.alignments({
    ...BAM,
    display: {
      coverage: {
        encoding: { y: { scale: { type: 'symlog', constant: 0 } } },
      },
    },
  })
  expect(symlog.coverageScale.symlogConstant).toBeGreaterThan(0)

  const faceted = await engine.alignments({
    ...BAM,
    display: { facet: 'strand' },
  })
  expect(faceted.sections.key.length).toBeGreaterThan(1)
  expect(faceted.coverageScale.domain[1]).toBeGreaterThanOrEqual(
    Math.max(...faceted.coverage.depth),
  )
})

test('a coverage-only section keeps its coverage and lists no reads, as the display draws it', async () => {
  const facet = { field: 'strand' }
  const all = await engine.alignments({ ...BAM, display: { facet } })
  const [forward, reverse] = all.sections.label
  const folded = await engine.alignments({
    ...BAM,
    display: { facet: { ...facet, coverageOnly: ['1'] } },
  })
  expect(folded.sections).toEqual(all.sections)
  expect(folded.coverage).toEqual(all.coverage)
  for (const name of ['reads', 'mismatches'] as const) {
    expect(new Set(all[name].section)).toEqual(new Set([forward, reverse]))
    expect(new Set(folded[name].section)).toEqual(new Set([reverse]))
  }
  expect(folded.reads.start).toHaveLength(
    all.reads.section.filter(section => section === reverse).length,
  )
})

test('a coverage band the display does not draw autoscales to nothing and labels no ticks, and a mismatch keeps its frequency', async () => {
  const hidden = await engine.alignments({
    ...BAM,
    display: { coverage: { show: false } },
  })
  expect(hidden.coverage.depth).toEqual([])
  expect(hidden.coverageScale.domain).toEqual([0, 0])
  expect(hidden.coverageScale.ticks).toEqual([])
  const shown = await engine.alignments(BAM)
  expect(hidden.mismatches.frequency).toEqual(shown.mismatches.frequency)
  expect(hidden.mismatches.frequency.some(f => f > 0)).toBe(true)
})

test('the coverage ticks fit the band the track height leaves, as the display draws it', async () => {
  const tallBand = { coverage: { height: 100 } }
  const roomy = await engine.alignments({
    ...BAM,
    display: { ...tallBand, height: 400 },
  })
  const squeezed = await engine.alignments({
    ...BAM,
    display: { ...tallBand, height: 80 },
  })
  expect(roomy.coverageScale.domain).toEqual(squeezed.coverageScale.domain)
  expect(roomy.coverageScale.ticks.length).toBeGreaterThan(2)
  expect(squeezed.coverageScale.ticks).toHaveLength(2)
})

test('the display\u2019s sort object orders the rows', async () => {
  const plain = await engine.alignments(BAM)
  const site = plain.mismatches.position[0]!
  const sorted = await engine.alignments({
    ...BAM,
    display: { sort: { field: 'base', pos: site } },
  })
  const rowOf = (t: typeof sorted, i: number) => t.reads.row[i]!
  const bases = new Map<number, string>()
  sorted.mismatches.position.forEach((p, i) => {
    if (p === site) {
      bases.set(sorted.mismatches.read[i]!, sorted.mismatches.base[i]!)
    }
  })
  const covering = sorted.reads.start
    .map((_, i) => i)
    .filter(i => sorted.reads.start[i]! <= site && sorted.reads.end[i]! > site)
  const mismatched = covering
    .filter(i => bases.has(i))
    .map(i => rowOf(sorted, i))
  const matching = covering
    .filter(i => !bases.has(i))
    .map(i => rowOf(sorted, i))
  expect(mismatched.length).toBeGreaterThan(0)
  expect(Math.max(...mismatched)).toBeLessThan(Math.min(...matching))

  // the length order lays the longest reads out first, by their clipped extent
  const byLength = await engine.alignments({
    ...BAM,
    display: { sort: { field: 'length' } },
  })
  const lengths = byLength.reads.start.map((s, i) => byLength.reads.end[i]! - s)
  const top = [...lengths].sort((a, b) => b - a)[
    Math.floor(lengths.length / 20)
  ]!
  const first = byLength.reads.row.indexOf(0)
  expect(lengths[first]).toBeGreaterThanOrEqual(top)
  expect(byLength.reads.row).not.toEqual(plain.reads.row)
})

test('the display’s facet object splits the reads into sections, each laid out on its own', async () => {
  const plain = await engine.alignments(BAM)
  expect(plain.sections.label).toEqual([''])
  expect(new Set(plain.reads.section)).toEqual(new Set(['']))

  const t = await engine.alignments({
    ...BAM,
    display: { facet: { field: 'strand' } },
  })
  expect(t.sections.label).toHaveLength(2)
  expect(t.reads.start).toHaveLength(plain.reads.start.length)
  const sectionOfStrand = new Map<number, string>()
  t.reads.strand.forEach((strand, i) => {
    expect(sectionOfStrand.get(strand) ?? t.reads.section[i]).toBe(
      t.reads.section[i],
    )
    sectionOfStrand.set(strand, t.reads.section[i]!)
  })
  for (const label of t.sections.label) {
    const rows = t.reads.row.filter((_, i) => t.reads.section[i] === label)
    expect(Math.min(...rows)).toBe(0)
  }
  t.mismatches.read.forEach((r, i) => {
    expect(t.reads.section[r]).toBe(t.mismatches.section[i])
    expect(t.mismatches.position[i]).toBeGreaterThanOrEqual(t.reads.start[r]!)
    expect(t.mismatches.position[i]).toBeLessThan(t.reads.end[r]!)
  })
  expect(new Set(t.coverage.section)).toEqual(new Set(t.sections.label))

  const [first, second] = t.sections.key
  const reordered = await engine.alignments({
    ...BAM,
    display: { facet: { field: 'strand', sort: [second!, first!] } },
  })
  expect(reordered.sections.key).toEqual([second, first])
  const hidden = await engine.alignments({
    ...BAM,
    display: { facet: { field: 'strand', hidden: [first!] } },
  })
  expect(hidden.sections.key).toEqual([second])
})

test('sections share one color scale, so a read paints as it does unfaceted', async () => {
  const color = { field: 'tags.NM', scale: { type: 'linear' } }
  const key = (t: { reads: { name: string[]; start: number[] } }, i: number) =>
    `${t.reads.name[i]} ${t.reads.start[i]}`
  const whole = await engine.alignments({
    ...PAIRED_INVERSION,
    display: { encoding: { color } },
  })
  const colorOf = new Map(
    whole.reads.name.map((_, i) => [key(whole, i), whole.reads.color[i]]),
  )
  const faceted = await engine.alignments({
    ...PAIRED_INVERSION,
    display: { encoding: { color }, facet: { field: 'tags.NM' } },
  })
  expect(faceted.sections.label.length).toBeGreaterThan(2)
  expect(new Set(faceted.reads.color).size).toBeGreaterThan(4)
  faceted.reads.name.forEach((_, i) => {
    expect(faceted.reads.color[i]).toBe(colorOf.get(key(faceted, i)))
  })
})

test('a key over the facet’s own field lists its values as the sections stack', async () => {
  const t = await engine.alignments({
    ...READ_GROUPS,
    display: {
      encoding: { color: { field: 'tags.RG' } },
      facet: { field: 'tags.RG', sort: ['5', '4'] },
    },
  })
  expect(t.sections.key).toEqual(['5', '4'])
  expect(t.legend.label).toEqual(['5', '4'])
})

test('settings the tables cannot serve are refused, not drawn some other way', async () => {
  const t = await engine.alignments({
    ...BAM,
    display: { facet: { field: 'strand' } },
  })
  await expect(
    engine.alignments({
      ...BAM,
      display: { facet: { field: 'strand', hidden: t.sections.key } },
    }),
  ).rejects.toThrow(/every section/)
})

test('a faceted region with no reads is one empty section, not every section hidden', async () => {
  const t = await engine.alignments({
    ...SPLICED,
    region: { refName: 'ctgA', start: 49900, end: 50001 },
    display: { facet: { field: 'strand', hidden: ['1', '-1'] } },
  })
  expect(t.sections.label).toEqual([''])
  expect(t.reads.start).toHaveLength(0)
  expect(t.coverage.depth.every(d => d === 0)).toBe(true)
})

// An allele segment under the band's floor is not drawn, so it keys no base.
test('the base key names only the allele segments the band draws', async () => {
  const t = await engine.alignments({
    ...BAM,
    display: {
      pileup: { show: false },
      coverage: { alleles: { filter: [{ field: 'fraction', gte: 0.3 }] } },
    },
  })
  const drawn = new Set(
    t.alleleCoverage.base.filter((_, i) => t.alleleCoverage.shown[i]),
  )
  expect(t.alleleCoverage.shown).toContain(false)
  expect(new Set(t.baseLegend.label)).toEqual(drawn)
})

// The display's `effectiveFacet`: a chain's reads can differ in strand, so a
// strand facet under chain draws one section and says why.
test('a per-read facet under unit chain is one section, with a warning', async () => {
  const t = await engine.alignments({
    ...BAM,
    display: { unit: 'chain', facet: { field: 'strand' } },
  })
  expect(t.sections.label).toEqual([''])
  expect(t.warnings).toContainEqual(
    expect.stringContaining('unit: "chain" draws one ungrouped section'),
  )
})

test('a filter entry the reads cannot apply draws them unfiltered, and the warnings say so', async () => {
  const plain = await engine.alignments(BAM)
  const t = await engine.alignments({
    ...BAM,
    display: { filter: [{ field: 'strand', equal: 1 }] },
  })
  expect(t.reads.start).toEqual(plain.reads.start)
  expect(t.warnings).toEqual([
    expect.stringMatching(/^filter: .*flags\.REVERSE/),
  ])
})

/** A table's column by name, where the table has one. */
function columnOf(table: unknown, column: string): unknown[] {
  const values =
    typeof table === 'object' && table !== null
      ? Object.entries(table).find(([name]) => name === column)?.[1]
      : undefined
  return Array.isArray(values) ? values : []
}

test('a window inside a contig references only the reads it lists, the margin\u2019s mates included', async () => {
  const windows = [
    PAIRED_INVERSION,
    {
      ...PAIRED_INVERSION,
      region: { refName: 'ctgA', start: 21_000, end: 24_000 },
    },
  ]
  const displays = [
    { unit: 'chain' },
    { pileup: { connectors: { show: true } } },
  ]
  for (const fixture of windows) {
    for (const display of displays) {
      const t = await engine.alignments({ ...fixture, display })
      const keys = new Set(t.reads.key)
      const joined = [...t.connectors.key, ...t.connectors.mateKey]
      expect(joined.length).toBeGreaterThan(0)
      expect(joined.filter(key => !keys.has(key))).toEqual([])
      const byKey = new Map(t.reads.key.map((key, i) => [key, i]))
      t.connectors.key.forEach((key, i) => {
        const mate = byKey.get(t.connectors.mateKey[i]!)!
        expect(t.reads.name[mate]).toBe(t.reads.name[byKey.get(key)!])
      })
      const outside = t.reads.start.filter(
        (start, i) =>
          start >= fixture.region.end ||
          t.reads.end[i]! <= fixture.region.start,
      )
      expect(outside.length).toBeGreaterThan(0)
      for (const [name, table] of Object.entries(t)) {
        const reads = name === 'reads' ? [] : columnOf(table, 'read')
        for (const read of reads) {
          expect(typeof read === 'number' && read < t.reads.key.length).toBe(
            true,
          )
        }
      }
    }
  }
})

test('a chain puts a read, its mate and its split segments on one row, joined by connectors', async () => {
  const plain = await engine.alignments(PAIRED_INVERSION)
  const chained = await engine.alignments({
    ...PAIRED_INVERSION,
    display: { unit: 'chain' },
  })
  expect(plain.connectors.start).toHaveLength(0)
  expect(chained.connectors.color.every(c => /^#[0-9a-f]{6}$/.test(c))).toBe(
    true,
  )
  const listed = new Set(chained.reads.id)
  expect(plain.reads.id.every(id => listed.has(id))).toBe(true)
  const rows = new Map<string, Set<number>>()
  for (let i = 0; i < chained.reads.name.length; i++) {
    const row = rows.get(chained.reads.name[i]!) ?? new Set<number>()
    row.add(chained.reads.row[i]!)
    rows.set(chained.reads.name[i]!, row)
  }
  expect([...rows.values()].every(r => r.size === 1)).toBe(true)
  const paired = new Map<string, number[]>()
  for (let i = 0; i < chained.reads.name.length; i++) {
    const at = paired.get(chained.reads.name[i]!) ?? []
    at.push(i)
    paired.set(chained.reads.name[i]!, at)
  }
  const mates = [...paired.values()].filter(at => at.length > 1)
  expect(mates.length).toBeGreaterThan(10)
  const rowOfKey = new Map(
    chained.reads.key.map((key, i) => [key, chained.reads.row[i]!]),
  )
  const nameOfKey = new Map(
    chained.reads.key.map((key, i) => [key, chained.reads.name[i]!]),
  )
  const joined = new Set<string>()
  for (let i = 0; i < chained.connectors.start.length; i++) {
    const key = chained.connectors.key[i]!
    const mateKey = chained.connectors.mateKey[i]!
    expect(chained.connectors.row[i]).toBe(rowOfKey.get(key))
    expect(chained.connectors.endRow[i]).toBe(chained.connectors.row[i])
    expect(nameOfKey.get(mateKey)).toBe(nameOfKey.get(key))
    joined.add(nameOfKey.get(key)!)
  }
  for (const at of mates) {
    expect(joined.has(chained.reads.name[at[0]!]!)).toBe(true)
  }
  const spans = new Map<number, [number, number][]>()
  for (let i = 0; i < chained.reads.name.length; i++) {
    const at = paired.get(chained.reads.name[i]!)!
    const row = chained.reads.row[i]!
    const span: [number, number] = [
      Math.min(...at.map(j => chained.reads.start[j]!)),
      Math.max(...at.map(j => chained.reads.end[j]!)),
    ]
    const list = spans.get(row) ?? []
    if (!list.some(x => x[0] === span[0] && x[1] === span[1])) {
      list.push(span)
    }
    spans.set(row, list)
  }
  for (const list of spans.values()) {
    list.sort((a, b) => a[0] - b[0])
    for (let i = 1; i < list.length; i++) {
      expect(list[i]![0]).toBeGreaterThanOrEqual(list[i - 1]![1])
    }
  }
})

test("a chain's overlapping segments come back as spans on its row, in a neutral color", async () => {
  const plain = await engine.alignments(OVERLAP)
  const chained = await engine.alignments({
    ...OVERLAP,
    display: { unit: 'chain' },
  })
  expect(plain.overlaps.start).toHaveLength(0)
  expect(chained.overlaps.start).toEqual([1100, 2150])
  expect(chained.overlaps.end).toEqual([1200, 2300])
  expect(
    chained.overlaps.row.every(r => chained.connectors.row.includes(r)),
  ).toBe(true)
  expect(chained.overlaps.color.every(c => /^#[0-9a-f]{6}$/.test(c))).toBe(true)
})

test('pileup.collapsed lays each facet section on one row, its depth as overlap spans, as the display does', async () => {
  const faceted = await engine.alignments({
    ...BAM,
    display: { facet: { field: 'strand' } },
  })
  const collapsed = await engine.alignments({
    ...BAM,
    display: { facet: { field: 'strand' }, pileup: { collapsed: true } },
  })
  const sorted = await engine.alignments({
    ...BAM,
    display: {
      facet: { field: 'strand' },
      pileup: { collapsed: true },
      sort: 'length',
    },
  })
  const plain = await engine.alignments({
    ...BAM,
    display: { pileup: { collapsed: true } },
  })
  expect(Math.max(...faceted.reads.row)).toBeGreaterThan(0)
  expect(new Set(collapsed.reads.row)).toEqual(new Set([0]))
  expect(collapsed.overlaps.start.length).toBeGreaterThan(0)
  expect(new Set(collapsed.overlaps.row)).toEqual(new Set([0]))
  expect(collapsed.warnings).toEqual([])
  expect(sorted.warnings).toEqual([
    expect.stringContaining('under pileup.collapsed'),
  ])
  expect(plain.reads.row).toEqual((await engine.alignments(BAM)).reads.row)
  expect(plain.warnings).toEqual([])
})

test('a chain’s overlaps and their key rows come back only where the display draws them, from a 3 px read', async () => {
  const labels = ['Split segments overlap here', 'Mates overlap here']
  const plain = await engine.alignments(OVERLAP)
  const chained = await engine.alignments({
    ...OVERLAP,
    display: { unit: 'chain' },
  })
  const thin = await engine.alignments({
    ...OVERLAP,
    display: { unit: 'chain', pileup: { mark: { height: 2 } } },
  })
  for (const label of labels) {
    expect(plain.legend.label).not.toContain(label)
    expect(thin.legend.label).not.toContain(label)
  }
  expect(chained.legend.label.slice(-2)).toEqual(labels)
  const keyed = chained.legend.color.slice(-2)
  expect(new Set(keyed).size).toBe(2)
  expect(new Set(chained.overlaps.color)).toEqual(new Set(keyed))
  expect(thin.overlaps.start).toHaveLength(0)
  expect(thin.connectors.start).toEqual(chained.connectors.start)
})

test('a chain over split reads paints each read by its own strand', async () => {
  const both = {
    ...LONG_READS,
    region: { refName: 'ctgA', start: 1000, end: 36000 },
  }
  const chained = await engine.alignments({
    ...both,
    display: { unit: 'chain', encoding: { color: { field: 'strand' } } },
  })
  const split = await engine.alignments({
    ...both,
    display: { encoding: { color: { field: 'strand' } } },
  })
  expect(chained.connectors.start.length).toBeGreaterThan(0)
  expect(chained.reads.start).toEqual(split.reads.start)
  expect(new Set(chained.reads.color).size).toBeGreaterThan(1)
})

test('in a chain under insert size and orientation, a split segment paints the color strand gives it', async () => {
  const both = {
    ...LONG_READS,
    region: { refName: 'ctgA', start: 1000, end: 36000 },
  }
  const oriented = await engine.alignments({
    ...both,
    display: { unit: 'chain', encoding: { color: 'insertSizeAndOrientation' } },
  })
  const stranded = await engine.alignments({
    ...both,
    display: { unit: 'chain', encoding: { color: 'strand' } },
  })
  const { level, strand, color } = oriented.reads
  const segments = level.flatMap((l, i) =>
    l === 'unpairedSplitForward' || l === 'unpairedSplitReverse' ? [i] : [],
  )
  expect(new Set(segments.map(i => level[i]))).toEqual(
    new Set(['unpairedSplitForward', 'unpairedSplitReverse']),
  )
  for (const i of segments) {
    expect([level[i], strand[i]]).toEqual([
      level[i],
      level[i] === 'unpairedSplitForward' ? 1 : -1,
    ])
    expect(color[i]).toBe(stranded.reads.color[i])
  }
})

test('a chain’s connectors carry what places each curve, and place at a host’s px per bp', async () => {
  const t = await engine.alignments({
    ...PAIRED_INVERSION,
    display: { unit: 'chain' },
  })
  const c = t.connectors
  expect(c.start.length).toBeGreaterThan(0)
  expect(c.endRegion.every(r => r === 0)).toBe(true)
  expect([...c.strand, ...c.endStrand].every(s => Math.abs(s) === 1)).toBe(true)
  expect(c.dip.every(d => d >= 0)).toBe(true)
  expect(c.dip.some(d => d > 0)).toBe(true)
  expect(c.width.every(w => w > 0)).toBe(true)
  expect(c.kind).toContain('curve')
  expect(new Set(c.width.filter((_, i) => c.kind[i] !== 'loop'))).toEqual(
    new Set([1.5]),
  )
  expect(c.opacity.every(o => o > 0 && o <= 1)).toBe(true)
  expect(c.color.every(color => t.arcLegend.color.includes(color))).toBe(true)
  const curves = engine.alignmentConnectorCurves({
    pxPerBp: 1200 / 14000,
    featureHeight: t.readPitch.featureHeight,
    featureSpacing: t.readPitch.featureSpacing,
    connectors: c,
  })
  for (let i = 0; i < c.start.length; i++) {
    const below = c.kind[i] !== 'straight' && c.dip[i]! > 0
    expect(Number.isFinite(curves.handle[i])).toBe(true)
    expect(Number.isFinite(curves.endHandle[i])).toBe(true)
    expect(curves.handleRow[i]! > c.row[i]!).toBe(below)
  }
})

test('every connector’s dip ends above the bottom of its rows, as the display draws it scrolled to its end', async () => {
  const t = await engine.alignments({
    ...PAIRED_INVERSION,
    display: { pileup: { connectors: { show: true } } },
  })
  const { featureHeight, featureSpacing } = t.readPitch
  const pitch = featureHeight + featureSpacing
  const floor = (Math.max(...t.reads.row) + 1) * pitch
  const c = t.connectors
  const apexes = c.kind.flatMap((kind, i) =>
    kind === 'straight'
      ? []
      : [
          Math.max(c.row[i]!, c.endRow[i]!) * pitch +
            featureHeight / 2 +
            c.dip[i]!,
        ],
  )
  expect(apexes.length).toBeGreaterThan(0)
  expect(Math.max(...apexes)).toBeLessThan(floor)
})

test('a curve the bottom row flattens to no dip stays a curve on its row, where a bow rises over it', async () => {
  const t = await engine.alignments({
    ...PAIRED_INVERSION,
    display: {
      unit: 'chain',
      pileup: { mark: { height: 3 } },
      filter: [{ field: 'svSignal', equal: true }],
    },
  })
  const c = t.connectors
  const flat = c.kind.flatMap((kind, i) =>
    kind === 'curve' && c.dip[i] === 0 ? [i] : [],
  )
  expect(flat.length).toBeGreaterThan(0)
  const curves = engine.alignmentConnectorCurves({
    pxPerBp: 1200 / 14000,
    featureHeight: t.readPitch.featureHeight,
    featureSpacing: t.readPitch.featureSpacing,
    connectors: c,
  })
  for (const i of flat) {
    expect(curves.handleRow[i]).toBe(c.row[i])
  }
  const bowed = engine.alignmentConnectorCurves({
    pxPerBp: 1200 / 14000,
    featureHeight: t.readPitch.featureHeight,
    featureSpacing: t.readPitch.featureSpacing,
    connectors: { ...c, kind: c.kind.map(() => 'bow' as const) },
  })
  for (const i of flat) {
    expect(bowed.handleRow[i]).toBeLessThan(c.row[i]!)
  }
})

test('a junction skipping a segment not shown whose ends face one way runs straight along its row', async () => {
  const t = await engine.alignments({
    adapterConfig: SPLIT_INVERSION_GAP.adapterConfig,
    regions: SPLIT_INVERSION_GAP.regions,
    display: { unit: 'chain' },
  })
  const c = t.connectors
  const grey = cssColorToHex(resolvePalette().readThroughHidden)
  const throughHidden = c.color.flatMap((color, i) =>
    color === grey ? [i] : [],
  )
  expect(throughHidden).toHaveLength(2)
  for (const i of throughHidden) {
    expect(c.kind[i]).toBe('straight')
    expect(c.dip[i]).toBe(0)
    expect(c.endRow[i]).toBe(c.row[i])
  }
})

test('a junction through a region not shown paints the through-hidden neutral and keys its own row, not its class', async () => {
  const t = await engine.alignments({
    adapterConfig: SPLIT_INVERSION_GAP.adapterConfig,
    regions: SPLIT_INVERSION_GAP.regions,
    display: { unit: 'chain' },
  })
  const c = t.connectors
  const grey = cssColorToHex(resolvePalette().readThroughHidden)
  expect(c.color.filter(color => color === grey)).toHaveLength(2)
  expect(c.color.filter(color => color !== grey).length).toBeGreaterThan(0)
  expect(new Set(t.arcLegend.color)).toEqual(new Set(c.color))
  expect(t.arcLegend.label[t.arcLegend.color.indexOf(grey)]).toBe(
    'Split read (skips parts out of view)',
  )
})

test('the glyph hands R the splice line’s fade at the read height, and the size labels’ rules', async () => {
  const tall = await engine.alignments(SPLICED)
  const compact = await engine.alignments({
    ...SPLICED,
    display: { pileup: { mark: { height: 3 } } },
  })
  expect(tall.glyph.intronAlpha).toBe(0.5)
  expect(compact.glyph.intronAlpha).toBeGreaterThan(0.25)
  expect(compact.glyph.intronAlpha).toBeLessThan(0.5)
  const { minHeight, minPxPerBp, digitPx, fadeLo, fadeHi, fadeFloor } =
    tall.glyph.label
  expect(minHeight).toBeGreaterThan(3)
  expect(minPxPerBp).toBeGreaterThan(1)
  expect(digitPx).toBeGreaterThan(3)
  expect(fadeLo).toBeGreaterThan(1)
  expect(fadeHi).toBeGreaterThan(fadeLo)
  expect(fadeFloor).toBeGreaterThan(0)
  expect(fadeFloor).toBeLessThan(1)
})

test('the display’s pileup.softclips.show lays reads out by their clipped extent', async () => {
  const plain = await engine.alignments(PAIRED_INVERSION)
  const clipped = await engine.alignments({
    ...PAIRED_INVERSION,
    display: { pileup: { softclips: { show: true } } },
  })
  expect(clipped.reads.start).toEqual(plain.reads.start)
  expect(clipped.reads.row).not.toEqual(plain.reads.row)
})

test('read connections come back as the display’s band draws them', async () => {
  const off = await engine.alignments(PAIRED_INVERSION)
  expect(off.arcs.start).toHaveLength(0)
  expect(off.arcLegend.label).toEqual([])

  const arcs = await engine.alignments({
    ...PAIRED_INVERSION,
    display: { readConnections: { show: true } },
  })
  const n = arcs.arcs.start.length
  expect(n).toBeGreaterThan(100)
  for (const column of Object.values(arcs.arcs)) {
    expect(column).toHaveLength(n)
  }
  expect(new Set(arcs.arcs.shape)).toEqual(new Set(['arc']))
  expect(new Set(arcs.arcs.level)).toEqual(new Set(['normal', 'LL', 'RR']))
  expect(new Set(arcs.arcs.class)).toEqual(new Set(['', 'inversion']))
  expect(
    new Set(
      arcs.arcs.level.filter((_, i) => arcs.arcs.class[i] === 'inversion'),
    ),
  ).toEqual(new Set(['LL']))
  arcs.arcs.start.forEach((start, i) => {
    const radius = Math.abs(arcs.arcs.end[i]! - start) / 2
    expect(Math.abs(arcs.arcs.y[i]! - radius)).toBeLessThanOrEqual(1)
    expect(arcs.arcLegend.color).toContain(arcs.arcs.color[i])
  })
  expect(new Set(arcs.arcs.color)).toEqual(new Set(arcs.arcLegend.color))
  // the LL pairs and the inversion splits they mirror paint one color, keyed
  // once, as the display's key folds them
  expect(arcs.arcLegend.color).toHaveLength(new Set(arcs.arcLegend.color).size)
  expect(arcs.arcLegend.label).toContain('LL pair or inversion split')
  expect(arcs.arcLegendTitle).toBe('Arc colors')
  expect(new Set(arcs.arcs.width)).toEqual(new Set([1]))

  const abnormal = await engine.alignments({
    ...PAIRED_INVERSION,
    display: {
      readConnections: { show: true, ordinaryPairs: { show: false } },
    },
  })
  expect(abnormal.arcs.level).not.toContain('normal')
  expect(abnormal.arcs.start).toHaveLength(
    arcs.arcs.level.filter(l => l !== 'normal').length,
  )

  const cloud = await engine.alignments({
    ...PAIRED_INVERSION,
    display: { readConnections: { show: true, mark: 'rule' } },
  })
  expect(cloud.arcs.level).not.toContain('normal')
  expect(new Set(cloud.arcs.shape)).toEqual(new Set(['flat', 'flatSplit']))
  expect(new Set(cloud.arcs.opacity)).toEqual(new Set([0.7]))
  cloud.arcs.span.forEach((span, i) => {
    expect(Math.abs(cloud.arcs.y[i]! - span)).toBeLessThanOrEqual(span * 0.08)
  })
  expect(cloud.arcSpanMax).toBe(Math.max(...cloud.arcs.span))
  expect(cloud.arcLegendTitle).toBe('Read cloud colors')

  const faceted = await engine.alignments({
    ...PAIRED_INVERSION,
    display: { readConnections: { show: true }, facet: { field: 'strand' } },
  })
  expect(faceted.arcs.start).toHaveLength(n)
  expect(new Set(faceted.arcs.section)).toEqual(new Set(faceted.sections.label))
})

test('an arc’s stroke widens with the reads behind it, as the band strokes it', async () => {
  const { arcs } = await engine.alignments({
    ...LONG_READS,
    display: {
      readConnections: {
        show: true,
        encoding: { strokeWidth: { field: 'reads', scale: { range: [2, 8] } } },
      },
    },
  })
  const widthAt = new Map(arcs.support.map((s, i) => [s, arcs.width[i]!]))
  expect(widthAt.get(1)).toBe(2)
  const supports = [...widthAt.keys()].sort((a, b) => a - b)
  expect(supports.length).toBeGreaterThan(1)
  for (let i = 1; i < supports.length; i++) {
    expect(widthAt.get(supports[i]!)).toBeGreaterThan(
      widthAt.get(supports[i - 1]!)!,
    )
  }
  expect(Math.max(...arcs.width)).toBeLessThanOrEqual(8)
})

test('every mark carries the color the display paints it, keyed beside the reads', async () => {
  const t = await engine.alignments(SPLICED)
  const colors = alignmentColors()
  for (const name of [
    'mismatches',
    'gaps',
    'insertions',
    'clips',
    'coverage',
    'alleleCoverage',
    'interbaseCoverage',
    'indicators',
    'junctions',
  ] as const) {
    const table = t[name] as Record<string, ArrayLike<unknown>>
    expect(table.color).toHaveLength(Object.values(table)[0]!.length)
  }
  t.mismatches.base.forEach((b, i) => {
    expect(t.mismatches.color[i]).toBe(cssColorToHex(colors.bases[b]!))
  })
  t.gaps.type.forEach((type, i) => {
    expect(t.gaps.color[i]).toBe(
      cssColorToHex(type === 'skip' ? colors.skip : colors.deletion),
    )
  })
  expect(new Set(t.coverage.color)).toEqual(
    new Set([cssColorToHex(colors.coverage)]),
  )
  expect(new Set(t.junctions.color)).toEqual(
    new Set([cssColorToHex(colors.forward)]),
  )
  expect(t.baseLegendTitle).toBe('Base')
  expect(t.baseLegend.label).toEqual(
    ['A', 'C', 'G', 'T', 'N'].filter(
      b =>
        t.mismatches.base.includes(b) ||
        t.alleleCoverage.base.some(
          (a, i) => a === b && t.alleleCoverage.shown[i],
        ),
    ),
  )
  t.baseLegend.label.forEach((b, i) => {
    expect(t.baseLegend.color[i]).toBe(cssColorToHex(colors.bases[b]!))
  })
  expect(t.junctionLegend).toEqual({
    label: ['Forward transcript strand'],
    color: [cssColorToHex(colors.forward)],
  })
  expect(new Set(t.interbaseLegend.color)).toEqual(
    new Set(t.interbaseCoverage.color),
  )
  expect(t.readPitch).toEqual({ featureHeight: 7, featureSpacing: 2 })
  const thin = await engine.alignments({
    ...SPLICED,
    display: { pileup: { mark: { height: 3 } } },
  })
  expect(thin.readPitch).toEqual({ featureHeight: 3, featureSpacing: 0 })
})

test('a modifications layer mutes every base, and the base key goes empty', async () => {
  const muted = cssColorToHex(resolvePalette().mutedSnpBase)
  for (const field of ['modifications', 'bisulfite']) {
    const t = await engine.alignments({
      ...METHYLATED,
      display: {
        pileup: {
          bases: { show: true, encoding: { color: { field } } },
        },
      },
    })
    expect(t.mismatches.color.length).toBeGreaterThan(0)
    expect(new Set(t.mismatches.color)).toEqual(new Set([muted]))
    expect(new Set(t.alleleCoverage.color)).toEqual(new Set([muted]))
    expect(t.baseLegend).toEqual({ label: [], color: [] })
    expect(t.markLegend.label).toContain('SNP/Mismatch')
  }
  const plain = await engine.alignments(METHYLATED)
  expect(plain.mismatches.color).not.toContain(muted)
  expect(plain.baseLegend.label.length).toBeGreaterThan(0)
})

test('the marks on the reads are keyed in the colors they paint, with coverage hidden too', async () => {
  const t = await engine.alignments({
    ...METHYLATED,
    display: { coverage: { show: false } },
  })
  const colorOf = (label: string) =>
    t.markLegend.color[t.markLegend.label.indexOf(label)]
  expect(t.markLegendTitle).toBe('Alignment marks')
  expect(t.interbaseLegend.label).toEqual([])
  expect(new Set(t.gaps.color)).toContain(colorOf('Deletion'))
  expect(new Set(t.insertions.color)).toContain(colorOf('Insertion'))
})

test('a junction says whether the display shows it, its arc height, its stroke and its opacity', async () => {
  const all = await engine.alignments(SPLICED)
  const { count } = all.junctions
  expect(all.junctions.shown.every(Boolean)).toBe(true)
  const floor = Math.max(...count)
  const t = await engine.alignments({
    ...SPLICED,
    display: { filter: [{ field: 'junction.reads', gte: floor }] },
  })
  expect(t.junctions.count).toEqual(count)
  expect(t.junctions.shown).toEqual(count.map(c => c >= floor))
  expect(t.junctions.shown).toContain(false)
  const hidden = await engine.alignments({
    ...SPLICED,
    display: { filter: [{ field: 'junction.canonical', equal: true }] },
  })
  expect(hidden.junctions.shown).toEqual(
    all.junctions.motif.map(m => m !== 'non-canonical'),
  )
  const junctionArcHeightFraction = (span: number) =>
    0.3 +
    0.65 *
      Math.min(1, Math.max(0, Math.log(span / 50) / Math.log(100_000 / 50)))
  all.junctions.start.forEach((start, i) => {
    const span = all.junctions.end[i]! - start
    expect(all.junctions.arcHeight[i]).toBeCloseTo(
      junctionArcHeightFraction(span),
      12,
    )
    expect(all.junctions.strokeWidth[i]).toBeCloseTo(
      Math.min(6, Math.max(1, 1.25 * Math.log10(count[i]! + 1))),
      12,
    )
    expect(all.junctions.opacity[i]).toBeCloseTo(
      1 - (0.45 * (all.junctions.strokeWidth[i]! - 1)) / 5,
      12,
    )
  })
})

test('the junction key lists the split classes shown, and nothing while the junctions band is hidden', async () => {
  const t = await engine.alignments(LONG_READS)
  const splits = new Set(
    t.junctions.level
      .map((level, i) => `${t.junctions.class[i]} ${level}`)
      .filter((_, i) => t.junctions.source[i] === 'split'),
  )
  expect(splits.size).toBeGreaterThan(0)
  expect(t.junctionLegend.label).toHaveLength(splits.size)
  const hidden = await engine.alignments({
    ...LONG_READS,
    display: { junctions: { show: false } },
  })
  expect(hidden.junctions.level).toEqual([])
  expect(hidden.junctionLegend).toEqual({ label: [], color: [] })
})

test('the junction key keys the junctions touching the window, not those only in the margin fetched around it', async () => {
  const region = { refName: 'ctgA', start: 20500, end: 23100 }
  const t = await engine.alignments({ ...SPLICED, region })
  const inMargin = t.junctions.start.map(
    (start, i) => start >= region.end || t.junctions.end[i]! <= region.start,
  )
  expect(
    t.junctions.strand.filter((strand, i) => inMargin[i] && strand === -1),
  ).not.toEqual([])
  expect(
    t.junctions.strand.filter((strand, i) => !inMargin[i] && strand === 1),
  ).not.toEqual([])
  expect(t.junctionLegend.label).toEqual(['Forward transcript strand'])
})

test('an allele segment is shown where its share of the depth passes coverage.alleles.filter', async () => {
  const all = await engine.alignments(BAM)
  expect(all.alleleCoverage.shown.every(Boolean)).toBe(true)
  const t = await engine.alignments({
    ...BAM,
    display: {
      coverage: { alleles: { filter: [{ field: 'fraction', gte: 0.5 }] } },
    },
  })
  expect(t.alleleCoverage.shown).toEqual(
    t.alleleCoverage.from.map(
      (from, i) => t.alleleCoverage.to[i]! - from >= 0.5,
    ),
  )
  expect(t.alleleCoverage.shown).toContain(true)
  expect(t.alleleCoverage.shown).toContain(false)
})

const AXIS_DEFAULTS = {
  tree: true,
  branchLength: true,
  labels: true,
  width: 80,
  grid: false,
}

test('config is the display’s resolved config, the slots the call set and the defaults it left', async () => {
  const t = await engine.alignments({
    ...BAM,
    display: {
      filter: [{ field: 'junction.reads', gte: 5 }],
      encoding: { color: { field: 'strand' } },
    },
  })
  expect(t.config.filter).toContainEqual({ field: 'junction.reads', gte: 5 })
  expect(t.config.filter).toContainEqual({ field: 'flags.DUP', equal: false })
  expect(t.config.encoding).toMatchObject({ color: { field: 'strand' } })
  expect(t.config.coverage).toMatchObject({ height: 45, show: true })
  const display = { height: 150 }
  const others = [
    [await engine.features({ ...GFF3, display }), 'heightMode', 'fit'],
    [
      await engine.wiggle({ ...SIGNED_BIGWIG, display }),
      'data',
      { resolution: 1 },
    ],
  ] as const
  for (const [tables, slot, value] of others) {
    expect(tables.config.height).toBe(150)
    expect(tables.config[slot]).toEqual(value)
  }
  const variants = await engine.variants({ ...DOG_VCF, display })
  expect(variants.config.height).toBe(150)
  expect(variants.config.rows).toMatchObject({ axis: AXIS_DEFAULTS })
})

test('a region of the reference reads as its bases', async () => {
  const bases = await engine.sequence({
    sequenceAdapter: BAM.sequenceAdapter,
    region: { refName: 'ctgA', start: 1000, end: 1010 },
  })
  expect(bases).toMatch(/^[ACGTNacgtn]{10}$/)
})

// The worker packs the coverage bars for the GPU at most 262,144 to a region,
// so a 450 kb window draws 2 bp bars while its depths stay per base.
test('a region wider than the GPU coverage bar cap keeps its per-base depths and frequencies', async () => {
  const rows = ({ coverage, mismatches }: AlignmentTables, start: number) => {
    const inside = (p: number) => p >= start && p < start + 5000
    return {
      coverage: coverage.start.flatMap((s, i) =>
        inside(s)
          ? [
              [
                s,
                coverage.end[i],
                coverage.depth[i],
                coverage.forward[i],
                coverage.reverse[i],
              ],
            ]
          : [],
      ),
      frequencies: mismatches.position.flatMap((p, i) =>
        inside(p) ? [[p, mismatches.base[i], mismatches.frequency[i]]] : [],
      ),
    }
  }
  const wide = await engine.alignments(WIDE_RNASEQ)
  expect(wide.coverage.start.length).toBeGreaterThan(262144)
  for (const start of [0, 10000, 30000]) {
    const narrow = rows(
      await engine.alignments({
        ...WIDE_RNASEQ,
        region: { refName: 'ctgA', start, end: start + 5000 },
      }),
      start,
    )
    expect(narrow.coverage).toHaveLength(5000)
    expect(narrow.frequencies.length).toBeGreaterThan(0)
    expect(rows(wide, start)).toEqual(narrow)
  }
})

test('a region over the byte limit is refused before any read is fetched', async () => {
  await expect(engine.alignments({ ...BAM, byteLimit: 1000 })).rejects.toThrow(
    /over the 1000-byte limit/,
  )
})

test('a refusal names the region asked for, not the margin fetched around it', async () => {
  const asked =
    /^ctgA:1000-6000 needs \d+ bytes of \w+, over the 1000-byte limit/
  for (const read of [
    engine.alignments({ ...BAM, byteLimit: 1000 }),
    engine.features({ ...GFF3, region: BAM.region, byteLimit: 1000 }),
  ]) {
    await expect(read).rejects.toThrow(asked)
  }
  const { region } = DOG_VCF
  await expect(
    engine.variants({ ...DOG_VCF, byteLimit: 1000 }),
  ).rejects.toThrow(
    new RegExp(
      `^${region.refName}:${region.start}-${region.end} needs \\d+ bytes of variants, over the 1000-byte limit`,
    ),
  )
  const span = BAM.region.end - BAM.region.start
  await expect(
    engine.alignments({ ...BAM, spanLimit: span }),
  ).resolves.toBeDefined()
  await expect(
    engine.alignments({ ...BAM, spanLimit: span - 1 }),
  ).rejects.toThrow(`ctgA:1000-6000 spans ${span} bp of alignments`)
})

test('a region over the span limit is refused before any read is fetched', async () => {
  await expect(engine.alignments({ ...BAM, spanLimit: 100 })).rejects.toThrow(
    /spans \d+ bp of alignments, over the 100-bp limit/,
  )
  const [whole] = (
    await engine.fileRegions({ adapterConfig: BAM.adapterConfig })
  ).refName
  await expect(
    engine.alignments({
      ...BAM,
      region: { refName: whole!, start: 0, end: 2 ** 31 - 1 },
    }),
  ).rejects.toThrow(/over the 10000000-bp limit/)
})
