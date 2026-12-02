import {
  ConfigurationSchema,
  getConf,
  setConf,
} from '@jbrowse/core/configuration'
import { rowPaletteColorAt } from '@jbrowse/core/ui/colors'
import { pairedColorsOf } from '@jbrowse/display-kit/colorConfigSchema'
import { rowFilterList } from '@jbrowse/display-kit/rowPredicateConfigSchema'
import { rowsConfigSchema } from '@jbrowse/display-kit/rowsConfigSchema'
import { getSnapshot, types } from '@jbrowse/mobx-state-tree'
import { autorun } from 'mobx'

import { TreeSidebarMixin } from './TreeSidebarMixin.ts'
import { withPair } from './color/rowColorChoice.ts'
import {
  SIDEBAR_HINT_LINE_PX,
  TREE_RESIZE_HANDLE_WIDTH,
} from './sidebar/treeSidebarGeometry.ts'
import { getLeafNames } from './tree/hierarchy.ts'

import type { TreeSidebarHost } from './TreeSidebarMixin.ts'
import type { HostChecksSlotNames } from '@jbrowse/core/configuration'

// The arrangement itself is exercised through the four row displays'
// rowDerivation suites: a bare model has no track, no session and no base
// config to compare against. What this file pins is the type-level half: widen
// the host back to `AnyConfigurationModel` and every slot name below stops
// being checked, with a misspelled read reporting nothing at any layer.
const treeSidebarPin: HostChecksSlotNames<TreeSidebarHost> = true

test('the host type checks the slot names the mixin reads through it', () => {
  expect(treeSidebarPin).toBe(true)
  const host = {} as TreeSidebarHost
  const read = () => {
    // @ts-expect-error
    return getConf(host, 'showTree')
  }
  const readAxis = () => {
    // @ts-expect-error
    return getConf(host, ['rows', 'axis', 'trea'])
  }
  const readMember = () => {
    // @ts-expect-error
    return getConf(host, ['rows', 'order'])
  }
  const write = () => {
    // @ts-expect-error
    setConf(host, ['rows', 'order'], [])
  }
  const readColor = () => {
    // @ts-expect-error
    return getConf(host, ['rows', 'colour', 'field'])
  }
  const writeColor = () => {
    // @ts-expect-error
    setConf(host, ['rows', 'color', 'scale', 'domains'], [])
  }
  expect([
    read,
    readAxis,
    readMember,
    write,
    readColor,
    writeColor,
  ]).toHaveLength(6)
})

const configSchema = ConfigurationSchema('TestTreeDisplay', {
  rows: rowsConfigSchema,
})

function makeDisplay(configuration: Record<string, unknown> = {}) {
  return types
    .compose(
      'TestTreeDisplay',
      TreeSidebarMixin(),
      types.model({
        type: types.literal('TestTreeDisplay'),
        configuration: configSchema,
      }),
    )
    .create({ type: 'TestTreeDisplay', configuration })
}

// Each case flips ONE slot off a true default and asserts only that toggle
// moved. Cross-wiring is the failure this is shaped for — the three bodies are
// character-identical but for the slot name, so a copy-paste reads correctly and
// answers for the wrong setting, and no test elsewhere tells them apart.
describe('the tree toggles', () => {
  const toggles = [
    ['showTree', 'setShowTree', 'tree'],
    ['showBranchLength', 'setShowBranchLength', 'branchLength'],
    ['showRowLabels', 'setShowRowLabels', 'labels'],
  ] as const

  const others = (slot: string) => toggles.filter(([n]) => n !== slot)

  it.each(toggles)(
    '%s defaults on and reads its axis member',
    (slot, _setter, member) => {
      expect(makeDisplay()[slot]).toBe(true)
      const off = makeDisplay({ rows: { axis: { [member]: false } } })
      expect(off[slot]).toBe(false)
      for (const [other] of others(slot)) {
        expect(off[other]).toBe(true)
      }
    },
  )

  it.each(toggles)('%s is written by its own setter', (slot, setter) => {
    const m = makeDisplay()
    m[setter](false)
    expect(m[slot]).toBe(false)
    for (const [other] of others(slot)) {
      expect(m[other]).toBe(true)
    }
  })

  it('writes the width to rows.axis.width', () => {
    const m = makeDisplay()
    m.setTreeAreaWidth(150)
    expect(getConf(m, ['rows', 'axis', 'width'])).toBe(150)
    expect(m.treeAreaWidth).toBe(150)
  })
})

// A display that overrides no hook still derives: no rows, and nothing to
// arrange.
describe('the declared hooks', () => {
  it('derive empty rows before a display supplies any', () => {
    const display = makeDisplay({ rows: { sort: ['a'] } })
    expect(display.discoveredRows).toEqual([])
    expect(display.arrangedRows).toEqual([])
    expect(display.shownRows).toEqual([])
    expect(display.rowOrder).toEqual(['a'])
  })
})

// A display supplies its rows the way every display supplies `autoRowHeight`:
// a getter in a later `.views` block, over state of its own.
describe('a display supplying the hooks', () => {
  function makeSupplied() {
    return types
      .compose(
        'SuppliedTreeDisplay',
        TreeSidebarMixin(),
        types.model({
          type: types.literal('SuppliedTreeDisplay'),
          configuration: configSchema,
        }),
      )
      .volatile(() => ({ names: ['a', 'b', 'c'] }))
      .views(self => ({
        get discoveredRows() {
          return self.names.map(name => ({ name }))
        },
      }))
      .create({
        type: 'SuppliedTreeDisplay',
        configuration: {
          rows: {
            sort: ['c'],
            labels: { a: 'Ay' },
            kept: ['a', 'c'],
            colors: { b: '#00f' },
          },
        },
      })
  }

  it('derives the arranged and the focused rows from them', () => {
    const display = makeSupplied()
    expect(display.arrangedRows).toEqual([
      { name: 'c' },
      { name: 'a', label: 'Ay' },
      { name: 'b', rowColor: '#00f' },
    ])
    expect(display.shownRows.map(r => r.name)).toEqual(['c', 'a'])
  })

  it('refuses a volatile over a declared hook', () => {
    expect(() =>
      types
        .compose(
          'VolatileTreeDisplay',
          TreeSidebarMixin(),
          types.model({ configuration: configSchema }),
        )
        .volatile(() => ({ discoveredRows: [] }))
        .create({ configuration: {} }),
    ).toThrow(/computed value/)
  })
})

describe('the rows start under the display s bands and the focus chip s line', () => {
  function makeBanded(configuration = {}) {
    return types
      .compose(
        'BandedTreeDisplay',
        TreeSidebarMixin(),
        types.model({ configuration: configSchema }),
      )
      .volatile(() => ({ names: [] as string[] }))
      .views(self => ({
        get rowsHeaderHeight() {
          return 40
        },
        get discoveredRows() {
          return self.names.map(name => ({ name }))
        },
      }))
      .actions(self => ({
        setNames(names: string[]) {
          self.names = names
        },
      }))
      .create({ configuration })
  }

  it('bounds the sidebar to the rows, so the bands above them are not under it', () => {
    const display = makeBanded({ rows: { tree: '(a,b);' } })
    display.setNames(['a', 'b'])
    display.setTreeAreaWidth(60)
    expect(display.hierarchy).toBeDefined()
    expect(display.sidebarBounds).toEqual({
      right: 60 + TREE_RESIZE_HANDLE_WIDTH,
      top: 40,
    })
  })

  it('reserves the line while a subset is kept, and gives it back on clearing', () => {
    const display = makeBanded()
    display.setNames(['a', 'b'])
    expect(display.rowsTopOffset).toBe(40)
    display.setRowFocus(['a'])
    expect(display.rowFocusLineHeight).toBe(SIDEBAR_HINT_LINE_PX)
    expect(display.rowsTopOffset).toBe(40 + SIDEBAR_HINT_LINE_PX)
    display.setRowFocus(undefined)
    expect(display.rowsTopOffset).toBe(40)
  })

  // A wiggle's rows arrive with its first region: before then a chip would
  // read "Showing 0 of 0 rows" and take a line it gives back a moment later.
  it('takes no line and shows no chip until the rows are known', () => {
    const display = makeBanded()
    display.setRowFocus(['a'])
    expect(display.rowFocusLineHeight).toBe(0)
    expect(display.rowNarrowingHint).toBeUndefined()
    display.setNames(['a', 'b'])
    expect(display.rowFocusLineHeight).toBe(SIDEBAR_HINT_LINE_PX)
    expect(display.rowNarrowingHint?.text).toBe(
      'Showing 1 of 2 rows · Show all',
    )
  })
})

const filteredRowsSchema = ConfigurationSchema(
  'FilteredTestRows',
  { filter: rowFilterList() },
  { baseConfiguration: rowsConfigSchema },
)

const filteredSchema = ConfigurationSchema('FilteredTreeDisplay', {
  rows: filteredRowsSchema,
})

const POPULATIONS = [
  { name: 'a', population: 'EUR', sex: 'F' },
  { name: 'b', population: 'AFR', sex: 'M' },
  { name: 'c', population: 'EUR', sex: 'M' },
  { name: 'd', population: '', sex: 'F' },
]

function makeFiltered(rows: Record<string, unknown>, listed = true) {
  return types
    .compose(
      'FilteredTreeDisplay',
      TreeSidebarMixin(),
      types.model({
        type: types.literal('FilteredTreeDisplay'),
        configuration: filteredSchema,
      }),
    )
    .views(() => ({
      get discoveredRows() {
        return POPULATIONS
      },
      get rowsListedUpFront() {
        return listed
      },
    }))
    .actions(() => ({
      setScrollTop(_top: number) {},
    }))
    .create({ type: 'FilteredTreeDisplay', configuration: { rows } })
}

const namesOf = (rows: readonly { name: string }[]) => rows.map(r => r.name)

describe('rows.kept and rows.filter narrow the rows', () => {
  it('a kept list naming no row draws no row, and names what it missed', () => {
    const display = makeFiltered({ kept: ['zz', 'yy'] })
    expect(display.shownRows).toEqual([])
    expect(display.drawnRows).toEqual([])
    expect(display.rowNarrowingHint?.text).toBe(
      'Showing 0 of 4 rows · Show all',
    )
    expect(display.rowNarrowingNotices).toEqual([
      'rows.kept names no row (zz, yy), so no row shows',
    ])
  })

  // Rows found per window: a name missing here may be a row elsewhere.
  it('where rows are found per window the notice names nothing', () => {
    const display = makeFiltered({ kept: ['zz'] }, false)
    expect(display.shownRows).toEqual([])
    expect(display.rowNarrowingNotices).toEqual([
      'rows.kept names no row here, so no row shows',
    ])
  })

  it('names the kept names no row has while others match', () => {
    const display = makeFiltered({ kept: ['a', 'zz'] })
    expect(namesOf(display.shownRows)).toEqual(['a'])
    expect(display.rowNarrowingNotices).toEqual([
      'rows.kept names zz, which no row has',
    ])
  })

  it('a filter keeps the rows whose attribute passes, a missing one failing', () => {
    const display = makeFiltered({
      filter: [{ field: 'population', oneOf: ['EUR'] }],
    })
    expect(namesOf(display.shownRows)).toEqual(['a', 'c'])
    expect(display.rowNarrowingHint?.text).toBe(
      'Showing 2 of 4 rows · Show all',
    )
  })

  it('an export labels a narrowed track with its count, and an unnarrowed one with nothing', () => {
    expect(
      makeFiltered({ filter: [{ field: 'population', oneOf: ['EUR'] }] })
        .svgTrackLabelNote,
    ).toBe('showing 2 of 4 rows')
    expect(
      makeFiltered({ filter: [{ field: 'sex', oneOf: ['F', 'M'] }] })
        .svgTrackLabelNote,
    ).toBe('')
    expect(makeFiltered({}).svgTrackLabelNote).toBe('')
  })

  it('valid: false keeps the rows missing the attribute', () => {
    const display = makeFiltered({
      filter: [{ field: 'population', valid: false }],
    })
    expect(namesOf(display.shownRows)).toEqual(['d'])
  })

  it('filters, then keeps', () => {
    const display = makeFiltered({
      filter: [{ field: 'population', equal: 'EUR' }],
      kept: ['a', 'b'],
    })
    expect(namesOf(display.shownRows)).toEqual(['a'])
  })

  it('says which half emptied the rows, stating the filter', () => {
    expect(
      makeFiltered({
        filter: [{ field: 'population', oneOf: ['SAS', 'EAS'] }],
      }).rowNarrowingNotices,
    ).toEqual([
      'Every row is filtered out by rows.filter (population is one of SAS, EAS)',
    ])
    expect(
      makeFiltered({
        filter: [{ field: 'population', equal: 'AFR' }],
        kept: ['a'],
      }).rowNarrowingNotices,
    ).toEqual([
      'Every row rows.kept names is hidden by rows.filter (population is AFR)',
    ])
    expect(
      makeFiltered({
        filter: [{ field: 'population', equal: 'AFR' }],
        kept: ['zz'],
      }).rowNarrowingNotices,
    ).toEqual(['rows.kept names no row (zz), so no row shows'])
  })

  // The visibility rule is order-free, so the focus records the click and
  // the filter still applies on top of it.
  it('a key click writes kept alone, and the filter still narrows on top', () => {
    const display = makeFiltered({
      color: 'population',
      filter: [{ field: 'sex', equal: 'M' }],
    })
    display.focusLegendEntry('rows.color', 'EUR')
    expect(getConf(display, ['rows', 'kept'])).toEqual(['a', 'c'])
    expect(namesOf(display.shownRows)).toEqual(['c'])
    display.setRowFilter([])
    expect(namesOf(display.shownRows)).toEqual(['a', 'c'])
  })

  it('rows.hidden hides the rows it names, whatever kept and filter say', () => {
    const display = makeFiltered({ kept: ['a', 'b', 'c'], hidden: ['b'] })
    expect(namesOf(display.shownRows)).toEqual(['a', 'c'])
    expect(display.rowNarrowingHint?.text).toBe(
      'Showing 2 of 4 rows · Show all',
    )
  })

  it('a checkbox writes one name to rows.hidden, not the rows left', () => {
    const display = makeFiltered({})
    display.setRowHidden(['b'])
    expect(getConf(display, ['rows', 'hidden'])).toEqual(['b'])
    expect(getConf(display, ['rows', 'kept'])).toEqual([])
    expect(display.rowNarrowingClears).toBe(true)
  })

  it('Show all clears kept, hidden and filter alike', () => {
    const display = makeFiltered({
      kept: ['a', 'b'],
      hidden: ['a'],
      filter: [{ field: 'sex', noneOf: ['F'] }],
    })
    expect(namesOf(display.shownRows)).toEqual(['b'])
    display.showAllRows()
    expect(getConf(display, ['rows', 'kept'])).toEqual([])
    expect(getConf(display, ['rows', 'hidden'])).toEqual([])
    expect(display.rowFilter).toEqual([])
    expect(namesOf(display.shownRows)).toEqual(['a', 'b', 'c', 'd'])
    expect(display.rowNarrowingClears).toBe(false)
  })

  it('Show only this row keeps it and lets its hide go', () => {
    const display = makeFiltered({ hidden: ['a', 'b'] })
    display.showOnlyRow('a')
    expect(getConf(display, ['rows', 'kept'])).toEqual(['a'])
    expect(getConf(display, ['rows', 'hidden'])).toEqual(['b'])
    expect(namesOf(display.shownRows)).toEqual(['a'])
  })

  it('names rows.hidden where it hides every row left', () => {
    expect(
      makeFiltered({ hidden: ['a', 'b', 'c', 'd'] }).rowNarrowingNotices,
    ).toEqual(['rows.hidden names every row left, so no row shows'])
  })

  it('names a filter field no row carries', () => {
    expect(
      makeFiltered({ filter: [{ field: 'superpop', equal: 'EUR' }] })
        .rowNarrowingNotices,
    ).toEqual([
      'rows.filter tests "superpop", which no row carries, so it filters out every row',
    ])
  })

  // One narrowing feeds every reader: the rows a run clusters, the tree
  // pruned beside them and the chip's count agree.
  it('the clustered rows, the tree and the chip read one narrowing', () => {
    const display = makeFiltered({
      tree: '((a,b),(c,d));',
      filter: [{ field: 'population', oneOf: ['EUR', 'AFR'] }],
      kept: ['a', 'b', 'd'],
    })
    expect(namesOf(display.shownRows)).toEqual(['a', 'b'])
    expect(getLeafNames(display.root!)).toEqual(['a', 'b'])
    expect(display.rowNarrowingHint?.text).toBe(
      'Showing 2 of 4 rows · Show all',
    )
  })

  it('a tree none of whose leaves shows draws none', () => {
    const display = makeFiltered({ tree: '((a,b),c);', kept: ['d'] })
    expect(display.root).toBeUndefined()
  })

  // `filter` names an attribute, which the new field's rows may carry too;
  // `kept` names the old field's values.
  it('a field change clears kept and hidden and keeps filter', () => {
    const display = makeFiltered({
      field: 'sample',
      kept: ['a'],
      hidden: ['b'],
      filter: [{ field: 'population', equal: 'EUR' }],
    })
    setConf(display, ['rows', 'field'], 'source')
    expect(getConf(display, ['rows', 'kept'])).toEqual([])
    expect(getConf(display, ['rows', 'hidden'])).toEqual([])
    expect(display.rowFilter).toEqual([{ field: 'population', equal: 'EUR' }])
  })

  it.each([
    'name',
    'sampleName',
    'sample',
    'source',
    'HP',
    'label',
    'color',
    'rowColor',
  ])('refuses a filter on %s, leading with the field', field => {
    const display = makeFiltered({})
    expect(() => {
      setConf(display, ['rows', 'filter'], [{ field, oneOf: ['a'] }])
    }).toThrow(
      `field '${field}' names a row rather than an attribute of one: a row's name goes in rows.kept, as kept: ['HG002']`,
    )
  })

  it.each([
    [{ field: 'jexl:row.population == "EUR"', equal: true }],
    ['jexl:row.population == "EUR"'],
  ])('refuses a jexl: expression, %j', entry => {
    const display = makeFiltered({})
    expect(() => {
      setConf(display, ['rows', 'filter'], [entry])
    }).toThrow(/is an expression, and rows.filter computes none/)
  })

  // A refused entry loads as no entry, never as a test-less stub that would
  // keep a "Showing 4 of 4 rows" chip up with nothing to clear.
  it.each([
    [{ field: 'name', oneOf: ['a'] }],
    ['jexl:row.population == "EUR"'],
  ])('a config loading a refused entry %j loads without it', entry => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    const display = makeFiltered({ filter: [entry] })
    expect(display.rowFilter).toEqual([])
    expect(display.rowNarrowingHint).toBeUndefined()
    expect(namesOf(display.shownRows)).toEqual(['a', 'b', 'c', 'd'])
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('a filter entry stating no test narrows nothing', () => {
    const display = makeFiltered({ filter: [{ field: 'population' }] })
    expect(display.rowFilter).toEqual([{ field: 'population' }])
    expect(display.rowNarrowingShows).toBe(false)
    expect(display.rowNarrowingHint).toBeUndefined()
  })
})

// `((a,b),c)` has four of the six orders of its leaves as rotations; a, c, b
// parts the sister pair, so no rotation lists it.
describe('a guide tree the display supplies', () => {
  const GUIDE = '((a,b),c);'
  const named = (names: string[]) => names.map(name => ({ name }))

  function makeGuided() {
    return types
      .compose(
        'GuidedTreeDisplay',
        TreeSidebarMixin(),
        types.model({
          type: types.literal('GuidedTreeDisplay'),
          configuration: configSchema,
        }),
      )
      .views(() => ({
        get discoveredRows() {
          return named(['a', 'b', 'c'])
        },
        get guideTreeNewick() {
          return GUIDE
        },
      }))
      .create({ type: 'GuidedTreeDisplay', configuration: {} })
  }

  it('draws while the domain honours a rotation of it', () => {
    const display = makeGuided()
    expect(display.rowTree).toBe(GUIDE)
    expect(display.rowOrderWillDropTree(named(['c', 'b', 'a']))).toBe(false)
    display.setRowOrder(named(['c', 'b', 'a']))
    expect(display.rowTree).toBe(GUIDE)
    expect(getLeafNames(display.parsedTree!)).toEqual(['c', 'b', 'a'])
  })

  it('hides under an order no rotation produces, and returns on reset', () => {
    const display = makeGuided()
    expect(display.rowOrderWillDropTree(named(['a', 'c', 'b']))).toBe(true)
    display.setRowOrder(named(['a', 'c', 'b']))
    expect(display.rowTree).toBeUndefined()
    expect(display.parsedTree).toBeUndefined()
    display.resetRowArrangement()
    expect(display.rowTree).toBe(GUIDE)
    expect(getLeafNames(display.parsedTree!)).toEqual(['a', 'b', 'c'])
  })

  // The guide tree lists c, a, b too, so only the run's tree can be the one
  // drawn, and any move drops it.
  it("yields to a run's tree in `rows.tree`", () => {
    const display = makeGuided()
    const runTree = '(c,(a,b));'
    display.setRowOrder(named(['c', 'a', 'b']), {
      tree: runTree,
      provenance: { regions: [{ refName: 'ctgA', start: 0, end: 100 }] },
    })
    expect(display.guideTreeHonoursDomain).toBe(true)
    expect(display.rowTree).toBe(runTree)
    expect(display.rowOrderWillDropTree(named(['c', 'b', 'a']))).toBe(true)
    display.resetRowArrangement()
    expect(display.rowTree).toBe(GUIDE)
  })
})

describe('a clustering run in `rows.tree`', () => {
  const named = (names: string[]) => names.map(name => ({ name }))
  const RUN_TREE = '(c,(a,b));'
  const PROVENANCE = {
    regions: [{ refName: 'ctgA', start: 0, end: 100 }],
    settings: [{ name: 'Method', value: 'hclust' }],
  }

  it('lands as one object, newick and provenance, and reads back from a copy', () => {
    const display = makeDisplay()
    display.setRowOrder(named(['c', 'a', 'b']), {
      tree: RUN_TREE,
      provenance: PROVENANCE,
    })
    const stored = getSnapshot(display.configuration)
    expect(stored.rows?.tree).toEqual({
      newick: RUN_TREE,
      provenance: PROVENANCE,
    })
    const copy = makeDisplay(structuredClone(stored))
    expect(copy.rowTree).toBe(RUN_TREE)
    expect(copy.rowTreeProvenance).toEqual(PROVENANCE)
    expect(getLeafNames(copy.parsedTree!)).toEqual(['c', 'a', 'b'])
  })

  it("a newick unset and written again shows no run's provenance", () => {
    const display = makeDisplay({
      rows: { tree: { newick: RUN_TREE, provenance: PROVENANCE } },
    })
    setConf(display, ['rows', 'tree', 'newick'], null)
    setConf(display, ['rows', 'tree', 'newick'], '((a,b),c);')
    expect(display.rowTree).toBe('((a,b),c);')
    expect(display.rowTreeProvenance).toBeUndefined()
  })

  it('reads no provenance a config writes with no newick beside it', () => {
    const display = makeDisplay({
      rows: { tree: { provenance: PROVENANCE } },
    })
    expect(display.rowTreeProvenance).toBeUndefined()
  })

  it('a move that drops the tree drops its provenance with it', () => {
    const display = makeDisplay()
    display.setRowOrder(named(['c', 'a', 'b']), {
      tree: RUN_TREE,
      provenance: PROVENANCE,
    })
    display.setRowOrder(named(['a', 'c', 'b']))
    expect(display.rowTree).toBeUndefined()
    expect(display.rowTreeProvenance).toBeUndefined()
  })
})

describe('a tree the config supplies in `rows.tree`', () => {
  const TREE = '((a,b),c);'
  const named = (names: string[]) => names.map(name => ({ name }))

  function makeSupplied() {
    return types
      .compose(
        'SuppliedTreeDisplay',
        TreeSidebarMixin(),
        types.model({
          type: types.literal('SuppliedTreeDisplay'),
          configuration: configSchema,
        }),
      )
      .views(() => ({
        get discoveredRows() {
          return named(['a', 'b', 'c'])
        },
      }))
      .create({
        type: 'SuppliedTreeDisplay',
        configuration: { rows: { tree: TREE } },
      })
  }

  it('rotates under an order some rotation lists', () => {
    const display = makeSupplied()
    expect(display.rowOrderWillDropTree(named(['c', 'b', 'a']))).toBe(false)
    display.setRowOrder(named(['c', 'b', 'a']))
    expect(display.rowTree).toBe(TREE)
    expect(getLeafNames(display.parsedTree!)).toEqual(['c', 'b', 'a'])
  })

  it('drops under an order no rotation lists', () => {
    const display = makeSupplied()
    expect(display.rowOrderWillDropTree(named(['a', 'c', 'b']))).toBe(true)
    display.setRowOrder(named(['a', 'c', 'b']))
    expect(display.rowTree).toBeUndefined()
  })

  // the canvas runs under the sidebar, so `sidebarBounds.right` is where a pointer
  // stops being over the dendrogram and its resize handle
  it('starts the data area past the drawn tree, and at 0 with it off', () => {
    const display = makeSupplied()
    display.setTreeAreaWidth(60)
    expect(display.hierarchy).toBeDefined()
    expect(display.sidebarBounds.right).toBe(60 + TREE_RESIZE_HANDLE_WIDTH)
    display.setShowTree(false)
    expect(display.sidebarBounds.right).toBe(0)
  })
})

// A focus naming a sample keeps its haplotype rows (`keptRows`), so the tree
// narrows to the same leaves.
describe('a focus written against a row alias', () => {
  const HAPLOTYPES = ['A HP1', 'A HP2', 'B HP1', 'B HP2']

  function makeAliased(rows: Record<string, unknown>) {
    return types
      .compose(
        'AliasDisplay',
        TreeSidebarMixin(),
        types.model({
          type: types.literal('AliasDisplay'),
          configuration: configSchema,
        }),
      )
      .views(() => ({
        get discoveredRows() {
          return HAPLOTYPES.map(name => ({ name }))
        },
        get rowAlias() {
          return (name: string) => name.split(' ')[0]
        },
      }))
      .create({ type: 'AliasDisplay', configuration: { rows } })
  }

  it('rows.hidden naming a sample hides its haplotype rows, and naming one haplotype hides that row', () => {
    expect(namesOf(makeAliased({ hidden: ['A'] }).shownRows)).toEqual([
      'B HP1',
      'B HP2',
    ])
    expect(namesOf(makeAliased({ hidden: ['A HP2'] }).shownRows)).toEqual([
      'A HP1',
      'B HP1',
      'B HP2',
    ])
  })

  it('narrows the tree to the rows it keeps', () => {
    const display = types
      .compose(
        'AliasTreeDisplay',
        TreeSidebarMixin(),
        types.model({
          type: types.literal('AliasTreeDisplay'),
          configuration: configSchema,
        }),
      )
      .views(() => ({
        get discoveredRows() {
          return HAPLOTYPES.map(name => ({ name }))
        },
        get rowAlias() {
          return (name: string) => name.split(' ')[0]
        },
        get effectiveRowHeight() {
          return 10
        },
      }))
      .create({
        type: 'AliasTreeDisplay',
        configuration: {
          rows: {
            sort: HAPLOTYPES,
            tree: {
              newick: "(('A HP1':1,'A HP2':1):1,('B HP1':1,'B HP2':1):1);",
              provenance: { regions: [] },
            },
            kept: ['A'],
          },
        },
      })
    expect(display.drawnRows.map(r => r.name)).toEqual(['A HP1', 'A HP2'])
    expect(getLeafNames(display.root!)).toEqual(['A HP1', 'A HP2'])
    expect(display.hierarchy).toBeDefined()
  })
})

describe('a dialog submit after a region adds a row', () => {
  function makeGrowing() {
    return types
      .compose(
        'GrowingTreeDisplay',
        TreeSidebarMixin(),
        types.model({
          type: types.literal('GrowingTreeDisplay'),
          configuration: configSchema,
        }),
      )
      .volatile(() => ({ names: ['b', 'c'] }))
      .views(self => ({
        get discoveredRows() {
          return self.names.map(name => ({ name }))
        },
      }))
      .actions(self => ({
        reveal(name: string) {
          self.names = [...self.names, name]
        },
      }))
      .create({
        type: 'GrowingTreeDisplay',
        configuration: { rows: { tree: '(b:1,c:1);' } },
      })
  }

  it('reads the rows left in place as no move', () => {
    const display = makeGrowing()
    const dialog = display.arrangedRows
    display.reveal('a')
    expect(display.rowOrderWillDropTree(dialog)).toBe(false)
    display.applyRowEdits(dialog)
    expect(display.rowSort).toEqual([])
    expect(display.rowTree).toBe('(b:1,c:1);')
    expect(display.arrangedRows.map(r => r.name)).toEqual(['b', 'c', 'a'])
  })
})

const p = rowPaletteColorAt

interface TestRow {
  name: string
  group?: string
  color?: string
}

const GROUPED: TestRow[] = [
  { name: 'a', group: 'x' },
  { name: 'b', group: 'y' },
  { name: 'c', group: 'x' },
]

// A display over `rows`, sharing one panel where `shared` is set and its row
// colors painting its marks unless `paintsMarks` is false.
function makeRowDisplay(
  configuration: Record<string, unknown> = {},
  {
    rows = GROUPED,
    shared = false,
    paintsMarks = true,
  }: { rows?: TestRow[]; shared?: boolean; paintsMarks?: boolean } = {},
) {
  return types
    .compose(
      'RowColorTreeDisplay',
      TreeSidebarMixin(),
      types.model({
        type: types.literal('RowColorTreeDisplay'),
        configuration: configSchema,
      }),
    )
    .volatile(() => ({ rows }))
    .views(self => ({
      get discoveredRows() {
        return self.rows
      },
      get sharesPanel() {
        return shared
      },
      get rowColorPaintsMarks() {
        return paintsMarks
      },
    }))
    .create({ type: 'RowColorTreeDisplay', configuration })
}

const colorsOf = (display: {
  resolvedRowColors: ReadonlyMap<string, string>
}) => Object.fromEntries(display.resolvedRowColors)

describe('rowPaletteDeals', () => {
  it.each([
    [false, true, false],
    [true, false, false],
    [true, true, true],
  ])(
    'sharesPanel %s and rowColorPaintsMarks %s deal names: %s',
    (shared, paintsMarks, deals) => {
      const display = makeRowDisplay({}, { shared, paintsMarks })
      expect(display.rowPaletteDeals).toBe(deals)
      expect(display.resolvedRowColors.size).toBe(deals ? 3 : 0)
    },
  )
})

// ADR-257's order: a row takes its `rows.colors` pin, else what `rows.color`
// maps its value to, else the file's own color, else the palette (under
// `name`, where a row with its own color takes no palette turn).
describe('the order a row takes its color in', () => {
  const MIXED: TestRow[] = [
    { name: 'a', group: 'x', color: '#0a0a0a' },
    { name: 'b', group: 'x', color: '#0b0b0b' },
    { name: 'c', color: '#0c0c0c' },
    { name: 'd' },
  ]

  it('takes the pin over the channel, the channel over the own color, the own color over nothing', () => {
    for (const shared of [false, true]) {
      const display = makeRowDisplay(
        { rows: { color: 'group', colors: { b: '#00f' } } },
        { rows: MIXED, shared },
      )
      expect(colorsOf(display)).toEqual({
        a: p(0),
        b: '#00f',
        c: '#0c0c0c',
      })
    }
  })

  it('under name takes the pin, else the own color, else the palette', () => {
    const display = makeRowDisplay(
      { rows: { colors: { b: '#00f' } } },
      { rows: MIXED, shared: true },
    )
    expect(colorsOf(display)).toEqual({
      a: '#0a0a0a',
      b: '#00f',
      c: '#0c0c0c',
      d: p(0),
    })
  })

  it('keeps a pin through every choice of the channel, None included', () => {
    const display = makeRowDisplay(
      { rows: { colors: { b: '#00f' } } },
      { rows: MIXED, shared: true },
    )
    display.setRowColorChoice('group')
    expect(colorsOf(display)).toEqual({ a: p(0), b: '#00f', c: '#0c0c0c' })
    expect(getConf(display, ['rows', 'colors'])).toEqual({ b: '#00f' })
    display.setRowColorChoice('')
    expect(display.rowColorChoice).toBe('')
    expect(getConf(display, ['rows', 'colors'])).toEqual({ b: '#00f' })
    expect(colorsOf(display)).toEqual({
      a: '#0a0a0a',
      b: '#00f',
      c: '#0c0c0c',
    })
    display.resetRowArrangement()
    expect(getConf(display, ['rows', 'colors'])).toEqual({})
  })
})

describe('resolvedRowColors', () => {
  const OWN: TestRow[] = [
    { name: 'a' },
    { name: 'b', color: '#0b0b0b' },
    { name: 'c' },
    { name: 'd', color: '#0d0d0d' },
  ]

  it('takes a pair over the own color, and the own color over the palette', () => {
    const display = makeRowDisplay(
      { rows: { colors: { d: '#00f' } } },
      { rows: OWN, shared: true },
    )
    expect(colorsOf(display)).toEqual({
      a: p(0),
      b: '#0b0b0b',
      c: p(1),
      d: '#00f',
    })
  })

  it('deals no name a turn to a row carrying its own color', () => {
    const display = makeRowDisplay({}, { rows: OWN, shared: true })
    expect(Object.fromEntries(display.dealtValueColors)).toEqual({
      a: p(0),
      c: p(1),
    })
  })

  it('gives a row only its pair or its own color where no panel is shared', () => {
    const display = makeRowDisplay(
      { rows: { colors: { a: '#00f' } } },
      { rows: OWN },
    )
    expect(colorsOf(display)).toEqual({
      a: '#00f',
      b: '#0b0b0b',
      d: '#0d0d0d',
    })
  })

  it("takes an attribute's color over the own color", () => {
    const display = makeRowDisplay(
      { rows: { color: 'group' } },
      { rows: [{ name: 'a', group: 'x', color: '#0a0a0a' }, { name: 'b' }] },
    )
    expect(colorsOf(display)).toEqual({ a: p(0) })
  })

  // A row with no value is missing, not a category, as ggplot's `na.value`:
  // the deal and `unknown` pass it by, and it keeps its own color.
  describe('a row with no value of the attribute', () => {
    const SPARSE: TestRow[] = [
      { name: 'a', group: 'x' },
      { name: 'b', group: '' },
      { name: 'c' },
      { name: 'd', color: '#0d0d0d' },
      { name: 'e', group: 'y' },
    ]

    it('takes no palette turn, and keeps its own color', () => {
      for (const shared of [false, true]) {
        const display = makeRowDisplay(
          { rows: { color: 'group' } },
          { rows: SPARSE, shared },
        )
        expect(colorsOf(display)).toEqual({
          a: p(0),
          d: '#0d0d0d',
          e: p(1),
        })
      }
    })

    it('takes no unknown color', () => {
      const display = makeRowDisplay(
        {
          rows: {
            color: {
              field: 'group',
              scale: { domain: [], range: [], unknown: '#ccc' },
            },
          },
        },
        { rows: SPARSE },
      )
      expect(colorsOf(display)).toEqual({
        a: '#ccc',
        d: '#0d0d0d',
        e: '#ccc',
      })
    })

    it("takes the color a pair names '' by", () => {
      const display = makeRowDisplay(
        {
          rows: {
            color: { field: 'group', scale: { domain: [''], range: ['#eee'] } },
          },
        },
        { rows: SPARSE },
      )
      expect(colorsOf(display)).toEqual({
        a: p(0),
        b: '#eee',
        c: '#eee',
        d: '#eee',
        e: p(1),
      })
    })
  })

  it('deals nothing by an attribute no row carries', () => {
    expect(
      makeRowDisplay({ rows: { color: 'tissue' } }).resolvedRowColors.size,
    ).toBe(0)
  })

  it('paints an unknown color on the unlisted rows without their own, shared panel or not', () => {
    for (const shared of [false, true]) {
      const display = makeRowDisplay(
        {
          rows: {
            colors: { a: '#00f' },
            color: { scale: { unknown: '#ccc' } },
          },
        },
        { rows: OWN, shared },
      )
      expect(colorsOf(display)).toEqual({
        a: '#00f',
        b: '#0b0b0b',
        c: '#ccc',
        d: '#0d0d0d',
      })
      expect(display.rowColorChoice).toBe('name')
    }
  })

  it("paints only the pairs under unknown: ''", () => {
    const display = makeRowDisplay(
      { rows: { colors: { a: '#00f' }, color: { scale: { unknown: '' } } } },
      { rows: OWN, shared: true },
    )
    expect(colorsOf(display)).toEqual({
      a: '#00f',
      b: '#0b0b0b',
      d: '#0d0d0d',
    })
  })
})

// The palette deals the rows.color field's values over the rows in source order,
// the listed values taking their range color.
describe('the row palette', () => {
  const makePalette = (configuration: Record<string, unknown> = {}) =>
    makeRowDisplay(configuration, { shared: true })

  it('deals the rows tableau10 in source order, a pinned row spending its turn', () => {
    const display = makePalette({ rows: { colors: { b: '#00f' } } })
    expect(colorsOf(display)).toEqual({ a: p(0), b: '#00f', c: p(2) })
  })

  it('deals by another row attribute, first seen first', () => {
    const display = makeRowDisplay({ rows: { color: 'group' } })
    expect(colorsOf(display)).toEqual({ a: p(0), b: p(1), c: p(0) })
  })

  // Observed, as a display's paint path observes it: an unobserved computed
  // deals again on every read.
  it('keeps its identity across a reorder, a focus and a relabel', () => {
    const display = makePalette()
    const stop = autorun(() => display.resolvedRowColors)
    const palette = display.resolvedRowColors
    display.setRowOrder([{ name: 'c' }, { name: 'b' }, { name: 'a' }])
    display.setRowFocus(['a'])
    display.applyRowEdits(
      display.arrangedRows.map(r => ({ ...r, label: r.name.toUpperCase() })),
    )
    expect(display.rowLabels).toEqual({ a: 'A', b: 'B', c: 'C' })
    expect(display.resolvedRowColors).toBe(palette)
    stop()
  })

  it('offers the attributes the rows carry, and previews a setting', () => {
    const display = makePalette()
    expect(display.rowColorFields).toEqual(['group'])
    const preview = display.dealtValueColorsFor({
      field: 'group',
      scale: { domain: ['y'], range: ['#abcdef'] },
    })
    expect(Object.fromEntries(preview)).toEqual({ x: p(0), y: '#abcdef' })
  })
})

// The dialog shows `rows.color` and the pins `rows.colors` and submits them;
// the rows carry only their order and labels.
describe('a dialog submit of the row colors', () => {
  const makeGrouped = (configuration: Record<string, unknown> = {}) =>
    makeRowDisplay(configuration, { shared: true })

  it('reads no color off the rows', () => {
    const display = makeGrouped({ rows: { color: 'group' } })
    const before = colorsOf(display)
    const [a, b, c] = display.arrangedRows
    display.applyRowEdits([a!, { ...b!, rowColor: '#123456' }, c!])
    expect(display.rowColorChoice).toBe('group')
    expect(colorsOf(display)).toEqual(before)
  })

  it("writes an attribute's colors as the dialog shows them", () => {
    const display = makeGrouped({ rows: { color: 'group' } })
    display.applyRowEdits(display.arrangedRows, {
      color: { field: 'group', scale: { domain: ['y'], range: ['#abcdef'] } },
    })
    expect(display.resolvedRowColors.get('b')).toBe('#abcdef')
    expect(display.resolvedRowColors.get('a')).toBe(p(0))
  })

  it("writes Each row's picks as the dialog shows them", () => {
    const display = makeGrouped({ rows: { color: 'group' } })
    display.applyRowEdits(display.arrangedRows, {
      color: { field: 'name' },
      colors: { b: '#123456' },
    })
    expect(display.rowColorChoice).toBe('name')
    expect(
      Object.fromEntries(pairedColorsOf(display.rowColorSetting.scale)),
    ).toEqual({ b: '#123456' })
    expect(getConf(display, ['rows', 'colors'])).toEqual({ b: '#123456' })
    expect(getConf(display, ['rows', 'color', 'scale', 'domain'])).toEqual([])
  })

  it("paints only the values an unknown: '' lists", () => {
    const display = makeGrouped({
      rows: {
        color: {
          field: 'group',
          scale: { domain: ['y'], range: ['#abcdef'], unknown: '' },
        },
      },
    })
    expect(display.rowColorChoice).toBe('group')
    expect(colorsOf(display)).toEqual({ b: '#abcdef' })
  })

  it('gives every value an unknown color the pairs leave out', () => {
    const display = makeGrouped({
      rows: { colors: { b: '#00f' }, color: { scale: { unknown: '#ccc' } } },
    })
    expect(display.rowColorChoice).toBe('name')
    expect(colorsOf(display)).toEqual({ a: '#ccc', b: '#00f', c: '#ccc' })
  })

  // None is rows.color alone: it colors no row but the pins.
  it('paints only the pins under None', () => {
    const display = makeGrouped()
    display.applyRowEdits(display.arrangedRows, {
      color: { field: 'name', scale: { unknown: '' } },
      colors: { b: '#123456' },
    })
    expect(display.rowColorChoice).toBe('')
    expect(colorsOf(display)).toEqual({ b: '#123456' })
  })

  it('None colors no row', () => {
    const display = makeGrouped({ rows: { colors: { b: '#00f' } } })
    expect(display.resolvedRowColors.size).toBe(3)
    display.applyRowEdits(display.arrangedRows, {
      color: { field: 'name', scale: { unknown: '' } },
      colors: {},
    })
    expect(display.rowColorChoice).toBe('')
    expect(display.resolvedRowColors.size).toBe(0)
  })

  it("a submit with no color object keeps an attribute's unknown: ''", () => {
    const listed = {
      field: 'group',
      scale: { domain: ['y'], range: ['#abcdef'], unknown: '' },
    }
    const display = makeGrouped({ rows: { color: listed } })
    display.applyRowEdits([...display.arrangedRows].reverse())
    expect(display.rowColorSetting).toEqual(listed)
    expect(display.rowColorChoice).toBe('group')
  })

  it("a submit with no color object keeps unknown: '#ccc'", () => {
    const display = makeGrouped({
      rows: { colors: { b: '#00f' }, color: { scale: { unknown: '#ccc' } } },
    })
    display.applyRowEdits(
      display.arrangedRows.map(r => ({ ...r, label: r.name.toUpperCase() })),
    )
    expect(display.rowColorSetting.scale.unknown).toBe('#ccc')
    expect(colorsOf(display)).toEqual({ a: '#ccc', b: '#00f', c: '#ccc' })
  })

  it('counts None as no custom arrangement, which a reset keeps', () => {
    const display = makeGrouped()
    display.applyRowEdits(display.arrangedRows, {
      color: { field: 'name', scale: { unknown: '' } },
    })
    expect(display.resolvedRowColors.size).toBe(0)
    expect(display.rowColorIsCustom).toBe(false)
    display.resetRowArrangement()
    expect(display.rowColorChoice).toBe('')
  })

  it('counts a pick under Each row as custom, and a reset deals the palette again', () => {
    const display = makeGrouped()
    display.applyRowEdits(display.arrangedRows, {
      colors: { b: '#123456' },
    })
    expect(display.rowColorIsCustom).toBe(false)
    expect(display.rowArrangementIsCustom).toBe(true)
    display.resetRowArrangement()
    expect(pairedColorsOf(display.rowColorSetting.scale).size).toBe(0)
    expect(display.resolvedRowColors.size).toBe(3)
  })

  it('counts a value recolor as custom, and a reset keeps the color by', () => {
    const display = makeGrouped()
    display.applyRowEdits(display.arrangedRows, {
      color: { field: 'group' },
    })
    expect(display.rowColorIsCustom).toBe(false)
    display.applyRowEdits(display.arrangedRows, {
      color: { field: 'group', scale: { domain: ['y'], range: ['#abcdef'] } },
    })
    expect(display.rowColorIsCustom).toBe(true)
    display.resetRowArrangement()
    expect(display.rowColorChoice).toBe('group')
    expect(display.resolvedRowColors.get('b')).toBe(p(1))
  })

  it('writes nothing on a submit that changes nothing', () => {
    const display = makeGrouped({
      rows: {
        color: { field: 'group', scale: { domain: ['y'], range: ['#abcdef'] } },
      },
    })
    const before = getSnapshot(display.configuration)
    display.applyRowEdits(display.arrangedRows, {
      color: { field: 'group', scale: { domain: ['y'], range: ['#abcdef'] } },
      colors: {},
    })
    expect(getSnapshot(display.configuration)).toBe(before)
  })
})

describe('a choice switch', () => {
  it("returns to an attribute with the config's value colors, the pin standing throughout", () => {
    const display = makeRowDisplay({ rows: { color: 'group' } })
    display.setRowColorChannel(
      withPair(display.rowColorChannel, 'y', '#abcdef'),
    )
    display.setRowColorPins(new Map([['a', '#123456']]))
    display.setRowColorChoice('letter')
    display.setRowColorChoice('')
    expect(display.resolvedRowColors.get('b')).toBeUndefined()
    expect(display.resolvedRowColors.get('a')).toBe('#123456')
    display.setRowColorChoice('group')
    expect(display.resolvedRowColors.get('b')).toBe(p(1))
    expect(display.resolvedRowColors.get('a')).toBe('#123456')
  })
})
