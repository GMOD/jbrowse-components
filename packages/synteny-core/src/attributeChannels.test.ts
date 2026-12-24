import { SimpleFeature } from '@jbrowse/core/util'

import {
  MAX_DISTINCT_VALUES,
  createAttributeChannels,
  declaredAttributes,
  writeFeatureAttribute,
} from './attributeChannels.ts'

// A star composed of pairwise files, each declaring the tags it carries, offers
// what any of them does: the adapter the worker is handed is the composition.
test("a composed adapter declares its children's columns once each", () => {
  expect(
    declaredAttributes({
      type: 'MultiPairwiseSyntenyAdapter',
      subadapters: [
        { type: 'PAFAdapter', attributeColumns: ['syri', 'color'] },
        { type: 'PAFAdapter', attributeColumns: ['syri', 'color'] },
        { type: 'PAFAdapter' },
      ],
    }),
  ).toEqual(['syri', 'color'])
  expect(declaredAttributes({ attributeColumns: ['dn', 3] })).toEqual(['dn'])
  expect(declaredAttributes(undefined)).toEqual([])
})

test('an .anchors adapter declares its block columns with none configured', () => {
  expect(declaredAttributes({ type: 'MCScanAnchorsAdapter' })).toEqual([
    'block',
    'blockSpan',
  ])
  expect(
    declaredAttributes({
      type: 'MultiPairwiseSyntenyAdapter',
      subadapters: [
        { type: 'MCScanAnchorsAdapter' },
        { type: 'PAFAdapter', attributeColumns: ['syri'] },
      ],
    }),
  ).toEqual(['block', 'blockSpan', 'syri'])
  expect(declaredAttributes({ type: 'MCScanSimpleAnchorsAdapter' })).toEqual([])
})

function feature(data: Record<string, unknown>) {
  return new SimpleFeature({
    uniqueId: String(Math.random()),
    refName: 'chr1',
    start: 0,
    end: 1,
    ...data,
  })
}

function fill(name: string, rows: Record<string, unknown>[]) {
  const channels = createAttributeChannels([name], rows.length)
  const channel = channels.list[0]!
  rows.forEach((row, i) => {
    writeFeatureAttribute(channel, i, feature(row))
  })
  return channels.finish(rows.length)
}

test('a numeric column reports its span, missing as NaN', () => {
  const { attributes, attributeRanges } = fill('dn', [
    { dn: 0.5 },
    {},
    { dn: 2 },
  ])
  expect(Array.from(attributes.dn!)).toEqual([0.5, Number.NaN, 2])
  expect(attributeRanges.dn).toEqual({
    min: 0.5,
    max: 2,
    values: [0.5, 2],
    missing: true,
  })
})

// The label list is the fetch's own dictionary: a feature's channel value
// indexes it, and the file's color rides beside the label it was seen with.
test('a text column interns labels in first-seen order and keeps the file color', () => {
  const { attributes, attributeRanges } = fill('group', [
    { group: 'B1', color: '#2F54E3' },
    { group: 'A1a' },
    {},
    { group: 'B1', color: '#000000' },
    { group: 'A1a', color: '#4DB5E3' },
  ])
  expect(Array.from(attributes.group!)).toEqual([0, 1, Number.NaN, 0, 1])
  expect(attributeRanges.group).toEqual({
    labels: ['B1', 'A1a'],
    colors: { B1: '#2F54E3', A1a: '#4DB5E3' },
    missing: true,
  })
})

// The key names the unlabelled grey only where a row painted it.
test('a text column every row labelled reports no unlabelled rows', () => {
  const { attributeRanges } = fill('type', [{ type: 'SYN' }, { type: 'INV' }])
  expect(attributeRanges.type).toEqual({ labels: ['SYN', 'INV'], colors: {} })
})

// A column is numeric until text turns up in it. The numbers already written
// would otherwise be read as label indices, so they become labels themselves.
test('numbers seen before the first label become labels of their own', () => {
  const { attributes, attributeRanges } = fill('group', [
    { group: 7 },
    {},
    { group: 'x' },
    { group: 7 },
    { group: 3 },
  ])
  expect(Array.from(attributes.group!)).toEqual([0, Number.NaN, 1, 0, 2])
  expect(attributeRanges.group).toEqual({
    labels: ['7', 'x', '3'],
    colors: {},
    missing: true,
  })
})

// A signed column is a column: a log fold change of -1.5 is a value, not a
// missing one, and the span reaches it.
test('a negative number is a value, and only NaN is missing', () => {
  const { attributes, attributeRanges } = fill('lfc', [
    { lfc: -1.5 },
    {},
    { lfc: 2 },
  ])
  expect(Array.from(attributes.lfc!)).toEqual([-1.5, Number.NaN, 2])
  expect(attributeRanges.lfc).toEqual({
    min: -1.5,
    max: 2,
    values: [-1.5, 2],
    missing: true,
  })
})

// One stray sentinel would otherwise turn a numeric column into a text one
// for the whole session.
test('nan, inf, - and . read as missing, and text stays text', () => {
  const sentinels = ['nan', 'NaN', 'Inf', 'inf', '-inf', 'Infinity', '-', '.']
  const { attributes, attributeRanges } = fill('dn', [
    { dn: 0.5 },
    ...sentinels.map(dn => ({ dn })),
    { dn: 2 },
  ])
  expect(Array.from(attributes.dn!)).toEqual([
    0.5,
    ...sentinels.map(() => Number.NaN),
    2,
  ])
  expect(attributeRanges.dn).toMatchObject({ min: 0.5, max: 2, missing: true })
  expect(
    fill('kind', [{ kind: 'nan' }, { kind: 'INV' }]).attributeRanges.kind,
  ).toEqual({ labels: ['INV'], colors: {}, missing: true })
})

// The distinct numbers are what an ordinal scale keys, and what a number
// written before the first label turns into: the file's 0.93, not float32's.
test('a numeric column lists its distinct numbers, until there are too many', () => {
  expect(
    fill('grp', [{ grp: 0.93 }, { grp: 3 }, { grp: 0.93 }]).attributeRanges.grp,
  ).toEqual({ min: 0.93, max: 3, values: [0.93, 3] })
  expect(
    fill('grp', [{ grp: 0.93 }, { grp: 'x' }]).attributeRanges.grp,
  ).toEqual({ labels: ['0.93', 'x'], colors: {} })
  const many = Array.from({ length: MAX_DISTINCT_VALUES + 1 }, (_, i) => ({
    n: i,
  }))
  expect(fill('n', many).attributeRanges.n).toEqual({
    min: 0,
    max: MAX_DISTINCT_VALUES,
  })
})

// A PAF adapter hands a `de:f:0.01` tag over as the text `0.01`.
test('decimal text reads as its number', () => {
  const { attributes, attributeRanges } = fill('de', [
    { de: '0.01' },
    { de: ' 2e-1 ' },
  ])
  expect(Array.from(attributes.de!)).toEqual([
    Math.fround(0.01),
    Math.fround(0.2),
  ])
  expect(attributeRanges.de).toMatchObject({ min: 0.01, max: 0.2 })
})
