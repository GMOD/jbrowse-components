import {
  CIGAR_D,
  CIGAR_H,
  CIGAR_I,
  CIGAR_M,
  CIGAR_RUN,
  CIGAR_S,
  visitCigarRenderedSegments,
} from '@jbrowse/cigar-utils'

import {
  clipSyntenyFeature,
  splitSyntenyFeatureAtGaps,
} from './clipSyntenyFeature.ts'

import type { ClippedSyntenyFeature } from './clipSyntenyFeature.ts'

const pack = (len: number, op: number) => (len << 4) | op
const cig = (...ops: [number, number][]) =>
  Uint32Array.from(ops.map(([l, o]) => pack(l, o)))

// D consumes query (v1) but not target (v2) in this per-perspective convention,
// so query [0,300] with M100 D50 M150 maps target 0..100 (M), stays 100 (D),
// 100..250 (M); mate span [0,250].
test('+ strand: trims flanking match ops and re-anchors mate coords', () => {
  const c = clipSyntenyFeature(
    cig([100, CIGAR_M], [50, CIGAR_D], [150, CIGAR_M]),
    0, // start
    0, // mateStart
    250, // mateEnd
    1, // strand
    80, // winStart
    170, // winEnd
  )
  expect(c).toEqual({
    start: 80,
    end: 170,
    mateStart: 80,
    mateEnd: 120,
    cigar: cig([20, CIGAR_M], [50, CIGAR_D], [20, CIGAR_M]),
  })
})

// The query (v1) axis is ALWAYS walked forward — buildSyntenyGeometry's rev1 is
// +1 regardless of strand; only the target (v2) axis flips. So a - strand block
// keeps the CIGAR in file order and trims by the same query window as +; only
// the mate coords count down (target decreases as query increases).
//
// Full - strand walk of M100 D50 M150 (query 0..300, target 250..0): the D sits
// at query [100,150] with target pinned at 150. Window [80,170] keeps that D
// whole and clips the flanking matches to 20 bp each. The visible target range
// is 170 (at q=80) down to 130 (at q=170).
test('- strand: keeps the indel at its true query position, target counts down', () => {
  const c = clipSyntenyFeature(
    cig([100, CIGAR_M], [50, CIGAR_D], [150, CIGAR_M]),
    0,
    0,
    250,
    -1,
    80,
    170,
  )
  expect(c).toEqual({
    start: 80,
    end: 170,
    mateStart: 130,
    mateEnd: 170,
    cigar: cig([20, CIGAR_M], [50, CIGAR_D], [20, CIGAR_M]),
  })
})

test('I op (target-consuming) inside the window is kept whole', () => {
  // M100 I40 M100: query advances 0..100 then (I consumes target only) stays
  // 100, then 100..200. Window covers the insertion point.
  const c = clipSyntenyFeature(
    cig([100, CIGAR_M], [40, CIGAR_I], [100, CIGAR_M]),
    0,
    0,
    240,
    1,
    90,
    130,
  )!
  // the I op survives intact (its 40 target bp are the insertion)
  const hasFullI = [...c.cigar].some(
    p => (p & 0xf) === CIGAR_I && p >>> 4 === 40,
  )
  expect(hasFullI).toBe(true)
  expect(c.start).toBe(90)
  expect(c.end).toBe(130)
})

test('block entirely outside the window returns undefined', () => {
  expect(
    clipSyntenyFeature(cig([100, CIGAR_M]), 0, 0, 100, 1, 500, 600),
  ).toBeUndefined()
})

// Where the two ends of the clipped block ACTUALLY land once the renderer walks
// the CIGAR this returned. That is the only consumer of the output, so it is the
// only thing that says whether the clip is self-consistent — an expected-CIGAR
// assertion restates the walk instead of checking it, which is how a clip whose
// ops disagree with `visitCigarRenderedSegments` about H/S/P passed for as long
// as it did.
function walkedSpans(c: ClippedSyntenyFeature, strand: number) {
  let q1 = Infinity
  let q2 = -Infinity
  let t1 = Infinity
  let t2 = -Infinity
  visitCigarRenderedSegments(
    c.cigar,
    c.start,
    strand === -1 ? c.mateEnd : c.mateStart,
    1,
    1,
    1,
    strand,
    (_op, qs, qe, ts, te) => {
      q1 = Math.min(q1, qs, qe)
      q2 = Math.max(q2, qs, qe)
      t1 = Math.min(t1, ts, te)
      t2 = Math.max(t2, ts, te)
    },
  )
  return { query: [q1, q2], target: [t1, t2] }
}

// A BAM CIGAR reaches here through "Linear read vs ref", which hands the read's
// raw CIGAR over verbatim while putting the mate in read coordinates that
// already exclude the clip. So a clip op advances NEITHER axis, and treating it
// as advancing both walked the block 100bp along each past its own corners.
test('a leading soft clip advances neither axis', () => {
  const c = clipSyntenyFeature(
    cig([100, CIGAR_S], [1000, CIGAR_M]),
    5000, // start (v1 / ref axis)
    100, // mateStart — clip-exclusive read coords, per buildReadVsRefFeatures
    1100, // mateEnd
    1,
    5000, // winStart
    5500, // winEnd
  )!
  expect(c).toEqual({
    start: 5000,
    end: 5500,
    mateStart: 100,
    mateEnd: 600,
    cigar: cig([500, CIGAR_M]),
  })
  // ...and the walk agrees with the corners it reports, on both axes. Before the
  // fix the clip kept a 100S and only 400M, so this said [5000, 5400] / [100,
  // 500] — a 100bp shortfall at the trailing end of every tile and marker.
  expect(walkedSpans(c, 1)).toEqual({
    query: [5000, 5500],
    target: [100, 600],
  })
})

test('a trailing hard clip is not a block of its own', () => {
  // The match trims to nothing (the window starts exactly at its end), so the
  // clip is the only op that could be collected. Counting it as query-consuming
  // returned a 200bp-wide block with a zero-width target — a spike, drawn in
  // place of the real one, since the caller overwrites the block's coords with
  // whatever this answers.
  expect(
    clipSyntenyFeature(
      cig([1000, CIGAR_M], [200, CIGAR_H]),
      5000,
      0,
      1000,
      1,
      6000,
      6500,
    ),
  ).toBeUndefined()
})

test('- strand: a leading soft clip advances neither axis', () => {
  // Same block reversed: the query still walks forward, the target counts down
  // from mateEnd, and the clip must move neither.
  const c = clipSyntenyFeature(
    cig([100, CIGAR_S], [1000, CIGAR_M]),
    5000,
    100,
    1100,
    -1,
    5000,
    5500,
  )!
  expect(c).toEqual({
    start: 5000,
    end: 5500,
    mateStart: 600,
    mateEnd: 1100,
    cigar: cig([500, CIGAR_M]),
  })
  expect(walkedSpans(c, -1)).toEqual({
    query: [5000, 5500],
    target: [600, 1100],
  })
})

// A CIGAR that reports how many ops the walk actually touched. The whole point
// of the block below is work avoided, and the result is `undefined` either way,
// so counting reads is the only way to state it.
function countingCigar(c: Uint32Array) {
  let reads = 0
  const proxy = new Proxy(c, {
    get(target, prop) {
      if (typeof prop === 'string' && /^\d+$/.test(prop)) {
        reads++
      }
      // No `receiver`: a typed array's length/index getters read internal slots
      // and reject the proxy as `this`.
      return Reflect.get(target, prop) as unknown
    },
  })
  return { proxy, reads: () => reads }
}

test('a block starting past the window stops at the first op', () => {
  // Query ascends monotonically, so the first op already settles it. The break
  // used to require `out.length`, which is never satisfied here — so this input,
  // a whole liftOver chain fetched into the pan buffer but sitting right of the
  // visible window, read every op to reach the same answer. That is the longest
  // walk the function has, on the one input whose answer is immediate.
  const ops = Array.from(
    { length: 5000 },
    () => [10, CIGAR_M] as [number, number],
  )
  const { proxy, reads } = countingCigar(cig(...ops))
  expect(clipSyntenyFeature(proxy, 1000, 0, 50000, 1, 0, 100)).toBeUndefined()
  expect(reads()).toBeLessThanOrEqual(2)
})

// The window contract: a fractional one makes the block's declared span
// disagree with the span its own CIGAR walks, because the boundary op lengths
// pack through `(cHi - cLo) << 4` (which truncates) while start/end keep the
// fraction. Both callers snap, so this pins WHY rather than a behaviour anyone
// should rely on.
describe('the window must be integer bp', () => {
  // query axis advances on M/=/X and D/N, matching the clip's own convention
  const walkedQuerySpan = (c: Uint32Array) => {
    let q = 0
    for (const packed of c) {
      const op = packed & 0xf
      if (op === CIGAR_M || op === CIGAR_D) {
        q += packed >>> 4
      }
    }
    return q
  }

  const block = cig([100, CIGAR_M], [10, CIGAR_D], [100, CIGAR_M])

  test('an integer window keeps the two in step', () => {
    const r = clipSyntenyFeature(block, 1000, 5000, 5200, 1, 1050, 1150)!
    expect(r.end - r.start).toBe(walkedQuerySpan(r.cigar))
  })

  test('a fractional window does not, and truncates a boundary op to zero', () => {
    const r = clipSyntenyFeature(block, 1000, 5000, 5200, 1, 1000, 1100.6)!
    // the 0.6bp remnant of the D op packs as a zero-length op
    expect([...r.cigar].map(p => p >>> 4)).toContain(0)
    expect(r.end - r.start).toBeGreaterThan(walkedQuerySpan(r.cigar))
  })
})

// A coarse-tier run (CIGAR_RUN pair) maps its mate in proportion: own 100 over
// mate 50, so the window's 20bp slice of it keeps 10bp of mate, entered at
// 80 * 0.5 = 40. The kept D and the trailing match trim as before.
test('a CIGAR_RUN pair is trimmed with its mate length in proportion', () => {
  const c = clipSyntenyFeature(
    cig([100, CIGAR_RUN], [50, CIGAR_RUN], [50, CIGAR_D], [150, CIGAR_M]),
    0,
    0,
    70,
    1,
    80,
    170,
  )
  expect(c).toEqual({
    start: 80,
    end: 170,
    mateStart: 40,
    mateEnd: 70,
    cigar: cig([20, CIGAR_RUN], [10, CIGAR_RUN], [50, CIGAR_D], [20, CIGAR_M]),
  })
})

// The same run on the minus strand: the mate counts down from mateEnd, so the
// slice enters the mate at 50 - 40 = 10 and leaves it at 0.
test('a CIGAR_RUN pair on the minus strand walks the mate down', () => {
  const c = clipSyntenyFeature(
    cig([100, CIGAR_RUN], [50, CIGAR_RUN]),
    0,
    0,
    50,
    -1,
    80,
    100,
  )
  expect(c).toEqual({
    start: 80,
    end: 100,
    mateStart: 0,
    mateEnd: 10,
    cigar: cig([20, CIGAR_RUN], [10, CIGAR_RUN]),
  })
})

// A block clipped to the window is still one straight placement to a display
// that keeps no alignment string, so a large indel inside the window drew as
// a ribbon across it. The runs are the block cut at every I/D/N of the bound
// or more, each re-anchored on both axes, before any window clips them.
describe('splitSyntenyFeatureAtGaps', () => {
  const runsOf = (c: ClippedSyntenyFeature[]) =>
    c.map(({ start, end, mateStart, mateEnd }) => [
      start,
      end,
      mateStart,
      mateEnd,
    ])

  test('+ strand: a deletion of the bound splits the block, a smaller one is kept inside a run', () => {
    const runs = splitSyntenyFeatureAtGaps(
      cig(
        [1000, CIGAR_M],
        [25000, CIGAR_D],
        [1000, CIGAR_M],
        [200, CIGAR_D],
        [500, CIGAR_M],
      ),
      100_000,
      5000,
      7500,
      1,
      10_000,
    )
    expect(runsOf(runs)).toEqual([
      [100_000, 101_000, 5000, 6000],
      [126_000, 127_700, 6000, 7500],
    ])
    expect([...runs[1]!.cigar]).toEqual([
      pack(1000, CIGAR_M),
      pack(200, CIGAR_D),
      pack(500, CIGAR_M),
    ])
  })

  test('an insertion of the bound splits the mate axis and leaves the query contiguous', () => {
    expect(
      runsOf(
        splitSyntenyFeatureAtGaps(
          cig([1000, CIGAR_M], [12_000, CIGAR_I], [1000, CIGAR_M]),
          0,
          0,
          14_000,
          1,
          10_000,
        ),
      ),
    ).toEqual([
      [0, 1000, 0, 1000],
      [1000, 2000, 13_000, 14_000],
    ])
  })

  test('- strand: the runs walk the mate down from its far end', () => {
    expect(
      runsOf(
        splitSyntenyFeatureAtGaps(
          cig([1000, CIGAR_M], [25_000, CIGAR_D], [1000, CIGAR_M]),
          0,
          0,
          2000,
          -1,
          10_000,
        ),
      ),
    ).toEqual([
      [0, 1000, 1000, 2000],
      [26_000, 27_000, 0, 1000],
    ])
  })

  test('a coarse fold splits at the indel ops it kept and a run pair is never a gap', () => {
    expect(
      runsOf(
        splitSyntenyFeatureAtGaps(
          Uint32Array.from([
            pack(1000, CIGAR_RUN),
            pack(2000, CIGAR_RUN),
            pack(30_000, CIGAR_D),
            pack(1000, CIGAR_RUN),
            pack(500, CIGAR_RUN),
          ]),
          0,
          0,
          2500,
          1,
          10_000,
        ),
      ),
    ).toEqual([
      [0, 1000, 0, 2000],
      [31_000, 32_000, 2000, 2500],
    ])
  })

  test('a block with no gap of the bound is one run, and gaps at its edges leave none', () => {
    expect(
      runsOf(
        splitSyntenyFeatureAtGaps(
          cig([1000, CIGAR_M], [50, CIGAR_D], [1000, CIGAR_M]),
          0,
          0,
          2000,
          1,
          10_000,
        ),
      ),
    ).toEqual([[0, 2050, 0, 2000]])
    expect(
      runsOf(
        splitSyntenyFeatureAtGaps(
          cig([20_000, CIGAR_D], [1000, CIGAR_M], [20_000, CIGAR_I]),
          0,
          0,
          21_000,
          1,
          10_000,
        ),
      ),
    ).toEqual([[20_000, 21_000, 0, 1000]])
  })

  test('an indel under the bound beside a cut is the gap’s, not the run’s', () => {
    const runs = splitSyntenyFeatureAtGaps(
      cig(
        [1000, CIGAR_M],
        [300, CIGAR_I],
        [25_000, CIGAR_D],
        [50, CIGAR_D],
        [1000, CIGAR_M],
      ),
      0,
      0,
      2300,
      1,
      10_000,
    )
    expect(runsOf(runs)).toEqual([
      [0, 1000, 0, 1000],
      [26_050, 27_050, 1300, 2300],
    ])
    expect(runs.map(run => [...run.cigar])).toEqual([
      [pack(1000, CIGAR_M)],
      [pack(1000, CIGAR_M)],
    ])
  })

  test('a run clips to a window like any block, and a gap the window cuts through is still a gap', () => {
    const runs = splitSyntenyFeatureAtGaps(
      cig([1000, CIGAR_M], [25_000, CIGAR_D], [1000, CIGAR_M]),
      100_000,
      5000,
      7000,
      1,
      10_000,
    )
    const inWindow = runs.flatMap(run => {
      const c = clipSyntenyFeature(
        run.cigar,
        run.start,
        run.mateStart,
        run.mateEnd,
        1,
        100_500,
        110_000,
      )
      return c === undefined ? [] : [c]
    })
    expect(runsOf(inWindow)).toEqual([[100_500, 101_000, 5500, 6000]])
  })
})
