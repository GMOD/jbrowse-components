import { ConfigurationSchema, setConf } from '@jbrowse/core/configuration'
import {
  annotationPaletteColorAt,
  rowPaletteColorAt,
} from '@jbrowse/core/ui/colors'
import { MAX_LEGEND_ITEMS } from '@jbrowse/core/ui/legendSpec'
import { rowsConfigSchema } from '@jbrowse/display-kit/rowsConfigSchema'
import { types } from '@jbrowse/mobx-state-tree'
import { autorun } from 'mobx'

import { TreeSidebarMixin } from '../TreeSidebarMixin.ts'
import { ROW_COLUMN_LABEL_LINE_HEIGHT } from '../sidebar/rowLabelsBoxWidth.ts'
import { SIDEBAR_HINT_LINE_PX } from '../sidebar/treeSidebarGeometry.ts'
import { withValueColor, withoutValueColor } from './rowColorChoice.ts'
import { dealValueColors } from './rowColors.ts'

import type { RowBanding } from '../rows/bandRows.ts'

const configSchema = ConfigurationSchema('RowColorKeyDisplay', {
  rows: rowsConfigSchema,
})

interface TestRow {
  name: string
  label?: string
  group?: string
  sex?: string
  tissue?: string
  age?: string
  color?: string
}

const SEXED_TWO: TestRow[] = [
  { name: 'a', group: 'x', sex: 'f' },
  { name: 'b', group: 'y', sex: 'm' },
]

const GROUPED: TestRow[] = [
  { name: 'a', group: 'x' },
  { name: 'b', group: 'y' },
  { name: 'c', group: 'x' },
  { name: 'd', group: '' },
  { name: 'e' },
]

const p = rowPaletteColorAt
const a = annotationPaletteColorAt

function makeDisplay(
  configuration: Record<string, unknown> = {},
  {
    rows = GROUPED,
    shared = false,
    banding,
  }: { rows?: TestRow[]; shared?: boolean; banding?: RowBanding } = {},
) {
  return types
    .compose(
      'RowColorKeyDisplay',
      TreeSidebarMixin(),
      types.model({
        type: types.literal('RowColorKeyDisplay'),
        configuration: configSchema,
      }),
    )
    .volatile(() => ({ rows, scrollTop: 5 }))
    .views(self => ({
      get discoveredRows() {
        return self.rows
      },
      get sharesPanel() {
        return shared
      },
      get rowBanding() {
        return banding
      },
    }))
    .actions(self => ({
      setScrollTop(top: number) {
        self.scrollTop = top
      },
    }))
    .create({ type: 'RowColorKeyDisplay', configuration })
}

const entriesOf = (display: ReturnType<typeof makeDisplay>) =>
  (display.rowColorScales[0]?.entries ?? []).map(({ value, label, color }) => ({
    value,
    label,
    color,
  }))

describe('when the row color key shows', () => {
  it('shows by an attribute on stacked rows, titled by the field', () => {
    const display = makeDisplay({ rows: { color: 'group' } })
    expect(display.rowColorScales[0]).toMatchObject({
      id: 'rows.color',
      title: 'Group',
      focusesRows: true,
    })
    expect(entriesOf(display)).toEqual([
      { value: 'x', label: 'x', color: p(0) },
      { value: 'y', label: 'y', color: p(1) },
    ])
  })

  it('shows nothing by name on stacked rows, whose labels are the key', () => {
    const display = makeDisplay({
      rows: { colors: { a: '#00f' } },
    })
    expect(display.resolvedRowColors.get('a')).toBe('#00f')
    expect(display.rowColorScales).toEqual([])
  })

  it('shows by name in a shared panel, a row under its label', () => {
    const display = makeDisplay(
      { rows: { labels: { b: 'Bee' } } },
      {
        rows: [{ name: 'a' }, { name: 'b' }, { name: 'c', color: '#0c0c0c' }],
        shared: true,
      },
    )
    expect(entriesOf(display)).toEqual([
      { value: 'a', label: 'a', color: p(0) },
      { value: 'b', label: 'Bee', color: p(1) },
      { value: 'c', label: 'c', color: '#0c0c0c' },
    ])
  })
})

describe('the entries', () => {
  it('list the values scale.domain names in its order, then the rest sorted, each in the color dealt', () => {
    const display = makeDisplay({
      rows: {
        color: { field: 'group', scale: { domain: ['y'], range: ['#00f'] } },
      },
    })
    expect(entriesOf(display)).toEqual([
      { value: 'y', label: 'y', color: '#00f' },
      { value: 'x', label: 'x', color: p(0) },
    ])
  })

  // ADR-298: a pick moves no value in the key and recolors no other.
  it.each([
    ['no scale', {}],
    ['an order', { scale: { domain: ['d', 'c', 'b', 'a'] } }],
    [
      'a partly paired order',
      { scale: { domain: ['d', 'c'], range: ['red'] } },
    ],
    [
      'every value paired',
      {
        scale: {
          domain: ['d', 'c', 'b', 'a'],
          range: ['red', 'blue', 'green', 'pink'],
        },
      },
    ],
    ['a palette', { scale: { range: ['red', 'blue'] } }],
    ['an unknown color', { scale: { domain: ['d'], unknown: '#ccc' } }],
  ])(
    'keep their order and colors through a pick over %s, and Automatic',
    (_, color) => {
      const display = makeDisplay(
        { rows: { color: { field: 'group', ...color } } },
        {
          rows: ['a', 'b', 'c', 'd'].map(group => ({
            name: `r${group}`,
            group,
          })),
        },
      )
      const before = entriesOf(display).filter(e => e.label !== 'Other')
      const written = display.rowColorChannel
      display.setRowColorChannel(withValueColor(written, 'c', '#abcdef'))
      expect(
        entriesOf(display).filter(e => e.label !== 'Other' && e.value !== 'c'),
      ).toEqual(before.filter(e => e.value !== 'c'))
      expect(entriesOf(display).find(e => e.value === 'c')?.color).toBe(
        '#abcdef',
      )
      const values = entriesOf(display).map(e => e.value)
      expect(values.filter(v => before.some(e => e.value === v))).toEqual(
        before.map(e => e.value),
      )
      display.setRowColorChannel(
        withoutValueColor(display.rowColorChannel, 'c'),
      )
      expect(display.rowColorChannel).toEqual(written)
      expect(entriesOf(display).filter(e => e.label !== 'Other')).toEqual(
        before,
      )
    },
  )

  it('list a value picked in the unknown color by name, not under Other', () => {
    const display = makeDisplay({
      rows: {
        color: {
          field: 'group',
          scale: { unknown: '#ccc' },
          colors: { y: '#ccc' },
        },
      },
    })
    expect(entriesOf(display).map(e => e.label)).toEqual(['y', 'Other'])
  })

  it('list the values sorted, numbers by value, where scale.domain names none', () => {
    const display = makeDisplay(
      { rows: { color: 'age' } },
      {
        rows: ['10', '2', 'b', '1', 'a'].map((age, i) => ({
          name: `r${i}`,
          age,
        })),
      },
    )
    expect(entriesOf(display).map(e => e.value)).toEqual([
      '1',
      '2',
      '10',
      'a',
      'b',
    ])
  })

  it('list the values in the order of the bands while the rows band by the color field, each in the color dealt', () => {
    const rows: TestRow[] = [
      { name: 'a', group: 'x' },
      { name: 'b', group: 'w' },
      { name: 'c', group: 'y' },
      { name: 'd', group: 'z' },
      { name: 'e' },
    ]
    const display = makeDisplay(
      {
        rows: {
          color: { field: 'group', scale: { domain: [''], range: ['#eee'] } },
        },
      },
      { rows, banding: { field: 'group', sort: ['z', 'y'] } },
    )
    expect(display.rowBands.map(band => band.key)).toEqual([
      'z',
      'y',
      'w',
      'x',
      '',
    ])
    expect(entriesOf(display)).toEqual([
      { value: 'z', label: 'z', color: p(3) },
      { value: 'y', label: 'y', color: p(2) },
      { value: 'w', label: 'w', color: p(1) },
      { value: 'x', label: 'x', color: p(0) },
      { value: expect.any(String), label: '(no value)', color: '#eee' },
    ])
  })

  it('list the values sorted, each in the color dealt, while the rows band by another field', () => {
    const rows: TestRow[] = [
      { name: 'a', group: 'y', sex: 'm' },
      { name: 'b', group: 'x', sex: 'f' },
    ]
    const display = makeDisplay(
      { rows: { color: 'group' } },
      { rows, banding: { field: 'sex', sort: [] } },
    )
    expect(display.rowBands.map(band => band.key)).toEqual(['f', 'm'])
    expect(entriesOf(display)).toEqual([
      { value: 'x', label: 'x', color: p(1) },
      { value: 'y', label: 'y', color: p(0) },
    ])
  })

  it('list "(no value)" last where a pair colors the rows with none', () => {
    const display = makeDisplay({
      rows: {
        color: { field: 'group', scale: { domain: [''], range: ['#eee'] } },
      },
    })
    expect(display.resolvedRowColors.get('e')).toBe('#eee')
    expect(entriesOf(display)).toEqual([
      { value: 'x', label: 'x', color: p(0) },
      { value: 'y', label: 'y', color: p(1) },
      { value: expect.any(String), label: '(no value)', color: '#eee' },
    ])
  })

  it('list "(no value)" in a row\'s own color where no pair colors it', () => {
    const display = makeDisplay(
      { rows: { color: 'group' } },
      {
        rows: [
          { name: 'a', group: 'x' },
          { name: 'b', color: '#123456' },
        ],
      },
    )
    expect(entriesOf(display).at(-1)).toEqual({
      value: expect.any(String),
      label: '(no value)',
      color: '#123456',
    })
  })

  it('give an uncolored row with no value no entry', () => {
    const display = makeDisplay({ rows: { color: 'group' } })
    expect(entriesOf(display).map(e => e.value)).toEqual(['x', 'y'])
  })

  it(`list every value past ${MAX_LEGEND_ITEMS}, never summarized`, () => {
    const rows = Array.from({ length: 25 }, (_, i) => ({
      name: `r${i}`,
      group: `g${i}`,
    }))
    const scale = makeDisplay({ rows: { color: 'group' } }, { rows })
      .rowColorScales[0]!
    expect(scale.entries).toHaveLength(25)
    expect(scale.entries.at(-1)!.label).toBe('g24')
    expect(scale.summarize).toBeUndefined()
  })

  it('end in one "Other" in the unknown color', () => {
    const display = makeDisplay({
      rows: {
        color: {
          field: 'group',
          scale: { domain: ['x'], range: ['#00f'], unknown: '#ccc' },
        },
      },
    })
    expect(entriesOf(display)).toEqual([
      { value: 'x', label: 'x', color: '#00f' },
      { value: expect.any(String), label: 'Other', color: '#ccc' },
    ])
  })

  it("list no Other under unknown: ''", () => {
    const display = makeDisplay({
      rows: {
        color: {
          field: 'group',
          scale: { domain: ['x'], range: ['#00f'], unknown: '' },
        },
      },
    })
    expect(entriesOf(display)).toEqual([
      { value: 'x', label: 'x', color: '#00f' },
    ])
  })

  it('keep the values a focus hides', () => {
    const display = makeDisplay({ rows: { color: 'group' } })
    display.setRowFocus(['b'])
    expect(entriesOf(display).map(e => e.value)).toEqual(['x', 'y'])
  })
})

// A pin is no value of the attribute: the pinned row leaves its value's
// entry, which stays while another row carries the value, and takes its own
// entry by label.
describe('a row rows.colors pins under an attribute', () => {
  const pinned = () =>
    makeDisplay({
      rows: {
        color: 'group',
        colors: { b: '#123456', c: '#654321' },
        labels: { b: 'Bee' },
      },
    })

  it('takes its own entry by label after the values, its value left to the other rows', () => {
    expect(entriesOf(pinned())).toEqual([
      { value: 'x', label: 'x', color: p(0) },
      { value: '\u0000pinned:b', label: 'Bee', color: '#123456' },
      { value: '\u0000pinned:c', label: 'c', color: '#654321' },
    ])
  })

  it('is focused by a click on its entry, and its value by the value', () => {
    const display = pinned()
    display.focusLegendEntry('rows.color', '\u0000pinned:b')
    expect(display.rowFocus).toEqual(['b'])
    display.focusLegendEntry('rows.color', 'x')
    expect(display.rowFocus).toEqual(['a'])
  })

  it('keys by name with the pins as the pairs, a pin no entry of its own', () => {
    const display = makeDisplay(
      { rows: { colors: { b: '#123456' } } },
      { shared: true },
    )
    expect(entriesOf(display).map(e => e.value)).toEqual([
      'a',
      'b',
      'c',
      'd',
      'e',
    ])
    expect(entriesOf(display)[1]).toEqual({
      value: 'b',
      label: 'b',
      color: '#123456',
    })
  })
})

// `rows.annotations` colors no row and reorders none: each entry is a column
// beside the labels with a key of its own after the row color's.
describe('rows.annotations', () => {
  const SEXED: TestRow[] = [
    { name: 'a', group: 'x', sex: 'f' },
    { name: 'b', group: 'y', sex: 'm' },
    { name: 'c', group: 'x', sex: 'f' },
    { name: 'd', group: '' },
  ]
  const SEX = {
    field: 'sex',
    scale: { domain: ['m'], range: ['#00f'] },
  }
  const keysOf = (display: ReturnType<typeof makeDisplay>) =>
    display.rowColorScales.map(({ id, title, focusesRows, entries }) => ({
      id,
      title,
      focusesRows,
      entries: entries.map(({ value, color }) => [value, color]),
    }))

  it('adds one key per annotation, after the row color key', () => {
    const display = makeDisplay(
      { rows: { color: 'group', annotations: ['sex', 'group'] } },
      { rows: SEXED },
    )
    expect(keysOf(display).map(key => key.title)).toEqual(['Group', 'Sex'])
  })

  // The row color is the column of its field, with its focus and its pins,
  // so an annotation on that field would draw it twice.
  it('draws no column or key for an annotation on the rows.color field', () => {
    const display = makeDisplay(
      { rows: { color: 'group', annotations: ['group', SEX] } },
      { rows: SEXED },
    )
    expect(keysOf(display)).toEqual([
      {
        id: 'rows.color',
        title: 'Group',
        focusesRows: true,
        entries: [
          ['x', p(0)],
          ['y', p(1)],
        ],
      },
      {
        id: 'rows.annotations.1',
        title: 'Sex',
        focusesRows: undefined,
        entries: [
          ['m', '#00f'],
          ['f', a(1, 0)],
        ],
      },
    ])
    expect(display.rowAnnotationColors).toHaveLength(1)
    expect(display.rowColumnLabels).toEqual(['Group', 'Sex'])
  })

  it('keys only the annotation values the drawn rows carry', () => {
    const display = makeDisplay(
      { rows: { color: 'group', annotations: ['group', SEX] } },
      { rows: SEXED },
    )
    display.setRowFocus(['b'])
    expect(keysOf(display).map(key => key.entries)).toEqual([
      [
        ['x', p(0)],
        ['y', p(1)],
      ],
      [['m', '#00f']],
    ])
  })

  it('keys the values in natural order, numbers by value, whatever order the rows turn them up in', () => {
    const display = makeDisplay(
      { rows: { annotations: ['age'] } },
      {
        rows: ['7', '1', '11', '10', 'b', '2', 'a10', 'a9', ''].map(
          (age, i) => ({ name: `r${i}`, age }),
        ),
      },
    )
    expect(keysOf(display)[0]?.entries.map(([value]) => value)).toEqual([
      '1',
      '2',
      '7',
      '10',
      '11',
      'a9',
      'a10',
      'b',
    ])
  })

  it('keys the values scale.domain lists in its order, then the rest sorted', () => {
    const display = makeDisplay(
      {
        rows: {
          annotations: [
            { field: 'age', scale: { domain: ['old', 'young'], range: [] } },
          ],
        },
      },
      {
        rows: ['mid', 'young', 'adult', 'old'].map((age, i) => ({
          name: `r${i}`,
          age,
        })),
      },
    )
    expect(keysOf(display)[0]?.entries.map(([value]) => value)).toEqual([
      'old',
      'young',
      'adult',
      'mid',
    ])
  })

  it('keys an annotation where rows.color has no key', () => {
    const display = makeDisplay(
      { rows: { annotations: ['sex'] } },
      { rows: SEXED },
    )
    expect(keysOf(display).map(key => key.id)).toEqual(['rows.annotations.0'])
    expect(Object.fromEntries(display.resolvedRowColors)).toEqual({})
  })

  it('gives each row its column color by name, a row with no value none', () => {
    const display = makeDisplay(
      { rows: { annotations: ['group', SEX] } },
      { rows: SEXED },
    )
    expect(display.rowAnnotationColors.map(c => Object.fromEntries(c))).toEqual(
      [
        { a: a(0, 0), b: a(0, 1), c: a(0, 0) },
        { a: a(1, 0), b: '#00f', c: a(1, 0) },
      ],
    )
  })

  it("deals each annotation from a palette of its own, none the row color's", () => {
    const display = makeDisplay(
      { rows: { color: 'sex', annotations: ['group', 'group'] } },
      { rows: SEXED },
    )
    const [first, second] = display.rowAnnotationColors
    const rowColor = display.resolvedRowColors
    for (const name of ['a', 'b']) {
      expect(
        new Set([rowColor.get(name), first!.get(name), second!.get(name)]).size,
      ).toBe(3)
    }
    expect(rowColor.get('a')).toBe(p(0))
  })

  it('wraps past the last palette', () => {
    const palettes = 5
    expect(a(palettes, 0)).toBe(a(0, 0))
    expect(a(palettes - 1, 0)).not.toBe(a(0, 0))
  })

  it("keeps a column's colors when an earlier annotation draws nothing", () => {
    const both = makeDisplay(
      { rows: { annotations: ['group', 'sex'] } },
      { rows: SEXED },
    )
    const lone = makeDisplay(
      { rows: { annotations: ['population', 'sex'] } },
      { rows: SEXED },
    )
    expect(lone.rowAnnotationColors).toHaveLength(1)
    const sexOf = (display: ReturnType<typeof makeDisplay>) =>
      Object.fromEntries(display.rowAnnotationColors.at(-1)!)
    expect(sexOf(lone)).toEqual(sexOf(both))
    expect(sexOf(both).a).toBe(a(1, 0))
  })

  it('deals the scale.range before its palette', () => {
    const display = makeDisplay(
      {
        rows: {
          annotations: [
            {
              field: 'sex',
              scale: { domain: ['m'], range: ['#00f', '#0f0'] },
            },
          ],
        },
      },
      {
        rows: [...SEXED, { name: 'e', sex: 'x' }],
      },
    )
    expect(Object.fromEntries(display.rowAnnotationDeals[0]!.dealt)).toEqual({
      m: '#00f',
      f: '#0f0',
      x: a(0, 1),
    })
  })

  it('deals no row or annotation color without contrast on white', () => {
    const luminance = (hex: string) => {
      const [r, g, b] = [1, 3, 5]
        .map(i => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
        .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
    }
    const positions = Array.from({ length: 30 }, (_, position) => position)
    const dealt = [
      ...positions.map(p),
      ...Array.from({ length: 5 }, (_, column) =>
        positions.map(position => a(column, position)),
      ).flat(),
    ]
    const contrasts = dealt.map(hex => 1.05 / (luminance(hex) + 0.05))
    expect(Math.min(...contrasts)).toBeGreaterThan(1.3)
  })

  it('draws no column and no key for a field no row carries', () => {
    const display = makeDisplay(
      { rows: { annotations: ['population', 'sex'] } },
      { rows: SEXED },
    )
    expect(display.rowAnnotationColors).toHaveLength(1)
    expect(keysOf(display).map(key => key.id)).toEqual(['rows.annotations.1'])
  })

  // A key's id is its entry's place in the config, and a dismissed legend
  // section is remembered by id, so an earlier entry that starts or stops
  // drawing moves neither.
  it("keeps a key's id while an earlier entry comes and goes", () => {
    const display = makeDisplay(
      { rows: { color: 'group', annotations: ['group', 'sex'] } },
      { rows: SEXED },
    )
    const sexKey = () => keysOf(display).find(key => key.title === 'Sex')?.id
    expect(keysOf(display).map(key => key.id)).toEqual([
      'rows.color',
      'rows.annotations.1',
    ])
    setConf(display, ['rows', 'color'], 'name')
    expect(keysOf(display).map(key => key.id)).toEqual([
      'rows.annotations.0',
      'rows.annotations.1',
    ])
    expect(sexKey()).toBe('rows.annotations.1')
  })

  // The columns, their labels' lines and their keys read one decision over
  // the rows drawn, so a narrowing leaving no row with a value drops all three.
  it.each([
    ['kept', { kept: ['b'] }],
    ['filter', { filter: [{ field: 'group', oneOf: ['y'] }] }],
  ])(
    'draws no column, label line or key where %s leaves only rows lacking the value',
    (_, narrowing) => {
      const rows = [
        { name: 'a', group: 'x', tissue: 'liver' },
        { name: 'b', group: 'y' },
      ]
      const config = { color: 'group', annotations: ['tissue'] }
      const whole = makeDisplay({ rows: config }, { rows })
      expect(whole.rowColumnLabels).toEqual(['Group', 'Tissue'])
      const display = makeDisplay(
        { rows: { ...config, ...narrowing } },
        { rows },
      )
      expect(display.rowAnnotationColors).toEqual([])
      expect(display.rowColumnLabels).toEqual([])
      expect(display.rowsLeadHeight).toBe(SIDEBAR_HINT_LINE_PX)
      expect(keysOf(display).map(key => key.id)).toEqual(['rows.color'])
    },
  )

  it('draws no column and no key while the row labels are hidden', () => {
    const display = makeDisplay(
      { rows: { annotations: ['sex'], axis: { labels: false } } },
      { rows: SEXED },
    )
    expect(display.rowAnnotationColors).toEqual([])
    expect(keysOf(display)).toEqual([])
  })

  it('draws no column and no key in a shared panel', () => {
    const display = makeDisplay(
      { rows: { annotations: ['sex'] } },
      { rows: SEXED, shared: true },
    )
    expect(display.rowAnnotationColors).toEqual([])
    expect(keysOf(display).map(key => key.id)).toEqual(['rows.color'])
  })

  it('titles the key and the column label by legend.title, else the field', () => {
    const display = makeDisplay(
      {
        rows: {
          annotations: [
            'group',
            { field: 'sex', legend: { title: 'Sex (reported)' } },
          ],
        },
      },
      { rows: SEXED },
    )
    expect(keysOf(display).map(key => key.title)).toEqual([
      'Group',
      'Sex (reported)',
    ])
    expect(display.rowColumnLabels).toEqual(['Group', 'Sex (reported)'])
  })

  it('keys the empty value where the scale colors it', () => {
    const display = makeDisplay(
      {
        rows: {
          annotations: [
            { field: 'sex', scale: { domain: [''], range: ['#ccc'] } },
          ],
        },
      },
      { rows: SEXED },
    )
    expect(display.rowAnnotationColors[0]?.get('d')).toBe('#ccc')
    expect(keysOf(display)[0]?.entries).toContainEqual([
      expect.any(String),
      '#ccc',
    ])
  })

  it('deals once per change to the deal, whatever arranges the rows', () => {
    const display = makeDisplay(
      { rows: { annotations: ['sex'] } },
      { rows: SEXED },
    )
    const deals: unknown[] = []
    const dispose = autorun(() => {
      deals.push(display.rowAnnotationDeals)
    })
    display.setRowFocus(['b'])
    display.setRowOrder(['c', 'b', 'a', 'd'].map(name => ({ name })))
    expect(deals).toHaveLength(1)
    setConf(display, ['rows', 'annotations'], ['group'])
    expect(deals).toHaveLength(2)
    dispose()
  })

  it('leaves a click on an annotation entry inert', () => {
    const display = makeDisplay(
      { rows: { annotations: ['sex'] } },
      { rows: SEXED },
    )
    display.focusLegendEntry('rows.annotations.0', 'f')
    expect(display.rowFocus).toBeUndefined()
  })
})

describe('a click on an entry', () => {
  it('focuses the rows it lists, and resets the scroll', () => {
    const display = makeDisplay({ rows: { color: 'group' } })
    display.focusLegendEntry('rows.color', 'x')
    expect(display.rowFocus).toEqual(['a', 'c'])
    expect(display.scrollTop).toBe(0)
  })

  it('writes nothing where the filter or the hides leave none of its rows, so no click empties the track', () => {
    const filtered = makeDisplay({
      rows: { color: 'group', filter: [{ field: 'group', noneOf: ['x'] }] },
    })
    filtered.focusLegendEntry('rows.color', 'x')
    expect(filtered.rowFocus).toBeUndefined()
    const hidden = makeDisplay({ rows: { color: 'group', hidden: ['a', 'c'] } })
    hidden.focusLegendEntry('rows.color', 'x')
    expect(hidden.rowFocus).toBeUndefined()
    expect(hidden.shownRows.map(row => row.name)).toContain('b')
  })

  it('reaches the rows the previous click hid', () => {
    const display = makeDisplay({ rows: { color: 'group' } })
    display.focusLegendEntry('rows.color', 'x')
    display.focusLegendEntry('rows.color', 'y')
    expect(display.rowFocus).toEqual(['b'])
  })

  it('on Other focuses the rows that took the unknown color', () => {
    const display = makeDisplay({
      rows: {
        color: {
          field: 'group',
          scale: { domain: ['x'], range: ['#00f'], unknown: '#ccc' },
        },
      },
    })
    const other = display.rowColorScales[0]!.entries.at(-1)!
    display.focusLegendEntry('rows.color', other.value)
    expect(display.rowFocus).toEqual(['b'])
  })

  it('on "(no value)" focuses the rows with no value', () => {
    const display = makeDisplay({
      rows: {
        color: { field: 'group', scale: { domain: [''], range: ['#eee'] } },
      },
    })
    const noValue = display.rowColorScales[0]!.entries.at(-1)!
    display.focusLegendEntry('rows.color', noValue.value)
    expect(display.rowFocus).toEqual(['d', 'e'])
  })

  it('on "+N more" or another scale changes nothing', () => {
    const display = makeDisplay({ rows: { color: 'group' } })
    display.setRowFocus(['b'])
    display.focusLegendEntry('rows.color', '')
    display.focusLegendEntry('features', 'x')
    expect(display.rowFocus).toEqual(['b'])
  })
})

test("dealValueColors reads no row by name under unknown: ''", () => {
  const rowsOf = jest.fn(() => [{ name: 'a' }, { name: 'b' }])
  const dealt = dealValueColors(
    {
      field: 'name',
      scale: { domain: [], range: [], unknown: '' },
      colors: { a: '#f00' },
    },
    rowsOf,
    true,
  )
  expect(Object.fromEntries(dealt)).toEqual({ a: '#f00' })
  expect(rowsOf).not.toHaveBeenCalled()
})

// A label over each color column, once there are two: the row color's first,
// then each annotation's, worded as their keys are titled.
describe('rowColumnLabels', () => {
  const SEXED: TestRow[] = [
    { name: 'a', group: 'x', sex: 'f' },
    { name: 'b', group: 'y', sex: 'm' },
  ]
  const titlesOf = (display: ReturnType<typeof makeDisplay>) =>
    display.rowColorScales.map(scale => scale.title)

  it('labels nothing with no column, a lone row color or a lone annotation', () => {
    expect(makeDisplay({}, { rows: SEXED }).rowColumnLabels).toEqual([])
    expect(
      makeDisplay({ rows: { color: 'group' } }, { rows: SEXED })
        .rowColumnLabels,
    ).toEqual([])
    const lone = makeDisplay(
      { rows: { annotations: ['sex'] } },
      { rows: SEXED },
    )
    expect(lone.rowColumnLabels).toEqual([])
    expect(lone.rowsTopOffset).toBe(0)
  })

  it('labels the row color and an annotation as their keys are titled', () => {
    const display = makeDisplay(
      { rows: { color: 'group', annotations: ['sex'] } },
      { rows: SEXED },
    )
    expect(display.rowColumnLabels).toEqual(['Group', 'Sex'])
    expect(display.rowColumnLabels).toEqual(titlesOf(display))
  })

  it('labels two annotations with no row color', () => {
    const display = makeDisplay(
      { rows: { annotations: ['group', 'sex'] } },
      { rows: SEXED },
    )
    expect(display.rowColumnLabels).toEqual(['Group', 'Sex'])
    expect(display.rowColumnLabels).toEqual(titlesOf(display))
  })

  it('labels only the columns drawn', () => {
    const display = makeDisplay(
      { rows: { color: 'group', annotations: ['population', 'sex'] } },
      { rows: SEXED },
    )
    expect(display.rowColumnLabels).toEqual(['Group', 'Sex'])
    expect(
      makeDisplay(
        { rows: { annotations: ['population', 'sex'] } },
        { rows: SEXED },
      ).rowColumnLabels,
    ).toEqual([])
  })

  it('labels nothing while the row labels are hidden', () => {
    const display = makeDisplay(
      {
        rows: {
          color: 'group',
          annotations: ['sex'],
          axis: { labels: false },
        },
      },
      { rows: SEXED },
    )
    expect(display.rowColumnLabels).toEqual([])
  })

  it('starts the rows a line lower per label, under the focus chip, and exports the lines', () => {
    const display = makeDisplay(
      { rows: { color: 'group', annotations: ['tissue', 'sex'] } },
      { rows: SEXED.map(row => ({ ...row, tissue: 'liver' })) },
    )
    const lines = 3 * ROW_COLUMN_LABEL_LINE_HEIGHT
    expect(display.rowsLeadHeight).toBe(lines)
    expect(display.rowsTopOffset).toBe(lines)
    expect(display.svgControlsStrip).toEqual({ top: 0, height: 0 })
    expect(display.rowSidebarProps.columnLabels).toEqual([
      'Group',
      'Tissue',
      'Sex',
    ])
    display.setRowFocus(['a'])
    expect(display.rowsTopOffset).toBe(SIDEBAR_HINT_LINE_PX + lines)
    expect(display.svgControlsStrip).toEqual({
      top: 0,
      height: SIDEBAR_HINT_LINE_PX,
    })
  })
})

// What a display's corner notice says of rows.annotations, as rows.filter's
// unread field and facet.field's unbanded rows are said.
describe('rowAnnotationNotices', () => {
  const AGED: TestRow[] = Array.from({ length: 12 }, (_, i) => ({
    name: `r${i}`,
    sex: i % 2 ? 'f' : 'm',
    age: String(20 + i),
  }))

  it('names a field no row carries', () => {
    const display = makeDisplay(
      { rows: { annotations: ['population', 'sex'] } },
      { rows: AGED },
    )
    expect(display.rowAnnotationNotices(500)).toEqual([
      'rows.annotations: no row carries "population", so it draws no column',
    ])
  })

  it('names mostly distinct numbers, each dealt a color of its own', () => {
    const display = makeDisplay(
      { rows: { annotations: ['age', 'sex'] } },
      { rows: AGED },
    )
    expect(display.rowAnnotationNotices(500)).toEqual([
      expect.stringMatching(
        /^rows\.annotations: "age" holds 12 distinct numbers.*continuous color scale is not supported$/,
      ),
    ])
    expect(
      makeDisplay(
        { rows: { annotations: ['age'] } },
        { rows: AGED.slice(0, 6) },
      ).rowAnnotationNotices(500),
    ).toEqual([])
  })

  it('names column labels taking more than half the track', () => {
    const display = makeDisplay(
      { rows: { annotations: ['sex', 'group'] } },
      { rows: SEXED_TWO },
    )
    const lines = 2 * ROW_COLUMN_LABEL_LINE_HEIGHT
    expect(display.rowAnnotationNotices(2 * lines)).toEqual([])
    expect(display.rowAnnotationNotices(2 * lines - 1)).toEqual([
      `rows.annotations: the 2 column labels take ${lines} of the track's ${2 * lines - 1} px, leaving the rows less than half`,
    ])
  })

  it('says nothing before the rows are known, or while the columns cannot draw', () => {
    expect(
      makeDisplay(
        { rows: { annotations: ['population'] } },
        { rows: [] },
      ).rowAnnotationNotices(500),
    ).toEqual([])
    expect(
      makeDisplay(
        { rows: { annotations: ['population'], axis: { labels: false } } },
        { rows: AGED },
      ).rowAnnotationNotices(500),
    ).toEqual([])
  })
})
