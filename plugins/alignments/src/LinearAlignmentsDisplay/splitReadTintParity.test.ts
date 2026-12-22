import { namesToBlock } from '@jbrowse/alignments-core'
import {
  SAM_FLAG_FIRST_IN_PAIR,
  SAM_FLAG_PAIRED,
  SAM_FLAG_REVERSE,
  SAM_FLAG_SECOND_IN_PAIR,
  SAM_FLAG_SUPPLEMENTARY,
} from '@jbrowse/cigar-utils'
import { adapterRefNameText } from '@jbrowse/core/util'

import { baseWorkerPileupData } from '../RenderAlignmentDataRPC/pileupData.fixture.ts'
import { withoutLayout } from '../RenderAlignmentDataRPC/sortLayout.ts'
import { iterLinkedPairs } from '../features/linkedReads/compute.ts'
import { arcSlotCategory } from '../shaders/palettes.ts'
import { linkedReadColorSlot } from '../shaders/slang/alignmentsUniforms.js.generated.ts'
import { attachChainFields } from './chainFields.ts'
import { readColorCategory } from './colorUtils.ts'

import type {
  ChainPileupData,
  WorkerPileupData,
} from '../RenderAlignmentDataRPC/types.ts'
import type { AdapterRefName } from '@jbrowse/core/util'

interface Rec {
  id: string
  start: number
  end: number
  flags: number
  strand: number
  clip: number
  alignedBases: number
  sa: string
}

const READ_LEN = 100

function cigar(strand: number, clip: number, aligned: number) {
  const rest = READ_LEN - clip - aligned
  const [left, right] = strand > 0 ? [clip, rest] : [rest, clip]
  return `${left ? `${left}S` : ''}${aligned}M${right ? `${right}S` : ''}`
}

function saEntry(p: Omit<Rec, 'sa' | 'id' | 'flags'>) {
  return `chr1,${p.start + 1},${p.strand > 0 ? '+' : '-'},${cigar(p.strand, p.clip, p.alignedBases)},60,0;`
}

function region(reads: Rec[]): WorkerPileupData {
  return {
    ...baseWorkerPileupData(reads.length),
    readKeys: reads.map(r => r.id),
    ...namesToBlock(reads.map(() => 'q')),
    readPositions: Uint32Array.from(reads.flatMap(r => [r.start, r.end])),
    readFlags: Uint16Array.from(reads.map(r => r.flags)),
    readStrands: Int8Array.from(reads.map(r => r.strand)),
    readPairOrientations: new Uint8Array(reads.length),
    readInsertSizes: new Float32Array(reads.length),
    readSuppAlignments: reads.map(r => r.sa),
    readClipAtStart: Uint32Array.from(reads.map(r => r.clip)),
    readAlignedBases: Uint32Array.from(reads.map(r => r.alignedBases)),
  }
}

function colored(data: ChainPileupData) {
  const bake = {
    ...data,
    readFillColors: new Uint32Array(data.readStrands.length),
  }
  return [...data.readStrands].map((_, i) =>
    readColorCategory(i, bake, 'insertSizeAndOrientation', { unit: 'chain' }),
  )
}

const TINT_OF: Record<string, string> = {
  splitInvLL: 'splitInversionLL',
  splitInvRR: 'splitInversionRR',
  splitForward: 'splitSameStrand',
  splitBack: 'splitDuplication',
  splitInsertion: 'splitSameStrand',
}

function run(
  regions: WorkerPileupData[],
  viewRefs: string[],
  canonical: (n: AdapterRefName) => string,
) {
  const lane = attachChainFields(
    new Map([['', new Map(regions.map((r, i) => [i, r]))]]),
    idx => name => canonical(name) === viewRefs[idx],
  ).get('')!
  const chained = regions.map((_, i) => lane.get(i)!)
  const tints = chained.map(colored)
  const laidOut = new Map(
    chained.map((d, i) => [i, { ...withoutLayout(d), maxY: 1 }]),
  )
  const connectors = [
    ...iterLinkedPairs(laidOut, canonical, i => viewRefs[i]),
  ].map(p => ({
    paints: arcSlotCategory(linkedReadColorSlot(p.c.colorType)),
    e1: tints[p.e1.displayedRegionIndex]![p.e1.readIdx],
    e2: tints[p.e2.displayedRegionIndex]![p.e2.readIdx],
  }))
  return { tints: tints.flat(), connectors }
}

const MATES = {
  R1: SAM_FLAG_PAIRED | SAM_FLAG_FIRST_IN_PAIR,
  R2: SAM_FLAG_PAIRED | SAM_FLAG_SECOND_IN_PAIR,
}

const LAYOUTS = ['one', 'two', 'onlyPrimary', 'onlySupp'] as const

function disagreementsOf(
  mate: number,
  s1: number,
  s2: number,
  [posA, posB]: readonly [number, number],
  primaryFirst: boolean,
  spelling: string,
  layout: (typeof LAYOUTS)[number],
) {
  const A = {
    start: posA,
    end: posA + 60,
    strand: s1,
    clip: 0,
    alignedBases: 60,
  }
  const B = {
    start: posB,
    end: posB + 40,
    strand: s2,
    clip: 60,
    alignedBases: 40,
  }
  const flagsOf = (p: typeof A, supp: boolean) =>
    mate |
    (p.strand < 0 ? SAM_FLAG_REVERSE : 0) |
    (supp ? SAM_FLAG_SUPPLEMENTARY : 0)
  const recA = {
    id: 'a',
    ...A,
    flags: flagsOf(A, !primaryFirst),
    sa: saEntry(B),
  }
  const recB = {
    id: 'b',
    ...B,
    flags: flagsOf(B, primaryFirst),
    sa: saEntry(A),
  }
  const [primary, supp] = primaryFirst ? [recA, recB] : [recB, recA]
  const [lower, upper] = posA < posB ? [recA, recB] : [recB, recA]
  const regions =
    layout === 'one'
      ? [region([recA, recB])]
      : layout === 'two'
        ? [region([lower]), region([upper])]
        : layout === 'onlyPrimary'
          ? [region([primary])]
          : [region([supp])]
  const { tints, connectors } = run(
    regions,
    regions.map(() => spelling),
    name => {
      const text = adapterRefNameText(name)
      return spelling === '1' && text === 'chr1' ? '1' : text
    },
  )
  const loaded = run([region([recA, recB])], ['chr1'], adapterRefNameText)
    .connectors[0]
  const expected = loaded ? TINT_OF[loaded.paints] : undefined
  const label = `mate ${mate} strands ${s1}/${s2} at ${posA}/${posB} primaryFirst ${primaryFirst} view ${spelling} ${layout}`
  return [
    ...connectors
      .filter(c => c.e1 !== TINT_OF[c.paints] || c.e2 !== TINT_OF[c.paints])
      .map(c => `${label}: connector ${c.paints} joins reads ${c.e1}/${c.e2}`),
    ...tints
      .filter(tint => tint !== expected)
      .map(tint => `${label}: read ${tint}, its connector ${expected}`),
    ...(connectors.length === (layout === 'one' || layout === 'two' ? 1 : 0)
      ? []
      : [`${label}: ${connectors.length} connectors`]),
  ]
}

// A split paired read's fill and the connector drawn from it go through one
// classifier (`splitJunctionSlot`), the read from its own record and SA tag,
// the connector from the two loaded pieces. This pins that they agree
// whichever pieces are loaded and however the file spells the refName.
test('a split paired read paints the class its connector paints', () => {
  const disagreements = Object.values(MATES).flatMap(mate =>
    [1, -1].flatMap(s1 =>
      [1, -1].flatMap(s2 =>
        (
          [
            [1000, 5000],
            [5000, 1000],
          ] as const
        ).flatMap(positions =>
          [true, false].flatMap(primaryFirst =>
            ['chr1', '1'].flatMap(spelling =>
              LAYOUTS.flatMap(layout =>
                disagreementsOf(
                  mate,
                  s1,
                  s2,
                  positions,
                  primaryFirst,
                  spelling,
                  layout,
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  )
  expect(disagreements).toEqual([])
})
