import { resolveSubMenu } from '@jbrowse/core/ui/menuItems'

import {
  PICKED_OUT_REST,
  leftGreyOf,
  opacityDefaultUnder,
  pickIn,
  pickedOutNames,
  withPickToggled,
} from './pickOut.ts'
import { pickOutMenuItems } from './pickOutMenuItems.ts'

const picks = (...domain: string[]) => ({
  field: 'query',
  scale: { domain, unknown: PICKED_OUT_REST },
})

test('a pick joins the picks of its own genome and starts over on the other', () => {
  const one = withPickToggled({ field: 'strand' }, 'query', 'chr14')
  expect(one).toEqual(picks('chr14'))
  const two = withPickToggled(one, 'query', 'chr17')
  expect(two).toEqual(picks('chr14', 'chr17'))
  expect(withPickToggled(two, 'target', 'chr3')).toEqual({
    ...picks('chr3'),
    field: 'target',
  })
})

test('taking the last pick back leaves the field coloring every sequence', () => {
  expect(withPickToggled(picks('chr14'), 'query', 'chr14')).toEqual({
    field: 'query',
  })
})

test('a grey the config wrote outlives a pick', () => {
  const written = {
    field: 'query',
    scale: { domain: ['chr1'], unknown: 'pink', range: ['red'] },
  }
  expect(withPickToggled(written, 'query', 'chr2').scale).toEqual({
    domain: ['chr1', 'chr2'],
    unknown: 'pink',
    range: ['red'],
  })
})

test('a domain is a pick only on a sequence field that says what the rest paint', () => {
  const scale = { domain: ['chr1'], unknown: '' }
  expect(pickedOutNames('query', scale)).toEqual(['chr1'])
  expect(pickedOutNames('query', { domain: ['chr1'] })).toEqual([])
  expect(pickedOutNames('gene_group', scale)).toEqual([])
  expect(pickedOutNames(undefined, scale)).toEqual([])
})

test('a name put back takes its own color along', () => {
  const written = {
    field: 'query',
    scale: {
      domain: ['chr1', 'chr2'],
      unknown: 'pink',
      range: ['red', 'blue'],
    },
  }
  expect(withPickToggled(written, 'query', 'chr1').scale).toEqual({
    domain: ['chr2'],
    unknown: 'pink',
    range: ['blue'],
  })
})

test('a pick written as an alias is put back by the canonical name', () => {
  const position = (name: string) => ({ '1': 0, chr1: 0 })[name]
  expect(withPickToggled(picks('1'), 'query', 'chr1', position)).toEqual({
    field: 'query',
  })
})

test('a solid color waiting under the field outlives a pick', () => {
  const picked = withPickToggled({ value: 'teal' }, 'query', 'chr1')
  expect(picked.value).toBe('teal')
  expect(withPickToggled(picked, 'query', 'chr1').value).toBe('teal')
})

const lanes = {
  refNameDict: ['1', '2'],
  refNameIds: [0, 1, 0],
  mateRefNameDict: ['chrA', 'chrB'],
  mateRefNameIds: [0, 0, 1],
}

test('an alignment is grey by the side colored, its file name read as an alias', () => {
  const position = (name: string) =>
    ({ '1': 0, chr1: 0, '2': 1, chr2: 1 })[name]
  const query = leftGreyOf(pickIn('query', ['chr2'], lanes, position))!
  expect([0, 1, 2].map(query)).toEqual([true, false, true])
  const target = leftGreyOf(pickIn('target', ['chrA'], lanes))!
  expect([0, 1, 2].map(target)).toEqual([false, false, true])
  expect(leftGreyOf(pickIn('query', [], lanes))).toBeUndefined()
  // one sequence under two names is one pick
  expect(pickIn('query', ['1', 'chr1'], lanes, position)!.names).toHaveLength(1)
})

test('a pick raises a low default opacity and lowers none', () => {
  expect(opacityDefaultUnder(0.25, ['chr1'])).toBe(0.5)
  expect(opacityDefaultUnder(1, ['chr1'])).toBe(1)
  expect(opacityDefaultUnder(0.25, [])).toBe(0.25)
})

test('a menu of picks that leaves sequences out says how many', () => {
  const rows = (count: number, pickedOut: string[] = []) => {
    const [item] = pickOutMenuItems({
      pickedField: 'query',
      pickedOut,
      pickableGenomes: () => [
        {
          field: 'query',
          genome: 'Human',
          refNames: Array.from({ length: count }, (_, i) => `ctg${i}`),
        },
      ],
      togglePickedOut: () => {},
      clearPickedOut: () => {},
    })
    return item && 'subMenu' in item ? resolveSubMenu(item) : []
  }
  expect(rows(60).at(-1)).toMatchObject({ label: 'ctg59' })
  expect(rows(63).at(-1)).toEqual({
    type: 'subHeader',
    label: '3 more not listed',
  })
  // a pick past the cut leads, and one within it stays where it was ticked
  const picked = rows(63, ['ctg62', 'ctg1'])
  expect(picked.slice(1, 4)).toMatchObject([
    { label: 'ctg62', checked: true },
    { label: 'ctg0', checked: false },
    { label: 'ctg1', checked: true },
  ])
  expect(picked.at(-1)).toMatchObject({ label: '2 more not listed' })
})
