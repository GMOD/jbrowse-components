import createJexlInstance from '@jbrowse/core/util/jexl'
import SimpleFeature from '@jbrowse/core/util/simpleFeature'
import {
  SCALE_TYPE_LINEAR,
  SCALE_TYPE_LOG,
  computeScoreStats,
  makeScoreNormalizer,
} from '@jbrowse/wiggle-core'

import { findFeatureAtBp } from './shared/wiggleHitTest.ts'
import { featuresToRaw, processFeaturesFromArrays } from './util.ts'

function feature(
  data: { start: number; end: number } & Record<string, unknown>,
  i = 0,
) {
  return new SimpleFeature({ uniqueId: `f${i}`, refName: 'chr1', ...data })
}

const normalizeScore = (
  score: number,
  min: number,
  max: number,
  isLog: boolean,
) =>
  makeScoreNormalizer(
    min,
    max,
    isLog ? SCALE_TYPE_LOG : SCALE_TYPE_LINEAR,
    1,
  )(score)

describe('processFeaturesFromArrays', () => {
  test('keeps both infinities, whose sum is NaN though neither score is', () => {
    const out = processFeaturesFromArrays({
      starts: new Uint32Array([0, 10]),
      ends: new Uint32Array([10, 20]),
      scores: new Float32Array([Infinity, -Infinity]),
      count: 2,
    })
    expect([...out.featureScores]).toEqual([Infinity, -Infinity])
  })

  test('drops a NaN score with its position and its summary band', () => {
    const out = processFeaturesFromArrays({
      starts: new Uint32Array([0, 10, 20]),
      ends: new Uint32Array([10, 20, 30]),
      scores: new Float32Array([1, Number.NaN, -2]),
      summary: {
        minScores: new Float32Array([0, Number.NaN, -3]),
        maxScores: new Float32Array([2, Number.NaN, -1]),
      },
      count: 3,
    })
    expect(out.numFeatures).toBe(2)
    expect([...out.featurePositions]).toEqual([0, 10, 20, 30])
    expect([...out.featureScores]).toEqual([1, -2])
    expect([...out.featureMinScores]).toEqual([0, -3])
    expect([...out.featureMaxScores]).toEqual([2, -1])
  })

  test('produces same output as featuresToRaw + processFeaturesFromArrays for basic features', () => {
    const starts = new Uint32Array([100, 200, 300])
    const ends = new Uint32Array([200, 300, 400])
    const scores = new Float32Array([5, -3, 8])
    const fromArrays = processFeaturesFromArrays({
      starts,
      ends,
      scores,
      count: 3,
    })

    const features = [0, 1, 2].map(i =>
      feature({ start: starts[i]!, end: ends[i]!, score: scores[i] }, i),
    )
    const fromFeatures = processFeaturesFromArrays(featuresToRaw(features))

    expect(fromArrays.numFeatures).toBe(fromFeatures.numFeatures)
    expect(Array.from(fromArrays.featurePositions)).toEqual(
      Array.from(fromFeatures.featurePositions),
    )
    expect(Array.from(fromArrays.featureScores)).toEqual(
      Array.from(fromFeatures.featureScores),
    )
  })

  test('handles summary features with min/max scores', () => {
    const result = processFeaturesFromArrays({
      starts: new Uint32Array([0, 100]),
      ends: new Uint32Array([100, 200]),
      scores: new Float32Array([5, 10]),
      summary: {
        minScores: new Float32Array([2, 7]),
        maxScores: new Float32Array([8, 15]),
      },
      count: 2,
    })

    expect(Array.from(result.featureMinScores)).toEqual([2, 7])
    expect(Array.from(result.featureMaxScores)).toEqual([8, 15])
  })

  // The aliasing is an allocation/transfer optimization, so assert the identity
  // rather than just the values: a copy here would be a silent regression.
  test('min and max alias the scores where no feature is a summary', () => {
    const result = processFeaturesFromArrays({
      starts: new Uint32Array([0, 100]),
      ends: new Uint32Array([100, 200]),
      scores: new Float32Array([5, 10]),
      count: 2,
    })

    expect(result.featureMinScores).toBe(result.featureScores)
    expect(result.featureMaxScores).toBe(result.featureScores)
    expect(result.hasSummaryScores).toBe(false)
  })

  test('summary arrays are materialized separately from the scores', () => {
    const result = processFeaturesFromArrays({
      starts: new Uint32Array([0]),
      ends: new Uint32Array([100]),
      scores: new Float32Array([5]),
      summary: {
        minScores: new Float32Array([2]),
        maxScores: new Float32Array([8]),
      },
      count: 1,
    })

    expect(result.featureMinScores).not.toBe(result.featureScores)
    expect(Array.from(result.featureMinScores)).toEqual([2])
    expect(Array.from(result.featureMaxScores)).toEqual([8])
    expect(result.hasSummaryScores).toBe(true)
  })

  // A copy that would be identical is two more buffers to allocate and to hand
  // postMessage, per source per region.
  test('summary arrays that never diverge alias the scores', () => {
    const result = processFeaturesFromArrays({
      starts: new Uint32Array([0, 100]),
      ends: new Uint32Array([100, 200]),
      scores: new Float32Array([5, 10]),
      summary: {
        minScores: new Float32Array([5, 10]),
        maxScores: new Float32Array([5, 10]),
      },
      count: 2,
    })

    expect(result.hasSummaryScores).toBe(false)
    expect(result.featureMinScores).toBe(result.featureScores)
    expect(result.featureMaxScores).toBe(result.featureScores)
  })

  // featuresToRaw feeds the fallback (non-typed-array) adapters — bedGraph,
  // bedMethyl in a multi-wiggle. Reporting `undefined` rather than two copies of
  // `scores` is what lets processFeaturesFromArrays take the aliasing path.
  test('featuresToRaw omits min/max when no feature carries a summary', () => {
    const raw = featuresToRaw([
      feature({ start: 0, end: 10, score: 5 }, 0),
      feature({ start: 10, end: 20, score: 7 }, 1),
    ])

    expect(raw.summary).toBeUndefined()
    const result = processFeaturesFromArrays(raw)
    expect(result.featureMinScores).toBe(result.featureScores)
  })

  test('featuresToRaw materializes min/max when any feature is a summary', () => {
    const raw = featuresToRaw([
      feature({ start: 0, end: 10, score: 5 }, 0),
      feature(
        {
          start: 10,
          end: 20,
          score: 7,
          summary: true,
          minScore: 3,
          maxScore: 9,
        },
        1,
      ),
    ])

    // the non-summary feature backfills from its own score, not zero
    expect(Array.from(raw.summary!.minScores)).toEqual([5, 3])
    expect(Array.from(raw.summary!.maxScores)).toEqual([5, 9])
  })

  test('featuresToRaw drops a summary min/max when y reads another field', () => {
    const summary = feature(
      { start: 0, end: 10, score: 7, summary: true, minScore: 3, maxScore: 9 },
      0,
    )
    const log = jest.spyOn(console, 'log').mockImplementation(() => {})
    const logged = featuresToRaw(
      [summary],
      'jexl:log(get(feature,"score"))',
      createJexlInstance(),
    )
    expect(log).toHaveBeenCalledWith(7)
    log.mockRestore()
    expect(logged.summary).toBeUndefined()
    expect(
      Array.from(featuresToRaw([summary], 'score').summary!.maxScores),
    ).toEqual([9])
  })

  // A raw record is its own bin, so `maxScore` on one is its score; reading
  // the feature's own `maxScore` plotted every raw record at 0.
  test('featuresToRaw reads a stored summary y as score with its min and max', () => {
    const features = [
      feature({ start: 0, end: 10, score: 5 }, 0),
      feature(
        {
          start: 10,
          end: 20,
          score: 7,
          summary: true,
          minScore: 3,
          maxScore: 9,
        },
        1,
      ),
    ]
    const raw = featuresToRaw(features, 'maxScore')
    expect(Array.from(raw.scores)).toEqual([5, 7])
    expect(Array.from(raw.summary!.maxScores)).toEqual([5, 9])
    expect(Array.from(raw.summary!.minScores)).toEqual([5, 3])
  })

  // The display's `yField` slot names which field a fallback adapter's
  // features plot; `score` stays the default so every existing config reads
  // as before. A feature with nothing in the named field holds no value, as
  // for a mark's encoding.y, and leaves a gap rather than plotting at 0.
  test('featuresToRaw plots the named yField, leaving a gap where it is empty', () => {
    const features = [
      feature({ start: 0, end: 10, score: 5, fst: 0.25 }, 0),
      feature({ start: 10, end: 20, score: 7 }, 1),
      feature({ start: 20, end: 30, score: 7, fst: null }, 2),
      feature({ start: 30, end: 40, score: 7, fst: '' }, 3),
    ]
    expect(Array.from(featuresToRaw(features).scores)).toEqual([5, 7, 7, 7])
    const fst = featuresToRaw(features, 'fst')
    expect(Array.from(fst.starts)).toEqual([0])
    expect(Array.from(fst.scores)).toEqual([0.25])
  })

  // `y` is a featureField, so it reads what a mark's encoding.y reads
  test('featuresToRaw plots a dotted path and a jexl expression', () => {
    const features = [
      feature({ start: 0, end: 10, score: 5, INFO: { DP: 3 } }, 0),
      feature({ start: 10, end: 20, score: 7 }, 1),
    ]
    expect(Array.from(featuresToRaw(features, 'INFO.DP').scores)).toEqual([3])
    expect(
      Array.from(
        featuresToRaw(features, 'jexl:feature.score * 2', createJexlInstance())
          .scores,
      ),
    ).toEqual([10, 14])
  })

  test('featuresToRaw refuses an expression that does not compile', () => {
    expect(() =>
      featuresToRaw([], 'jexl:feature.score *', createJexlInstance()),
    ).toThrow(/Unexpected end of expression/)
  })

  // The hand-written loop this replaced stored a NaN for a non-numeric score;
  // the encoder drops the feature, as it drops one with no score, and the
  // summary band follows `featureIndex` through the drops.
  test('featuresToRaw is the encoder plus the summary band, index-aligned', () => {
    const raw = featuresToRaw([
      feature({ start: 0, end: 10, score: 1.5 }, 0),
      feature({ start: 10, end: 20, score: 'NA' }, 1),
      feature(
        { start: 20, end: 30, score: 2.5, summary: true, minScore: 1 },
        2,
      ),
      feature({ start: 30, end: 40 }, 3),
      feature(
        {
          start: 40,
          end: 50,
          score: 4.5,
          summary: true,
          minScore: 3,
          maxScore: 6,
        },
        4,
      ),
    ])

    expect(raw.count).toBe(3)
    expect(Array.from(raw.starts)).toEqual([0, 20, 40])
    expect(Array.from(raw.ends)).toEqual([10, 30, 50])
    expect(Array.from(raw.scores)).toEqual([1.5, 2.5, 4.5])
    expect(Array.from(raw.summary!.minScores)).toEqual([1.5, 1, 3])
    expect(Array.from(raw.summary!.maxScores)).toEqual([1.5, 2.5, 6])
  })

  test('empty input produces empty arrays', () => {
    const result = processFeaturesFromArrays({
      starts: new Uint32Array(0),
      ends: new Uint32Array(0),
      scores: new Float32Array(0),
      count: 0,
    })

    expect(result.numFeatures).toBe(0)
  })

  test('stores absolute positions', () => {
    const result = processFeaturesFromArrays({
      starts: new Uint32Array([50]),
      ends: new Uint32Array([100]),
      scores: new Float32Array([5]),
      count: 1,
    })

    expect(result.featurePositions[0]).toBe(50)
    expect(result.featurePositions[1]).toBe(100)
  })
})

describe('a long feature with shorter ones nested in it', () => {
  const nested = processFeaturesFromArrays(
    featuresToRaw([
      feature({ start: 0, end: 10_000, score: 50 }, 0),
      feature({ start: 100, end: 200, score: 5 }, 1),
      feature({ start: 5400, end: 5450, score: 7 }, 2),
    ]),
  )
  const range = (visStart: number, visEnd: number) =>
    computeScoreStats('score', [{ data: nested, visStart, visEnd }], 'none')

  test('counts in the axis wherever it is in view', () => {
    expect(range(1000, 2000)).toEqual({ scoreMin: 50, scoreMax: 50 })
    expect(range(5300, 5500)).toEqual({ scoreMin: 7, scoreMax: 50 })
  })

  test('answers the hover past a nested one, which wins where it draws', () => {
    expect(findFeatureAtBp(nested, 1500)).toBe(0)
    expect(findFeatureAtBp(nested, 150)).toBe(1)
    expect(findFeatureAtBp(nested, 10_005)).toBe(-1)
    expect(findFeatureAtBp(nested, 10_005, 10)).toBe(0)
  })

  test('features that nest nowhere carry no flag, and are searched', () => {
    const beside = processFeaturesFromArrays(
      featuresToRaw([
        feature({ start: 0, end: 10, score: 1 }, 0),
        feature({ start: 5, end: 20, score: 2 }, 1),
      ]),
    )
    expect(beside).not.toHaveProperty('unsorted')
  })
})

describe('normalizeScore', () => {
  test('linear normalization', () => {
    expect(normalizeScore(5, 0, 10, false)).toBeCloseTo(0.5)
    expect(normalizeScore(0, 0, 10, false)).toBeCloseTo(0)
    expect(normalizeScore(10, 0, 10, false)).toBeCloseTo(1)
  })

  test('clamps to 0-1 range', () => {
    expect(normalizeScore(-5, 0, 10, false)).toBe(0)
    expect(normalizeScore(15, 0, 10, false)).toBe(1)
  })

  test('returns 0 for zero range', () => {
    expect(normalizeScore(5, 5, 5, false)).toBe(0)
    expect(normalizeScore(5, 5, 5, true)).toBe(0)
  })

  test('log normalization', () => {
    const result = normalizeScore(4, 1, 16, true)
    expect(result).toBeGreaterThan(0)
    expect(result).toBeLessThan(1)
  })
})
