import { SCALE_TYPE_SYMLOG } from '@jbrowse/render-core/scoreScale'

import {
  autoscaleDomainFromSpans,
  autoscaleDomainFromStats,
  computeScoreStats,
  computeSpanStats,
} from './autoscale.ts'
import { unionRanges } from './autoscaleGroup.ts'
import { makeScoreNormalizer, resolveSymlogConstant } from './normalize.ts'
import { getNiceDomain } from './scale.ts'

import type { Dataset, FeatureArrays, ScoreSpan } from './autoscale.ts'
import type { Extent, SummaryField } from './summaryFields.ts'
import type { ScaleType } from '@jbrowse/display-ui/yAxisConstants'

function wiggleAutoscaleDomain(
  quantile: number,
  field: SummaryField,
  visibleEntries: Dataset[],
  zero: boolean,
  extent: Extent = 'none',
) {
  const stats = computeScoreStats(field, visibleEntries, extent)
  return stats
    ? autoscaleDomainFromStats({
        stats,
        quantile,
        zero,
        field,
        extent,
        visibleEntries,
      })
    : undefined
}

// Build one autoscale dataset entry from a flat score list. Each feature spans
// [i, i+1] by default; the summary arrays mirror featureScores (no whiskers).
function entry(
  scores: number[],
  { visStart = 0, visEnd = scores.length } = {},
): { data: FeatureArrays; visStart: number; visEnd: number } {
  const featureScores = new Float32Array(scores)
  const featurePositions = new Uint32Array(scores.flatMap((_, i) => [i, i + 1]))
  return {
    data: {
      featurePositions,
      featureScores,
      featureMinScores: featureScores,
      featureMaxScores: featureScores,
      numFeatures: scores.length,
      hasSummaryScores: false,
    },
    visStart,
    visEnd,
  }
}

// A quantile below 1 fences the extremes rather than replacing them: copy
// number at the diploid baseline (2) keeps its rare gain (3), which is signal,
// and loses only a spike that would take over half the axis.
describe('outlier fence', () => {
  const copyNumber = [entry([...new Array(99).fill(2), 3])]
  const spiked = [entry([...new Array(99).fill(2), 50])]

  it('keeps a rare gain the baseline leaves room for', () => {
    expect(wiggleAutoscaleDomain(0.99, 'score', copyNumber, true)).toEqual([
      2, 3,
    ])
  })

  it('fences a spike at twice the axis the rest need, 0 included', () => {
    expect(wiggleAutoscaleDomain(0.99, 'score', spiked, true)).toEqual([2, 4])
  })

  // Off 0, the quantile ends' own span sets the fence; ends that meet span
  // their own size.
  it('fences off 0 at the span of the quantile ends', () => {
    expect(wiggleAutoscaleDomain(0.99, 'score', spiked, false)).toEqual([2, 4])
    expect(
      wiggleAutoscaleDomain(
        0.99,
        'score',
        [entry([100, ...new Array(97).fill(105), 110, 500])],
        false,
      ),
    ).toEqual([100, 115])
  })

  it('cuts an extreme only past twice the quantile on its side of 0', () => {
    const domain = (extreme: number, sign: 1 | -1) =>
      wiggleAutoscaleDomain(
        0.99,
        'score',
        [entry([...new Array(99).fill(50 * sign), extreme * sign, -sign])],
        true,
      )
    expect(domain(100, 1)).toEqual([-1, 100])
    expect(domain(100, -1)).toEqual([-100, 1])
    // the fence is the span past the quantile, and the other side's 1 widens it
    expect(domain(102, 1)).toEqual([-1, 101])
    expect(domain(102, -1)).toEqual([-101, 1])
  })

  it('off 0, an extreme under twice the quantile is still fenced', () => {
    expect(
      wiggleAutoscaleDomain(
        0.99,
        'score',
        [entry([100, 100, ...new Array(97).fill(105), 120])],
        false,
      ),
    ).toEqual([100, 110])
  })

  it('reads the top off the maxes under a min-max extent', () => {
    const { data, ...window } = entry([...new Array(99).fill(5), 100])
    const featureMinScores = new Float32Array([...new Array(99).fill(-1), 60])
    expect(
      wiggleAutoscaleDomain(
        0.99,
        'score',
        [{ ...window, data: { ...data, featureMinScores } }],
        true,
        'min-max',
      ),
    ).toEqual([-1, 11])
  })

  it('counts no instance of a row that draws nothing', () => {
    const scores = [...new Array(99).fill(5), 100, ...new Array(100).fill(90)]
    const lane = new Float32Array(scores)
    const spans = [
      {
        count: scores.length,
        starts: new Uint32Array(scores.length),
        ends: new Uint32Array(scores.length).fill(1),
        stride: 1,
        endOffset: 0,
        low: lane,
        high: lane,
        sortedBins: false,
        row: Uint32Array.from(scores, (_, i) => (i < 100 ? 0 : 1)),
        drawnKeys: Uint8Array.of(1, 0),
      },
    ]
    expect(
      autoscaleDomainFromSpans({
        stats: computeSpanStats(spans)!,
        quantile: 0.99,
        zero: true,
        spans,
      }),
    ).toEqual([5, 10])
  })

  it('counts an instance the window lies inside, whichever end it names first', () => {
    const lane = Float32Array.of(5)
    const reversed = {
      count: 1,
      starts: Uint32Array.of(1000),
      ends: Uint32Array.of(0),
      stride: 1,
      endOffset: 0,
      low: lane,
      high: lane,
      visStart: 400,
      visEnd: 600,
      sortedBins: false,
    }
    expect(computeSpanStats([reversed])).toEqual({ scoreMin: 5, scoreMax: 5 })
  })

  it('a quantile of 1 does not clip', () => {
    expect(wiggleAutoscaleDomain(1, 'score', copyNumber, true)).toEqual([2, 3])
  })

  it('only counts features overlapping the visible window', () => {
    // features at [0,1],[1,2],[2,3],[3,4],[4,5]; window [3,5) keeps the last two
    expect(
      wiggleAutoscaleDomain(
        1,
        'score',
        [entry([2, 2, 2, 3, 5], { visStart: 3, visEnd: 5 })],
        true,
      ),
    ).toEqual([3, 5])
  })
})

// The two autoscale passes clip to the visible window by binary search rather
// than testing every fetched feature — a fetch covers half a screen of buffer
// on each side, and a clipped domain walks it twice. What that must not
// change is the answer, including for a feature straddling either edge.
describe('visible-window clipping matches a full scan', () => {
  // spans [i*10, i*10+10), so a window can land inside a feature rather than on
  // a boundary
  function wideEntry(
    scores: number[],
    { visStart = 0, visEnd = scores.length * 10 } = {},
  ) {
    const featureScores = new Float32Array(scores)
    const featurePositions = new Uint32Array(
      scores.flatMap((_, i) => [i * 10, i * 10 + 10]),
    )
    return {
      data: {
        featurePositions,
        featureScores,
        featureMinScores: featureScores,
        featureMaxScores: featureScores,
        numFeatures: scores.length,
        hasSummaryScores: false,
      },
      visStart,
      visEnd,
    }
  }

  // 0 and 100 are the outliers the window must exclude, 50 the one inside it
  const scores = [0, 1, 2, 50, 3, 4, 100]

  it('keeps a feature straddling the left edge', () => {
    // window opens inside feature 3 ([30,40)), so its 50 counts
    expect(
      wiggleAutoscaleDomain(
        1,
        'score',
        [wideEntry(scores, { visStart: 35, visEnd: 60 })],
        true,
      ),
    ).toEqual([3, 50])
  })

  it('keeps a feature straddling the right edge', () => {
    // window closes inside feature 3, which still overlaps
    expect(
      wiggleAutoscaleDomain(
        1,
        'score',
        [wideEntry(scores, { visStart: 10, visEnd: 35 })],
        true,
      ),
    ).toEqual([1, 50])
  })

  it('excludes a feature that ends exactly at the window start', () => {
    expect(
      wiggleAutoscaleDomain(
        1,
        'score',
        [wideEntry(scores, { visStart: 30, visEnd: 40 })],
        true,
      ),
    ).toEqual([50, 50])
  })

  it('agrees with an unclipped scan over every window of random data', () => {
    // deterministic pseudo-random scores; no Math.random so a failure repeats
    let seed = 12345
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648
      return seed / 2147483648
    }
    const random = Array.from({ length: 200 }, () => rand() * 100 - 50)
    for (let visStart = 0; visStart < 2000; visStart += 137) {
      for (const width of [1, 15, 200, 1500]) {
        const visEnd = visStart + width
        const clipped = wiggleAutoscaleDomain(
          1,
          'score',
          [wideEntry(random, { visStart, visEnd })],
          true,
        )
        // the same question asked without any window, over exactly the features
        // that overlap it
        // fround because the scan reads them back out of a Float32Array
        const overlapping = random
          .filter((_, i) => i * 10 < visEnd && i * 10 + 10 > visStart)
          .map(v => Math.fround(v))
        const expected = overlapping.length
          ? [Math.min(...overlapping), Math.max(...overlapping)]
          : undefined
        expect(clipped).toEqual(expected)
      }
    }
  })
})

// A wig or bigwig file can carry a NaN score. Folded into the running min/max
// it turns both NaN, the domain is discarded, and the display falls back to the
// [0, 1] stub — a whole track flattened by one bad bin.
describe('non-finite scores', () => {
  it('scales to the real scores around a NaN', () => {
    expect(
      wiggleAutoscaleDomain(1, 'score', [entry([2, Number.NaN, 5, 3])], true),
    ).toEqual([2, 5])
  })

  it('has no domain when every score is NaN', () => {
    expect(
      wiggleAutoscaleDomain(
        1,
        'score',
        [entry([Number.NaN, Number.NaN])],
        true,
      ),
    ).toBeUndefined()
  })
})

// A window holding one sign keeps both its ends under a quantile: a log-ratio
// track panned into a depleted stretch clips its top among the least negative
// values, where the extremes arm already put it, and never at 0.
describe('one-signed windows', () => {
  it('an all-negative window keeps a negative top', () => {
    expect(
      wiggleAutoscaleDomain(0.99, 'score', [entry([-4, -3, -2, -1])], true)![1],
    ).toBeLessThan(0)
  })

  it('empty bins lower no top', () => {
    expect(
      wiggleAutoscaleDomain(0.99, 'score', [entry([0, 0, 0, 5, 5, 5])], true),
    ).toEqual([0, 5])
  })

  it('empty bins beside negatives keep the top at 0, where the extremes put it', () => {
    const scores = [...new Array(90).fill(0), -1, -2, -3, -1, -2, -3]
    expect(wiggleAutoscaleDomain(0.99, 'score', [entry(scores)], true)).toEqual(
      [-3, 0],
    )
  })
})

// Without 0 on the axis, only the zeros themselves hold the top there
it('zeros over a tight negative spread keep the top at 0', () => {
  const scores = [...new Array(9).fill(0), -10, -10, -11]
  expect(wiggleAutoscaleDomain(0.99, 'score', [entry(scores)], false)).toEqual([
    -11, 0,
  ])
})

describe('extremes', () => {
  it('has no domain with nothing visible', () => {
    expect(wiggleAutoscaleDomain(1, 'score', [], true)).toBeUndefined()
  })

  it('excludes a feature starting where the window ends', () => {
    expect(
      wiggleAutoscaleDomain(
        1,
        'score',
        [entry([1, 100, 5], { visEnd: 1 })],
        true,
      ),
    ).toEqual([1, 1])
  })

  it('spans negative and positive scores', () => {
    expect(
      wiggleAutoscaleDomain(1, 'score', [entry([-10, -2, 5])], true),
    ).toEqual([-10, 5])
  })

  it('a single feature is its own domain', () => {
    expect(wiggleAutoscaleDomain(1, 'score', [entry([42])], true)).toEqual([
      42, 42,
    ])
  })

  it('combines every visible region', () => {
    expect(
      wiggleAutoscaleDomain(1, 'score', [entry([2, 4]), entry([6, 10])], true),
    ).toEqual([2, 10])
  })
})

describe('a quantile below 1', () => {
  it('keeps all-positive data off 0, and a linear axis adds it', () => {
    const result = wiggleAutoscaleDomain(
      0.99,
      'score',
      [entry([2, 5, 8])],
      true,
    )!
    expect(result).toEqual([2, 8])
    expect(
      getNiceDomain({
        zero: true,
        scaleType: 'linear',
        domain: result,
        bounds: [undefined, undefined],
      })[0],
    ).toBe(0)
  })

  it('keeps a sparse negative tail visible', () => {
    // 95 positive + 5 negative features (like phyloP: mostly conserved with a
    // small accelerated tail). A single combined 1st-percentile min lands >= 0
    // and flattens the negatives; each side must clip independently so the
    // negative extent survives.
    const scores = [...Array.from({ length: 95 }, () => 3), -1, -2, -3, -4, -5]
    const result = wiggleAutoscaleDomain(0.99, 'score', [entry(scores)], true)
    expect(result![0]).toBeLessThan(0)
    expect(result![0]).toBeLessThanOrEqual(-4)
    expect(result![1]).toBeGreaterThan(0)
  })
})

describe('a min-max extent', () => {
  function whiskered(min: number[], max: number[]): Dataset {
    return {
      data: {
        featurePositions: new Uint32Array([0, 100, 100, 200]),
        featureScores: new Float32Array([5, 8]),
        featureMinScores: new Float32Array(min),
        featureMaxScores: new Float32Array(max),
        numFeatures: 2,
        hasSummaryScores: true,
      },
      visStart: 0,
      visEnd: 200,
    }
  }

  it('reads the min and max arrays', () => {
    expect(
      wiggleAutoscaleDomain(
        1,
        'score',
        [whiskered([1, 3], [10, 15])],
        true,
        'min-max',
      ),
    ).toEqual([1, 15])
  })

  it('opens a clipped domain to the whisker spread on each side', () => {
    const result = wiggleAutoscaleDomain(
      0.99,
      'score',
      [whiskered([-8, -6], [10, 12])],
      true,
      'min-max',
    )
    expect(result![0]).toBeLessThanOrEqual(-8)
    expect(result![1]).toBeGreaterThanOrEqual(12)
  })
})

describe('the outlier fence of a log axis', () => {
  const logDomain = (values: number[], quantile = 0.99, minima = values) => {
    const spans: ScoreSpan[] = [
      {
        count: values.length,
        starts: Uint32Array.from(values, (_, i) => i),
        ends: Uint32Array.from(values, (_, i) => i + 1),
        stride: 1,
        endOffset: 0,
        low: Float32Array.from(minima),
        high: Float32Array.from(values),
        sortedBins: true,
      },
    ]
    return autoscaleDomainFromSpans({
      stats: computeSpanStats(spans)!,
      quantile,
      zero: true,
      spans,
      scaleType: 'log',
    })
  }
  const bulk = Array.from({ length: 999 }, (_, i) => 1 + (i % 10))

  it('stops a spike as far above the rest, in log2, as the rest spans', () => {
    const [min, max] = logDomain([...bulk, 5000])
    expect(min).toBe(1)
    expect(max).toBeCloseTo(100)
  })

  it('leaves a value inside that, and every value at a quantile of 1', () => {
    expect(logDomain([...bulk, 60])).toEqual([1, 60])
    expect(logDomain([...bulk, 5000], 1)).toEqual([1, 5000])
  })

  it('measures the positive values, and leaves the bottom where it was', () => {
    const [min, max] = logDomain([0, ...bulk, 5000])
    expect(min).toBe(0)
    expect(max).toBeCloseTo(100)
  })

  it('never stops under one doubling, however narrow the rest', () => {
    const narrow = bulk.map((_, i) => 100 + (i % 11))
    expect(logDomain([...narrow, 150])[1]).toBe(150)
    expect(logDomain([...narrow, 5000])[1]).toBeCloseTo(220)
  })

  it('reads the span off the maxima where the stored minima are 0', () => {
    const maxima = [...bulk, 5000]
    const zeros = maxima.map(() => 0)
    expect(logDomain(maxima, 0.99, zeros)[1]).toBeCloseTo(100)
    const mostlyZero = maxima.map((_, i) => (i % 10 === 9 ? 8 : 0))
    expect(logDomain(maxima, 0.99, mostlyZero)[1]).toBeCloseTo(100)
  })

  it('holds values under 1 beside an empty bin off a floor of 1', () => {
    const small = bulk.map(v => v / 20)
    const [min, max] = logDomain([0, ...small, 460])
    expect(max).toBe(1)
    const drawn = getNiceDomain({
      scaleType: 'log',
      domain: [min, max],
      bounds: [undefined, undefined],
      zero: true,
    })
    expect(drawn[0]).toBeLessThan(0.05)
  })
})

describe('the outlier fence of a symlog axis', () => {
  const domainOf = (
    values: number[],
    {
      scaleType = 'symlog',
      symlogConstant = 0,
      quantile = 0.99,
      zero = true,
    }: {
      scaleType?: ScaleType
      symlogConstant?: number
      quantile?: number
      zero?: boolean
    } = {},
  ) => {
    const lane = Float32Array.from(values)
    const spans: ScoreSpan[] = [
      {
        count: values.length,
        starts: Uint32Array.from(values, (_, i) => i),
        ends: Uint32Array.from(values, (_, i) => i + 1),
        stride: 1,
        endOffset: 0,
        low: lane,
        high: lane,
        sortedBins: true,
      },
    ]
    return autoscaleDomainFromSpans({
      stats: computeSpanStats(spans)!,
      quantile,
      zero,
      spans,
      scaleType,
      symlogConstant,
    })
  }
  const heightOf = (v: number, [min, max]: [number, number], constant = 0) =>
    makeScoreNormalizer(
      min,
      max,
      SCALE_TYPE_SYMLOG,
      resolveSymlogConstant(min, max, constant),
    )(v)
  const negated = (values: number[]) => values.map(v => -v)
  const bulk = Array.from({ length: 1000 }, (_, i) => i % 10)
  const spikes = new Array(5).fill(1000)
  const spiked = [...bulk, ...spikes]

  it('stops a spike where the rest draws at half the height', () => {
    const domain = domainOf(spiked)
    expect(domain[0]).toBe(0)
    expect(domain[1]).toBeCloseTo(293.75, 1)
    expect(heightOf(9, domain)).toBeCloseTo(0.5)
    expect(domainOf(spiked, { scaleType: 'linear' })).toEqual([0, 18])
  })

  it('does not move as the spike grows', () => {
    const top = domainOf(spiked)[1]
    for (const size of [1e4, 1e6, 1e9]) {
      expect(domainOf([...bulk, ...spikes.map(() => size)])[1]).toBeCloseTo(top)
    }
  })

  it('treats all-negative data as its mirror image', () => {
    const [min, max] = domainOf(negated(spiked))
    expect(max).toBe(-0)
    expect(min).toBeCloseTo(-domainOf(spiked)[1])
  })

  it('fences each side of mixed signs, and mirrors with them', () => {
    const mixed = [...bulk, ...negated(bulk)]
    const [min, max] = domainOf([...mixed, 5000, -5000])
    expect(max).toBeCloseTo(999.66, 1)
    expect(min).toBeCloseTo(-max)
    const lopsided = [...spiked, ...bulk.map(v => -v / 3)]
    const [low, high] = domainOf(lopsided)
    expect(low).toBe(-3)
    expect(high).toBeLessThan(1000)
    expect(heightOf(9, [low, high]) - heightOf(-3, [low, high])).toBeCloseTo(
      0.5,
    )
    const [mirrorLow, mirrorHigh] = domainOf(negated(lopsided))
    expect(mirrorLow).toBeCloseTo(-high)
    expect(mirrorHigh).toBe(3)
  })

  it('leaves the peaks of a window of nearly all zeros whole', () => {
    expect(domainOf([...new Array(995).fill(0), ...spikes])).toEqual([0, 1000])
    expect(domainOf([...new Array(995).fill(0), 1, 2, 3, -50, 40])).toEqual([
      -50, 40,
    ])
  })

  it('leaves a flat track, and a track of zeros, where they were', () => {
    for (const zero of [true, false]) {
      expect(domainOf(new Array(50).fill(7), { zero })).toEqual([7, 7])
      expect(domainOf(new Array(50).fill(0), { zero })).toEqual([0, 0])
    }
  })

  it('measures through the constant the scale draws with', () => {
    // 9 * (2 + 9 / constant)
    expect(domainOf(spiked, { symlogConstant: 1 })[1]).toBeCloseTo(99)
    expect(domainOf(spiked, { symlogConstant: 1e-6 })).toEqual([0, 1000])
    expect(domainOf(spiked, { symlogConstant: 1e6 })[1]).toBeCloseTo(18, 2)
  })

  it('without 0, spans out from the quantile ends', () => {
    const values = [100, ...new Array(97).fill(105), 110, 500]
    const [min, max] = domainOf(values, { zero: false })
    expect(min).toBeCloseTo(100.23, 1)
    expect(max).toBeCloseTo(115.24, 1)
  })

  it('clips nothing at a quantile of 1', () => {
    expect(domainOf(spiked, { quantile: 1 })).toEqual([0, 1000])
  })

  it('a pinned end stands, and the other follows its fence', () => {
    const drawn = (bounds: [number | undefined, number | undefined]) =>
      getNiceDomain({
        scaleType: 'symlog',
        domain: domainOf(spiked),
        bounds,
        zero: true,
      })
    expect(drawn([undefined, undefined])).toEqual([0, 300])
    expect(drawn([-5, undefined])).toEqual([-5, 300])
    expect(drawn([undefined, 40])).toEqual([0, 40])
  })

  it('an axis two tracks share reaches the farther fence', () => {
    const shared = unionRanges([domainOf(spiked), domainOf(negated(spiked))])!
    expect(shared[1]).toBeCloseTo(293.75, 1)
    expect(shared[0]).toBeCloseTo(-293.75, 1)
  })

  it('cuts nothing a linear axis keeps, and settles on the drawn constant', () => {
    let seed = 7
    const rand = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648
      return seed / 2147483648
    }
    for (let trial = 0; trial < 300; trial++) {
      const up = 10 ** (rand() * 8 - 4)
      const down = trial % 3 === 0 ? 0 : 10 ** (rand() * 8 - 4)
      const values = [
        ...Array.from({ length: 200 }, () => rand() * up),
        ...Array.from({ length: 200 }, () => -rand() * down),
        up * 10 ** (rand() * 6),
        -down * 10 ** (rand() * 6),
      ]
      const linear = domainOf(values, { scaleType: 'linear' })
      const domain = domainOf(values)
      expect(domain[0]).toBeLessThanOrEqual(linear[0] * (1 - 1e-6))
      expect(domain[1]).toBeGreaterThanOrEqual(linear[1] * (1 - 1e-6))
      const again = domainOf(values, {
        symlogConstant: resolveSymlogConstant(...domain, 0),
      })
      expect(again[0]).toBeCloseTo(domain[0], 3)
      expect(again[1] / domain[1]).toBeCloseTo(1, 5)
    }
  })
})
