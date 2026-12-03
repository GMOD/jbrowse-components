import { baseWorkerPileupData } from './RenderAlignmentDataRPC/pileupData.fixture.ts'
import { modificationColumns } from './tables.ts'

import type { BaseLayer } from './shared/types.ts'
import type { CytosineContextLevel } from '@jbrowse/modifications-utils'

const TYPES = ['m', 'h', 'a']

function contextsOf(
  calls: readonly { type: number; bit: number }[],
  layer: BaseLayer | undefined,
) {
  const n = calls.length
  return modificationColumns(
    {
      ...baseWorkerPileupData(1),
      modificationPositions: new Uint32Array(n),
      modificationColors: new Uint32Array(n),
      modificationReadIndices: new Uint32Array(n),
      modificationTypes: TYPES,
      modificationTypeIndices: Uint8Array.from(calls, c => c.type),
      modificationContexts: Uint8Array.from(calls, c => c.bit),
    },
    layer,
  ).context
}

function layerOf(
  field: 'modifications' | 'bisulfite',
  context: readonly CytosineContextLevel[],
  unmodified = true,
): BaseLayer {
  return {
    field,
    unmodified,
    filter: { probability: { min: 0.1, strict: false }, context },
  }
}

const M = 0
const H = 1
const A = 2

test('under Non-CpG each call keeps the level the worker named, and 6mA has none', () => {
  expect(
    contextsOf(
      [
        { type: M, bit: 2 },
        { type: H, bit: 4 },
        { type: A, bit: 0 },
      ],
      layerOf('modifications', ['CHG', 'CHH']),
    ),
  ).toEqual(['CHG', 'CHH', ''])
})

test('under All an unsettled cytosine has no context', () => {
  expect(
    contextsOf(
      [
        { type: M, bit: 1 },
        { type: M, bit: 2 },
        { type: H, bit: 4 },
        { type: M, bit: 8 },
        { type: A, bit: 0 },
      ],
      layerOf('modifications', ['CG', 'CHG', 'CHH']),
    ),
  ).toEqual(['CG', 'CHG', 'CHH', '', ''])
})

test('under one level the unnamed 5mC and 5hmC calls take it, and 6mA does not', () => {
  const calls = [
    { type: M, bit: 0 },
    { type: H, bit: 0 },
    { type: A, bit: 0 },
  ]
  expect(contextsOf(calls, layerOf('modifications', ['CG']))).toEqual([
    'CG',
    'CG',
    '',
  ])
  expect(contextsOf(calls, layerOf('modifications', ['CHH']))).toEqual([
    'CHH',
    'CHH',
    '',
  ])
})

test('bisulfite fills its one level, single-colour too, and keeps a named one', () => {
  expect(
    contextsOf([{ type: M, bit: 0 }], layerOf('bisulfite', ['CHG'], false)),
  ).toEqual(['CHG'])
  expect(
    contextsOf([{ type: M, bit: 0 }], layerOf('bisulfite', ['CHG'])),
  ).toEqual(['CHG'])
  expect(
    contextsOf(
      [
        { type: M, bit: 1 },
        { type: M, bit: 4 },
      ],
      layerOf('bisulfite', ['CG', 'CHH']),
    ),
  ).toEqual(['CG', 'CHH'])
})

test('the by-type view and no layer name no context', () => {
  const calls = [
    { type: M, bit: 0 },
    { type: A, bit: 0 },
  ]
  expect(contextsOf(calls, layerOf('modifications', ['CG'], false))).toEqual([
    '',
    '',
  ])
  expect(contextsOf(calls, undefined)).toEqual(['', ''])
})
