import { REGION, createLoadedDisplay, features } from './testEnv.ts'

const SCORES = features([
  { start: 0, end: 100, score: 2, type: 'gene' },
  { start: 200, end: 300, score: 6, type: 'exon' },
  { start: 400, end: 500, score: 9, type: 'gene' },
])

function drawn(config: Record<string, unknown>) {
  const { display } = createLoadedDisplay({
    config,
    regions: [{ ...REGION, features: SCORES }],
  })
  return {
    counts: display.rpcDataMap.get(0)!.layers.map(layer => layer.count),
    transforms: display.layerRequests.map(layer => layer.transform),
  }
}

test('a mark draws the records passing the display filter and its own', () => {
  expect(
    drawn({
      filter: [{ field: 'type', equal: 'gene' }],
      marks: [
        { mark: 'rect' },
        { mark: 'rect', filter: [{ field: 'score', gte: 5 }] },
      ],
    }).counts,
  ).toEqual([2, 1])
})

test("a mark's filter tests the records its own steps make", () => {
  expect(
    drawn({
      marks: [
        {
          mark: 'bar',
          transform: [
            { type: 'aggregate', groupby: ['type'], ops: [{ op: 'count' }] },
          ],
          filter: [{ field: 'count', gte: 2 }],
        },
      ],
    }).counts,
  ).toEqual([1])
})

test("a mark's filter entry writing equal beside oneOf is named on that mark", () => {
  const { display } = createLoadedDisplay({
    config: {
      marks: [
        { mark: 'rect' },
        {
          mark: 'rect',
          filter: [{ field: 'type', equal: 'gene', oneOf: ['exon'] }],
        },
      ],
    },
  })
  expect(
    display.configProblems.map(p => `${p.rule} mark ${p.mark} ${p.slot}`),
  ).toEqual(['equal-and-oneof mark 1 filter.0'])
})

test("a mark's filter testing a field its steps no longer carry is named", () => {
  const { display } = createLoadedDisplay({
    config: {
      marks: [
        {
          mark: 'bar',
          transform: [
            { type: 'aggregate', groupby: ['type'], ops: [{ op: 'count' }] },
          ],
          filter: [
            { field: 'count', gte: 2 },
            { field: 'score', gte: 5 },
            { field: 'name', valid: false },
          ],
        },
      ],
    },
  })
  expect(
    display.configProblems.map(p => `${p.rule} mark ${p.mark} ${p.slot}`),
  ).toEqual(['unwritten-field mark 0 filter.1'])
})

test('a mark writing no filter asks the worker for no step', () => {
  const { counts, transforms } = drawn({
    filter: [{ field: 'type', equal: 'gene' }],
    marks: [{ mark: 'rect' }],
  })
  expect(counts).toEqual([2])
  expect(transforms).toEqual([undefined])
})
