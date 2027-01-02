import Flatbush from '@jbrowse/core/util/flatbush'

import {
  indicatorFields,
  junctionData,
} from '../../RenderAlignmentDataRPC/pileupData.fixture.ts'
import { mergeJunctions } from '../../features/junctions/junctions.ts'
import {
  DEFAULT_QUALITY_FADE,
  qualityOpacityOf,
} from '../../features/mismatch/qualityOpacity.ts'
import {
  GAP_DELETION,
  GAP_SKIP,
} from '../../shaders/slang/gap.consts.generated.ts'
import { RC_REV_STRAND } from '../../shaders/slang/read.consts.generated.ts'
import {
  INTERBASE_HARDCLIP,
  INTERBASE_INSERTION,
  INTERBASE_SOFTCLIP,
} from '../../shared/types.ts'
import { makeTestRenderState } from '../testUtils.ts'
import {
  SNP_HIT_MAX_BP_PER_PX,
  contextMenuTargetForHit,
  performHitTest,
} from './hitTestPipeline.ts'

import type { PileupDataResult } from '../../RenderAlignmentDataRPC/types.ts'
import type { ResolvedBlock } from '../../shared/hitTestTypes.ts'
import type { TestRenderStateOverrides } from '../testUtils.ts'
import type { HitTestOptions } from './hitTestPipeline.ts'

function countType(types: Uint8Array, code: number) {
  let n = 0
  for (const t of types) {
    if (t === code) {
      n++
    }
  }
  return n
}

function makeRpcData(
  overrides: Partial<PileupDataResult> = {},
): PileupDataResult {
  const data = {
    mismatchPositions: new Uint32Array(),
    mismatchYs: new Uint16Array(),
    mismatchFrequencies: new Uint8Array(),
    mismatchQuals: new Uint8Array(),
    interbaseFrequencies: new Uint8Array(),
    interbasePositions: new Uint32Array(),
    gapPositions: new Uint32Array(),
    gapYs: new Uint16Array(),
    gapTypes: new Uint8Array(),
    modificationPositions: new Uint32Array(),
    modificationYs: new Uint16Array(),
    modificationColors: new Uint32Array(),
    modificationProbabilities: new Uint8Array(),
    modificationTypeIndices: new Uint8Array(),
    modificationTypes: [],
    modificationNoMod: new Uint8Array(),
    modificationContexts: new Uint8Array(),
    readPositions: new Uint32Array(),
    readYs: new Uint16Array(),
    readKeys: [],
    readStrands: new Int8Array(),
    readFlags: new Uint16Array(),
    readInterchrom: new Uint8Array(),
    readInsertSizes: new Float32Array(),
    segmentPositions: new Uint32Array(),
    segmentReadIndices: new Uint32Array(),
    segmentEdgeFlags: new Uint8Array(),
    interbaseYs: new Uint16Array(),
    interbaseLengths: new Uint32Array(),
    interbaseTypes: new Uint8Array(),
    interbaseSequences: [],
    softclipBasePositions: new Uint32Array(),
    softclipBaseYs: new Uint16Array(),
    softclipBaseReadIndices: new Uint32Array(),
    coverageDepths: new Float32Array(),
    coverageStartPos: 0,
    interbasePackedBuffer: new ArrayBuffer(0),
    indicatorPositions: new Uint32Array(0),
    indicatorTypes: new Float32Array(0),
    interbaseMaxCount: 0,
    ...overrides,
  } as PileupDataResult
  // The worker publishes the three counts that partition the merged interbase
  // array into (insertions, softclips, hardclips), and the insertion/clip hit
  // tests slice by them rather than re-checking a type byte per entry. Derive
  // them here so a test only has to supply `interbaseTypes` — in that canonical
  // order, which is the layout `buildInterbaseArrays` guarantees.
  const types = data.interbaseTypes
  return {
    ...data,
    numInsertions: countType(types, INTERBASE_INSERTION),
    numSoftclips: countType(types, INTERBASE_SOFTCLIP),
    numHardclips: countType(types, INTERBASE_HARDCLIP),
    // One entry per GAP (`deletionStartFrequencies`), defaulting to full
    // frequency so a test that says nothing about significance keeps testing
    // what it meant to. A test about the gate supplies its own zeros.
    gapFrequencies:
      overrides.gapFrequencies ??
      new Uint8Array(data.gapTypes.length).fill(255),
  }
}

// Standard block: 200px wide, covers [0, 20000] → bpPerPx=100.
// canvasX=100 → genomicPos=10000.
// Coverage area: top 50px. Pileup starts at topOffset=50.
// Row height = featureHeight(10) + spacing(2) = 12px.
// canvasY=60 → adjustedY=10, row=0, yWithinRow=10 (= featureHeight, still in feature)
// canvasY=61 → adjustedY=11, row=0, yWithinRow=11 (> featureHeight, in spacing)
function makeResolved(
  rpcOverrides: Partial<PileupDataResult> = {},
): ResolvedBlock {
  return {
    rpcData: makeRpcData(rpcOverrides),
    bpRange: [0, 20000] as [number, number],
    blockStartPx: 0,
    blockWidth: 200,
    refName: 'chr1',
    reversed: false,
  }
}

// The section's render state is what the marks read their gates off, so a
// test that turns a layer off does it there.
function opts(
  state: TestRenderStateOverrides = {},
  rest: Partial<Omit<HitTestOptions, 'state'>> = {},
): HitTestOptions {
  return {
    state: makeTestRenderState({
      pileupTopOffset: 50,
      coverageTopOffset: 0,
      featureHeight: 10,
      featureSpacing: 2,
      scrollTop: 0,
      unit: 'read',
      showMismatches: true,
      ...state,
      coverage: {
        height: 50,
        minAlleleFraction: 0,
        showInterbase: true,
        ...state.coverage,
      },
    }),
    overPileup: true,
    ...rest,
  }
}

const ZOOMED_OUT_OPTS = opts()

test('SNP_HIT_MAX_BP_PER_PX is 25', () => {
  expect(SNP_HIT_MAX_BP_PER_PX).toBe(25)
})

describe('coverage hit — fires at all zoom levels', () => {
  it('returns coverage hit when bpPerPx > threshold and cursor is in coverage area', () => {
    const resolved = makeResolved({
      coverageDepths: new Float32Array(200).fill(10),
      coverageStartPos: 9900,
    })
    // canvasX=100 → genomicPos=10000; canvasY=30 < coverageHeight=50
    const result = performHitTest(100, 30, resolved, ZOOMED_OUT_OPTS)
    expect(result.type).toBe('coverage')
  })

  it('returns none when cursor is in coverage area but coverage is not shown', () => {
    const resolved = makeResolved({
      coverageDepths: new Float32Array(200).fill(10),
      coverageStartPos: 9900,
    })
    // the band being off is its reserved height being 0 — there is no flag
    const result = performHitTest(
      100,
      30,
      resolved,
      opts({ coverage: { height: 0 } }),
    )
    expect(result.type).toBe('none')
  })
})

describe('the coverage bin snaps to a SNP only while the band colors alleles', () => {
  const resolved = makeResolved({
    coverageDepths: new Float32Array(200).fill(10),
    coverageStartPos: 9900,
    mismatchPositions: new Uint32Array(5).fill(10050),
    mismatchBases: new Uint8Array(5).fill('A'.charCodeAt(0)),
  })
  const positionAt = (showCoverageAlleles: boolean) => {
    const result = performHitTest(
      100,
      30,
      resolved,
      opts({ coverage: { showAlleles: showCoverageAlleles } }),
    )
    return result.type === 'coverage' ? result.hit.position : undefined
  }

  it('names the SNP in the pixel with the alleles shown', () => {
    expect(positionAt(true)).toBe(10050)
  })

  it('names the base under the cursor with the alleles hidden', () => {
    expect(positionAt(false)).toBe(10000)
  })
})

describe('indicator hit — fires at all zoom levels', () => {
  it('returns indicator hit in top-5px strip when bpPerPx > threshold', () => {
    const resolved = makeResolved({
      ...indicatorFields([{ position: 10000, colorType: 1 }]),
    })
    // canvasY=3 ≤ 5 — indicator strip; genomicPos=10000 matches indicator
    const result = performHitTest(100, 3, resolved, ZOOMED_OUT_OPTS)
    expect(result.type).toBe('indicator')
  })

  it('does not return indicator when showInterbase is false', () => {
    const resolved = makeResolved({
      ...indicatorFields([{ position: 10000, colorType: 1 }]),
    })
    const result = performHitTest(
      100,
      3,
      resolved,
      opts({ coverage: { showInterbase: false } }),
    )
    expect(result.type).toBe('none')
  })
})

describe('gap hit — zoomed-out pileup', () => {
  it('returns cigar hit for a deletion wider than 1px (length >= bpPerPx)', () => {
    const resolved = makeResolved({
      gapPositions: new Uint32Array([9500, 10500]),
      gapYs: new Uint16Array([0]),
      gapTypes: new Uint8Array([GAP_DELETION]),
    })
    const result = performHitTest(100, 60, resolved, ZOOMED_OUT_OPTS)
    expect(result.type).toBe('cigar')
    if (result.type === 'cigar') {
      expect(result.hit.type).toBe('deletion')
      expect(result.hit.length).toBe(1000)
    }
  })

  it('does not return cigar hit for a sub-pixel deletion (length < bpPerPx)', () => {
    // 20bp gap at bpPerPx=100 → 0.2px wide — not visible
    const resolved = makeResolved({
      gapPositions: new Uint32Array([9990, 10010]),
      gapYs: new Uint16Array([0]),
      gapTypes: new Uint8Array([GAP_DELETION]),
    })
    const result = performHitTest(100, 60, resolved, ZOOMED_OUT_OPTS)
    expect(result.type).toBe('none')
  })

  it('does not return cigar hit when yWithinRow exceeds featureHeight', () => {
    // canvasY=61 → adjustedY=11, yWithinRow=11 > featureHeight=10
    const resolved = makeResolved({
      gapPositions: new Uint32Array([9500, 10500]),
      gapYs: new Uint16Array([0]),
      gapTypes: new Uint8Array([GAP_DELETION]),
    })
    const result = performHitTest(100, 61, resolved, ZOOMED_OUT_OPTS)
    expect(result.type).toBe('none')
  })

  // The zoomed-out branch used to omit featureHit, so a right-click on a
  // deletion lost the read's own menu items and a hover dropped the chain
  // highlight purely because of zoom level. It must carry the read like the
  // zoomed-in branch does.
  it('attaches the underlying read to a zoomed-out deletion hit', () => {
    const resolved = makeResolved({
      gapPositions: new Uint32Array([9500, 10500]),
      gapYs: new Uint16Array([0]),
      gapTypes: new Uint8Array([GAP_DELETION]),
      readPositions: new Uint32Array([9000, 11000]),
      readYs: new Uint16Array([0]),
      readKeys: ['read1'],
    })
    const result = performHitTest(100, 60, resolved, ZOOMED_OUT_OPTS)
    expect(result.type).toBe('cigar')
    if (result.type === 'cigar') {
      expect(result.featureHit).toEqual({ id: 'read1', index: 0 })
      expect(contextMenuTargetForHit(result, 1)?.featureId).toBe('read1')
    }
  })

  it('returns cigar hit for a skip wider than 1px', () => {
    const resolved = makeResolved({
      gapPositions: new Uint32Array([9000, 11000]),
      gapYs: new Uint16Array([0]),
      gapTypes: new Uint8Array([GAP_SKIP]),
    })
    const result = performHitTest(100, 60, resolved, ZOOMED_OUT_OPTS)
    expect(result.type).toBe('cigar')
    if (result.type === 'cigar') {
      expect(result.hit.type).toBe('skip')
    }
  })
})

describe('priority: coverage area beats pileup at any zoom', () => {
  it('returns coverage hit rather than gap hit when cursor is above coverageHeight', () => {
    const resolved = makeResolved({
      coverageDepths: new Float32Array(200).fill(10),
      coverageStartPos: 9900,
      gapPositions: new Uint32Array([0, 20000]),
      gapYs: new Uint16Array([0]),
      gapTypes: new Uint8Array([GAP_DELETION]),
    })
    const result = performHitTest(100, 30, resolved, ZOOMED_OUT_OPTS)
    expect(result.type).toBe('coverage')
  })

  // the band paints [top, top + height), so its bottom edge is the pileup's
  // first pixel row
  it('hands the pixel row at the band bottom to the pileup', () => {
    const resolved = makeResolved({
      coverageDepths: new Float32Array(200).fill(10),
      coverageStartPos: 9900,
    })
    expect(performHitTest(100, 49, resolved, ZOOMED_OUT_OPTS).type).toBe(
      'coverage',
    )
    expect(performHitTest(100, 50, resolved, ZOOMED_OUT_OPTS).type).not.toBe(
      'coverage',
    )
  })
})

// "no block under the cursor" is no longer a case here — the caller resolves the
// block and answers `none` itself, so performHitTest takes a definite one.

describe('detailed hit tests still fire when bpPerPx <= threshold', () => {
  // bpRange=[0,200], blockWidth=200 → bpPerPx=1; canvasX=100 → genomicPos=100
  it('returns cigar hit for a mismatch when zoomed in', () => {
    const resolved = {
      ...makeResolved({
        mismatchPositions: new Uint32Array([100]),
        mismatchYs: new Uint16Array([0]),
        mismatchBases: new Uint8Array([65]),
      }),
      bpRange: [0, 200] as [number, number],
    }
    const result = performHitTest(100, 60, resolved, ZOOMED_OUT_OPTS)
    expect(result.type).toBe('cigar')
    if (result.type === 'cigar') {
      expect(result.hit.type).toBe('mismatch')
    }
  })

  // The mismatches at the cursor's base sit in a run of the ascending array:
  // the hover answers the topmost (last) of that run on the cursor's row, not
  // one at a neighbouring base or on another row.
  it('answers the topmost mismatch at the base among many', () => {
    const resolved = {
      ...makeResolved({
        mismatchPositions: new Uint32Array([98, 99, 100, 100, 100, 101, 102]),
        mismatchYs: new Uint16Array([0, 0, 0, 1, 0, 0, 0]),
        mismatchBases: new Uint8Array(7).fill(65),
      }),
      bpRange: [0, 200] as [number, number],
    }
    const result = performHitTest(100, 60, resolved, ZOOMED_OUT_OPTS)
    expect(result.type === 'cigar' && result.hit).toMatchObject({
      type: 'mismatch',
      index: 4,
      position: 100,
    })
  })

  // bpRange=[0,2000], blockWidth=200 → bpPerPx=10: mismatches are still
  // hit-tested (<= SNP_HIT_MAX_BP_PER_PX) but the frequency gate applies. A
  // frequency of 0 = zeroed by the worker's read-count floor (drawn only at
  // the faint noise floor), so it's not clickable.
  function lowFreqMismatchZoomedOut() {
    return {
      ...makeResolved({
        mismatchPositions: new Uint32Array([1000]),
        mismatchYs: new Uint16Array([0]),
        mismatchBases: new Uint8Array([65]),
        mismatchFrequencies: new Uint8Array([0]), // filtered out by draw threshold
      }),
      bpRange: [0, 2000] as [number, number],
    }
  }

  it('low-frequency mismatch is not clickable', () => {
    const result = performHitTest(
      100,
      60,
      lowFreqMismatchZoomedOut(),
      ZOOMED_OUT_OPTS,
    )
    expect(result.type).not.toBe('cigar')
  })

  // A mismatch that survived the draw threshold (any nonzero frequency, here
  // ~20% — well under the old fixed 50% click cutoff) is drawn as signal, so it
  // must be clickable: clickability tracks draw-visibility, not a separate cutoff.
  it('a mismatch surviving the draw threshold is clickable even below 50%', () => {
    const resolved = {
      ...makeResolved({
        mismatchPositions: new Uint32Array([1000]),
        mismatchYs: new Uint16Array([0]),
        mismatchBases: new Uint8Array([65]),
        mismatchFrequencies: new Uint8Array([50]), // ~20%, survived the threshold
      }),
      bpRange: [0, 2000] as [number, number],
    }
    const result = performHitTest(100, 60, resolved, ZOOMED_OUT_OPTS)
    expect(result.type).toBe('cigar')
    if (result.type === 'cigar') {
      expect(result.hit.type).toBe('mismatch')
    }
  })

  // Small insertions gate on frequency identically to mismatches: the worker
  // zeroed the byte under the read-count floor. bpRange=[0,2000] → bpPerPx=10; pos=1000 sits
  // under canvasX=100.
  function lowFreqInsertionZoomedOut() {
    return {
      ...makeResolved({
        interbasePositions: new Uint32Array([1000]),
        interbaseYs: new Uint16Array([0]),
        interbaseTypes: new Uint8Array([INTERBASE_INSERTION]),
        interbaseLengths: new Uint32Array([1]), // < LONG_INSERTION_MIN_LENGTH → 'small'
        interbaseSequences: ['A'],
        interbaseFrequencies: new Uint8Array([0]), // filtered out by draw threshold
      }),
      bpRange: [0, 2000] as [number, number],
    }
  }

  it('low-frequency small insertion is not clickable', () => {
    const result = performHitTest(
      100,
      60,
      lowFreqInsertionZoomedOut(),
      ZOOMED_OUT_OPTS,
    )
    expect(result.type).not.toBe('cigar')
  })
})

// The index outlives a switch away from modification coloring until the
// refetch lands, while the mark stops drawing at once.
// Zoomed out a mismatch is drawn a pixel wide over the several bases that pixel
// holds, so each answers wherever its ink is and where the coverage band above
// names it.
describe.each([false, true])(
  'a mismatch is hit across its pixel past 1 bp per pixel (reversed %s)',
  reversed => {
    const WIDTH = 40
    function hits(positions: number[], bpPerPx: number) {
      const span = WIDTH * bpPerPx
      const resolved = {
        ...makeResolved({
          coverageDepths: new Float32Array(span + 2).fill(1),
          coverageStartPos: 1000,
          mismatchPositions: Uint32Array.from(positions),
          mismatchYs: new Uint16Array(positions.length),
          mismatchBases: new Uint8Array(positions.length).fill(65),
          mismatchFrequencies: new Uint8Array(positions.length).fill(255),
        }),
        bpRange: [1000, 1000 + span] as [number, number],
        blockWidth: WIDTH,
        reversed,
      }
      return Array.from({ length: WIDTH }, (_, x) => {
        const pileup = performHitTest(x, 60, resolved, ZOOMED_OUT_OPTS)
        const coverage = performHitTest(x, 30, resolved, ZOOMED_OUT_OPTS)
        const at = contextMenuTargetForHit(pileup, x)?.hit?.genomicPos
        const mismatch =
          pileup.type === 'cigar' ? pileup.hit.position : undefined
        if (mismatch !== undefined) {
          expect(at).toBe(mismatch)
        }
        return {
          mismatch,
          coverage:
            coverage.type === 'coverage' &&
            positions.includes(coverage.hit.position)
              ? coverage.hit.position
              : undefined,
        }
      })
    }

    it.each([1.3, 2, 3, 5, 10, 20, 25])('at %s bp per pixel', bpPerPx => {
      for (let base = 0; base < 30; base++) {
        const pos = 1000 + Math.floor(10 * bpPerPx) + base
        const columns = hits([pos], bpPerPx)
        const inkLeft = reversed
          ? WIDTH - (pos - 1000) / bpPerPx - 1
          : (pos - 1000) / bpPerPx
        const inked = columns.flatMap((c, x) =>
          c.mismatch === undefined ? [] : [x],
        )
        // where the GPU snaps the cell to
        expect(inked).toContain(Math.round(inkLeft))
        expect(inked.every(x => Math.abs(x - inkLeft) < 1 + 1e-9)).toBe(true)
        for (const { mismatch, coverage } of columns) {
          expect(coverage === undefined || coverage === mismatch).toBe(true)
        }
      }
    })

    it('answers the one drawn on top of those sharing a pixel', () => {
      const answers = hits([1101, 1102, 1104], 10).map(c => c.mismatch)
      expect(new Set(answers)).toEqual(new Set([undefined, 1104]))
    })

    // 1107 lies 10.7 px in, so its cell snaps to the next column
    it('answers the one drawn in the column, not one drawn beside it', () => {
      const answers = hits([1100, 1107], 10).map(c => c.mismatch)
      const column = (x: number) => answers[reversed ? WIDTH - 1 - x : x]
      expect([column(10), column(11)]).toEqual([1100, 1107])
    })

    it('answers the base alone at 1 bp per pixel from a fractional start', () => {
      // (end - start) / width comes back 1.0000000000000002
      const start = 1000.1
      const bpRange: [number, number] = [start, start + 40.00000000001]
      const resolved = {
        ...makeResolved({
          mismatchPositions: Uint32Array.of(1010),
          mismatchYs: new Uint16Array(1),
          mismatchBases: Uint8Array.of(65),
        }),
        bpRange,
        blockWidth: WIDTH,
        reversed,
      }
      const inked = Array.from(
        { length: WIDTH },
        (_, x) => performHitTest(x, 60, resolved, ZOOMED_OUT_OPTS).type,
      ).filter(type => type === 'cigar')
      expect(inked).toHaveLength(1)
    })

    it.each([2, 3, 5, 10, 20])(
      'a 1 bp deletion is hit at every position at %s bp per pixel',
      bpPerPx => {
        const span = WIDTH * bpPerPx
        const missed = Array.from(
          { length: 30 },
          (_, i) => 1000 + 10 * bpPerPx + i,
        ).filter(pos => {
          const resolved = {
            ...makeResolved({
              gapPositions: Uint32Array.of(pos, pos + 1),
              gapYs: new Uint16Array(1),
              gapTypes: Uint8Array.of(GAP_DELETION),
            }),
            bpRange: [1000, 1000 + span] as [number, number],
            blockWidth: WIDTH,
            reversed,
          }
          const middle = (pos + 0.5 - 1000) / bpPerPx
          // the column whose centre the 1 px bar about its middle covers
          const x = Math.floor(reversed ? WIDTH - middle : middle)
          const hit = performHitTest(x, 60, resolved, ZOOMED_OUT_OPTS)
          return !(hit.type === 'cigar' && hit.hit.type === 'deletion')
        })
        expect(missed).toEqual([])
      },
    )

    it('answers the base alone at 1 bp per pixel', () => {
      const answers = hits([1010], 1).map(c => c.mismatch)
      expect(answers.filter(a => a !== undefined)).toEqual([1010])
      expect(answers.indexOf(1010)).toBe(reversed ? WIDTH - 11 : 10)
    })
  },
)

describe('a modification call answers only while the mark draws', () => {
  const fb = new Flatbush(1)
  fb.add(100, 0, 100, 0)
  fb.finish()
  const resolved = {
    ...makeResolved({
      modificationPositions: new Uint32Array([100]),
      modificationYs: new Uint16Array([0]),
      modificationColors: new Uint32Array([0xff0000ff]),
      modFlatbush: fb,
    }),
    bpRange: [0, 200] as [number, number],
  }

  it('is hit under a modification field', () => {
    const result = performHitTest(
      100,
      55,
      resolved,
      opts({ basesField: 'modifications' }),
    )
    expect(result.type).toBe('modification')
  })

  it('is not hit once the field is switched away', () => {
    const result = performHitTest(
      100,
      55,
      resolved,
      opts({ basesField: undefined }),
    )
    expect(result.type).not.toBe('modification')
  })
})

describe('a mismatch its quality fade leaves unpainted hands the hover to its read', () => {
  const resolved = {
    ...makeResolved({
      mismatchPositions: new Uint32Array([100]),
      mismatchYs: new Uint16Array([0]),
      mismatchBases: new Uint8Array([65]),
      mismatchQuals: new Uint8Array([0]),
      readPositions: new Uint32Array([0, 200]),
      readYs: new Uint16Array([0]),
      readKeys: ['read1'],
    }),
    bpRange: [0, 200] as [number, number],
  }

  it('answers as a mismatch under the default fade, whose floor keeps it painted', () => {
    const hit = performHitTest(
      100,
      60,
      resolved,
      opts({ qualityOpacity: DEFAULT_QUALITY_FADE }),
    )
    expect(hit.type === 'cigar' && hit.hit.type).toBe('mismatch')
  })

  it('answers as a mismatch with the fade off', () => {
    const hit = performHitTest(100, 60, resolved, ZOOMED_OUT_OPTS)
    expect(hit.type === 'cigar' && hit.hit.type).toBe('mismatch')
  })

  it('answers as the read under a fade to zero', () => {
    const hit = performHitTest(
      100,
      60,
      resolved,
      opts({
        qualityOpacity: qualityOpacityOf({
          value: undefined,
          field: 'baseQuality',
          scale: {
            domainMin: 0,
            domainMax: 50,
            range: ['0', '1'],
          },
        }),
      }),
    )
    expect(hit.type === 'feature' && hit.hit).toStrictEqual({
      id: 'read1',
      index: 0,
    })
  })
})

describe('contextMenuTargetForHit', () => {
  const resolved = makeResolved()
  // 200px across 20000bp, so canvas x=1 is the column at bp 100
  const CANVAS_X = 1
  const CLICKED_COLUMN = 100

  it('a miss resolves no target, so the browser keeps the menu', () => {
    expect(contextMenuTargetForHit({ type: 'none' }, CANVAS_X)).toBeUndefined()
  })

  it('a junction arc carries its junction and lane, over no read or block', () => {
    const [junction] = mergeJunctions(
      [
        {
          refName: 'ctgA',
          data: junctionData([
            { start: 100, end: 900, count: 5, kind: 'splitInvLL' },
          ]),
        },
      ],
      { minReads: 1 },
    ).values()
    expect(
      contextMenuTargetForHit(
        {
          type: 'junctions',
          tooltip: { type: 'text', lines: [] },
          highlight: {
            d: '',
            clip: { x: 0, y: 0, width: 0, height: 0 },
            lineWidth: 1,
          },
          junction: junction!,
          groupKey: 'g',
        },
        CANVAS_X,
      ),
    ).toStrictEqual({ junction: { junction, groupKey: 'g' } })
  })

  // The depth histogram has a widget behind it, so it gets a menu like every
  // other mark that does. Only a per-read arc still falls through.
  it('a connector opens the menu of the read a left click selects', () => {
    const target = contextMenuTargetForHit(
      {
        type: 'connector',
        hit: { id1: 'read1', id2: 'read2', readName: 'r', label: 'r' },
        highlight: {
          d: '',
          clip: { x: 0, y: 0, width: 0, height: 0 },
          lineWidth: 1,
        },
        nearerId: 'read2',
      },
      CANVAS_X,
    )
    expect(target).toStrictEqual({ featureId: 'read2' })
  })

  it('a coverage hit carries the coverage hit but no feature', () => {
    const cov = { type: 'coverage', position: 1 } as const
    const target = contextMenuTargetForHit(
      { type: 'coverage', hit: cov, resolved },
      CANVAS_X,
    )
    expect(target?.hit?.coverageHit).toBe(cov)
    expect(target?.featureId).toBeUndefined()
  })

  // Every target carries the block it was resolved in and the column the cursor
  // was on, whatever mark answered — the position sorts anchor on that column.
  it('every hit carries its block and the clicked column', () => {
    expect(
      contextMenuTargetForHit(
        { type: 'feature', hit: { id: 'r1', index: 3 }, resolved },
        CANVAS_X,
      ),
    ).toEqual({
      hit: { block: resolved, genomicPos: CLICKED_COLUMN },
      featureId: 'r1',
    })
  })

  it('a cigar hit carries both the cigar hit and its read feature id', () => {
    const cigar = {
      type: 'mismatch',
      index: 0,
      position: 42,
      length: 1,
    } as const
    expect(
      contextMenuTargetForHit(
        {
          type: 'cigar',
          hit: cigar,
          featureHit: { id: 'r2', index: 1 },
          resolved,
        },
        CANVAS_X,
      ),
    ).toEqual({
      hit: { block: resolved, genomicPos: cigar.position, cigarHit: cigar },
      featureId: 'r2',
    })
  })

  // regression: a modification hit used to fall through to the native browser
  // menu; it must expose the read's feature id, the base's cigar hit, and the
  // mod hit itself (so "Open modification details" is reachable from the menu).
  it('a modification hit exposes the mod hit, cigar hit, and read feature id', () => {
    const cigar = {
      type: 'mismatch',
      index: 0,
      position: 7,
      length: 1,
      base: 'A',
    } as const
    const mod = {
      position: 7,
      modType: 'm',
      noMod: false,
      context: 0,
      probability: 0.9,
      color: '#f00',
    }
    const target = contextMenuTargetForHit(
      {
        type: 'modification',
        hit: mod,
        featureHit: { id: 'r3', index: 2 },
        cigarHit: cigar,
        resolved,
      },
      CANVAS_X,
    )
    expect(target).toEqual({
      hit: {
        block: resolved,
        genomicPos: cigar.position,
        cigarHit: cigar,
        modHit: mod,
      },
      featureId: 'r3',
    })
  })

  it('an indicator hit carries the indicator hit but no feature', () => {
    const ind = {
      type: 'indicator' as const,
      position: 100,
      indicatorType: 'insertion' as const,
    }
    const target = contextMenuTargetForHit(
      { type: 'indicator', hit: ind, resolved },
      CANVAS_X,
    )
    expect(target?.hit?.indicatorHit).toBe(ind)
    expect(target?.featureId).toBeUndefined()
  })
})

// A flipped region runs bp leftward, so the un-rounded canvas-X inverse lands in
// (b, b+1] rather than [b, b+1). Flooring it — which every per-base test used to
// do — named b+1 on base b's leftmost pixel column, and named `end` (outside the
// block) on the block's first column. canvasXToBasePos owns that pivot.
describe('reversed block resolves the base actually painted under the cursor', () => {
  // 10bp across 100px, flipped: base 1009 owns pixels [0,10), 1000 owns [90,100)
  function reversedBlock(rpcOverrides: Partial<PileupDataResult> = {}) {
    return {
      ...makeResolved(rpcOverrides),
      bpRange: [1000, 1010] as [number, number],
      blockWidth: 100,
      reversed: true,
    }
  }

  it('hits the mismatch on that base leftmost pixel column', () => {
    const resolved = reversedBlock({
      mismatchPositions: new Uint32Array([1008]),
      mismatchYs: new Uint16Array([0]),
      mismatchBases: new Uint8Array([65]),
    })
    // x=10 is base 1008's first column; flooring resolved it as 1009
    const result = performHitTest(10, 60, resolved, ZOOMED_OUT_OPTS)
    expect(result.type).toBe('cigar')
    if (result.type === 'cigar') {
      expect(result.hit.position).toBe(1008)
    }
  })

  it('does not hit the neighbouring base mismatch', () => {
    const resolved = reversedBlock({
      mismatchPositions: new Uint32Array([1009]),
      mismatchYs: new Uint16Array([0]),
      mismatchBases: new Uint8Array([65]),
    })
    expect(performHitTest(10, 60, resolved, ZOOMED_OUT_OPTS).type).toBe('none')
  })

  it('resolves a coverage bin on the first pixel column', () => {
    const resolved = reversedBlock({
      coverageDepths: new Float32Array(10).fill(10),
      coverageStartPos: 1000,
    })
    // x=0 is the block's leftmost column, showing the region's LAST base.
    // Flooring gave 1010 — one past the bin array, so the column reported no
    // coverage at all.
    const result = performHitTest(0, 30, resolved, ZOOMED_OUT_OPTS)
    expect(result.type).toBe('coverage')
    if (result.type === 'coverage') {
      expect(result.hit.position).toBe(1009)
    }
  })
})

// Chain mode puts a chain's mates on one row, and `chainFlatbush` boxes the
// chain's whole minStart..maxEnd extent so the connecting line between mates is
// hoverable. The chain box must NOT win over a read the cursor is actually on:
// resolving to `chainFirstReadIndices` there described mate 1 while the cursor
// sat on mate 2, so the tooltip, feature details, and context menu all named the
// wrong read.
describe('chain mode resolves the read under the cursor, not the chain first read', () => {
  const CHAIN_OPTS = opts({ unit: 'chain' })

  // One chain, two mates on row 0: mate1 [0,2000], mate2 [16000,18000].
  // 200px over [0,20000] → bpPerPx=100, so x=5 → bp 500, x=170 → bp 17000,
  // x=100 → bp 10000 (the gap between mates).
  function chainBlock() {
    const chainFlatbush = new Flatbush(1)
    chainFlatbush.add(0, 0, 18000, 0)
    chainFlatbush.finish()
    return makeResolved({
      readKeys: ['mate1', 'mate2'],
      readPositions: new Uint32Array([0, 2000, 16000, 18000]),
      readYs: new Uint16Array([0, 0]),
      chainFirstReadIndices: new Uint32Array([0]),
      chainFlatbush,
    })
  }

  it('hovering the second mate resolves the second mate', () => {
    const result = performHitTest(170, 60, chainBlock(), CHAIN_OPTS)
    expect(result.type).toBe('feature')
    if (result.type === 'feature') {
      expect(result.hit).toStrictEqual({ id: 'mate2', index: 1 })
    }
  })

  it('hovering the first mate resolves the first mate', () => {
    const result = performHitTest(5, 60, chainBlock(), CHAIN_OPTS)
    expect(result.type).toBe('feature')
    if (result.type === 'feature') {
      expect(result.hit).toStrictEqual({ id: 'mate1', index: 0 })
    }
  })

  it('hovering the connecting line between mates falls back to the chain', () => {
    const result = performHitTest(100, 60, chainBlock(), CHAIN_OPTS)
    expect(result.type).toBe('feature')
    if (result.type === 'feature') {
      expect(result.hit).toStrictEqual({ id: 'mate1', index: 0, chain: 0 })
    }
  })

  // The one row where chain boxes overlap: `placeRectCapped` piles every
  // truncated chain onto the `maxRows` sentinel, so a point query returns
  // several boxes that all contain the cursor. `hits[0]` is Flatbush's packed
  // Hilbert order — for one row's collinear boxes the LEFTMOST — which named
  // whichever chain started furthest left rather than the line drawn on top.
  //
  // maxRows=2 here: rows 0 and 1 are real, row 2 is the sentinel. topOffset 50 +
  // rowHeight 12 puts row 2 at canvasY 74..84, and x=100 is bp 10000, inside
  // both chains' extents but inside neither one's reads.
  it('the overflow row resolves the chain drawn last, not the leftmost', () => {
    const chainFlatbush = new Flatbush(2)
    chainFlatbush.add(0, 2, 18000, 2)
    chainFlatbush.add(8000, 2, 19000, 2)
    chainFlatbush.finish()
    const resolved = makeResolved({
      readKeys: ['c0mate1', 'c0mate2', 'c1mate1', 'c1mate2'],
      readPositions: new Uint32Array([
        0, 2000, 16000, 18000, 8000, 9000, 18000, 19000,
      ]),
      readYs: new Uint16Array([2, 2, 2, 2]),
      chainFirstReadIndices: new Uint32Array([0, 2]),
      chainFlatbush,
      maxY: 2,
      clippedBy: 'ceiling',
    })
    const result = performHitTest(100, 80, resolved, CHAIN_OPTS)
    expect(result.type).toBe('feature')
    if (result.type === 'feature') {
      expect(result.hit).toStrictEqual({ id: 'c1mate1', index: 2, chain: 1 })
    }
  })
})

// A spliced pair's mates share a row, and one mate's intron can span the other.
// mate1 is [100,120]; mate2 is exons [50,70] and [150,170], so its intron line
// crosses mate1.
describe("a read under another read's intron", () => {
  const resolved: ResolvedBlock = {
    ...makeResolved({
      readKeys: ['mate1', 'mate2'],
      readPositions: new Uint32Array([100, 120, 50, 170]),
      readYs: new Uint16Array([0, 0]),
      segmentPositions: new Uint32Array([100, 120, 50, 70, 150, 170]),
      segmentReadIndices: new Uint32Array([0, 1, 1]),
      segmentEdgeFlags: new Uint8Array([0b11, 0b01, 0b10]),
      readStrands: new Int8Array(2),
      gapPositions: new Uint32Array([70, 150]),
      gapYs: new Uint16Array([0]),
      gapTypes: new Uint8Array([GAP_SKIP]),
      gapReadIndices: new Uint32Array([1]),
      mismatchPositions: new Uint32Array([105]),
      mismatchYs: new Uint16Array([0]),
      mismatchBases: new Uint8Array([65]),
      mismatchFrequencies: new Uint8Array([255]),
    }),
    bpRange: [0, 200],
  }
  const at = (x: number) => performHitTest(x, 60, resolved, opts())

  it('answers on its own exon, a mismatch there included', () => {
    expect(at(115)).toMatchObject({
      type: 'feature',
      hit: { id: 'mate1', index: 0 },
    })
    expect(at(105)).toMatchObject({
      type: 'cigar',
      hit: { type: 'mismatch' },
      featureHit: { id: 'mate1', index: 0 },
    })
  })

  it('leaves the intron to its read where no exon is drawn', () => {
    expect(at(135)).toMatchObject({
      type: 'cigar',
      hit: { type: 'skip' },
      featureHit: { id: 'mate2', index: 1 },
    })
  })
})

describe.each([false, true])(
  'an exon a pixel wide between two introns of its read (reversed %s)',
  reversed => {
    it.each([5, 20])('answers at %s bp per pixel', bpPerPx => {
      const end = 1000 + 40 * bpPerPx
      const unreached = Array.from(
        { length: 2 * bpPerPx },
        (_, i) => 1000 + 20 * bpPerPx + i,
      ).filter(exon => {
        const exonEnd = exon + bpPerPx
        const flank = 5 * bpPerPx
        const resolved: ResolvedBlock = {
          ...makeResolved({
            readKeys: ['read1'],
            readPositions: Uint32Array.of(1000, end),
            readYs: new Uint16Array(1),
            readStrands: new Int8Array(1),
            segmentPositions: Uint32Array.of(
              1000,
              1000 + flank,
              exon,
              exonEnd,
              end - flank,
              end,
            ),
            segmentReadIndices: new Uint32Array(3),
            segmentEdgeFlags: Uint8Array.of(1, 0, 2),
            gapPositions: Uint32Array.of(
              1000 + flank,
              exon,
              exonEnd,
              end - flank,
            ),
            gapYs: new Uint16Array(2),
            gapTypes: Uint8Array.of(GAP_SKIP, GAP_SKIP),
            gapReadIndices: new Uint32Array(2),
          }),
          bpRange: [1000, end],
          blockWidth: 40,
          reversed,
        }
        // clear of the flanking exons
        return !Array.from({ length: 20 }, (_, i) => 10 + i).some(
          x => performHitTest(x, 60, resolved, opts()).type === 'feature',
        )
      })
      expect(unreached).toEqual([])
    })
  },
)

// `deletion` / `mismatch` / `insertion` are the three PILEUP_MARKS entries
// gated on showMismatches, and the flag is a repaint-tier setting — the arrays
// are still fetched. The mark's `enabled` is the hit gate too; without one the
// marks stayed hoverable, clickable and right-clickable while nothing was drawn
// for them.
describe('showMismatches off stops hit-testing the layers it stops drawing', () => {
  const NO_MISMATCHES = opts({ showMismatches: false })

  // bpPerPx=1 (bpRange [0,200] over 200px) — the zoomed-in branch.
  function zoomedIn(rpcOverrides: Partial<PileupDataResult> = {}) {
    return {
      ...makeResolved(rpcOverrides),
      bpRange: [0, 200] as [number, number],
    }
  }

  it('a mismatch is inert', () => {
    const resolved = zoomedIn({
      mismatchPositions: new Uint32Array([100]),
      mismatchYs: new Uint16Array([0]),
      mismatchBases: new Uint8Array([65]),
    })
    expect(performHitTest(100, 60, resolved, ZOOMED_OUT_OPTS).type).toBe(
      'cigar',
    )
    expect(performHitTest(100, 60, resolved, NO_MISMATCHES).type).toBe('none')
  })

  it('an insertion is inert', () => {
    const resolved = zoomedIn({
      interbasePositions: new Uint32Array([100]),
      interbaseYs: new Uint16Array([0]),
      interbaseTypes: new Uint8Array([INTERBASE_INSERTION]),
      interbaseLengths: new Uint32Array([1]),
      interbaseSequences: ['A'],
      interbaseFrequencies: new Uint8Array([255]),
    })
    expect(performHitTest(100, 60, resolved, ZOOMED_OUT_OPTS).type).toBe(
      'cigar',
    )
    expect(performHitTest(100, 60, resolved, NO_MISMATCHES).type).toBe('none')
  })

  // The sharpest case: a deletion draws no gap mark, and the read body is NOT
  // split at deletions (only at skips), so the read is a solid block there. The
  // gap test went on intercepting the whole span, making that read unselectable
  // across its own deletion.
  it('a deletion hands the click back to the read it is drawn inside', () => {
    const resolved = zoomedIn({
      gapPositions: new Uint32Array([50, 150]),
      gapYs: new Uint16Array([0]),
      gapTypes: new Uint8Array([GAP_DELETION]),
      readPositions: new Uint32Array([0, 200]),
      readYs: new Uint16Array([0]),
      readKeys: ['read1'],
    })
    expect(performHitTest(100, 60, resolved, ZOOMED_OUT_OPTS).type).toBe(
      'cigar',
    )
    const off = performHitTest(100, 60, resolved, NO_MISMATCHES)
    expect(off.type).toBe('feature')
    if (off.type === 'feature') {
      expect(off.hit).toStrictEqual({ id: 'read1', index: 0 })
    }
  })

  it('the zoomed-out deletion branch is gated too', () => {
    const resolved = makeResolved({
      gapPositions: new Uint32Array([9500, 10500]),
      gapYs: new Uint16Array([0]),
      gapTypes: new Uint8Array([GAP_DELETION]),
    })
    expect(performHitTest(100, 60, resolved, ZOOMED_OUT_OPTS).type).toBe(
      'cigar',
    )
    expect(performHitTest(100, 60, resolved, NO_MISMATCHES).type).toBe('none')
  })

  // The `skip` half of the same array is its own layer and draws
  // unconditionally, so the flag must take the deletion bars out of the gap
  // test without taking the intron centerlines with them.
  it('a skip stays hittable', () => {
    const resolved = zoomedIn({
      gapPositions: new Uint32Array([50, 150]),
      gapYs: new Uint16Array([0]),
      gapTypes: new Uint8Array([GAP_SKIP]),
      gapReadIndices: new Uint32Array([0]),
      readPositions: new Uint32Array([0, 200]),
      readYs: new Uint16Array([0]),
      readKeys: ['read1'],
    })
    for (const opts of [ZOOMED_OUT_OPTS, NO_MISMATCHES]) {
      const hit = performHitTest(100, 60, resolved, opts)
      expect(hit.type).toBe('cigar')
      if (hit.type === 'cigar') {
        expect(hit.hit.type).toBe('skip')
      }
    }
  })

  // `findTopmostOnRow` answers with ONE gap per row, so an undrawn deletion has
  // to be excluded from the search rather than lose a tie — otherwise a
  // collapsed group, where every read sits on row 0, hands back the deletion of
  // a read painted under the spliced one and the junction stops answering.
  it('a deletion above a skip on one row does not mask it', () => {
    const resolved = zoomedIn({
      gapPositions: new Uint32Array([50, 150, 60, 140]),
      gapYs: new Uint16Array([0, 0]),
      gapTypes: new Uint8Array([GAP_SKIP, GAP_DELETION]),
      gapReadIndices: new Uint32Array([0, 0]),
      readPositions: new Uint32Array([0, 200]),
      readYs: new Uint16Array([0]),
      readKeys: ['read1'],
    })
    const on = performHitTest(100, 60, resolved, ZOOMED_OUT_OPTS)
    expect(on.type === 'cigar' && on.hit.type).toBe('deletion')
    const off = performHitTest(100, 60, resolved, NO_MISMATCHES)
    expect(off.type === 'cigar' && off.hit.type).toBe('skip')
  })

  // Clips draw unconditionally (`CLIP_MARK` declares no `enabled`), so they
  // must stay hittable — the gate covers the mismatch marks, not this one.
  it('a soft clip stays hittable', () => {
    const resolved = zoomedIn({
      interbasePositions: new Uint32Array([100]),
      interbaseYs: new Uint16Array([0]),
      interbaseTypes: new Uint8Array([INTERBASE_SOFTCLIP]),
      interbaseLengths: new Uint32Array([20]),
      interbaseFrequencies: new Uint8Array([255]),
    })
    const off = performHitTest(100, 60, resolved, NO_MISMATCHES)
    expect(off.type).toBe('cigar')
    if (off.type === 'cigar') {
      expect(off.hit.type).toBe('softclip')
    }
  })
})

// `readPositions` carries the read's TRUE aligned extent — soft-clip expansion
// is applied to the layout's extents and never written back — so hitTestFeature
// finds nothing over the clipped tail the softclip-bases mark paints. Left
// unhandled, the visible run answered no hover, cleared the selection on click,
// and fell through to the browser's own context menu on right-click.
describe('soft-clipped bases resolve to their read', () => {
  // The worker only fills `softclipBasePositions` with the setting on, and the
  // mark reads the same setting as its gate.
  const SOFTCLIP_OPTS = opts({ showSoftClips: true })
  // bpPerPx=1; read aligned over [0,100], 20 clipped bases drawn at [100,120).
  function clippedRead() {
    return {
      ...makeResolved({
        readPositions: new Uint32Array([0, 100]),
        readYs: new Uint16Array([0]),
        readKeys: ['read1'],
        softclipBasePositions: new Uint32Array(
          Array.from({ length: 20 }, (_, k) => 100 + k),
        ),
        softclipBaseYs: new Uint16Array(20),
        softclipBaseReadIndices: new Uint32Array(20),
      }),
      bpRange: [0, 200] as [number, number],
    }
  }

  it('hovering past the alignment end still names the read', () => {
    // x=110 → bp 110, outside readPositions [0,100] but inside the clipped run
    const result = performHitTest(110, 60, clippedRead(), SOFTCLIP_OPTS)
    expect(result.type).toBe('feature')
    if (result.type === 'feature') {
      expect(result.hit).toStrictEqual({ id: 'read1', index: 0 })
    }
  })

  it('the aligned body still wins where the two could overlap', () => {
    const result = performHitTest(50, 60, clippedRead(), SOFTCLIP_OPTS)
    expect(result.type).toBe('feature')
    if (result.type === 'feature') {
      expect(result.hit).toStrictEqual({ id: 'read1', index: 0 })
    }
  })

  it('past the end of the clipped run is still a miss', () => {
    expect(performHitTest(130, 60, clippedRead(), SOFTCLIP_OPTS).type).toBe(
      'none',
    )
  })

  it('another row is a miss', () => {
    // canvasY=72 → adjustedY=22 → row 1; the clip bases are all on row 0
    expect(performHitTest(110, 72, clippedRead(), SOFTCLIP_OPTS).type).toBe(
      'none',
    )
  })
})

// The clip test was the one mark hit-test with no significance gate, though the
// clip shader fades by the same `interbaseFrequencies` byte the mismatch and
// small-insertion tests read through passesFrequencyGate.
describe('clip hit gates on frequency like every other mark', () => {
  // bpPerPx=10 (bpRange [0,2000] over 200px) — past base level, so the gate is
  // live; frequency 0 = zeroed by the read-count floor.
  function lowFreqClip() {
    return {
      ...makeResolved({
        interbasePositions: new Uint32Array([1000]),
        interbaseYs: new Uint16Array([0]),
        interbaseTypes: new Uint8Array([INTERBASE_SOFTCLIP]),
        interbaseLengths: new Uint32Array([20]),
        interbaseFrequencies: new Uint8Array([0]),
      }),
      bpRange: [0, 2000] as [number, number],
    }
  }

  it('a noise-floor clip does not intercept', () => {
    expect(performHitTest(100, 60, lowFreqClip(), ZOOMED_OUT_OPTS).type).toBe(
      'none',
    )
  })
})

// Deletions were the mark the clip fix above left behind, and the length rule in
// `hitTestSignificantGap` hid it: above SNP_HIT_MAX_BP_PER_PX that rule already
// demands a pixel of span, and a deletion spanning a pixel is one the frequency
// lerp resolves opaque anyway. Below it the rule is `minLength: 0`, so a
// zeroed deletion drew at `widthPx³` — invisible — and answered every click
// across its span.
//
// The gate is per-mark: a deletion's sub-pixel test is its own reference span,
// not one base, so the numbers here are a 5bp deletion at 10 bp/px (0.5px wide,
// alpha 0.125) rather than the point-mark case the mismatch tests use.
describe('deletion hit gates on frequency like every other mark', () => {
  // bpRange [0,2000] over 200px → bpPerPx=10, inside the per-base branch.
  // canvasX=100 → genomicPos=1000, which lands in [998, 1003).
  function deletion(frequency: number) {
    return {
      ...makeResolved({
        gapPositions: new Uint32Array([998, 1003]),
        gapYs: new Uint16Array([0]),
        gapTypes: new Uint8Array([GAP_DELETION]),
        gapFrequencies: new Uint8Array([frequency]),
      }),
      bpRange: [0, 2000] as [number, number],
    }
  }

  it('a noise-floor deletion does not intercept', () => {
    expect(performHitTest(100, 60, deletion(0), ZOOMED_OUT_OPTS).type).toBe(
      'none',
    )
  })

  it('one the worker kept does', () => {
    const result = performHitTest(100, 60, deletion(255), ZOOMED_OUT_OPTS)
    expect(result.type).toBe('cigar')
    if (result.type === 'cigar') {
      expect(result.hit.type).toBe('deletion')
    }
  })

  // The gate reaches deletions alone: `deletionStartFrequencies` writes a
  // hardcoded 0 into every skip slot, so a shared gate would make every intron
  // centerline inert past 1 bp/px while gap.slang goes on drawing it.
  it('a zero-frequency SKIP is exempt', () => {
    const resolved = {
      ...makeResolved({
        gapPositions: new Uint32Array([998, 1003]),
        gapYs: new Uint16Array([0]),
        gapTypes: new Uint8Array([GAP_SKIP]),
        gapFrequencies: new Uint8Array([0]),
      }),
      bpRange: [0, 2000] as [number, number],
    }
    const result = performHitTest(100, 60, resolved, ZOOMED_OUT_OPTS)
    expect(result.type).toBe('cigar')
    if (result.type === 'cigar') {
      expect(result.hit.type).toBe('skip')
    }
  })

  // Past its own sub-pixel point a deletion is opaque whatever its frequency
  // (`frequencyFadeGate` short-circuits on `base >= 1`), so the gate must let it
  // through: 500bp at 10 bp/px is 50px of drawn bar.
  it('a wide zero-frequency deletion still intercepts', () => {
    const resolved = {
      ...makeResolved({
        gapPositions: new Uint32Array([750, 1250]),
        gapYs: new Uint16Array([0]),
        gapTypes: new Uint8Array([GAP_DELETION]),
        gapFrequencies: new Uint8Array([0]),
      }),
      bpRange: [0, 2000] as [number, number],
    }
    const result = performHitTest(100, 60, resolved, ZOOMED_OUT_OPTS)
    expect(result.type).toBe('cigar')
    if (result.type === 'cigar') {
      expect(result.hit.type).toBe('deletion')
    }
  })
})

// `clip` is a PILEUP_MARKS entry with no `enabled`, and the mark honours that
// literally: a fixed 1px bar at every zoom, opaque unless the worker zeroed its
// frequency. The priority chain used to be spelled twice — once in
// `hitTestCigarItem` for the zoomed-in branch, once inline for the zoomed-out
// one — and clips were absent from the second copy, so above
// `SNP_HIT_MAX_BP_PER_PX` a drawn bar answered nothing and the hover fell
// through to the read body. A mark's gate cannot see this: zoom is the chain's
// axis, not the mark's.
describe('clips stay hittable when zoomed out, as they stay drawn', () => {
  // ZOOMED_OUT_OPTS' block is [0,20000] over 200px → bpPerPx=100, four times
  // SNP_HIT_MAX_BP_PER_PX. canvasX=100 → genomicPos=10000; canvasY=60 → row 0.
  function clipAtCursor(type: number, frequency = 255) {
    return makeResolved({
      interbasePositions: new Uint32Array([10000]),
      interbaseYs: new Uint16Array([0]),
      interbaseTypes: new Uint8Array([type]),
      interbaseLengths: new Uint32Array([20]),
      interbaseFrequencies: new Uint8Array([frequency]),
    })
  }

  it('a soft clip answers past the per-base zoom threshold', () => {
    const result = performHitTest(
      100,
      60,
      clipAtCursor(INTERBASE_SOFTCLIP),
      ZOOMED_OUT_OPTS,
    )
    expect(result.type).toBe('cigar')
    if (result.type === 'cigar') {
      expect(result.hit.type).toBe('softclip')
    }
  })

  it('a hard clip does too', () => {
    const result = performHitTest(
      100,
      60,
      clipAtCursor(INTERBASE_HARDCLIP),
      ZOOMED_OUT_OPTS,
    )
    expect(result.type).toBe('cigar')
    if (result.type === 'cigar') {
      expect(result.hit.type).toBe('hardclip')
    }
  })

  // Clips are not a `showMismatches` layer, so the flag that silences the mark
  // layers must leave them alone at this zoom exactly as it does zoomed in.
  it('and is unaffected by showMismatches, which does not gate its layer', () => {
    const result = performHitTest(
      100,
      60,
      clipAtCursor(INTERBASE_SOFTCLIP),
      opts({ showMismatches: false }),
    )
    expect(result.type).toBe('cigar')
    if (result.type === 'cigar') {
      expect(result.hit.type).toBe('softclip')
    }
  })

  // The gate that DOES apply still applies: a zeroed clip hands the click back.
  it('but a noise-floor clip still declines', () => {
    const resolved = clipAtCursor(INTERBASE_SOFTCLIP, 0)
    expect(performHitTest(100, 60, resolved, ZOOMED_OUT_OPTS).type).toBe('none')
  })
})

// The arrowhead is asked in bp, so a reversed region is not its own case: a
// reverse-strand read's head sits before its START, which on a reversed block
// is screen-RIGHT of the body. Chain mode keeps the head drawn at this zoom.
describe('the strand arrowhead answers a hover on a reversed block', () => {
  const ARROW_OPTS = opts({ unit: 'chain' })
  // Reversed: x=0 is bp 20000, so bp 9000 (the read's start) is x=110 and the
  // head runs to x=118.
  function reversedBlock(): ResolvedBlock {
    return {
      ...makeResolved({
        readKeys: ['rev'],
        readPositions: new Uint32Array([9000, 11000]),
        readYs: new Uint16Array([0]),
        readStrands: new Int8Array([-1]),
        readFlags: new Uint16Array([0]),
        readInterchrom: new Uint8Array([0]),
        readInsertSizes: new Float32Array([0]),
        segmentPositions: new Uint32Array([9000, 11000]),
        segmentReadIndices: new Uint32Array([0]),
        segmentEdgeFlags: new Uint8Array([0b11]),
        readColorCategories: new Uint8Array([RC_REV_STRAND]),
      }),
      reversed: true,
    }
  }

  it('hits the head 4px screen-right of the body', () => {
    const result = performHitTest(114, 55, reversedBlock(), ARROW_OPTS)
    expect(result.type).toBe('feature')
    if (result.type === 'feature') {
      expect(result.hit).toStrictEqual({ id: 'rev', index: 0 })
    }
  })

  it('misses past the apex, and on the body-less side', () => {
    expect(performHitTest(119, 55, reversedBlock(), ARROW_OPTS).type).toBe(
      'none',
    )
    expect(performHitTest(86, 55, reversedBlock(), ARROW_OPTS).type).toBe(
      'none',
    )
  })
})
