import { OVERFLOW_GROUP_KEY } from '@jbrowse/core/util/groupKeys'

import {
  colorsWithGrouping,
  groupByPlotOf,
  groupByRadioMenuItem,
  mergeDomain,
  moveSectionOnto,
  moveSectionTo,
  resetSectionOrderItems,
} from './groupByMenu.ts'

import type { MenuItem } from '@jbrowse/core/ui'

function labelsOf(items: MenuItem[]) {
  return items.map(i => ('label' in i ? i.label : '—'))
}

function clickOf(item: MenuItem | undefined) {
  if (item && 'onClick' in item) {
    item.onClick(undefined)
  }
}

function sections(...keys: string[]) {
  return keys.map(key => ({ key, label: key.toUpperCase() }))
}

test('a reorder keeps the pinned sections it could not see, at their own index', () => {
  expect(
    mergeDomain(['peach', 'cacao', 'poplar'], ['poplar', 'peach']),
  ).toEqual(['poplar', 'cacao', 'peach'])
  expect(mergeDomain(['a', 'b'], ['b', 'a'])).toEqual(['b', 'a'])
  expect(mergeDomain([], ['a', 'b'])).toEqual(['a', 'b'])
})

test('a move clamps to the ends and ignores a key it does not hold', () => {
  expect(moveSectionTo(['a', 'b', 'c'], 'a', 2)).toEqual(['b', 'c', 'a'])
  expect(moveSectionTo(['a', 'b', 'c'], 'c', -1)).toEqual(['c', 'a', 'b'])
  expect(moveSectionTo(['a', 'b'], 'b', 2)).toEqual(['a', 'b'])
  expect(moveSectionTo(['a', 'b'], 'nobody', 0)).toEqual(['a', 'b'])
})

test('a drop pins every drawn section in the order now shown, and a drop on itself writes nothing', () => {
  const written: string[][] = []
  const model = {
    sections: sections('peach', 'cacao', 'grape'),
    domain: ['hidden'],
    setDomain: (domain: string[]) => {
      written.push(domain)
    },
  }
  moveSectionOnto(model, 'cacao', 'peach')
  moveSectionOnto(model, 'grape', 'grape')
  moveSectionOnto(model, 'grape', 'nobody')
  expect(written).toEqual([['hidden', 'cacao', 'peach', 'grape']])
})

test('the overflow section neither moves nor lands in the domain', () => {
  const written: string[][] = []
  const model = {
    sections: sections('peach', 'cacao', OVERFLOW_GROUP_KEY),
    domain: [],
    setDomain: (domain: string[]) => {
      written.push(domain)
    },
  }
  moveSectionOnto(model, OVERFLOW_GROUP_KEY, 'peach')
  moveSectionOnto(model, 'peach', OVERFLOW_GROUP_KEY)
  expect(written).toEqual([['cacao', 'peach']])
})

test('the reset row shows only while the order is pinned, and clears it', () => {
  const written: string[][] = []
  const setDomain = (domain: string[]) => {
    written.push(domain)
  }
  expect(resetSectionOrderItems(undefined)).toEqual([])
  expect(resetSectionOrderItems({ domain: [], setDomain })).toEqual([])
  const rows = resetSectionOrderItems({ domain: ['b'], setDomain })
  expect(labelsOf(rows)).toEqual(['Reset section order'])
  clickOf(rows[0])
  expect(written).toEqual([[]])
})

test('a stored field no radio offers shows checked and disabled, one not honored ticks None', () => {
  const ticked = (current: string, offered?: (type: string) => boolean) =>
    groupByRadioMenuItem({
      current,
      options: [{ type: 'population', label: 'Population' }],
      onSelect: () => {},
      onNone: () => {},
      offered,
    }).subMenu.flatMap(item =>
      'checked' in item && item.checked
        ? [[item.label, 'disabled' in item && !!item.disabled]]
        : [],
    )
  expect(ticked('population')).toEqual([['Population', false]])
  expect(ticked('superpopulation')).toEqual([['superpopulation', true]])
  expect(ticked('superpopulation', type => type === 'population')).toEqual([
    ['None', false],
  ])
})

test('a stored choice the display cannot honor stays checked and disabled, with the reason', () => {
  const radios = (current: string) =>
    groupByRadioMenuItem({
      current,
      options: [
        { type: 'strand', label: 'Strand' },
        { type: 'mapq', label: 'Mapping quality' },
      ],
      onSelect: () => {},
      onNone: () => {},
      offered: () => false,
      unavailableHelpText: 'why',
    }).subMenu.map(item => [
      'label' in item && item.label,
      'checked' in item && item.checked,
      'disabledHelpText' in item ? item.disabledHelpText : undefined,
    ])
  // the unstored choice stays hidden
  expect(radios('strand')).toEqual([
    ['None', false, undefined],
    ['Strand', true, 'why'],
  ])
  expect(radios('mateAssembly')).toEqual([
    ['None', false, undefined],
    ['mateAssembly', true, 'why'],
  ])
})

describe('colorsWithGrouping', () => {
  const rule = (
    value: string | undefined,
    colorField: string | undefined,
    underBaseLayer?: boolean,
  ) => colorsWithGrouping({ value, colorField, field: 'HP', underBaseLayer })

  test("the track's own color pairs grouping with coloring", () => {
    expect(rule(undefined, undefined)).toBe(true)
  })

  test('a color already painting the field stays ticked, even over a constant', () => {
    expect(rule('purple', 'HP')).toBe(true)
    expect(rule(undefined, 'HP', true)).toBe(true)
  })

  test('a hand-picked constant or another field stays', () => {
    expect(rule('purple', undefined)).toBe(false)
    expect(rule(undefined, 'RG')).toBe(false)
  })

  test('the plain fill under a per-base layer stays', () => {
    expect(rule(undefined, undefined, true)).toBe(false)
  })

  test('no field names nothing to color by', () => {
    expect(
      colorsWithGrouping({ value: 'red', colorField: 'HP', field: undefined }),
    ).toBe(false)
  })
})

test('a Group by plot keeps the facet order while the field stays, and resets it for none', () => {
  const written = { field: 'HP', sort: ['2', '1'] }
  expect(groupByPlotOf(written, 'HP', undefined)).toEqual({ facet: written })
  expect(groupByPlotOf(written, 'RG', { field: 'RG' })).toEqual({
    facet: { field: 'RG' },
    encoding: { color: { field: 'RG' } },
  })
  expect(groupByPlotOf(written, undefined, undefined)).toEqual({ facet: null })
})
