import { SimpleFeature } from '@jbrowse/core/util'
import { detectSimplexModifications } from '@jbrowse/modifications-utils'

import { basesFilterOf } from '../../shared/basesFilter.ts'
import { layerForTest } from '../../shared/splitField.fixture.ts'
import {
  extractMethylation,
  extractModifications,
} from '../modification/extract.ts'
import { computeModificationCoverage } from './compute.ts'
import { computeReadBaseCounts } from './readBaseCounts.ts'

import type { ModificationEntry } from '../../shared/webglRpcTypes.ts'
import type { Region } from '@jbrowse/core/util'
import type { ModificationType } from '@jbrowse/modifications-utils'

function mulberry32(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const COMPLEMENT: Record<string, string> = { A: 'T', C: 'G', G: 'C', T: 'A' }
const LEN = 24
const START = 100

// What producers write: dorado's separate and combined groups, 4mC and 2OmeC
// beside 5mC, Fiber-seq's two strands, duplex calls
const TAGS = [
  ['C+m?'],
  ['C+m'],
  ['C+h?', 'C+m?'],
  ['C+mh?'],
  ['C+21839?', 'C+m?'],
  ['C+19228', 'C+m'],
  ['C+m?', 'A+a', 'T-a'],
  ['C+m?', 'G-m?'],
  ['C+h?', 'C+m?', 'G-h?', 'G-m?'],
  // one type of a base called on both strands, the other on one
  ['C+h?', 'C+m?', 'G-m?'],
  // types on paired bases, and one of any base
  ['C+m?', 'G+o?'],
  ['A+a', 'T+17802'],
  ['N+n?', 'C+m?'],
]

function makeReads(groups: string[], random: () => number) {
  const base = () => 'ACGT'[Math.floor(random() * 4)]!
  const ref = Array.from({ length: LEN }, () =>
    random() < 0.6 ? 'CG' : base(),
  )
    .join('')
    .slice(0, LEN)
  return Array.from({ length: 1 + Math.floor(random() * 8) }, (_, i) => {
    const strand = random() < 0.5 ? 1 : -1
    // a few read errors, so columns mix bases
    const seq = Array.from(ref)
      .map(b => (random() < 0.1 ? base() : b))
      .join('')
    const sequenced =
      strand === 1
        ? Array.from(seq)
        : Array.from(seq)
            .reverse()
            .map(b => COMPLEMENT[b]!)
    const ml: number[] = []
    const mm = groups.map(header => {
      const deltas: number[] = []
      let skipped = 0
      for (const b of sequenced) {
        if (header.startsWith(b) || header.startsWith('N')) {
          if (random() < 0.7) {
            deltas.push(skipped)
            skipped = 0
            for (let t = 0; t < (header.includes('mh') ? 2 : 1); t++) {
              ml.push(Math.floor(random() * 256))
            }
          } else {
            skipped++
          }
        }
      }
      return `${[header, ...deltas].join(',')};`
    })
    // some reads carry no ML, some one cut short
    const kind = random()
    return new SimpleFeature({
      uniqueId: `r${i}`,
      refName: 'ctgA',
      start: START,
      end: START + LEN,
      strand,
      CIGAR: `${LEN}M`,
      seq,
      tags: {
        MM: mm.join(''),
        ...(kind < 0.1
          ? {}
          : { ML: kind < 0.2 ? ml.slice(0, ml.length >> 1) : ml }),
      },
    })
  })
}

function stack(reads: SimpleFeature[], unmodified: boolean, floor: number) {
  const region = {
    assemblyName: 'volvox',
    refName: 'ctgA',
    start: START,
    end: START + LEN,
  } satisfies Region
  const filter = basesFilterOf([{ field: 'probability', gte: floor }])
  const layer = layerForTest({ field: 'modifications', unmodified, filter })
  const seen = new Map<string, ModificationType>()
  const marks: ModificationEntry[] = []
  for (const [i, read] of reads.entries()) {
    const strand = read.get('strand') as 1 | -1
    const parsed = extractModifications(
      read,
      i,
      START,
      strand,
      region,
      layer,
      new Set(),
      seen,
      marks,
    )
    if (unmodified && parsed) {
      extractMethylation(i, START, strand, region, parsed, marks, filter)
    }
  }
  const { positions, heights } = computeModificationCoverage(
    marks,
    computeReadBaseCounts(reads, new Set(marks.map(m => m.position))),
    {
      depths: new Float32Array(LEN).fill(reads.length),
      maxDepth: reads.length,
      startPos: START,
    },
    detectSimplexModifications([...seen.values()]),
  )
  const totals = new Map<number, number>()
  for (const [i, position] of positions.entries()) {
    totals.set(position, (totals.get(position) ?? 0) + heights[i]!)
  }
  return { marks, tallest: Math.max(0, ...totals.values()) }
}

// A bar above the depth says more reads carry the modification than there are
describe.each(TAGS.map(t => [t.join(';'), t] as const))('%s', (_, groups) => {
  test.each([
    ['by type', false],
    ['two-color', true],
  ] as const)(
    '%s: one mark per base of a read, and no bar above the depth',
    (_view, unmodified) => {
      const random = mulberry32(7)
      let marked = 0
      let doubled = 0
      let tallestSeen = 0
      for (let round = 0; round < 150; round++) {
        const reads = makeReads(groups, random)
        for (const floor of [0, 0.1, 0.5]) {
          const { marks, tallest } = stack(reads, unmodified, floor)
          marked += marks.length
          doubled +=
            marks.length -
            new Set(marks.map(m => `${m.readIndex}:${m.position}`)).size
          tallestSeen = Math.max(tallestSeen, tallest)
        }
      }
      expect(marked).toBeGreaterThan(1000)
      expect(doubled).toBe(0)
      expect(tallestSeen).toBeLessThanOrEqual(1 + 1e-5)
    },
  )
})
