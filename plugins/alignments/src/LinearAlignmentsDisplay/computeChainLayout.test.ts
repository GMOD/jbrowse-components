import {
  READ_DISCORDANT,
  READ_SPLIT,
  READ_SV_DELETION,
  namesToBlock,
  withSvTier,
} from '@jbrowse/alignments-core'
import {
  SAM_FLAG_FIRST_IN_PAIR,
  SAM_FLAG_PAIRED,
  SAM_FLAG_SECONDARY,
  SAM_FLAG_SECOND_IN_PAIR,
  SAM_FLAG_SUPPLEMENTARY,
} from '@jbrowse/cigar-utils'

import {
  OVERLAP_MATES,
  OVERLAP_SEGMENTS,
} from '../shaders/slang/overlap.consts.generated.ts'
import { emptyModTooltipIndex } from '../shared/modTooltipIndex.ts'
import { nextRefsToTable } from '../shared/readNextRefs.ts'
import {
  CHAIN_SUBROW_MIN_OVERLAP_BP,
  assignChainSubRows,
  buildChainOverlapsAndIndex,
  computeMultiRegionChainLayout,
  readYsFromRowMap,
  walksForward,
} from './computeChainLayout.ts'

import type { RegionBounds } from '../RenderAlignmentDataRPC/sortLayout.ts'
import type {
  ChainFields,
  PileupDataResult,
} from '../RenderAlignmentDataRPC/types.ts'

type ChainResult = PileupDataResult & ChainFields
import type { ChainPiece } from './computeChainLayout.ts'

function makeChainData(opts: {
  regionStart: number
  chains: {
    name: string
    minStart: number
    maxEnd: number
    distance: number
    numReads?: number
    hasSupp?: boolean
    colorType?: number
    readFlags?: number[]
    readCategoryBits?: number[]
  }[]
}): ChainResult {
  const { chains } = opts
  const numChains = chains.length
  const numReads = chains.reduce((n, c) => n + (c.numReads ?? 1), 0)

  const chainAbsMinStarts = new Uint32Array(numChains)
  const chainAbsMaxEnds = new Uint32Array(numChains)
  const chainDistances = new Uint32Array(numChains)
  const chainNames: string[] = []
  const chainFirstReadIndices = new Uint32Array(numChains)
  const readChainIndices = new Uint32Array(numReads)

  let readIdx = 0
  for (const [ci, chain] of chains.entries()) {
    const n = chain.numReads ?? 1
    chainAbsMinStarts[ci] = chain.minStart
    chainAbsMaxEnds[ci] = chain.maxEnd
    chainDistances[ci] = chain.distance
    chainNames.push(chain.name)
    chainFirstReadIndices[ci] = readIdx
    for (let r = 0; r < n; r++) {
      readChainIndices[readIdx++] = ci
    }
  }

  const readKeys = Array.from({ length: numReads }, (_, i) => `id${i}`)

  return {
    ...emptyModTooltipIndex(),
    ...nextRefsToTable(Array.from({ length: numReads }, () => '')),
    readChainIndices,
    readChainHasSupp: new Uint8Array(numReads),
    chainNames,
    chainAbsMinStarts,
    chainAbsMaxEnds,
    chainDistances,
    chainFirstReadIndices,
    maxY: 0,
    readKeys,
    ...namesToBlock(readKeys.slice()),
    readPositions: new Uint32Array(numReads * 2),
    readYs: new Uint16Array(numReads),
    readFlags: Uint16Array.from(
      chains.flatMap(c =>
        Array.from(
          { length: c.numReads ?? 1 },
          (_, r) => c.readFlags?.[r] ?? 0,
        ),
      ),
    ),
    readMapqs: new Uint8Array(numReads),
    readInsertSizes: new Float32Array(numReads),
    readPairOrientations: new Uint8Array(numReads),
    readStrands: new Int8Array(numReads),
    readInterchrom: new Uint8Array(numReads),
    readCategoryBits: Uint8Array.from(
      chains.flatMap(c =>
        Array.from(
          { length: c.numReads ?? 1 },
          (_, r) => c.readCategoryBits?.[r] ?? 0,
        ),
      ),
    ),
    readFillColors: new Uint32Array(0),
    readColorCategories: new Uint8Array(0),
    segmentPositions: new Uint32Array(0),
    segmentReadIndices: new Uint32Array(0),
    segmentEdgeFlags: new Uint8Array(0),
    numSegments: 0,
    gapPositions: new Uint32Array(0),
    gapYs: new Uint16Array(0),
    gapTypes: new Uint8Array(0),
    gapReadIndices: new Uint32Array(0),
    gapFrequencies: new Uint8Array(0),
    mismatchPositions: new Uint32Array(0),
    mismatchYs: new Uint16Array(0),
    mismatchBases: new Uint8Array(0),
    mismatchStrands: new Int8Array(0),
    mismatchReadIndices: new Uint32Array(0),
    mismatchFrequencies: new Uint8Array(0),
    mismatchQuals: new Uint8Array(0),
    softclipBasePositions: new Uint32Array(0),
    softclipBaseYs: new Uint16Array(0),
    softclipBaseBases: new Uint8Array(0),
    softclipBaseReadIndices: new Uint32Array(0),
    interbasePositions: new Uint32Array(0),
    interbaseYs: new Uint16Array(0),
    interbaseLengths: new Uint32Array(0),
    interbaseTypes: new Uint8Array(0),
    interbaseReadIndices: new Uint32Array(0),
    interbaseSequences: [],
    interbaseFrequencies: new Uint8Array(0),
    coverageDepths: new Float32Array(0),
    coverageFwdDepths: new Float32Array(0),
    coverageRevDepths: new Float32Array(0),
    coverageMaxDepth: 0,
    coverageStartPos: 0,
    coverageStatsBinSize: 1,
    coverageStatsMins: new Float32Array(0),
    coverageStatsMaxs: new Float32Array(0),
    coverageBinSize: 1,
    coverageGpuBinCount: 0,
    coveragePackedBuffer: new ArrayBuffer(0),
    snpPackedBuffer: new ArrayBuffer(0),
    interbaseMaxCount: 0,
    interbasePackedBuffer: new ArrayBuffer(0),
    indicatorPositions: new Uint32Array(0),
    indicatorTypes: new Float32Array(0),
    modificationPositions: new Uint32Array(0),
    modificationYs: new Uint16Array(0),
    modificationColors: new Uint32Array(0),
    modificationReadIndices: new Uint32Array(0),
    modificationProbabilities: new Uint8Array(0),
    modificationTypeIndices: new Uint8Array(0),
    modificationTypes: [],
    modificationNoMod: new Uint8Array(0),
    modificationContexts: new Uint8Array(0),
    readTagValues: [],
    readNextPositions: new Uint32Array(numReads),
    readClipAtStart: new Uint32Array(numReads),
    perBaseQualPositions: new Uint32Array(0),
    perBaseQualYs: new Uint16Array(0),
    perBaseQualScores: new Uint8Array(0),
    perBaseQualReadIndices: new Uint32Array(0),
    perBaseLetterPositions: new Uint32Array(0),
    perBaseLetterYs: new Uint16Array(0),
    perBaseLetterBases: new Uint8Array(0),
    perBaseLetterReadIndices: new Uint32Array(0),
    modCovPackedBuffer: new ArrayBuffer(0),
    secondaryDepthRunStarts: new Uint32Array(0),
    secondaryDepthRunValues: new Float32Array(0),
    junctionX1: new Uint32Array(0),
    junctionX2: new Uint32Array(0),
    junctionFwd: new Uint32Array(0),
    junctionRev: new Uint32Array(0),
    junctionDonors: new Uint8Array(0),
    junctionAcceptors: new Uint8Array(0),
    junctionSplitClass: new Uint8Array(0),
    junctionDepths: new Uint32Array(0),
    junctionMapq0: new Uint32Array(0),
    junctionReadGaps: new Int32Array(0),
    junctionReadGapReads: new Uint32Array(0),
    junctionPartnerIndices: new Uint32Array(0),
    junctionPartnerRefNames: [],
    junctionPartnerFeet: new Int8Array(0),
    junctionCounts: new Uint32Array(0),
    numInsertions: 0,
    numSoftclips: 0,
    numHardclips: 0,
    detectedModifications: [],
    overlapPositions: new Uint32Array(0),
    overlapYs: new Uint16Array(0),
    overlapKinds: new Uint8Array(0),
    linkedReadLinePositions: new Uint32Array(0),
    linkedReadLineYs: new Uint16Array(0),
    linkedReadLineColorTypes: new Uint16Array(0),
    numLinkedReadLines: 0,
  }
}

describe('single-region chain layout', () => {
  test('single chain with one read is placed at row 0', () => {
    const data = makeChainData({
      regionStart: 1000,
      chains: [{ name: 'readA', minStart: 1000, maxEnd: 1100, distance: 100 }],
    })
    const { rowMap, maxY } = computeMultiRegionChainLayout([[0, data]])
    expect(readYsFromRowMap(data, rowMap)[0]).toBe(0)
    expect(maxY).toBe(1)
  })

  test('empty data returns maxY 0', () => {
    const data = makeChainData({ regionStart: 1000, chains: [] })
    const { maxY } = computeMultiRegionChainLayout([[0, data]])
    expect(maxY).toBe(0)
  })

  test('two non-overlapping chains pack into the same row', () => {
    const data = makeChainData({
      regionStart: 1000,
      chains: [
        { name: 'readA', minStart: 1000, maxEnd: 1100, distance: 100 },
        { name: 'readB', minStart: 1200, maxEnd: 1300, distance: 100 },
      ],
    })
    const { rowMap, maxY } = computeMultiRegionChainLayout([[0, data]])
    const readYs = readYsFromRowMap(data, rowMap)
    expect(readYs[0]).toBe(readYs[1])
    expect(maxY).toBe(1)
  })

  test('two overlapping chains are placed on different rows', () => {
    const data = makeChainData({
      regionStart: 1000,
      chains: [
        { name: 'readA', minStart: 1000, maxEnd: 1200, distance: 200 },
        { name: 'readB', minStart: 1100, maxEnd: 1300, distance: 200 },
      ],
    })
    const { rowMap, maxY } = computeMultiRegionChainLayout([[0, data]])
    const readYs = readYsFromRowMap(data, rowMap)
    expect(readYs[0]).not.toBe(readYs[1])
    expect(maxY).toBe(2)
  })

  test('gap-filling: chains non-overlapping despite distance-sort order both fit in one row', () => {
    // Chain A has shorter distance so it's placed first, but starts later.
    // Chain B has longer distance so it's placed second, but starts earlier.
    // A simple greedy levels array would put B on row 1 because A's right edge
    // (602) is > B's start (100). GranularRectLayout detects the gap and fits
    // both chains into row 0.
    const data = makeChainData({
      regionStart: 0,
      chains: [
        { name: 'readA', minStart: 500, maxEnd: 600, distance: 100 },
        { name: 'readB', minStart: 100, maxEnd: 200, distance: 300 },
      ],
    })
    const { rowMap, maxY } = computeMultiRegionChainLayout([[0, data]])
    const readYs = readYsFromRowMap(data, rowMap)
    expect(readYs[0]).toBe(readYs[1]) // both in row 0 — no overlap
    expect(maxY).toBe(1)
  })

  test('all reads in the same chain share a row', () => {
    const data = makeChainData({
      regionStart: 1000,
      chains: [
        {
          name: 'readA',
          minStart: 1000,
          maxEnd: 1500,
          distance: 500,
          numReads: 2,
        },
      ],
    })
    const { rowMap } = computeMultiRegionChainLayout([[0, data]])
    const readYs = readYsFromRowMap(data, rowMap)
    expect(readYs[0]).toBe(readYs[1])
  })

  // Distance is `maxEnd - minStart` (or |TLEN|), so a fixed-length read set ties
  // on it for every chain. Placement is first-fit-lowest-row and JS sort is
  // stable, so without a total tiebreak the rows fell out of the worker's emit
  // order rather than out of the chain set.
  test('row assignment does not depend on chain emit order', () => {
    const chains = [
      { name: 'readA', minStart: 1000, maxEnd: 1150, distance: 150 },
      { name: 'readB', minStart: 1050, maxEnd: 1200, distance: 150 },
      { name: 'readC', minStart: 1100, maxEnd: 1250, distance: 150 },
      { name: 'readD', minStart: 1300, maxEnd: 1450, distance: 150 },
    ]
    const forward = computeMultiRegionChainLayout([
      [0, makeChainData({ regionStart: 1000, chains })],
    ])
    const reversed = computeMultiRegionChainLayout([
      [0, makeChainData({ regionStart: 1000, chains: [...chains].reverse() })],
    ])
    expect([...reversed.rowMap]).toStrictEqual([...forward.rowMap])
    expect(reversed.maxY).toBe(forward.maxY)
  })
})

describe('computeMultiRegionChainLayout — cross-region consistency', () => {
  test('same chain name in two regions gets the same row', () => {
    const region1 = makeChainData({
      regionStart: 1000,
      chains: [{ name: 'readA', minStart: 1000, maxEnd: 1100, distance: 300 }],
    })
    const region2 = makeChainData({
      regionStart: 1300,
      chains: [{ name: 'readA', minStart: 1300, maxEnd: 1400, distance: 300 }],
    })

    const { rowMap } = computeMultiRegionChainLayout([
      [0, region1],
      [1, region2],
    ])

    const ys1 = readYsFromRowMap(region1, rowMap)
    const ys2 = readYsFromRowMap(region2, rowMap)
    expect(ys1[0]).toBe(ys2[0])
  })

  test('bounds are merged across regions for the same chain name', () => {
    // readA appears in both regions; its merged span is [1000, 1400].
    // readB exists only in region2 at [1050, 1350], overlapping the merged readA span.
    // They must land on different rows.
    const region1 = makeChainData({
      regionStart: 1000,
      chains: [{ name: 'readA', minStart: 1000, maxEnd: 1100, distance: 300 }],
    })
    const region2 = makeChainData({
      regionStart: 1300,
      chains: [
        { name: 'readA', minStart: 1300, maxEnd: 1400, distance: 300 },
        { name: 'readB', minStart: 1050, maxEnd: 1350, distance: 300 },
      ],
    })

    const { rowMap } = computeMultiRegionChainLayout([
      [0, region1],
      [1, region2],
    ])

    expect(rowMap.get('readA')).not.toBe(rowMap.get('readB'))
  })

  // A row cap drops chains from the end of the packing order, and a chain in
  // two regions is what joins them, so it packs ahead of a wider chain that
  // stays in one.
  const crossingAndLocal = () => {
    const wideL = makeChainData({
      regionStart: 1000,
      chains: [{ name: 'wide', minStart: 1000, maxEnd: 1100, distance: 100 }],
    })
    const wideR = makeChainData({
      regionStart: 9000,
      chains: [
        { name: 'wide', minStart: 9000, maxEnd: 9100, distance: 100 },
        // inside `wide`'s merged span, so the two collide and the order
        // decides the rows
        { name: 'local', minStart: 2000, maxEnd: 2400, distance: 20_000 },
      ],
    })
    return [
      [0, wideL],
      [1, wideR],
    ] satisfies [number, ChainResult][]
  }

  test('a chain crossing regions packs ahead of a wider local one', () => {
    const { rowMap } = computeMultiRegionChainLayout(crossingAndLocal())
    expect(rowMap.get('wide')!).toBeLessThan(rowMap.get('local')!)
  })

  test('a row cap keeps the chain crossing regions', () => {
    const { rowMap, truncated } = computeMultiRegionChainLayout(
      crossingAndLocal(),
      undefined,
      1,
    )
    expect(truncated).toBe(true)
    expect([rowMap.get('wide'), rowMap.get('local')]).toEqual([0, 1])
  })

  // Among the chains crossing regions `distance` still orders the packing, and
  // across CHROMOSOMES it must not be the merged span: a real `regions` map
  // lays the two refNames end to end, so `maxEnd - minStart` measures across a
  // synthetic axis — a number with no genomic meaning that is nonetheless larger
  // than any local chain's span by construction. Sorted on that, every
  // cross-chromosome chain lands behind every local one, and a fusion view's own
  // read support goes below the fold of a row-capped pileup.
  test('a chain crossing CHROMOSOMES packs by its reach, not the axis gap', () => {
    const onChr9 = makeChainData({
      regionStart: 1000,
      chains: [
        { name: 'fusion', minStart: 1000, maxEnd: 1100, distance: 100 },
        // What gives chr9's axis segment its length — a real window is thousands
        // of bp wide because reads span it, and that length is precisely what
        // the discarded rule was charging `fusion` for.
        { name: 'chr9wide', minStart: 1000, maxEnd: 3000, distance: 2000 },
        { name: 'other', minStart: 2900, maxEnd: 3000, distance: 100 },
      ],
    })
    // The same coordinates as chr9's window: refNames share the number line,
    // which is why the placement axis has to shift them apart in the first place.
    const onChr22 = makeChainData({
      regionStart: 1000,
      chains: [
        { name: 'fusion', minStart: 1000, maxEnd: 1100, distance: 100 },
        // Crosses the same two chromosomes, so the two collide and the packing
        // ORDER is what decides their rows. It reaches 400bp on chr22 against
        // `fusion`'s 100 on each of two, so `fusion` is the tighter chain and
        // belongs above it, though its ends sit further apart on the axis.
        { name: 'other', minStart: 1000, maxEnd: 1400, distance: 400 },
      ],
    })
    const regions = new Map([
      [0, { refName: 'chr9', start: 1000, end: 3000 }],
      [1, { refName: 'chr22', start: 1000, end: 3000 }],
    ])

    const { rowMap } = computeMultiRegionChainLayout(
      [
        [0, onChr9],
        [1, onChr22],
      ],
      regions,
    )
    // Charged the axis gap, `fusion` outscored `other` and went below it; by
    // its reach it scores 100 against 400 and takes the row above.
    expect(rowMap.get('fusion')!).toBeLessThan(rowMap.get('other')!)
  })

  // The merged span of a single-region chain IS the span its distance came from,
  // so nothing about the ordinary case may move.
  test('a single-region chain keeps the distance its region reported', () => {
    const chains = [
      { name: 'a', minStart: 1000, maxEnd: 1900, distance: 900 },
      { name: 'b', minStart: 1200, maxEnd: 1300, distance: 100 },
    ]
    const { rowMap } = computeMultiRegionChainLayout([
      [0, makeChainData({ regionStart: 1000, chains })],
    ])
    expect(rowMap.get('a')!).toBeLessThan(rowMap.get('b')!)
  })

  // A pair spanning a deletion is the widest chain in view, and placed last it
  // lands under every read stacked at its two ends.
  test('the widest chain takes the top row', () => {
    const { rowMap } = computeMultiRegionChainLayout([
      [
        0,
        makeChainData({
          regionStart: 1000,
          chains: [
            { name: 'left', minStart: 1000, maxEnd: 1150, distance: 150 },
            { name: 'right', minStart: 4000, maxEnd: 4150, distance: 150 },
            { name: 'spanning', minStart: 1100, maxEnd: 4100, distance: 3000 },
          ],
        }),
      ],
    ])
    expect(Object.fromEntries(rowMap)).toEqual({
      spanning: 0,
      left: 1,
      right: 1,
    })
  })

  describe('SV evidence', () => {
    const split = withSvTier(READ_SPLIT, 60, true, undefined)
    const gapped = withSvTier(READ_SV_DELETION, 60, false, undefined)
    const discordant = withSvTier(READ_DISCORDANT, 60, false, undefined)
    const rowsOf = (
      chains: { name: string; distance: number; readCategoryBits: number[] }[],
    ) =>
      [
        ...computeMultiRegionChainLayout([
          [
            0,
            makeChainData({
              regionStart: 1000,
              chains: chains.map(chain => ({
                ...chain,
                minStart: 1000,
                maxEnd: 1000 + chain.distance,
                numReads: chain.readCategoryBits.length,
              })),
            }),
          ],
        ]).rowMap,
      ]
        .toSorted((a, b) => a[1] - b[1])
        .map(([name]) => name)

    test('a chain is placed by the strongest evidence its reads carry, whatever its width', () => {
      expect(
        rowsOf([
          { name: 'plain', distance: 900, readCategoryBits: [0, 0] },
          { name: 'discordant', distance: 800, readCategoryBits: [discordant] },
          { name: 'gapped', distance: 700, readCategoryBits: [gapped] },
          { name: 'split', distance: 600, readCategoryBits: [0, split] },
        ]),
      ).toEqual(['split', 'gapped', 'discordant', 'plain'])
    })

    test('a chain with a second kind of evidence is a block ahead of one without', () => {
      expect(
        rowsOf([
          { name: 'split wide', distance: 900, readCategoryBits: [split] },
          {
            name: 'split and discordant',
            distance: 500,
            readCategoryBits: [split, discordant],
          },
          { name: 'split narrow', distance: 400, readCategoryBits: [split] },
        ]),
      ).toEqual(['split and discordant', 'split wide', 'split narrow'])
    })
  })

  test('non-overlapping chains in different regions share a row', () => {
    const region1 = makeChainData({
      regionStart: 1000,
      chains: [{ name: 'readA', minStart: 1000, maxEnd: 1100, distance: 100 }],
    })
    const region2 = makeChainData({
      regionStart: 5000,
      chains: [{ name: 'readB', minStart: 5000, maxEnd: 5100, distance: 100 }],
    })

    const { rowMap } = computeMultiRegionChainLayout([
      [0, region1],
      [1, region2],
    ])

    expect(rowMap.get('readA')).toBe(rowMap.get('readB'))
  })

  test('distance-sort inconsistency: per-region would give mates different rows, cross-region does not', () => {
    // Region 1: readB has shorter distance (d=50) so it gets placed first at row 0.
    // readA overlaps readB's range, forcing readA to row 1.
    // Region 2: readA's reverse mate is the only chain, so per-region it lands at row 0.
    // Cross-region merges readA's bounds ([200,700]) and readB's bounds ([100,400]),
    // applies the same distance-sort globally, and readA gets row 1 in BOTH regions.
    const region1 = makeChainData({
      regionStart: 100,
      chains: [
        { name: 'readA', minStart: 200, maxEnd: 300, distance: 300 },
        { name: 'readB', minStart: 100, maxEnd: 400, distance: 50 },
      ],
    })
    const region2 = makeChainData({
      regionStart: 600,
      chains: [{ name: 'readA', minStart: 600, maxEnd: 700, distance: 300 }],
    })

    const { rowMap } = computeMultiRegionChainLayout([
      [0, region1],
      [1, region2],
    ])

    const ys1 = readYsFromRowMap(region1, rowMap)
    const ys2 = readYsFromRowMap(region2, rowMap)

    // read index 0 = readA in region1 (first chain), read index 1 = readB in region1
    const readARow_region1 = ys1[0]!
    const readBRow_region1 = ys1[1]!
    const readARow_region2 = ys2[0]!

    // readA must be on the same row in both regions
    expect(readARow_region1).toBe(readARow_region2)
    // readA and readB overlap so they must be on different rows
    expect(readARow_region1).not.toBe(readBRow_region1)
  })

  test('same chain across three regions gets the same row in all three', () => {
    const region1 = makeChainData({
      regionStart: 1000,
      chains: [{ name: 'readA', minStart: 1000, maxEnd: 1100, distance: 500 }],
    })
    const region2 = makeChainData({
      regionStart: 3000,
      chains: [{ name: 'readA', minStart: 3000, maxEnd: 3100, distance: 500 }],
    })
    const region3 = makeChainData({
      regionStart: 5000,
      chains: [{ name: 'readA', minStart: 5000, maxEnd: 5100, distance: 500 }],
    })

    const { rowMap } = computeMultiRegionChainLayout([
      [0, region1],
      [1, region2],
      [2, region3],
    ])

    const ys1 = readYsFromRowMap(region1, rowMap)
    const ys2 = readYsFromRowMap(region2, rowMap)
    const ys3 = readYsFromRowMap(region3, rowMap)

    expect(ys1[0]).toBe(ys2[0])
    expect(ys2[0]).toBe(ys3[0])
  })

  test('multiple mate pairs each stay together across regions', () => {
    // readA fwd in region1, readA rev in region2 — should share a row.
    // readB fwd in region1, readB rev in region2 — should share a row.
    // readA and readB overlap → they must be on different rows.
    const region1 = makeChainData({
      regionStart: 1000,
      chains: [
        { name: 'readA', minStart: 1000, maxEnd: 1200, distance: 400 },
        { name: 'readB', minStart: 1100, maxEnd: 1300, distance: 400 },
      ],
    })
    const region2 = makeChainData({
      regionStart: 1400,
      chains: [
        { name: 'readA', minStart: 1400, maxEnd: 1500, distance: 400 },
        { name: 'readB', minStart: 1400, maxEnd: 1500, distance: 400 },
      ],
    })

    const { rowMap } = computeMultiRegionChainLayout([
      [0, region1],
      [1, region2],
    ])

    const ys1 = readYsFromRowMap(region1, rowMap)
    const ys2 = readYsFromRowMap(region2, rowMap)

    // read 0 = readA in region1, read 1 = readB in region1
    const readARow_r1 = ys1[0]!
    const readBRow_r1 = ys1[1]!
    // read 0 = readA in region2, read 1 = readB in region2
    const readARow_r2 = ys2[0]!
    const readBRow_r2 = ys2[1]!

    // Each pair is consistent across regions
    expect(readARow_r1).toBe(readARow_r2)
    expect(readBRow_r1).toBe(readBRow_r2)
    // The two pairs are on different rows
    expect(readARow_r1).not.toBe(readBRow_r1)
  })

  test('chain only present in one region still gets a row assigned', () => {
    // readA is in region1 only, readB is in region2 only — both should get valid rows
    const region1 = makeChainData({
      regionStart: 1000,
      chains: [{ name: 'readA', minStart: 1000, maxEnd: 1100, distance: 100 }],
    })
    const region2 = makeChainData({
      regionStart: 2000,
      chains: [{ name: 'readB', minStart: 2000, maxEnd: 2100, distance: 100 }],
    })

    const { rowMap } = computeMultiRegionChainLayout([
      [0, region1],
      [1, region2],
    ])

    expect(rowMap.has('readA')).toBe(true)
    expect(rowMap.has('readB')).toBe(true)
    const ys1 = readYsFromRowMap(region1, rowMap)
    const ys2 = readYsFromRowMap(region2, rowMap)
    expect(ys1[0]).toBeGreaterThanOrEqual(0)
    expect(ys2[0]).toBeGreaterThanOrEqual(0)
  })
})

describe('computeMultiRegionChainLayout — placement axis is screen order', () => {
  const overlappingBp = [
    { name: 'chainA', minStart: 100, maxEnd: 900, distance: 800 },
  ]
  const regions = new Map([
    [0, { refName: 'ctgA', start: 0, end: 1000 }],
    [1, { refName: 'ctgB', start: 0, end: 1000 }],
  ])
  const sameRefName = new Map([
    [0, { refName: 'ctgA', start: 0, end: 1000 }],
    [1, { refName: 'ctgA', start: 0, end: 1000 }],
  ])

  test('same-bp chains on different refNames share row 0', () => {
    const ctgA = makeChainData({ regionStart: 0, chains: overlappingBp })
    const ctgB = makeChainData({
      regionStart: 0,
      chains: [{ ...overlappingBp[0]!, name: 'chainB' }],
    })

    const { rowMap, maxY } = computeMultiRegionChainLayout(
      [
        [0, ctgA],
        [1, ctgB],
      ],
      regions,
    )

    expect(rowMap.get('chainA')).toBe(0)
    expect(rowMap.get('chainB')).toBe(0)
    expect(maxY).toBe(1)
  })

  test('different chains at the same bp in two same-refName regions share a row', () => {
    const region1 = makeChainData({ regionStart: 0, chains: overlappingBp })
    const region2 = makeChainData({
      regionStart: 0,
      chains: [{ ...overlappingBp[0]!, name: 'chainB' }],
    })

    const { maxY } = computeMultiRegionChainLayout(
      [
        [0, region1],
        [1, region2],
      ],
      sameRefName,
    )

    expect(maxY).toBe(1)
  })

  test('a chain present in both of two identical regions blocks a second', () => {
    const both = [
      { name: 'chainA', minStart: 100, maxEnd: 300, distance: 200 },
      { name: 'chainB', minStart: 500, maxEnd: 900, distance: 400 },
    ]
    const { maxY } = computeMultiRegionChainLayout(
      [
        [0, makeChainData({ regionStart: 0, chains: both })],
        [1, makeChainData({ regionStart: 0, chains: both })],
      ],
      sameRefName,
    )

    expect(maxY).toBe(2)
  })

  test('descending windows on one refName keep reads under the connector off its row', () => {
    const { rowMap } = computeMultiRegionChainLayout(
      [
        [
          0,
          makeChainData({
            regionStart: 5000,
            chains: [
              { name: 'split', minStart: 5500, maxEnd: 5600, distance: 100 },
              {
                name: 'underRight',
                minStart: 5700,
                maxEnd: 5800,
                distance: 100,
              },
            ],
          }),
        ],
        [
          1,
          makeChainData({
            regionStart: 1000,
            chains: [
              { name: 'split', minStart: 1500, maxEnd: 1600, distance: 100 },
              {
                name: 'underLeft',
                minStart: 1200,
                maxEnd: 1300,
                distance: 100,
              },
            ],
          }),
        ],
      ],
      new Map([
        [0, { refName: 'ctgA', start: 5000, end: 6000 }],
        [1, { refName: 'ctgA', start: 1000, end: 2000 }],
      ]),
    )

    expect(rowMap.get('underRight')).not.toBe(rowMap.get('split'))
    expect(rowMap.get('underLeft')).not.toBe(rowMap.get('split'))
  })

  test('a chain across three regions blocks a chain in the middle one', () => {
    const { rowMap } = computeMultiRegionChainLayout(
      [
        [
          0,
          makeChainData({
            regionStart: 1000,
            chains: [
              { name: 'wide', minStart: 1000, maxEnd: 1100, distance: 100 },
            ],
          }),
        ],
        [
          1,
          makeChainData({
            regionStart: 3000,
            chains: [
              { name: 'middle', minStart: 3000, maxEnd: 3100, distance: 100 },
            ],
          }),
        ],
        [
          2,
          makeChainData({
            regionStart: 5000,
            chains: [
              { name: 'wide', minStart: 5000, maxEnd: 5100, distance: 100 },
            ],
          }),
        ],
      ],
      new Map([
        [0, { refName: 'ctgA', start: 1000, end: 2000 }],
        [1, { refName: 'ctgA', start: 3000, end: 4000 }],
        [2, { refName: 'ctgA', start: 5000, end: 6000 }],
      ]),
    )

    expect(rowMap.get('middle')).not.toBe(rowMap.get('wide'))
  })

  test('a revisited refName keeps the chain between its visits off the spanning row', () => {
    const { rowMap } = computeMultiRegionChainLayout(
      [
        [
          0,
          makeChainData({
            regionStart: 1000,
            chains: [
              { name: 'spanning', minStart: 1500, maxEnd: 1600, distance: 100 },
            ],
          }),
        ],
        [
          1,
          makeChainData({
            regionStart: 1000,
            chains: [
              { name: 'onChr9', minStart: 1500, maxEnd: 1600, distance: 100 },
            ],
          }),
        ],
        [
          2,
          makeChainData({
            regionStart: 5000,
            chains: [
              { name: 'spanning', minStart: 5500, maxEnd: 5600, distance: 100 },
            ],
          }),
        ],
      ],
      new Map([
        [0, { refName: 'chr22', start: 1000, end: 2000 }],
        [1, { refName: 'chr9', start: 1000, end: 2000 }],
        [2, { refName: 'chr22', start: 5000, end: 6000 }],
      ]),
    )

    expect(rowMap.get('onChr9')).not.toBe(rowMap.get('spanning'))
  })
})

describe('computeMultiRegionChainLayout — reversed and reordered entries', () => {
  const singleRegion = [
    { name: 'readA', minStart: 1000, maxEnd: 1150, distance: 150 },
    { name: 'readB', minStart: 1050, maxEnd: 1200, distance: 150 },
    { name: 'readC', minStart: 1100, maxEnd: 1250, distance: 150 },
    { name: 'readD', minStart: 1300, maxEnd: 1450, distance: 150 },
  ]
  const onChr9 = () =>
    makeChainData({
      regionStart: 1000,
      chains: [
        { name: 'fusion', minStart: 2900, maxEnd: 3000, distance: 100 },
        { name: 'a', minStart: 1000, maxEnd: 1100, distance: 100 },
      ],
    })
  const onChr22 = () =>
    makeChainData({
      regionStart: 1000,
      chains: [
        { name: 'fusion', minStart: 1000, maxEnd: 1100, distance: 100 },
        { name: 'b', minStart: 2900, maxEnd: 3000, distance: 100 },
      ],
    })
  const chr9: RegionBounds = { refName: 'chr9', start: 1000, end: 3000 }
  const chr22: RegionBounds = { refName: 'chr22', start: 1000, end: 3000 }
  const forward = () =>
    computeMultiRegionChainLayout(
      [
        [0, onChr9()],
        [1, onChr22()],
      ],
      new Map([
        [0, chr9],
        [1, chr22],
      ]),
    )

  test('a flipped single-region view returns the unflipped row map', () => {
    const region = { refName: 'ctgA', start: 1000, end: 2000 }
    const layout = (reversed: boolean) =>
      computeMultiRegionChainLayout(
        [[0, makeChainData({ regionStart: 1000, chains: singleRegion })]],
        new Map([[0, { ...region, reversed }]]),
      )

    expect([...layout(true).rowMap]).toStrictEqual([...layout(false).rowMap])
  })

  test('a horizontally flipped two-refName view returns the unflipped row map', () => {
    const flipped = computeMultiRegionChainLayout(
      [
        [0, onChr22()],
        [1, onChr9()],
      ],
      new Map([
        [0, { ...chr22, reversed: true }],
        [1, { ...chr9, reversed: true }],
      ]),
    )

    expect([...flipped.rowMap].sort()).toStrictEqual(
      [...forward().rowMap].sort(),
    )
  })

  test('mixed [chr9][chr22 rev] puts the chain under the connector off row 0', () => {
    const chr22Rev = makeChainData({
      regionStart: 1000,
      chains: [
        { name: 'fusion', minStart: 1000, maxEnd: 1100, distance: 100 },
        { name: 'under', minStart: 2000, maxEnd: 2100, distance: 100 },
      ],
    })
    const { rowMap } = computeMultiRegionChainLayout(
      [
        [0, onChr9()],
        [1, chr22Rev],
      ],
      new Map([
        [0, chr9],
        [1, { ...chr22, reversed: true }],
      ]),
    )

    expect(rowMap.get('fusion')).toBe(0)
    expect(rowMap.get('a')).toBe(0)
    expect(rowMap.get('under')).not.toBe(0)
  })

  test('entries arriving as [1, 0] pack as [0, 1] does', () => {
    const landed = computeMultiRegionChainLayout(
      [
        [1, onChr22()],
        [0, onChr9()],
      ],
      new Map([
        [1, chr22],
        [0, chr9],
      ]),
    )

    expect([...landed.rowMap].sort()).toStrictEqual(
      [...forward().rowMap].sort(),
    )
    expect(landed.maxY).toBe(1)
  })
})

describe('buildChainOverlapsAndIndex', () => {
  test('flatbush spatial index is built for non-empty chains', () => {
    const data = makeChainData({
      regionStart: 1000,
      chains: [{ name: 'readA', minStart: 1000, maxEnd: 1200, distance: 200 }],
    })
    const readYs = new Uint16Array([0])
    const out = buildChainOverlapsAndIndex(data, readYs)
    expect(out.chainFlatbush).toBeDefined()
    expect(out.chainFlatbush!.numItems).toBeGreaterThan(0)
  })

  // The tint marks where a chain's reads paint over each other on their shared
  // row, and what a read covers is its exons. Which of the two fills it takes
  // is what the two reads are: two primary mates, or a split segment.
  describe('intra-chain overlap tint', () => {
    function withSegments(
      data: ChainResult,
      segments: [number, number, number][],
      readFlags: number[],
    ): ChainResult {
      const segmentPositions = new Uint32Array(segments.length * 2)
      const segmentReadIndices = new Uint32Array(segments.length)
      for (const [i, [start, end, readIdx]] of segments.entries()) {
        segmentPositions[i * 2] = start
        segmentPositions[i * 2 + 1] = end
        segmentReadIndices[i] = readIdx
      }
      return {
        ...data,
        readFlags: Uint16Array.from(readFlags),
        segmentPositions,
        segmentReadIndices,
        numSegments: segments.length,
      }
    }

    const chainOf = (numReads: number) =>
      makeChainData({
        regionStart: 1000,
        chains: [
          {
            name: 'readA',
            minStart: 1000,
            maxEnd: 2000,
            distance: 1000,
            numReads,
          },
        ],
      })

    const R1 = SAM_FLAG_PAIRED | SAM_FLAG_FIRST_IN_PAIR
    const R2 = SAM_FLAG_PAIRED | SAM_FLAG_SECOND_IN_PAIR

    function overlapsOf(
      segments: [number, number, number][],
      readFlags: number[],
    ) {
      const out = buildChainOverlapsAndIndex(
        withSegments(chainOf(readFlags.length), segments, readFlags),
        new Uint16Array(readFlags.length).fill(4),
      )
      return {
        spans: [...out.overlapPositions],
        ys: [...out.overlapYs],
        kinds: [...out.overlapKinds],
      }
    }

    test('two overlapping primary mates take the mate kind on the chain row', () => {
      expect(
        overlapsOf(
          [
            [1000, 1600, 0],
            [1400, 2000, 1],
          ],
          [R1, R2],
        ),
      ).toEqual({ spans: [1400, 1600], ys: [4], kinds: [OVERLAP_MATES] })
    })

    test('a primary and its supplementary take the segment kind', () => {
      expect(
        overlapsOf(
          [
            [1000, 1600, 0],
            [1400, 2000, 1],
          ],
          [0, SAM_FLAG_SUPPLEMENTARY],
        ).kinds,
      ).toEqual([OVERLAP_SEGMENTS])
    })

    test('a mate with a supplementary over the other mate is a segment overlap', () => {
      expect(
        overlapsOf(
          [
            [1000, 1600, 0],
            [1400, 2000, 1],
          ],
          [R1 | SAM_FLAG_SUPPLEMENTARY, R2],
        ).kinds,
      ).toEqual([OVERLAP_SEGMENTS])
    })

    test('two reads with no pair flags, as a PAF chain has, are segments', () => {
      expect(
        overlapsOf(
          [
            [1000, 1600, 0],
            [1400, 2000, 1],
          ],
          [0, 0],
        ).kinds,
      ).toEqual([OVERLAP_SEGMENTS])
    })

    test('a mixed chain keeps the breakpoint span strong and the rest faint', () => {
      // R1 [1000,1600) and R2 [1400,2000) overlap over [1400,1600); R1's own
      // supplementary [1500,1800) overlaps both, so [1500,1800) is a segment
      // span and the mates keep only what it does not cover
      expect(
        overlapsOf(
          [
            [1000, 1600, 0],
            [1400, 2000, 1],
            [1500, 1800, 2],
          ],
          [R1, R2, R1 | SAM_FLAG_SUPPLEMENTARY],
        ),
      ).toEqual({
        spans: [1500, 1800, 1400, 1500],
        ys: [4, 4],
        kinds: [OVERLAP_SEGMENTS, OVERLAP_MATES],
      })
    })

    test('a mate sitting inside the other read intron is not tinted', () => {
      expect(
        overlapsOf(
          [
            [1000, 1100, 0],
            [1900, 2000, 0],
            [1400, 1600, 1],
          ],
          [R1, R2],
        ).spans,
      ).toEqual([])
    })
  })
})

describe('stacked sub-rows for overlapping split segments', () => {
  const PRIMARY = 0
  const SUPP = SAM_FLAG_SUPPLEMENTARY
  const R1 = SAM_FLAG_PAIRED | SAM_FLAG_FIRST_IN_PAIR
  const R2 = SAM_FLAG_PAIRED | SAM_FLAG_SECOND_IN_PAIR

  type Piece = [
    start: number,
    end: number,
    clip: number,
    flags: number,
    strand: number,
  ]

  // A record's identity, the same for its copy in every region that holds it.
  const keyOf = ([start, end, clip, flags, strand]: Piece) =>
    `${start}:${end}:${clip}:${flags}:${strand}`

  // The STK11 foldback: forward to II, jump to IV, reverse back to I, jump to
  // III, forward. Segments 2 and 3 share III–IV.
  const I = 1_216_360
  const II = 1_216_572
  const III = 1_219_538
  const IV = 1_228_569
  const foldback: Piece[] = [
    [1_210_000, II, 0, PRIMARY, 1],
    [I, IV, 6_000, SUPP, -1],
    [III, 1_232_000, 18_000, SUPP, 1],
  ]

  // The same molecule read off the other strand: reverse read order, each
  // piece on the opposite strand.
  const otherStrand = (pieces: Piece[]) =>
    pieces
      .toReversed()
      .map(([start, end, , flags, strand], k): Piece => [
        start,
        end,
        k * 1000,
        flags,
        -strand,
      ])

  const piecesOf = (pieces: Piece[]) =>
    pieces.map((piece): ChainPiece => {
      const [start, end, clip, flags, strand] = piece
      return { key: keyOf(piece), start, end, clip, flags, strand }
    })

  const rowsOf = (pieces: Piece[]) => assignChainSubRows(piecesOf(pieces))

  function chainWithReads(
    reads: Piece[],
    others: { name: string; minStart: number; maxEnd: number }[] = [],
  ): ChainResult {
    const minStart = Math.min(...reads.map(r => r[0]))
    const maxEnd = Math.max(...reads.map(r => r[1]))
    const data = makeChainData({
      regionStart: minStart,
      chains: [
        {
          name: 'molecule',
          minStart,
          maxEnd,
          distance: maxEnd - minStart,
          numReads: reads.length,
        },
        ...others.map(o => ({ ...o, distance: o.maxEnd - o.minStart })),
      ],
    })
    const numReads = data.readKeys.length
    const readPositions = new Uint32Array(numReads * 2)
    const readFlags = new Uint16Array(numReads)
    const readStrands = new Int8Array(numReads)
    const readClipAtStart = new Uint32Array(numReads)
    for (const [i, [start, end, clip, flags, strand]] of reads.entries()) {
      readPositions[i * 2] = start
      readPositions[i * 2 + 1] = end
      readClipAtStart[i] = clip
      readFlags[i] = flags
      readStrands[i] = strand
    }
    for (const [k, o] of others.entries()) {
      const i = reads.length + k
      readPositions[i * 2] = o.minStart
      readPositions[i * 2 + 1] = o.maxEnd
    }
    return {
      ...data,
      readKeys: [...reads.map(keyOf), ...others.map(o => o.name)],
      readPositions,
      readFlags,
      readStrands,
      readClipAtStart,
    }
  }

  function layout(data: ChainResult, maxRows?: number) {
    const out = computeMultiRegionChainLayout([[0, data]], undefined, maxRows)
    return {
      ...out,
      readYs: readYsFromRowMap(
        data,
        out.rowMap,
        out.subRowsByRegion.get(0),
        maxRows,
      ),
    }
  }

  // Each region's pieces laid out together, as each read's row by its key.
  function layoutRegions(regionPieces: Piece[][], bounds: RegionBounds[]) {
    const entries = regionPieces.map((pieces, idx): [number, ChainResult] => [
      idx,
      chainWithReads(pieces),
    ])
    const out = computeMultiRegionChainLayout(
      entries,
      new Map(bounds.map((b, idx) => [idx, b])),
    )
    return entries.map(([idx, data]) => {
      const readYs = readYsFromRowMap(
        data,
        out.rowMap,
        out.subRowsByRegion.get(idx),
      )
      return new Map(
        regionPieces[idx]!.map((piece, i) => [keyOf(piece), readYs[i]]),
      )
    })
  }

  test('the STK11 molecule takes two rows, its forward pieces on the top one', () => {
    expect(rowsOf(foldback)).toEqual([0, 1, 0])
  })

  test('the STK11 molecule off the other strand stacks the same', () => {
    expect(rowsOf(otherStrand(foldback))).toEqual([0, 1, 0])
  })

  test('a two-piece foldback has one shape off either strand', () => {
    const pieces: Piece[] = [
      [1000, 2000, 0, PRIMARY, 1],
      [1200, 1900, 1000, SUPP, -1],
    ]
    expect(rowsOf(pieces)).toEqual([1, 0])
    expect(rowsOf(otherStrand(pieces))).toEqual([0, 1])
  })

  // An STK11 molecule whose two ways' first junctions both move leftward: a
  // tandem duplication's back-jump at one end, the II–IV fold at the other.
  test('a molecule whose two first junctions move alike walks from the leftmost one off either strand', () => {
    const pieces: Piece[] = [
      [1_180_453, 1_197_002, 0, PRIMARY, 1],
      [1_196_698, II, 16_000, SUPP, 1],
      [1_222_399, 1_228_566, 36_000, SUPP, -1],
    ]
    expect(walksForward(piecesOf(pieces))).toBe(true)
    expect(walksForward(piecesOf(otherStrand(pieces)))).toBe(false)
  })

  test('a fold keeps its rows whatever loads that folds onto neither arm', () => {
    const arms: Piece[] = [
      [1000, 2000, 1000, PRIMARY, 1],
      [1200, 1900, 2000, SUPP, -1],
    ]
    const leading: Piece = [100, 400, 0, SUPP, 1]
    const distantFold: Piece[] = [
      [50_000, 52_000, 3000, SUPP, -1],
      [51_000, 51_800, 5000, SUPP, 1],
    ]
    expect(rowsOf(arms)).toEqual([1, 0])
    expect(rowsOf([leading, ...arms])).toEqual([0, 1, 0])
    expect(rowsOf([...arms, ...distantFold])).toEqual([1, 0, 0, 1])
  })

  test('the STK11 molecule keeps its rows when its last piece leaves the region', () => {
    expect(rowsOf(foldback.slice(0, 2))).toEqual([0, 1])
  })

  test('only an opposite-strand overlap steps down', () => {
    const duplication: Piece[] = [
      [1000, 3000, 0, PRIMARY, 1],
      [2000, 4000, 2000, SUPP, 1],
    ]
    const fold: Piece[] = [
      [1000, 3000, 0, PRIMARY, 1],
      [2000, 4000, 2000, SUPP, -1],
    ]
    expect(rowsOf(duplication)).toEqual([0, 0])
    expect(rowsOf(otherStrand(duplication))).toEqual([0, 0])
    expect(rowsOf(fold)).toEqual([0, 1])
    expect(rowsOf(otherStrand(fold))).toEqual([1, 0])
  })

  test('an overlap of exactly the threshold steps down', () => {
    expect(
      rowsOf([
        [1000, 2000, 0, PRIMARY, 1],
        [2000 - CHAIN_SUBROW_MIN_OVERLAP_BP, 3000, 1000, SUPP, -1],
      ]),
    ).toEqual([0, 1])
  })

  test('a duplication beside a fold keeps its back-jump on one sub-row', () => {
    expect(
      rowsOf([
        [1000, 3000, 0, PRIMARY, 1],
        [2000, 5000, 2000, SUPP, 1],
        [4000, 6000, 5000, SUPP, -1],
      ]),
    ).toEqual([0, 0, 1])
  })

  test('the rows do not depend on the order the pieces arrive in', () => {
    const tiedOnStart: Piece[] = [
      [1000, 2000, 0, PRIMARY, 1],
      [1000, 1900, 0, SUPP, -1],
    ]
    const tiedOnEnd: Piece[] = [
      [5000, 6000, 0, SUPP, 1],
      [5000, 6000, 0, SUPP, -1],
    ]
    const byKey = (order: Piece[]) => {
      const rows = rowsOf(order)
      return new Map(order.map((piece, k) => [keyOf(piece), rows[k]]))
    }
    for (const pieces of [tiedOnStart, tiedOnEnd]) {
      const expected = byKey(pieces)
      expect(new Set(expected.values()).size).toBe(2)
      expect(byKey(pieces.toReversed())).toEqual(expected)
    }
  })

  test('a same-strand overlap keeps one row and its overlap tint', () => {
    const duplication: Piece[] = [
      [1000, 3000, 0, PRIMARY, 1],
      [2000, 4000, 2000, SUPP, 1],
    ]
    const data = chainWithReads(duplication)
    const { readYs, maxY, subRowsByRegion } = layout(data)
    expect([...readYs]).toEqual([0, 0])
    expect(maxY).toBe(1)
    expect(subRowsByRegion.size).toBe(0)
    const out = buildChainOverlapsAndIndex(
      {
        ...data,
        segmentPositions: Uint32Array.from(
          duplication.flatMap(([s, e]) => [s, e]),
        ),
        segmentReadIndices: Uint32Array.from([0, 1]),
        numSegments: 2,
      },
      readYs,
    )
    expect([...out.overlapYs]).toEqual([0])
  })

  test('a collinear deletion-type chain keeps one row', () => {
    const { readYs, maxY, subRowsByRegion } = layout(
      chainWithReads([
        [1000, 2000, 0, PRIMARY, 1],
        [3000, 4000, 1000, SUPP, 1],
      ]),
    )
    expect([...readYs]).toEqual([0, 0])
    expect(maxY).toBe(1)
    expect(subRowsByRegion.size).toBe(0)
  })

  test('a deletion then a foldback keeps its collinear pieces on one sub-row', () => {
    expect(
      rowsOf([
        [1000, 2000, 0, PRIMARY, 1],
        [3000, 4000, 1000, SUPP, 1],
        [1500, 3500, 2000, SUPP, -1],
      ]),
    ).toEqual([0, 0, 1])
  })

  test('the foldback takes two consecutive rows', () => {
    const { readYs, maxY, subRowsByRegion } = layout(chainWithReads(foldback))
    expect([...readYs]).toEqual([0, 1, 0])
    expect(maxY).toBe(2)
    expect(subRowsByRegion.size).toBe(1)
  })

  test('an overlap under the threshold stays on one row', () => {
    const { readYs, maxY, subRowsByRegion } = layout(
      chainWithReads([
        [1000, 2000, 0, PRIMARY, 1],
        [2000 - (CHAIN_SUBROW_MIN_OVERLAP_BP - 1), 3000, 1000, SUPP, -1],
      ]),
    )
    expect([...readYs]).toEqual([0, 0])
    expect(maxY).toBe(1)
    expect(subRowsByRegion.size).toBe(0)
  })

  test('overlapping primary mates never stack', () => {
    const { readYs } = layout(
      chainWithReads([
        [1000, 1600, 0, R1, 1],
        [1100, 1700, 0, R2, -1],
      ]),
    )
    expect([...readYs]).toEqual([0, 0])
  })

  // A pair across a deletion: mate 1 splits, its supplementary landing forward
  // over the start of mate 2, which maps reverse.
  const splitMateAtDeletion: Piece[] = [
    [1000, 1080, 0, R1, 1],
    [5000, 5070, 80, R1 | SUPP, 1],
    [4990, 5140, 0, R2, -1],
  ]

  test('a split mate whose supplementary overlaps the other mate on the opposite strand stays on one row', () => {
    const { readYs, maxY, subRowsByRegion } = layout(
      chainWithReads(splitMateAtDeletion),
    )
    expect([...readYs]).toEqual([0, 0, 0])
    expect(maxY).toBe(1)
    expect(subRowsByRegion.size).toBe(0)
  })

  test('a mate that folds back over itself still steps down', () => {
    const { readYs } = layout(
      chainWithReads([
        [1000, 1150, 0, R1, 1],
        [1020, 1120, 150, R1 | SUPP, -1],
        [1400, 1550, 0, R2, -1],
      ]),
    )
    expect(new Set([readYs[0], readYs[1]]).size).toBe(2)
  })

  test('a stacked chain takes the top block, above a tighter one-row chain', () => {
    const { rowMap, readYs, maxY } = layout(
      chainWithReads(foldback, [
        { name: 'other', minStart: 1_212_000, maxEnd: 1_213_000 },
      ]),
    )
    expect(rowMap.get('other')).toBe(2)
    expect([...readYs]).toEqual([0, 1, 0, 2])
    expect(maxY).toBe(3)
  })

  test('a stacked chain packs into the gap between two chains on its rows', () => {
    const { readYs, maxY } = layout(
      chainWithReads(foldback, [
        { name: 'left', minStart: 1_200_000, maxEnd: 1_205_000 },
        { name: 'right', minStart: 1_240_000, maxEnd: 1_250_000 },
      ]),
    )
    expect([...readYs]).toEqual([0, 1, 0, 0, 0])
    expect(maxY).toBe(2)
  })

  test('a many-pass read takes two rows, one per strand, each under its overlap tint', () => {
    const passes = Array.from({ length: 12 }, (_, k): Piece => [
      5000,
      9000,
      k * 4000,
      k === 0 ? PRIMARY : SUPP,
      k % 2 === 0 ? 1 : -1,
    ])
    const data = chainWithReads(passes)
    const { readYs, maxY } = layout(data)
    expect([...readYs]).toEqual(passes.map((_, k) => k % 2))
    expect(maxY).toBe(2)
    const out = buildChainOverlapsAndIndex(
      {
        ...data,
        segmentPositions: Uint32Array.from(passes.flatMap(([s, e]) => [s, e])),
        segmentReadIndices: Uint32Array.from(passes.keys()),
        numSegments: passes.length,
      },
      readYs,
    )
    expect([...out.overlapYs].toSorted()).toEqual([0, 1])
  })

  test('a small fold at one end of a long molecule reserves its rows across the whole molecule', () => {
    const { rowMap, readYs, maxY } = layout(
      chainWithReads(
        [
          [1000, 101_000, 0, PRIMARY, 1],
          [1000, 1900, 100_000, SUPP, -1],
        ],
        [{ name: 'wider', minStart: 50_000, maxEnd: 160_000 }],
      ),
    )
    expect([...readYs].slice(0, 2).toSorted()).toEqual([0, 1])
    expect(rowMap.get('wider')).toBe(2)
    expect(maxY).toBe(3)
  })

  test('a block taller than the row cap parks every segment on the cap row', () => {
    const { readYs, truncated } = layout(chainWithReads(foldback), 1)
    expect(truncated).toBe(true)
    expect([...readYs]).toEqual([1, 1, 1])
  })

  test('the overlap tint stays within a sub-row and the hit box spans the block', () => {
    const data = chainWithReads(foldback)
    const { readYs } = layout(data)
    const out = buildChainOverlapsAndIndex(
      {
        ...data,
        segmentPositions: Uint32Array.from(
          foldback.flatMap(([s, e]) => [s, e]),
        ),
        segmentReadIndices: Uint32Array.from([0, 1, 2]),
        numSegments: 3,
      },
      readYs,
    )
    expect([...out.overlapYs]).toEqual([])
    expect(out.chainFlatbush!.search(IV - 10, 1, IV - 10, 1)).toEqual([0])
  })

  describe('a pile of molecules', () => {
    function pileOf(
      molecules: Piece[][],
      names = molecules.map((_, m) => `m${m}`),
    ) {
      const reads = molecules.flatMap((pieces, m) =>
        pieces.map(piece => ({ m, piece })),
      )
      const data = makeChainData({
        regionStart: 0,
        chains: molecules.map((pieces, m) => {
          const minStart = Math.min(...pieces.map(p => p[0]))
          const maxEnd = Math.max(...pieces.map(p => p[1]))
          return {
            name: names[m]!,
            minStart,
            maxEnd,
            distance: maxEnd - minStart,
            numReads: pieces.length,
          }
        }),
      })
      return {
        ...data,
        readKeys: reads.map(({ m, piece }) => `${names[m]}:${keyOf(piece)}`),
        readPositions: Uint32Array.from(
          reads.flatMap(({ piece }) => [piece[0], piece[1]]),
        ),
        readClipAtStart: Uint32Array.from(reads.map(({ piece }) => piece[2])),
        readFlags: Uint16Array.from(reads.map(({ piece }) => piece[3])),
        readStrands: Int8Array.from(reads.map(({ piece }) => piece[4])),
      }
    }

    // Each molecule's top row and the strand on it, top of the pile first.
    // `elsewhere` names molecules that also hold a piece in a second region.
    function topStrandsDownThePile(
      molecules: Piece[][],
      elsewhere: string[] = [],
    ) {
      const data = pileOf(molecules)
      const far = pileOf(
        elsewhere.map((): Piece[] => [[90_000, 91_000, 0, SUPP, 1]]),
        elsewhere,
      )
      const out = computeMultiRegionChainLayout([
        [0, data],
        [1, far],
      ])
      const readYs = readYsFromRowMap(
        data,
        out.rowMap,
        out.subRowsByRegion.get(0),
      )
      let read = 0
      return molecules
        .map(pieces => {
          const ys = pieces.map((_, k) => readYs[read + k]!)
          read += pieces.length
          const top = Math.min(...ys)
          return { top, strand: pieces[ys.indexOf(top)]![4] }
        })
        .toSorted((a, b) => a.top - b.top)
        .map(({ strand }) => strand)
    }

    // The COLO829 fold-back's shape: both arms run off the left, the read
    // turning back at J, half the molecules sequenced off each strand.
    const J = 10_000
    const foldAt = (start: number): Piece[] => [
      [start, J, 0, PRIMARY, 1],
      [start + 2000, J - 20, J - start, SUPP, -1],
    ]

    test('folded molecules off both strands stack in two blocks, the forward-topped first', () => {
      expect(
        topStrandsDownThePile([
          foldAt(1000),
          otherStrand(foldAt(1500)),
          foldAt(2000),
          otherStrand(foldAt(2500)),
          foldAt(3000),
          otherStrand(foldAt(3500)),
        ]),
      ).toEqual([1, 1, 1, -1, -1, -1])
    })

    test('a folded molecule with a piece in a second region stays in its block', () => {
      expect(
        topStrandsDownThePile(
          [
            foldAt(1000),
            otherStrand(foldAt(1500)),
            foldAt(2000),
            otherStrand(foldAt(2500)),
            foldAt(3000),
            otherStrand(foldAt(3500)),
          ],
          ['m1', 'm4'],
        ),
      ).toEqual([1, 1, 1, -1, -1, -1])
    })

    test('a view with no stacked molecule packs its chains widest first', () => {
      const { rowMap, maxY, subRowsByRegion } = layout(
        pileOf([
          [[1000, 3000, 0, PRIMARY, 1]],
          [
            [1000, 3000, 0, PRIMARY, 1],
            [2000, 4000, 2000, SUPP, 1],
          ],
          [
            [1500, 2500, 0, PRIMARY, -1],
            [2480, 3500, 1000, SUPP, 1],
          ],
          [[2000, 2600, 0, PRIMARY, -1]],
          [
            [500, 900, 0, PRIMARY, 1],
            [3000, 3800, 400, SUPP, 1],
          ],
          [[2700, 4200, 0, PRIMARY, -1]],
          [[100, 800, 0, PRIMARY, 1]],
        ]),
      )
      expect(subRowsByRegion.size).toBe(0)
      expect(Object.fromEntries(rowMap)).toEqual({
        m0: 2,
        m1: 1,
        m2: 3,
        m3: 4,
        m4: 0,
        m5: 4,
        m6: 1,
      })
      expect(maxY).toBe(5)
    })
  })

  describe('across regions', () => {
    // The long reverse piece folds back over two forward ones and ends far
    // right, in a second region that holds nothing else of the molecule.
    const long: Piece = [1300, 30_000, 2500, SUPP, -1]
    const foldRegion: Piece[] = [
      [100, 400, 0, PRIMARY, 1],
      [1000, 3000, 500, SUPP, 1],
      [1200, 2900, 31_000, SUPP, 1],
      long,
    ]
    const twoRegions = (reversed = false): RegionBounds[] => [
      { refName: 'chr3', start: 0, end: 5000, reversed },
      { refName: 'chr3', start: 20_000, end: 40_000 },
    ]

    test('a piece in two regions sits on one row in both', () => {
      const [left, right] = layoutRegions([foldRegion, [long]], twoRegions())
      expect([...left!.values()]).toEqual([0, 0, 0, 1])
      expect(right!.get(keyOf(long))).toBe(1)
    })

    test('a horizontally flipped region stacks the same', () => {
      expect(layoutRegions([foldRegion, [long]], twoRegions(true))).toEqual(
        layoutRegions([foldRegion, [long]], twoRegions()),
      )
    })

    test('the same reads cut into more fetch blocks, arriving in another order, stack the same', () => {
      const [one] = layoutRegions(
        [foldRegion],
        [{ refName: 'chr3', start: 0, end: 40_000 }],
      )
      const blocks = layoutRegions(
        [
          foldRegion.filter(([start]) => start < 1100),
          foldRegion
            .filter(([start, end]) => end > 1100 && start < 3000)
            .toReversed(),
          foldRegion.filter(([, end]) => end > 3000),
        ],
        [
          { refName: 'chr3', start: 0, end: 1100 },
          { refName: 'chr3', start: 1100, end: 3000 },
          { refName: 'chr3', start: 3000, end: 40_000 },
        ],
      )
      expect(one!.get(keyOf(long))).toBe(1)
      for (const region of blocks) {
        for (const [key, row] of region) {
          expect([key, row]).toEqual([key, one!.get(key)])
        }
      }
    })

    test('a molecule no region shows on both strands keeps one row, though two of its pieces overlap off screen', () => {
      const forward: Piece = [500, 2500, 0, PRIMARY, 1]
      const reverse: Piece = [2000, 3500, 2000, SUPP, -1]
      const [left, right] = layoutRegions(
        [[forward], [reverse]],
        [
          { refName: 'chr3', start: 0, end: 1000 },
          { refName: 'chr3', start: 3000, end: 4000 },
        ],
      )
      expect([left!.get(keyOf(forward)), right!.get(keyOf(reverse))]).toEqual([
        0, 0,
      ])
    })

    test('two pieces on two chromosomes never fold', () => {
      const [left, right] = layoutRegions(
        [[[1000, 2000, 0, PRIMARY, 1]], [[1000, 2000, 2000, SUPP, -1]]],
        [
          { refName: 'chr3', start: 0, end: 5000 },
          { refName: 'chr5', start: 0, end: 5000 },
        ],
      )
      expect([...left!.values(), ...right!.values()]).toEqual([0, 0])
    })

    test('a copy in a region holding none of its supplementaries sits on its other copy row', () => {
      const primary: Piece = [1000, 3000, 0, PRIMARY, 1]
      const [left, right] = layoutRegions(
        [[primary], [primary, [1600, 2900, 1000, SUPP, -1]]],
        [
          { refName: 'chr3', start: 0, end: 1500 },
          { refName: 'chr3', start: 1500, end: 5000 },
        ],
      )
      expect(new Set(right!.values()).size).toBe(2)
      expect(left!.get(keyOf(primary))).toBe(right!.get(keyOf(primary)))
    })
  })
})

describe('a secondary alignment, a chain of one', () => {
  const chain = (name: string, minStart: number, flags = 0, numReads = 1) => ({
    name,
    minStart,
    maxEnd: minStart + 100,
    distance: 100,
    numReads,
    readFlags: Array.from({ length: numReads }, () => flags),
  })
  const secondary = (id: string, minStart: number) =>
    chain(`\0${id}`, minStart, SAM_FLAG_SECONDARY)

  test('goes below every other chain, however far from them', () => {
    const data = makeChainData({
      regionStart: 0,
      chains: [
        secondary('near', 0),
        chain('pair', 50, 0, 2),
        secondary('far', 5000),
        chain('single', 60),
      ],
    })
    const { rowMap, maxY } = computeMultiRegionChainLayout([[0, data]])
    expect(Math.max(rowMap.get('pair')!, rowMap.get('single')!)).toBe(1)
    expect(rowMap.get('\0near')).toBe(2)
    expect(rowMap.get('\0far')).toBe(2)
    expect(maxY).toBe(3)
  })

  test("fetched in two regions, takes one row below both regions' chains", () => {
    const left = makeChainData({
      regionStart: 0,
      chains: [
        secondary('straddling', 950),
        chain('split', 0),
        chain('other', 10),
      ],
    })
    const right = makeChainData({
      regionStart: 1000,
      chains: [secondary('straddling', 950), chain('split', 1000)],
    })
    const { rowMap, maxY } = computeMultiRegionChainLayout([
      [0, left],
      [1, right],
    ])
    expect(Math.max(rowMap.get('split')!, rowMap.get('other')!)).toBe(1)
    expect(rowMap.get('\0straddling')).toBe(2)
    expect(maxY).toBe(3)
  })
})
