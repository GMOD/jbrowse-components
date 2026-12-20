import { featureFrequencyThreshold } from '../LinearAlignmentsDisplay/constants.ts'
import {
  GAP_DELETION,
  GAP_SKIP,
} from '../shaders/slang/gap.consts.generated.ts'
import { computeFrequenciesAndThresholds } from './computeFrequenciesAndThresholds.ts'
import {
  INTERBASE_HARDCLIP,
  INTERBASE_INSERTION,
  INTERBASE_SOFTCLIP,
} from './types.ts'

function insertionFrequencies(
  count: number,
  position: number,
  coverageDepths: Float32Array,
  coverageStartPos: number,
) {
  return computeFrequenciesAndThresholds(
    {
      mismatchPositions: new Uint32Array(0),
      mismatchBases: new Uint8Array(0),
    },
    {
      interbasePositions: new Uint32Array(count).fill(position),
      interbaseTypes: new Uint8Array(count).fill(INTERBASE_INSERTION),
    },
    { gapPositions: new Uint32Array(0), gapTypes: new Uint8Array(0) },
    coverageDepths,
    coverageStartPos,
  ).interbaseFrequencies
}

describe('computeFrequenciesAndThresholds (interbase depth)', () => {
  it('uses max of left and right depth for interbase features', () => {
    const coverageDepths = new Float32Array([5, 10, 15, 20])
    const freqs = insertionFrequencies(11, 2, coverageDepths, 0)
    expect(freqs[0]).toBe(Math.round((11 / 15) * 255))
  })

  it('handles insertion at left edge (no left neighbor)', () => {
    const coverageDepths = new Float32Array([10, 20, 30])
    const freqs = insertionFrequencies(9, 0, coverageDepths, 0)
    expect(freqs[0]).toBe(Math.round(0.9 * 255))
  })

  it('handles insertion at right edge (no right neighbor)', () => {
    const coverageDepths = new Float32Array([10, 20, 30])
    const freqs = insertionFrequencies(10, 3, coverageDepths, 0)
    expect(freqs[0]).toBe(Math.round((10 / 30) * 255))
  })

  it('handles coverageStartPos correctly', () => {
    const coverageDepths = new Float32Array([5, 10, 15])
    const freqs = insertionFrequencies(11, 12, coverageDepths, 10)
    expect(freqs[0]).toBe(Math.round((11 / 15) * 255))
  })

  it('measures a deletion starting left of the window at its first base', () => {
    const coverageDepths = new Float32Array(20).fill(100)
    const { gapFrequencies } = computeFrequenciesAndThresholds(
      {
        mismatchPositions: new Uint32Array(0),
        mismatchBases: new Uint8Array(0),
      },
      {
        interbasePositions: new Uint32Array(0),
        interbaseTypes: new Uint8Array(0),
      },
      {
        gapPositions: new Uint32Array([995, 1003, 1005, 1008]),
        gapTypes: new Uint8Array([GAP_DELETION, GAP_DELETION]),
      },
      coverageDepths,
      1000,
    )
    expect([...gapFrequencies]).toEqual([0, 0])
  })

  it('at a coverage cliff, uses the higher side', () => {
    const coverageDepths = new Float32Array([50, 50, 50, 0, 0])
    const freqs = insertionFrequencies(20, 3, coverageDepths, 0)
    expect(freqs[0]).toBe(Math.round(0.4 * 255))
  })
})

// Only the deletion branch of gap.slang / its mark reads gapFrequencies, so a
// skip must neither carry one nor contribute to the count at a deletion that
// starts where it does — a splice donor doubling as a deletion site.
describe('computeFrequenciesAndThresholds (gap frequencies)', () => {
  const depths = new Float32Array(600).fill(40)
  const deletion = { start: 10, end: 15, type: GAP_DELETION }
  const skip = { start: 10, end: 500, type: GAP_SKIP }

  function gapFrequencies(gaps: (typeof deletion)[]) {
    const gapPositions = new Uint32Array(gaps.length * 2)
    const gapTypes = new Uint8Array(gaps.length)
    for (const [i, g] of gaps.entries()) {
      gapPositions[i * 2] = g.start
      gapPositions[i * 2 + 1] = g.end
      gapTypes[i] = g.type
    }
    return computeFrequenciesAndThresholds(
      {
        mismatchPositions: new Uint32Array(0),
        mismatchBases: new Uint8Array(0),
      },
      {
        interbasePositions: new Uint32Array(0),
        interbaseTypes: new Uint8Array(0),
      },
      { gapPositions, gapTypes },
      depths,
      0,
    ).gapFrequencies
  }

  const twentyDeletions = Array.from({ length: 20 }, () => deletion)

  it('does not count skips toward a deletion starting at the same base', () => {
    const alone = gapFrequencies(twentyDeletions)
    const spliced = gapFrequencies([
      ...twentyDeletions,
      ...Array.from({ length: 15 }, () => skip),
    ])
    expect(alone[0]).toBe(Math.round((20 / 40) * 255))
    expect(spliced[0]).toBe(alone[0])
  })

  it('leaves a skip at zero and keeps one entry per gap', () => {
    const freqs = gapFrequencies([skip, ...twentyDeletions, skip])
    expect(freqs).toHaveLength(22)
    expect(freqs[0]).toBe(0)
    expect(freqs[21]).toBe(0)
    expect(freqs[1]).toBe(Math.round((20 / 40) * 255))
  })
})

describe('featureFrequencyThreshold', () => {
  it('returns 0.8 for shallow coverage (depth < 10)', () => {
    expect(featureFrequencyThreshold(0)).toBe(0.8)
    expect(featureFrequencyThreshold(5)).toBe(0.8)
    expect(featureFrequencyThreshold(9)).toBe(0.8)
  })

  it('returns 0.3 for deep coverage (depth >= 30)', () => {
    expect(featureFrequencyThreshold(30)).toBe(0.3)
    expect(featureFrequencyThreshold(100)).toBe(0.3)
    expect(featureFrequencyThreshold(1000)).toBe(0.3)
  })

  it('interpolates between 0.8 and 0.3 for depth 10-30', () => {
    expect(featureFrequencyThreshold(20)).toBeCloseTo(0.55, 5)
    expect(featureFrequencyThreshold(10)).toBeCloseTo(0.8, 5)
    expect(featureFrequencyThreshold(30)).toBeCloseTo(0.3, 5)
  })

  it('is monotonically decreasing', () => {
    let prev = featureFrequencyThreshold(0)
    for (let d = 1; d <= 50; d++) {
      const curr = featureFrequencyThreshold(d)
      expect(curr).toBeLessThanOrEqual(prev)
      prev = curr
    }
  })
})

// An SV breakpoint puts insertions, soft clips and hard clips on the same base,
// and each kind draws its own bar, so each counts only its own kind. Pooling
// them let three insertions at depth 40 inherit twelve clips' 37% and draw
// opaque past the fade.
describe('computeFrequenciesAndThresholds (interbase frequencies)', () => {
  const depths = new Float32Array(200).fill(40)
  const POS = 100

  function interbaseFrequencies(counts: {
    insertions: number
    softclips: number
    hardclips: number
  }) {
    const { insertions, softclips, hardclips } = counts
    const total = insertions + softclips + hardclips
    const interbasePositions = new Uint32Array(total).fill(POS)
    const interbaseTypes = new Uint8Array(total)
    interbaseTypes.fill(INTERBASE_INSERTION, 0, insertions)
    interbaseTypes.fill(INTERBASE_SOFTCLIP, insertions, insertions + softclips)
    interbaseTypes.fill(INTERBASE_HARDCLIP, insertions + softclips)
    return computeFrequenciesAndThresholds(
      {
        mismatchPositions: new Uint32Array(0),
        mismatchBases: new Uint8Array(0),
      },
      { interbasePositions, interbaseTypes },
      { gapPositions: new Uint32Array(0), gapTypes: new Uint8Array(0) },
      depths,
      0,
    ).interbaseFrequencies
  }

  it('does not count clips toward an insertion at the same base', () => {
    const alone = interbaseFrequencies({
      insertions: 3,
      softclips: 0,
      hardclips: 0,
    })
    const withClips = interbaseFrequencies({
      insertions: 3,
      softclips: 12,
      hardclips: 8,
    })
    expect(alone[0]).toBe(0)
    expect(withClips[0]).toBe(alone[0])
  })

  it('keeps each kind on its own count at a shared base', () => {
    const freqs = interbaseFrequencies({
      insertions: 16,
      softclips: 12,
      hardclips: 20,
    })
    expect(freqs[0]).toBe(Math.round((16 / 40) * 255))
    expect(freqs[16]).toBe(Math.round((12 / 40) * 255))
    expect(freqs[28]).toBe(Math.round((20 / 40) * 255))
  })
})

// Long reads every ~25 bp, so about 120 deep, seven in eight of those spanning
// a deletion carrying it. Each window fetches the reads overlapping it, and its
// coverage leaves a carrier out across the deletion, as the worker's does.
describe("a deletion's fade wherever the window starts", () => {
  const DELETION = { start: 4000, end: 5800 }
  const READ_LENGTH = 3000
  const WINDOW = 2000
  const reads = Array.from({ length: 480 }, (_, i) => {
    const start = i * 25 + ((i * 7) % 13)
    const end = start + READ_LENGTH
    return {
      start,
      end,
      carries: i % 8 !== 0 && start < DELETION.start && end > DELETION.end,
    }
  })

  function deletionFade(windowStart: number) {
    const windowEnd = windowStart + WINDOW
    const fetched = reads.filter(
      r => r.start < windowEnd && r.end > windowStart,
    )
    const depths = new Float32Array(WINDOW)
    for (const r of fetched) {
      for (
        let p = Math.max(r.start, windowStart);
        p < Math.min(r.end, windowEnd);
        p++
      ) {
        if (!(r.carries && p >= DELETION.start && p < DELETION.end)) {
          depths[p - windowStart]!++
        }
      }
    }
    const carriers = fetched.filter(r => r.carries)
    const { gapFrequencies } = computeFrequenciesAndThresholds(
      {
        mismatchPositions: new Uint32Array(0),
        mismatchBases: new Uint8Array(0),
      },
      {
        interbasePositions: new Uint32Array(0),
        interbaseTypes: new Uint8Array(0),
      },
      {
        gapPositions: Uint32Array.from(
          carriers.flatMap(() => [DELETION.start, DELETION.end]),
        ),
        gapTypes: new Uint8Array(carriers.length).fill(GAP_DELETION),
      },
      depths,
      windowStart,
    )
    return gapFrequencies[0]! / 255
  }

  const inWindow = deletionFade(3000)

  it('measures the deletion over a window holding its start', () => {
    expect(inWindow).toBeGreaterThan(0.3)
    expect(inWindow).toBeLessThan(0.4)
  })

  for (const windowStart of [3999, 4000, 4001, 4500, 5000, 5700]) {
    it(`fades it within 0.02 of that over a window starting at ${windowStart}`, () => {
      const fade = deletionFade(windowStart)
      expect(fade).toBeLessThan(1)
      expect(Math.abs(fade - inWindow)).toBeLessThanOrEqual(0.02)
    })
  }
})

// Extraction widens the window a base left for skips, so a mismatch one base
// left of the window is shipped. It was divided by depth 1 and thresholded at
// depth 0, so one read's mismatch there drew fully opaque and took clicks.
describe('a mismatch outside the coverage window', () => {
  function mismatchFrequencies(
    positions: number[],
    coverageDepths: Float32Array,
    coverageStartPos: number,
  ) {
    return computeFrequenciesAndThresholds(
      {
        mismatchPositions: new Uint32Array(positions),
        mismatchBases: new Uint8Array(positions.length).fill(65),
      },
      {
        interbasePositions: new Uint32Array(0),
        interbaseTypes: new Uint8Array(0),
      },
      { gapPositions: new Uint32Array(0), gapTypes: new Uint8Array(0) },
      coverageDepths,
      coverageStartPos,
    ).mismatchFrequencies
  }

  it('measures one read left of the window at its first base', () => {
    const freqs = mismatchFrequencies(
      [999],
      new Float32Array(10).fill(40),
      1000,
    )
    expect(freqs[0]).toBe(0)
  })

  it('keeps a frequent one left of the window at its true frequency', () => {
    const freqs = mismatchFrequencies(
      new Array(30).fill(999),
      new Float32Array(10).fill(40),
      1000,
    )
    expect(freqs[0]).toBe(Math.round((30 / 40) * 255))
  })

  it('measures one right of the window at its last base', () => {
    const freqs = mismatchFrequencies(
      [1010],
      new Float32Array(10).fill(40),
      1000,
    )
    expect(freqs[0]).toBe(0)
  })
})

// The read-count floor (the default) against the depth ramp that
// `pileup.fadeLowFrequency` restores, at the edges the ruling named: `count`
// reads carry a mismatch at one base of `depth`.
describe('the read-count floor and the depth ramp', () => {
  function byteAt(count: number, depth: number, fadeLowFrequency?: boolean) {
    return computeFrequenciesAndThresholds(
      {
        mismatchPositions: new Uint32Array(count).fill(1005),
        mismatchBases: new Uint8Array(count).fill(65),
      },
      {
        interbasePositions: new Uint32Array(0),
        interbaseTypes: new Uint8Array(0),
      },
      { gapPositions: new Uint32Array(0), gapTypes: new Uint8Array(0) },
      new Float32Array(10).fill(depth),
      1000,
      fadeLowFrequency,
    ).mismatchFrequencies[0]!
  }
  const byte = (count: number, depth: number) =>
    Math.round((count / depth) * 255)

  it.each([
    // count, depth, floor keeps it, ramp keeps it
    ['1 read at 4x fails the count', 1, 4, false, false],
    ['2 reads at 8x clear the floor, under the ramp’s 80%', 2, 8, true, false],
    ['a het at 10x clears the floor, under the ramp’s 80%', 5, 10, true, false],
    ['a singleton at 500x fails both', 1, 500, false, false],
    ['a hom at 40x clears both', 40, 40, true, true],
  ])('%s', (_, count, depth, floor, ramp) => {
    expect(byteAt(count, depth)).toBe(floor ? byte(count, depth) : 0)
    expect(byteAt(count, depth, true)).toBe(ramp ? byte(count, depth) : 0)
  })

  it('keeps a het at every depth from 4x under the floor', () => {
    for (let depth = 4; depth <= 200; depth += 2) {
      expect(byteAt(depth / 2, depth)).toBeGreaterThan(0)
    }
  })

  it('counts reads at depth, where a byte rounds 1 and 2 together', () => {
    // 2 of 500 is 0.4%: under the 25% share, so dropped all the same
    expect(byteAt(2, 500)).toBe(0)
    // 2 of 6 is 33%: clears both halves of the floor
    expect(byteAt(2, 6)).toBe(byte(2, 6))
  })

  it('judges an insertion by the same floor', () => {
    expect(
      insertionFrequencies(2, 1005, new Float32Array(10).fill(8), 1000)[0],
    ).toBe(byte(2, 8))
    expect(
      insertionFrequencies(1, 1005, new Float32Array(10).fill(4), 1000)[0],
    ).toBe(0)
  })
})
