import { getCoverageBin } from './positionStats.ts'

import type { PileupDataResult } from '../../RenderAlignmentDataRPC/types.ts'

// Minimal coverage-only payload: depth 5 at the queried bin, split 3 fwd / 2
// rev, no mismatches/interbase/gaps/mods.
function makeRpcData(
  overrides: Partial<PileupDataResult> = {},
): PileupDataResult {
  return {
    coverageStartPos: 100,
    coverageDepths: new Float32Array([5]),
    coverageFwdDepths: new Float32Array([3]),
    coverageRevDepths: new Float32Array([2]),
    secondaryDepthRunStarts: new Uint32Array(),
    secondaryDepthRunValues: new Float32Array(),
    mismatchPositions: new Uint32Array(),
    mismatchBases: new Uint8Array(),
    mismatchStrands: new Int8Array(),
    interbasePositions: new Uint32Array(),
    interbaseLengths: new Uint32Array(),
    interbaseTypes: new Uint8Array(),
    interbaseSequences: [],
    gapPositions: new Uint32Array(),
    gapTypes: new Uint8Array(),
    ...overrides,
  } as PileupDataResult
}

describe('getCoverageBin per-strand depth', () => {
  it('carries fwd/rev depth split for the hovered bin', () => {
    const bin = getCoverageBin(100, makeRpcData())
    expect(bin?.depth).toBe(5)
    expect(bin?.fwdDepth).toBe(3)
    expect(bin?.revDepth).toBe(2)
  })

  it('leaves fwd/rev undefined when no per-strand depths are present', () => {
    const bin = getCoverageBin(
      100,
      makeRpcData({
        coverageFwdDepths: new Float32Array(),
        coverageRevDepths: new Float32Array(),
      }),
    )
    expect(bin?.depth).toBe(5)
    expect(bin?.fwdDepth).toBeUndefined()
    expect(bin?.revDepth).toBeUndefined()
  })
})

describe('getCoverageBin secondary depth', () => {
  const withSecondaries = makeRpcData({
    coverageDepths: new Float32Array([5, 5, 5, 5]),
    secondaryDepthRunStarts: Uint32Array.of(101, 103),
    secondaryDepthRunValues: Float32Array.of(2, 0),
  })

  it('reads the secondary depth at the hovered position off its runs', () => {
    expect(
      [100, 101, 102, 103].map(
        pos => getCoverageBin(pos, withSecondaries)?.secondaryDepth,
      ),
    ).toEqual([0, 2, 2, 0])
  })

  it('is 0 for a file with no secondary alignments', () => {
    expect(getCoverageBin(100, makeRpcData())?.secondaryDepth).toBe(0)
  })
})
