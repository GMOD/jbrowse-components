import PluginManager from '@jbrowse/core/PluginManager'
import { readConfObject } from '@jbrowse/core/configuration'
import { predicatesOf } from '@jbrowse/core/util/fieldPredicate'

import { connectionFilterOf, mergeFilter } from '../shared/alignmentsFilter.ts'
import configSchemaFactory from './configSchema.ts'

function create(snapshot: Record<string, unknown>) {
  return configSchemaFactory(new PluginManager()).create({
    type: 'LinearAlignmentsDisplay',
    displayId: 'd',
    ...snapshot,
  })
}

const connectionsOf = (conf: ReturnType<typeof create>) =>
  connectionFilterOf(mergeFilter(predicatesOf(conf.filter)))

// v4.3.0's LinearReadArcsDisplay wrote these two under the draw verb, so a
// released config can carry them
test('the v4 draw verbs lift onto the connection filter', () => {
  const conf = create({ drawInter: false, drawLongRange: false })
  expect(connectionsOf(conf)).toMatchObject({
    interchrom: 'exclude',
    offscreenMates: 'exclude',
  })
  expect(connectionsOf(create({ drawInter: true })).interchrom).toBeUndefined()
})

test('the current spelling beside a retired one wins', () => {
  const conf = create({
    drawInter: false,
    filter: [{ field: 'connection.interchrom', equal: true }],
  })
  expect(connectionsOf(conf).interchrom).toBe('only')
})

// v4.3.0's pileup display wrote its read filter as `filterBy`; the two read
// arcs verbs beside it land in the same list
test('a v4 filterBy and draw verb lift together, under the list written', () => {
  const conf = create({
    filterBy: {
      flagInclude: 0,
      flagExclude: 1540 | 256,
      tagFilter: { tag: 'HP', value: '1' },
    },
    drawInter: false,
    filter: [{ field: 'tags.HP', equal: '2' }],
  })
  expect(predicatesOf(conf.filter)).toEqual([
    { field: 'flags.SECONDARY', equal: false },
    { field: 'tags.HP', equal: '2' },
    { field: 'connection.interchrom', equal: false },
  ])
})

test('mismatchAlpha lifts onto the mismatches opacity field, top level and renderer', () => {
  const field = [
    'pileup',
    'mismatches',
    'encoding',
    'opacity',
    'field',
  ] as const
  expect(readConfObject(create({ mismatchAlpha: true }), field)).toBe(
    'baseQuality',
  )
  expect(
    readConfObject(
      create({
        renderers: {
          PileupRenderer: { mismatchAlpha: true, hideMismatches: true },
        },
      }),
      field,
    ),
  ).toBe('baseQuality')
  const off = create({
    renderers: { PileupRenderer: { mismatchAlpha: true } },
    mismatchAlpha: false,
  })
  expect(readConfObject(off, field)).toBeUndefined()
  expect(
    readConfObject(off, [
      'pileup',
      'mismatches',
      'encoding',
      'opacity',
      'value',
    ]),
  ).toBe(1)
})

// v4.3.0's read cloud display declared `featureHeight` and its pileup renderer
// `maxHeight`; both are the pileup band's now
test('a v4 read size and layout cap lift into pileup', () => {
  const conf = create({ featureHeight: 3, maxHeight: 900 })
  expect(readConfObject(conf, ['pileup', 'mark', 'height'])).toBe(3)
  expect(readConfObject(conf, ['pileup', 'maxLayoutHeight'])).toBe(900)
})

test("a display's own v4 read size beats its renderer's", () => {
  const conf = create({
    featureHeight: 3,
    renderers: { PileupRenderer: { height: 9, maxHeight: 900 } },
  })
  expect(readConfObject(conf, ['pileup', 'mark', 'height'])).toBe(3)
  expect(readConfObject(conf, ['pileup', 'maxLayoutHeight'])).toBe(900)
})

test('readConnections.encoding.strokeWidth reads a bare number as its value', () => {
  expect(
    readConfObject(
      create({ readConnections: { encoding: { strokeWidth: 2 } } }),
      ['readConnections', 'encoding', 'strokeWidth', 'value'],
    ),
  ).toBe(2)
})

test('a v4 read height callback loads as the default height, which v5 takes as a number', () => {
  const height = ['pileup', 'mark', 'height'] as const
  const conf = create({
    renderers: {
      PileupRenderer: { height: "jexl:get(feature,'score')", maxHeight: 900 },
    },
  })
  expect(readConfObject(conf, height)).toBe(readConfObject(create({}), height))
  expect(readConfObject(conf, ['pileup', 'maxLayoutHeight'])).toBe(900)
})

// v4's container display took a filter only inside these blocks, and its
// coverage followed the pileup's
test("a v4 pileupDisplay's filterBy is the read filter, over the coverage block's", () => {
  const filterBy = { flagInclude: 0, flagExclude: 0 }
  const conf = create({
    snpCoverageDisplay: { filterBy: { flagInclude: 0, flagExclude: 4 } },
    pileupDisplay: { filterBy, colorBy: { type: 'strand' } },
  })
  expect(predicatesOf(conf.filter)).toEqual(
    predicatesOf(create({ filterBy }).filter),
  )
  expect(mergeFilter(predicatesOf(conf.filter))).not.toContainEqual({
    field: 'flags.DUP',
    equal: false,
  })
})

// v5's one interbase layer draws both, so hiding either hides it
test.each(['showInterbaseCounts', 'showInterbaseIndicators'])(
  "a v4 config's coverage renderer hides its splice arcs and %s",
  interbase => {
    // `minArcScore` was the display's alone, and reads as nothing here
    const SNPCoverageRenderer = {
      showArcs: false,
      [interbase]: false,
      minArcScore: 3,
    }
    for (const conf of [
      create({ renderers: { SNPCoverageRenderer } }),
      create({ snpCoverageDisplay: { renderers: { SNPCoverageRenderer } } }),
    ]) {
      expect(readConfObject(conf, ['junctions', 'show'])).toBe(false)
      expect(readConfObject(conf, ['coverage', 'interbase', 'show'])).toBe(
        false,
      )
    }
  },
)
