/// <reference types="jest" />
import { assertValidAnnotations } from './annotationSpec.ts'
import { nearestScore } from './scoreAnchor.ts'

const anchor = { trackId: 'sge', loc: 'chr17:7,674,872' }
const scores = (...drawn: number[]) => ({
  axisSpan: 4,
  placed: drawn.map(score => ({
    score,
    rect: { left: 0, top: score * 10, width: 0, height: 0 },
  })),
})

test('a score picks the drawn value nearest it', () => {
  expect(nearestScore(anchor, -0.5, scores(1.1, -0.52)).top).toBe(-5.2)
  expect(nearestScore(anchor, 1.1, scores(1.1, -0.52)).top).toBe(11)
})

test('a score nothing near it is drawn at fails, naming the nearest', () => {
  expect(() => nearestScore(anchor, 0.5, scores(1.1, -0.52))).toThrow(
    'the callout on sge at chr17:7,674,872 points at a score of 0.5, but the nearest the track draws there is 1.1',
  )
  expect(() => nearestScore(anchor, 0.5, scores())).toThrow(
    'draws no score there',
  )
})

test('a score needs a track and a locus, and takes no fraction', () => {
  const valid = (extra: object) => () => {
    assertValidAnnotations([
      { type: 'circle', anchor: { ...anchor, score: 1, ...extra } },
    ])
  }
  expect(valid({})).not.toThrow()
  expect(valid({ score: 0 })).not.toThrow()
  expect(valid({ loc: undefined })).toThrow('needs both')
  expect(valid({ fracY: 0.5 })).toThrow('takes no fracY')
  expect(valid({ score: '1' })).toThrow('is not a number')
})
