import {
  PAIR_DIRECTION_NUM,
  namesToBlock,
  readNameAt,
} from '@jbrowse/alignments-core'
import {
  SAM_FLAG_FIRST_IN_PAIR,
  SAM_FLAG_PAIRED,
  SAM_FLAG_REVERSE,
  SAM_FLAG_SECOND_IN_PAIR,
  SAM_FLAG_SUPPLEMENTARY,
} from '@jbrowse/cigar-utils'
import { setConf } from '@jbrowse/core/configuration'
import { createJBrowseTheme } from '@jbrowse/core/ui'
import { resolvePalette } from '@jbrowse/core/ui/palette'
import { SimpleFeature, getSession } from '@jbrowse/core/util'
import { moveSectionOnto } from '@jbrowse/display-kit/groupByMenu'
import { heldColorSlots } from '@jbrowse/display-kit/heldColorSlots'
import { sectionSortOf } from '@jbrowse/display-kit/sectionHost'
import {
  clickMenuItem,
  findMenuItem,
  hasMenuItem,
  menuSubItems,
} from '@jbrowse/display-test-utils'
import { getSnapshot } from '@jbrowse/mobx-state-tree'
import { autorun, getObserverTree } from 'mobx'

import {
  baseWorkerPileupData,
  junctionData,
  makePileupDataResult,
} from '../RenderAlignmentDataRPC/pileupData.fixture.ts'
import { arcSplitJunction } from '../features/junctions/supportingReads.ts'
import { LINKED_READ_LINE_MARK } from '../features/linkedReads/mark.ts'
import { arcSlotCategory } from '../shaders/palettes.ts'
import { linkedReadColorSlot } from '../shaders/slang/alignmentsUniforms.js.generated.ts'
import {
  DEFAULT_MIN_INTERCHROM_READS,
  DEFAULT_MIN_JUNCTION_READS,
  mergeFilter,
} from '../shared/alignmentsFilter.ts'
import { nextRefsToTable } from '../shared/readNextRefs.ts'
import { layerForTest } from '../shared/splitField.fixture.ts'
import { CHAIN_SPLIT_INV_LL, CHAIN_SUPP_PRESENT } from '../shared/types.ts'
import { READ_COLOR_CATEGORY_BY_INDEX } from './colorUtils.ts'
import { declaredLayerFilterState } from './dialogs/layerFilters.ts'
import { applyReadColorsByGroup } from './groupLayout.ts'
import { sectionRenderState } from './renderers/rendererTypes.ts'
import {
  bootAlignmentsDisplay,
  createTestAlignmentsDisplay,
  makeEmptyAlignmentsResult,
  makeEmptyPileupData,
} from './testUtils.ts'

import type { WorkerPileupData } from '../RenderAlignmentDataRPC/types.ts'
import type { HoveredJunction } from '../features/junctions/supportingReads.ts'
import type { ResolvedBlock } from '../shared/hitTestTypes.ts'
import type { BaseLayer } from '../shared/types.ts'
import type { ColorSlots } from '@jbrowse/core/util/colorScale'

// The block a right-click resolves. Only refName is read by the menu items
// under test, but the hit carries a whole block or none at all, so the cases
// build a whole one.
function makeContextMenuBlock(): ResolvedBlock {
  return {
    refName: 'ctgA',
    rpcData: {} as ResolvedBlock['rpcData'],
    bpRange: [0, 100],
    blockStartPx: 0,
    blockWidth: 100,
    reversed: false,
  }
}

// The span a staged payload stands over. Most cases stage payloads on a view
// displaying nothing, so the span is spelled here; index 1 is a second contig.
function region(displayedRegionIndex: number) {
  return {
    refName: displayedRegionIndex === 0 ? 'ctgA' : 'ctgB',
    start: 0,
    end: 10_000,
    assemblyName: 'volvox',
  }
}

// Builds a real LinearAlignmentsDisplay so the cross-feature coupling that
// lives in the model actions (not the menu handlers) is tested against the
// actual model rather than a mock that would just reimplement it.
// `withRegions` gives the view a displayed region, which is the only thing that
// makes it name an assembly (`assemblyNames` derives from them) — needed by
// anything resolving a refName against it. Off by default: most cases here
// exercise menu/action coupling that never looks at a region.

function createDisplay({
  withRegions = false,
  regions = withRegions
    ? [{ assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 50_000 }]
    : [],
}: {
  withRegions?: boolean
  regions?: ReturnType<typeof region>[]
} = {}) {
  console.warn = jest.fn()
  const { baseSession, mount } = bootAlignmentsDisplay()
  const Session = baseSession.volatile(() => ({
    // `call` is replaced per test by the cases that drive an RPC.
    rpcManager: {
      call: jest.fn(() => Promise.resolve(makeEmptyAlignmentsResult())),
    },
    // `themed` (and so `renderState`) derives from the session theme
    theme: createJBrowseTheme(),
    palette: resolvePalette(),
    // the feature-details lookup asks for the region's sequence adapter, and
    // reports a failed lookup through notify — hence no `sequence` here.
    // `getCanonicalRefName2` carries one alias because user-authored refName
    // text (the `sort` slot) is normalized through it, and a stub that
    // only ever answered identity could not tell a reader that normalizes
    // from one that doesn't. It reads `.toLowerCase()` off its argument for the
    // same kind of reason: the real one does, so anything but a string throws
    // out of it, and a stub that tolerated one would be green over a malformed
    // slot taking the display down.
    assemblyManager: {
      get: (name: string) =>
        name === 'volvox'
          ? {
              initialized: true,
              getCanonicalRefName2: (refName: string) =>
                refName.toLowerCase() === 'chra' ? 'ctgA' : refName,
              configuration: { sequence: undefined },
            }
          : undefined,
    },
    notify: jest.fn(),
    notifyError: jest.fn(),
  }))
  const { view, display } = mount(Session)
  // `renderState` reads `view.width`, which throws while volatileWidth is unset
  view.setWidth(800)
  if (regions.length > 0) {
    view.setDisplayedRegions(regions)
  }
  return display
}

// What the connectors in view paint, in the arc band's vocabulary.
function connectionCategories(display: {
  connectionColorTypes: Iterable<number>
}) {
  return [...display.connectionColorTypes]
    .map(ct => arcSlotCategory(linkedReadColorSlot(ct)))
    .toSorted()
}

describe('alignments display cross-feature coupling', () => {
  test('setShowJunctions leaves coverage alone', () => {
    const display = createDisplay()
    display.setShowCoverage(false)
    display.setShowJunctions(true)
    expect(display.showCoverage).toBe(false)
    expect(display.showJunctions).toBe(true)
  })

  // Without the band the arcs draw in their own strip, and the configured
  // placement returns with the band.
  test.each(['overlay', 'auto'] as const)(
    'junctions %s draws below while coverage is off, and its placement returns with it',
    placement => {
      const display = createDisplay()
      display.setJunctionsPlacement(placement)
      display.setShowCoverage(false)
      expect(display.showJunctions).toBe(true)
      expect(display.effectiveJunctionsPlacement).toBe('below')
      display.setShowCoverage(true)
      expect(display.effectiveJunctionsPlacement).toBe(placement)
    },
  )

  // The strip above coverage is already the arcs' own, so hiding the band
  // moves nothing.
  test('junctions above keeps its strip while coverage is off', () => {
    const display = createDisplay()
    display.setJunctionsPlacement('above')
    display.setShowCoverage(false)
    expect(display.effectiveJunctionsPlacement).toBe('above')
  })

  // The junctions ride with coverage, so a junctions toggle under the band
  // writes no fetch key; without it they ride with the arcs.
  test('the worker reads junctions while coverage or junctions shows', () => {
    const display = createDisplay()
    expect(display.rpcProps().junctions).toBe(true)
    display.setShowJunctions(false)
    expect(display.rpcProps().junctions).toBe(true)
    display.setShowCoverage(false)
    expect(display.rpcProps().junctions).toBe(false)
    display.setShowJunctions(true)
    expect(display.rpcProps().junctions).toBe(true)
  })

  // Each layer holds its own placement, so moving the read connections cannot
  // disturb junctions visibility.
  test('setReadConnectionsPlacement does not affect junctions visibility', () => {
    const display = createDisplay()
    display.setShowJunctions(true)

    display.setReadConnectionsPlacement('below')
    expect(display.showJunctions).toBe(true)
    expect(display.readConnectionsPlacement).toBe('below')

    display.setShowJunctions(false)
    display.setReadConnectionsPlacement('overlay')
    expect(display.showJunctions).toBe(false)
    expect(display.readConnectionsPlacement).toBe('overlay')
  })

  // One slot for both overlays: unset, each keeps its own default, and a
  // value the user picked carries across a switch.
  test('showOrdinaryPairs resolves per overlay until set', () => {
    const display = createDisplay()
    display.setDrawnReadConnections('link')
    expect(display.showOrdinaryPairs).toBe(true)
    display.setDrawnReadConnections('rule')
    expect(display.showOrdinaryPairs).toBe(false)

    display.setShowOrdinaryPairs(true)
    expect(display.showOrdinaryPairs).toBe(true)
    display.setDrawnReadConnections('link')
    expect(display.showOrdinaryPairs).toBe(true)

    display.setShowOrdinaryPairs(undefined)
    display.setDrawnReadConnections('rule')
    expect(display.showOrdinaryPairs).toBe(false)
  })

  test('a toggle back to the default leaves each overlay its own default', () => {
    const display = createDisplay()
    display.setDrawnReadConnections('link')
    display.setShowOrdinaryPairs(false)
    display.setShowOrdinaryPairs(true)
    display.setDrawnReadConnections('rule')
    expect(display.showOrdinaryPairs).toBe(false)

    display.setShowOrdinaryPairs(true)
    display.setShowOrdinaryPairs(false)
    display.setDrawnReadConnections('link')
    expect(display.showOrdinaryPairs).toBe(true)
  })
})

// Color by used to also manage a discovered-value map: clear it when
// the field changed, and NOT clear it when the radio already showing was
// re-picked, since that refetches nothing and an emptied map left the legend
// blank until the next pan. Both rules went with the map; a value's color is
// now dealt into the session's held slots (`colorTagUtils.test.ts`). What has
// to survive is that re-picking the field in use is still inert.
describe('colorByField', () => {
  test('re-picking the field in use changes nothing', () => {
    const display = createDisplay()
    display.colorByField('mateRefName')
    const before = display.readColorContext

    display.colorByField('mateRefName')
    expect(display.readColorContext).toStrictEqual(before)
  })

  test('a different field reaches the bake', () => {
    const display = createDisplay()
    display.colorByField('tags.HP')
    const before = display.readColorContext

    display.colorByField('tags.RG')
    expect(display.readColorContext).not.toStrictEqual(before)
  })
})

// The feature display's rule too (groupBySections.test.ts)
describe('Group by without its color', () => {
  test('regrouping keeps a color by the field left, None clears it', () => {
    const display = createDisplay()
    display.applyGroupBy('tags.HP', true)
    expect(display.colorField).toBe('tags.HP')
    display.applyGroupBy('tags.RG', false)
    expect(display.facet?.field).toBe('tags.RG')
    expect(display.colorField).toBe('tags.HP')
    display.applyGroupBy('tags.HP', false)
    display.applyGroupBy('tags.HP', true)
    display.applyGroupBy(undefined, false)
    expect(display.facet).toBeUndefined()
    expect(display.colorField).toBeUndefined()
  })
})

describe('colorKeyTitle', () => {
  test("a preset field's title heads the key until one is written", () => {
    const display = createDisplay()
    display.applyPlot({ encoding: { color: { field: 'mapq' } } })
    expect(display.colorKeyTitle).toBe('Mapping quality')
    expect(display.colorScales.map(s => s.title)).toContain('Mapping quality')

    display.applyPlot({
      encoding: { color: { field: 'mapq', legend: { title: 'MAPQ' } } },
    })
    expect(display.colorKeyTitle).toBe('MAPQ')

    display.applyPlot({
      encoding: { color: { field: 'mapq', scale: { type: 'linear' } } },
    })
    expect(display.colorKeyTitle).toBeUndefined()
  })
})

// The facet stacks the confident reads first, and the key lists its bins the
// same way unless the color turns it round.
describe('colorKeyDescending', () => {
  function binLabels(display: ReturnType<typeof createDisplay>) {
    return display
      .legendItems(display.themed.colors)
      .map(item => item.label)
      .filter(label => label.includes('MAPQ') || label.includes('tags.NM'))
  }

  test("mapq's key lists 30+ first until the color says otherwise", () => {
    const display = createDisplay()
    display.applyPlot({ encoding: { color: { field: 'mapq' } } })
    expect(binLabels(display)[0]).toBe('MAPQ 30+ (high confidence)')

    display.applyPlot({
      encoding: { color: { field: 'mapq', legend: { descending: false } } },
    })
    expect(binLabels(display)[0]).toBe('MAPQ 0 (multi-mapping)')
  })

  test('a threshold over a tag keys highest first where written', () => {
    const display = createDisplay()
    display.applyPlot({
      encoding: {
        color: {
          field: 'tags.NM',
          scale: { type: 'threshold', domain: ['1', '5'] },
        },
      },
    })
    expect(binLabels(display)).toEqual([
      'tags.NM < 1',
      'tags.NM 1 – 5',
      'tags.NM ≥ 5',
    ])

    display.applyPlot({
      encoding: {
        color: {
          field: 'tags.NM',
          scale: { type: 'threshold', domain: ['1', '5'] },
          legend: { descending: true },
        },
      },
    })
    expect(binLabels(display)[0]).toBe('tags.NM ≥ 5')
  })

  test('turning the key round re-bakes no read', () => {
    const display = createDisplay()
    display.applyPlot({ encoding: { color: { field: 'mapq' } } })
    const before = display.readColorContext
    setConf(display, ['encoding', 'color', 'legend', 'descending'], false)
    expect(display.colorKeyDescending).toBe(false)
    expect(display.readColorContext).toBe(before)
  })
})

describe('keySectionOrder', () => {
  test('a facet on the color field hands the key its section order', () => {
    const display = createDisplay()
    display.colorByField('tags.HP')
    expect(display.keySectionOrder).toBeUndefined()

    display.applyPlot({ facet: { field: 'tags.HP', sort: ['2'] } })
    expect(['1', '2'].sort(display.keySectionOrder)).toEqual(['2', '1'])

    display.applyPlot({ facet: { field: 'tags.RG', sort: [] } })
    expect(display.keySectionOrder).toBeUndefined()
  })

  test("a mapq facet's bins order no key of raw MAPQs", () => {
    const display = createDisplay()
    display.applyPlot({
      encoding: { color: { field: 'mapq', scale: { type: 'ordinal' } } },
      facet: { field: 'mapq' },
    })
    expect(display.keySectionOrder).toBeUndefined()
  })
})

// The linked view paints the plain fill by insert size and orientation by
// derivation (ADR-292), so a config writing `unit: 'chain'` alone paints as the
// menu toggle does, and the toggle writes no color.
describe('the linked view derives its read fill', () => {
  test('a config-written linked view paints the plain fill by insert size and orientation', () => {
    const display = createDisplay()
    setConf(display, 'unit', 'chain')
    expect(display.writtenColor).toEqual({})
    expect(display.colorField).toBe('insertSizeAndOrientation')
    expect(display.readColorContext.colorField).toBe('insertSizeAndOrientation')
  })

  test('a written color field paints in the linked view', () => {
    const display = createDisplay()
    display.colorByField('strand')
    setConf(display, 'unit', 'chain')
    expect(display.colorField).toBe('strand')
  })

  test.each(['modifications', 'baseQuality'] as const)(
    'under the %s layer the linked view keeps the plain backdrop',
    field => {
      const display = createDisplay()
      display.setBases({ show: true, field })
      setConf(display, 'unit', 'chain')
      expect(display.colorField).toBeUndefined()
      expect(display.paintsPlainFill).toBe(false)
    },
  )

  test('the pileup keeps the plain fill', () => {
    const display = createDisplay()
    expect(display.unit).toBe('read')
    expect(display.colorField).toBeUndefined()
    expect(display.paintsPlainFill).toBe(true)
  })

  test('the menu toggle writes no color either way', () => {
    const display = createDisplay()
    display.setUnit('chain')
    expect(display.writtenColor).toEqual({})
    expect(display.colorField).toBe('insertSizeAndOrientation')
    display.setUnit('read')
    expect(display.writtenColor).toEqual({})
    expect(display.colorField).toBeUndefined()
  })

  test('a solid color returns on leaving the linked view', () => {
    const display = createDisplay()
    display.setColorValue('#ff0000')
    display.setUnit('chain')
    expect(display.colorField).toBe('insertSizeAndOrientation')
    expect(display.writtenColor).toEqual({ value: '#ff0000' })
    display.setUnit('read')
    expect(display.colorField).toBeUndefined()
    expect(display.writtenColor).toEqual({ value: '#ff0000' })
  })

  // A session saved by the toggle before ADR-292 carries the color it wrote
  test('leaving the linked view drops a written insert size and orientation', () => {
    const display = createDisplay()
    setConf(display, 'unit', 'chain')
    display.colorByField('insertSizeAndOrientation')
    display.setUnit('read')
    expect(display.colorField).toBeUndefined()
  })

  // A first-of-pair strand fill is the usual stranded RNA-seq pileup, picked
  // with pairs off; a trip through pairs used to reset it to normal
  test('a trip through pairs keeps any other paired-end fill', () => {
    const display = createDisplay()
    display.colorByField('firstOfPairStrand')

    display.setUnit('chain')
    display.setUnit('read')
    expect(display.colorField).toBe('firstOfPairStrand')
  })

  test('leaving pairs preserves an explicit non-pairing color field', () => {
    const display = createDisplay()
    display.setUnit('chain')
    display.colorByField('tags.HP')

    display.setUnit('read')
    expect(display.unit).toBe('read')
    expect(display.colorField).toBe('tags.HP')
  })
})

// Sort and the read SIZE rows act only on the pileup rows, so they grey out
// (with a tip) when the pileup band is hidden — mirrors the disabled
// band-options pattern. Group-by and filters are NOT gated: both still affect
// the coverage band when the pileup is off.
describe('pileup-only menus grey out when the pileup is hidden', () => {
  test('Sort by is enabled with the pileup shown, disabled when hidden', () => {
    const display = createDisplay()
    display.setShowPileup(true)
    expect(
      findMenuItem(display.trackMenuItems(), 'Sort by')?.disabled,
    ).toBeFalsy()

    display.setShowPileup(false)
    const item = findMenuItem(display.trackMenuItems(), 'Sort by')
    expect(item?.disabled).toBe(true)
    expect(item?.disabledHelpText).toBeTruthy()
  })

  // Every Read height row needs rows to act on, and so does the Track height
  // mode: with the pileup off the bands fill the track's height in every mode,
  // so the mode greys out and the row cap leaves "Advanced".
  test('Read height and the Track height mode grey out with the pileup hidden', () => {
    const display = createDisplay()
    display.setShowPileup(true)
    expect(
      findMenuItem(display.trackMenuItems(), 'Read height')?.disabled,
    ).toBeFalsy()

    display.setShowPileup(false)
    const item = findMenuItem(display.trackMenuItems(), 'Read height')
    expect(item?.disabled).toBe(true)
    expect(item?.disabledHelpText).toBeTruthy()
    const advanced = menuSubItems(display.trackMenuItems(), 'Advanced')
    const trackHeight = findMenuItem(advanced, 'Track height')
    expect(trackHeight?.disabled).toBe(true)
    expect(trackHeight?.disabledHelpText).toBeTruthy()
    expect(hasMenuItem(advanced, 'Max layout height')).toBe(false)
  })

  test.each(['Group by', 'Filter by'])(
    '%s stays enabled with the pileup hidden (still affects coverage)',
    label => {
      const display = createDisplay()
      display.setShowPileup(false)
      expect(
        findMenuItem(display.trackMenuItems(), label)?.disabled,
      ).toBeFalsy()
    },
  )
})

// Each submenu holds one kind of row: a long list is hard to scan when the rows
// aren't alike, not when there are many. The row cap is an action, so it sits
// in "Advanced" with the other rarely changed sizing control.
describe('the row cap sits with the other sizing controls', () => {
  test('"Advanced" offers it and "Show" and "Read height" do not', () => {
    const display = createDisplay()
    const items = display.trackMenuItems()
    for (const menu of ['Show', 'Read height']) {
      expect(hasMenuItem(menuSubItems(items, menu), 'Max layout height')).toBe(
        false,
      )
    }
    expect(
      hasMenuItem(menuSubItems(items, 'Advanced'), 'Max layout height'),
    ).toBe(true)
  })

  test('"Show" is checkboxes end to end', () => {
    const display = createDisplay()
    const show = menuSubItems(display.trackMenuItems(), 'Show')
    expect(show.length).toBeGreaterThan(0)
    expect(show.map(i => i.type)).toEqual(show.map(() => 'checkbox'))
  })
})

// `sortLayout` gates the sort on its `refName` matching the loaded
// regions' own refName, which is canonical. The center-line menu writes a
// canonical one (it reads the view's region), but this is a config slot, so a
// config or session spec writes whatever the author typed. Unnormalized, an
// aliased spec leaves the reads unsorted with the menu still showing the sort
// as active — no error, and assembly-dependent, so it works on one config and
// not the next.
describe('sort refName normalization', () => {
  // The assembly is resolved off the VIEW, which names one only once it has
  // regions — so a display whose view is still empty reads the slot back raw.
  // That is the same window in which nothing has been laid out to sort.
  test('an aliased refName resolves to the canonical one', () => {
    const display = createDisplay({ withRegions: true })
    // 'chrA' is the test assembly's alias for the canonical 'ctgA'
    display.setSort({
      field: 'base',
      pos: 100,
      refName: 'chrA',
    })

    expect(display.sortColumn?.refName).toBe('ctgA')
    // everything else on the slot rides through untouched
    expect(display.sortColumn?.pos).toBe(100)
    expect(display.sortColumn?.field).toBe('base')
  })

  // A config or session spec can write half a column sort. A column is a refName AND a position, so either half missing is no sort — and
  // the refName half has to be answered here, because normalizing it instead
  // threw a TypeError out of a getter the fetch autorun and the render both
  // read, replacing the whole track with an error over a typo in a spec.
  test.each([
    ['refName', { field: 'base', pos: 100 }],
    ['pos', { field: 'base', refName: 'ctgA' }],
  ])('a slot naming no %s is no sort, not a throw', (_half, slot) => {
    const display = createDisplay({ withRegions: true })
    // Cast because this is the one writer the action's signature can't
    // describe: a config or session spec can put half a sort in the slot, and
    // that is exactly the input under test.
    display.setSort(slot as Parameters<typeof display.setSort>[0])

    expect(display.sortColumn).toBeUndefined()
  })

  test('a canonical refName is left alone, and no sort stays undefined', () => {
    const display = createDisplay({ withRegions: true })
    expect(display.sortColumn).toBeUndefined()

    display.setSort({
      field: 'base',
      pos: 100,
      refName: 'ctgA',
    })
    expect(display.sortColumn?.refName).toBe('ctgA')
  })
})

// Chain layout is handed no `sort` — its rows
// are chains — so every ordering control has to curate itself out the way
// `canCollapseSections` already does, or a sort is a silent no-op (and a tag
// sort refetches the region for values nothing reads).
describe('ordering controls in chain mode', () => {
  test('"Sort by" greys out, naming chain mode as the reason', () => {
    const display = createDisplay()
    display.setUnit('read')
    expect(display.canSortReads).toBe(true)

    display.setUnit('chain')
    expect(display.canSortReads).toBe(false)
    const item = findMenuItem(display.trackMenuItems(), 'Sort by')
    expect(item?.disabled).toBe(true)
    expect(item?.disabledHelpText).toMatch(
      /View as pairs\/link supplementary alignments/,
    )
  })

  test('the context menu drops its position-anchored sorts too', () => {
    const display = createDisplay()
    display.openContextMenu({
      clientX: 0,
      clientY: 0,
      hit: { block: makeContextMenuBlock(), genomicPos: 50 },
      featureId: 'read1',
    })
    expect(hasMenuItem(display.contextMenuItems(), 'Sort by')).toBe(true)

    display.setUnit('chain')
    expect(hasMenuItem(display.contextMenuItems(), 'Sort by')).toBe(false)
    // the rest of the menu is untouched — only the ordering rows go
    expect(
      hasMenuItem(display.contextMenuItems(), 'Open feature details'),
    ).toBe(true)
  })

  test("a connector's menu is its read's, with no column to sort on", () => {
    const display = createDisplay()
    display.openContextMenu({ clientX: 0, clientY: 0, featureId: 'read1' })
    expect(
      hasMenuItem(display.contextMenuItems(), 'Open feature details'),
    ).toBe(true)
    expect(hasMenuItem(display.contextMenuItems(), 'Sort by')).toBe(false)
  })

  // `rpcProps()` is the fetch cache key (through `settingsFetchInputs`), so
  // anything in it that nothing then reads buys a refetch for nothing. Chain
  // layout reads neither soft clipping nor the sort tag.
  test('the sort tag leaves the fetch key when chain mode drops it', () => {
    const display = createDisplay()
    display.setSort({
      field: 'tags.HP',
      pos: 50,
      refName: 'ctgA',
    })
    expect(display.rpcProps().sortTag).toBe('HP')

    display.setUnit('chain')
    expect(display.rpcProps().sortTag).toBeUndefined()
  })

  test('a sort the fetched arrays answer leaves the fetch key alone', () => {
    const display = createDisplay()
    const fetchKey = JSON.stringify(display.rpcProps())
    for (const field of ['base', 'mapq', 'insertion'] as const) {
      display.setSort({ field, pos: 50, refName: 'ctgA', within: 10 })
      expect(JSON.stringify(display.rpcProps())).toBe(fetchKey)
    }
    display.setSort('svSignal')
    expect(JSON.stringify(display.rpcProps())).toBe(fetchKey)
    display.setSort({ field: 'tags.HP', pos: 50, refName: 'ctgA' })
    const tagKey = JSON.stringify(display.rpcProps())
    display.setSort({ field: 'tags.HP', pos: 900, refName: 'ctgA' })
    expect(JSON.stringify(display.rpcProps())).toBe(tagKey)
  })

  // Chain mode degrades a per-read grouping to none (`facetForUnit`), so it
  // has to leave the key too. The menu won't offer one in chain mode, but a
  // session or the settings editor can hold one — and then clearing or
  // changing it dropped every fetched region to re-read byte-identical data.
  test('a per-read grouping leaves the fetch key when chain mode drops it', () => {
    const display = createDisplay()
    display.facetByField('strand')
    expect(display.rpcProps().facet).toEqual({ field: 'strand' })

    display.setUnit('chain')
    expect(display.rpcProps().facet).toBeUndefined()

    // a chain-groupable dimension still reaches the worker, keeping chains whole
    display.facetByField('tags.HP')
    expect(display.rpcProps().facet).toEqual({
      field: 'tags.HP',
      unit: 'chain',
    })
  })

  // The collapse is the same shape of no-op, and the one you can arrive at with
  // the slot already on: tick it under a chain-consistent grouping, then switch
  // to linked reads. The menu row goes with `canCollapseSections`, so from
  // there it can't be unticked — and `collapseSections` has to answer "is the
  // collapse IN EFFECT", since the layout lays chains out as true stacks
  // whatever the slot says and the label chip words its height button off this.
  test('the collapse stops being in effect when chain mode starts', () => {
    const display = createDisplay()
    display.facetByField('tags.HP')
    display.setCollapseSections(true)
    expect(display.collapseSections).toBe(true)
    expect(display.canCollapseSections).toBe(true)
    expect(
      hasMenuItem(display.trackMenuItems(), 'Show groups as one row'),
    ).toBe(true)

    display.setUnit('chain')
    // the grouping survives — `tag` is chain-consistent — so this is the
    // collapse alone stepping aside, not the whole grouping degrading
    expect(display.prefersOffset).toBe(true)
    expect(display.canCollapseSections).toBe(false)
    expect(display.collapseSections).toBe(false)
    expect(
      hasMenuItem(display.trackMenuItems(), 'Show groups as one row'),
    ).toBe(false)
  })

  test('toggling soft clipping in chain mode leaves the fetch key alone', () => {
    const display = createDisplay()
    display.setUnit('chain')
    const before = JSON.stringify(display.rpcProps())

    display.setShowSoftClips(true)
    expect(display.showSoftClips).toBe(true)
    expect(display.rpcProps().showSoftClips).toBe(false)
    expect(JSON.stringify(display.rpcProps())).toBe(before)

    // ...and it is a real fetch input again the moment the mode is left
    display.setUnit('read')
    expect(display.rpcProps().showSoftClips).toBe(true)
  })
})

// The worker knows no chains: chain identity is joined on the main thread, so
// the mode toggle is a relayout of data already in hand.
describe('chain mode is a main-thread tier', () => {
  const first = SAM_FLAG_PAIRED | SAM_FLAG_FIRST_IN_PAIR
  const second = SAM_FLAG_PAIRED | SAM_FLAG_SECOND_IN_PAIR

  // Two overlapping mates of one fragment: stacked in pileup, one row as a chain.
  function matesDisplay() {
    const display = createDisplay()
    display.setRpcData(
      0,
      {
        groups: [
          {
            key: '',
            label: '',
            data: {
              ...baseWorkerPileupData(2),
              ...namesToBlock(['frag', 'frag']),
              readPositions: new Uint32Array([100, 200, 150, 250]),
              readFlags: new Uint16Array([first, second]),
              readStrands: new Int8Array([1, -1]),
              segmentPositions: new Uint32Array([100, 200, 150, 250]),
              segmentReadIndices: new Uint32Array([0, 1]),
            },
          },
        ],
      },
      region(0),
    )
    return display
  }

  const laidOut = (display: ReturnType<typeof matesDisplay>) =>
    display.laidOutByGroup.get('')!.get(0)!
  const rows = (display: ReturnType<typeof matesDisplay>) => [
    ...laidOut(display).readYs,
  ]

  test('toggling pairs ungrouped refetches nothing and lays chains out at once', () => {
    const display = matesDisplay()
    const fetchKey = JSON.stringify(display.rpcProps())
    expect(rows(display)).toEqual([0, 1])
    expect(display.rawDataByGroup.get('')!.get(0)!).not.toHaveProperty(
      'readChainIndices',
    )

    display.setUnit('chain')
    expect(JSON.stringify(display.rpcProps())).toBe(fetchKey)
    expect(display.rpcDataMap.size).toBe(1)
    expect(rows(display)).toEqual([0, 0])
    expect([...laidOut(display).linkedReadLinePositions]).toHaveLength(2)
    expect(display.readIdsByChainName.get('frag')).toEqual(['id0', 'id1'])

    display.setUnit('read')
    expect(rows(display)).toEqual([0, 1])
    expect(display.readIdsByChainName.size).toBe(0)
  })

  test('a right-click keeps lighting the chain the hover lit', () => {
    const display = matesDisplay()
    display.setUnit('chain')
    display.setHoverState({
      overCigarItem: true,
      featureIdUnderMouse: 'id0',
      mouseoverExtraInformation: undefined,
    })
    const chain = { ids: ['id0', 'id1'], strong: true }
    expect(display.hoverReads).toEqual(chain)

    display.openContextMenu({ clientX: 0, clientY: 0, featureId: 'id0' })
    expect(display.hoverReads).toEqual(chain)

    display.closeContextMenu()
    display.setUnit('read')
    display.openContextMenu({ clientX: 0, clientY: 0, featureId: 'id0' })
    expect(display.hoverReads).toEqual({ ids: ['id0'], strong: false })
  })

  test("a connector's hover lights its ends, or their chain in chain mode", () => {
    const display = matesDisplay()
    const hoverConnector = () => {
      display.setHoverState({
        overCigarItem: true,
        featureIdUnderMouse: undefined,
        mouseoverExtraInformation: undefined,
        hoveredConnectorReadIds: ['id1', 'other'],
      })
    }
    hoverConnector()
    expect(display.hoverReads).toEqual({ ids: ['id1', 'other'], strong: false })
    display.setUnit('chain')
    hoverConnector()
    expect(display.hoverReads).toEqual({ ids: ['id0', 'id1'], strong: true })
  })

  test('the toggle leaves the chain-free tier alone', () => {
    const display = matesDisplay()
    const raw = display.rawDataByGroup
    display.setUnit('chain')
    expect(display.rawDataByGroup).toBe(raw)
  })

  test('a facet in effect sends the chain as the unit it keeps whole', () => {
    const display = matesDisplay()
    display.facetByField('tags.HP')
    const fetchKey = JSON.stringify(display.rpcProps())

    display.setUnit('chain')
    expect(JSON.stringify(display.rpcProps())).not.toBe(fetchKey)
    expect(display.rpcProps().facet).toEqual({
      field: 'tags.HP',
      unit: 'chain',
    })
  })
})

// Chain layout joins its reads with connectors whether or not "Pileup
// connectors" is ticked; that setting governs read layout alone.
describe('chain connectors', () => {
  test('chain mode draws the connectors', () => {
    const display = createDisplay()
    expect(display.drawsConnectors).toBe(false)

    display.setUnit('chain')
    expect(display.drawsConnectors).toBe(true)
  })

  test('chain mode turns the linked-read lines on with pileup connectors unticked', () => {
    const display = createDisplay()
    display.setShowConnectors(false)
    display.setUnit('chain')
    expect(display.showConnectors).toBe(false)
    const state = display.renderState
    expect(
      LINKED_READ_LINE_MARK.enabled?.(
        sectionRenderState(state, state.sections[0]!),
      ),
    ).toBe(true)
  })

  test('ticking curved connectors draws them in either unit', () => {
    const display = createDisplay()
    display.setShowConnectors(true)
    expect(display.drawsConnectors).toBe(true)

    display.setUnit('chain')
    expect(display.drawsConnectors).toBe(true)
  })
})

// In pileup layout a normal pair's connector is the straight-line pass's and a
// discordant pair's is the overlay's curve.
describe('curved connectors', () => {
  const first = SAM_FLAG_PAIRED | SAM_FLAG_FIRST_IN_PAIR
  const second = SAM_FLAG_PAIRED | SAM_FLAG_SECOND_IN_PAIR

  function connectorDisplay() {
    const display = createDisplay({ withRegions: true })
    display.setShowConnectors(true)
    display.setRpcData(
      0,
      {
        groups: [
          {
            key: '',
            label: '',
            data: {
              ...baseWorkerPileupData(4),
              ...namesToBlock(['normal', 'normal', 'outward', 'outward']),
              readPositions: new Uint32Array([
                100, 200, 400, 500, 1000, 1100, 1400, 1500,
              ]),
              readFlags: new Uint16Array([first, second, first, second]),
              readStrands: new Int8Array([1, -1, -1, 1]),
              readPairOrientations: new Uint8Array([
                PAIR_DIRECTION_NUM.LR,
                PAIR_DIRECTION_NUM.LR,
                PAIR_DIRECTION_NUM.RL,
                PAIR_DIRECTION_NUM.RL,
              ]),
            },
          },
        ],
      },
      region(0),
    )
    display.view.setNewView(5, 0)
    return display
  }

  test('one walk answers both passes, and a band resize or a recolor reuses it', () => {
    const display = connectorDisplay()
    const dispose = autorun(() => display.connectorPairSections)
    const connectors = display.connectorsByGroup
    expect(connectors.get('')?.overlayPairs).toHaveLength(1)
    expect(connectors.get('')?.lines.get(0)?.numLinkedReadLines).toBe(1)

    display.setCoverageHeight(display.coverageHeight + 20)
    display.colorByField('strand')
    expect(display.connectorsByGroup).toBe(connectors)
    dispose()
  })

  test('a curved-connector toggle keeps the layout and the colors', () => {
    const display = connectorDisplay()
    const dispose = autorun(() => display.laidOutByGroup)
    const layout = display.laidOutByGroupUncolored
    const colored = display.laidOutByGroupColored
    expect(display.laidOutByGroup.get('')?.get(0)?.numLinkedReadLines).toBe(1)

    display.setShowConnectors(false)
    expect(display.laidOutByGroupUncolored).toBe(layout)
    expect(display.laidOutByGroupColored).toBe(colored)
    expect(display.laidOutByGroup.get('')?.get(0)?.numLinkedReadLines).toBe(0)
    dispose()
  })

  test('chain layout draws its connectors whatever the pileup connectors setting says', () => {
    const display = connectorDisplay()
    display.setShowConnectors(false)
    expect(display.drawsConnectors).toBe(false)

    display.setUnit('chain')
    expect(display.drawsConnectors).toBe(true)
    expect(display.connectorsByGroup.get('')?.overlayPairs).toHaveLength(1)
    expect(display.laidOutByGroup.get('')!.get(0)!.numLinkedReadLines).toBe(1)
  })

  test('a lane collapsed to its coverage draws no straight lines and keys none', () => {
    const display = connectorDisplay()
    display.setShowLegend(true)
    display.facetByField('tags.HP')
    display.toggleGroupCollapsed('')
    // A lane laying out no rows resolves no connector at all.
    expect(display.connectorsByGroup.has('')).toBe(false)
    expect(connectionCategories(display)).toEqual([])
  })

  test.each(['read', 'chain'] as const)(
    'a hidden pileup draws and keys no connectors in %s layout',
    unit => {
      const display = connectorDisplay()
      display.setShowLegend(true)
      display.setUnit(unit)
      expect(display.connectorPairSections).toHaveLength(1)
      expect(connectionCategories(display)).not.toEqual([])

      display.setShowPileup(false)
      expect(display.drawsConnectors).toBe(false)
      expect(display.connectorPairSections).toHaveLength(0)
      expect(display.laidOutByGroup.get('')!.get(0)!.numLinkedReadLines).toBe(0)
      expect(connectionCategories(display)).toEqual([])
    },
  )

  // `del` jumps forward across a deletion and `dup` back over a duplication
  test('chain layout keeps a deletion junction straight and a duplication a loop', () => {
    const display = createDisplay({ withRegions: true })
    display.setRpcData(
      0,
      {
        groups: [
          {
            key: '',
            label: '',
            data: {
              ...baseWorkerPileupData(4),
              ...namesToBlock(['del', 'del', 'dup', 'dup']),
              readPositions: new Uint32Array([
                100, 200, 300, 400, 1300, 1600, 1200, 1500,
              ]),
              readFlags: new Uint16Array([
                0,
                SAM_FLAG_SUPPLEMENTARY,
                0,
                SAM_FLAG_SUPPLEMENTARY,
              ]),
              readStrands: new Int8Array([1, 1, 1, 1]),
            },
          },
        ],
      },
      region(0),
    )
    display.setShowConnectors(true)
    display.setUnit('chain')

    const connectors = display.connectorsByGroup.get('')!
    const lines = connectors.lines.get(0)!
    expect(lines.numLinkedReadLines).toBe(1)
    expect([...lines.linkedReadLinePositions]).toEqual([200, 300])
    expect(lines.linkedReadLineYs[0]).toBe(lines.linkedReadLineYs[1])
    expect(connectors.overlayPairs.map(p => p.c.mapsBack)).toEqual([true])
  })

  test('chain layout curves a deletion junction across two displayed regions', () => {
    const display = createDisplay()
    const spans = [0, 2000].map(start => ({
      assemblyName: 'volvox',
      refName: 'ctgA',
      start,
      end: start + 1000,
    }))
    display.view.setDisplayedRegions(spans)
    for (const [i, span] of spans.entries()) {
      display.setRpcData(
        i,
        {
          groups: [
            {
              key: '',
              label: '',
              data: {
                ...baseWorkerPileupData(1),
                ...namesToBlock(['del']),
                readKeys: [`del-${i}`],
                readPositions: new Uint32Array([
                  span.start + 100,
                  span.start + 200,
                ]),
                readFlags: new Uint16Array([
                  i === 0 ? 0 : SAM_FLAG_SUPPLEMENTARY,
                ]),
                readStrands: new Int8Array([1]),
              },
            },
          ],
        },
        span,
      )
    }
    display.setShowConnectors(true)
    display.setUnit('chain')

    const connectors = display.connectorsByGroup.get('')!
    expect(connectors.lines.size).toBe(0)
    expect(
      connectors.overlayPairs.map(({ e1, e2 }) => [
        e1.displayedRegionIndex,
        e2.displayedRegionIndex,
      ]),
    ).toEqual([[0, 1]])
  })

  // The `connection` filter fields reach the connectors with the arc band off, the
  // inter-chromosomal floor included: a lone pair across two contigs gathers
  // one read at its breakpoint, under the default floor of 2, and two pairs
  // meeting at one gather two
  test('the connection filter fields decide the connectors with the arc band off', () => {
    const display = createDisplay()
    display.view.setDisplayedRegions([
      { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 10_000 },
      { assemblyName: 'volvox', refName: 'ctgB', start: 0, end: 10_000 },
    ])
    display.setShowConnectors(true)
    // `a` and `b` meet at one breakpoint from two lanes, so only the band's
    // pooled count clears the floor for them; `lone` stands apart
    const lane = (
      key: string,
      i: number,
      reads: { name: string; start: number }[],
    ) => ({
      key,
      label: key,
      data: {
        ...baseWorkerPileupData(reads.length),
        ...namesToBlock(reads.map(r => r.name)),
        readKeys: reads.map(r => `${r.name}-${i}`),
        readPositions: Uint32Array.from(
          reads.flatMap(r => [r.start, r.start + 100]),
        ),
        readFlags: new Uint16Array(reads.length).fill(i === 0 ? first : second),
        readStrands: new Int8Array(reads.length).fill(1),
        readInterchrom: new Uint8Array(reads.length).fill(1),
      },
    })
    display.setRpcData(
      0,
      {
        groups: [
          lane('x', 0, [
            { name: 'a', start: 100 },
            { name: 'lone', start: 5000 },
          ]),
          lane('y', 0, [{ name: 'b', start: 300 }]),
        ],
      },
      region(0),
    )
    display.setRpcData(
      1,
      {
        groups: [
          lane('x', 1, [
            { name: 'a', start: 9000 },
            { name: 'lone', start: 2000 },
          ]),
          lane('y', 1, [{ name: 'b', start: 9200 }]),
        ],
      },
      region(1),
    )
    const drawn = () =>
      [...display.connectorsByGroup.values()]
        .flatMap(c => c.overlayPairs)
        .map(({ e1 }) => readNameAt(e1.data, e1.readIdx))
        .toSorted()
    expect(display.drawnReadConnections).toBe('off')
    expect(drawn()).toEqual(['a', 'b'])

    display.setConnectionFilter({ minInterchromReads: 1 })
    expect(drawn()).toEqual(['a', 'b', 'lone'])

    display.setConnectionFilter({ interchrom: 'exclude' })
    expect(drawn()).toEqual([])
  })

  test('a connection category no connector is in drops every connector', () => {
    const display = connectorDisplay()
    display.setConnectionFilter({ offscreenMates: 'only' })
    expect(display.connectorsByGroup.get('')?.overlayPairs).toHaveLength(0)
    expect(display.connectorsByGroup.get('')?.lines.size).toBe(0)

    display.setConnectionFilter({ offscreenMates: 'exclude' })
    expect(display.connectorsByGroup.get('')?.overlayPairs).toHaveLength(1)
  })

  test("the key names the straight lines' color as well as the curves'", () => {
    const display = connectorDisplay()
    display.setShowLegend(true)
    expect(connectionCategories(display)).toEqual(['normalInsert', 'pairRL'])
  })

  test('the key names only the connectors on screen once the view settles', () => {
    const display = connectorDisplay()
    display.setShowLegend(true)
    display.view.setNewView(1, 0)
    expect(connectionCategories(display)).toEqual(['normalInsert'])
    display.view.setNewView(1, 900)
    expect(connectionCategories(display)).toEqual(['pairRL'])
  })
})

// The read categories drop reads in the worker, so they are filters and live
// under "Filter by" — not "Show", which is now layers only, and not "Read
// connections". Their old home is the regression this pins.
describe('read categories + filter submenu', () => {
  test('the categories are under "Filter by", not "Show"', () => {
    const display = createDisplay()
    const items = display.trackMenuItems()
    const filters = menuSubItems(items, 'Filter by')
    for (const noun of ['SV evidence', 'Split reads', 'Spliced reads']) {
      expect(hasMenuItem(filters, noun)).toBe(true)
    }

    const show = menuSubItems(items, 'Show')
    expect(hasMenuItem(show, 'Show only split alignments')).toBe(false)
  })

  test('a category radio writes its field', () => {
    const display = createDisplay()
    // Scoped to the category row rather than the group above it: the group's
    // label carries the active count, so it is renamed by the very click being
    // made here. Group by has an "SV evidence" row too, so the
    // search starts inside the filters.
    clickMenuItem(
      menuSubItems(
        menuSubItems(display.trackMenuItems(), 'Filter by'),
        'SV evidence',
      ),
      'Hide SV evidence',
    )
    expect(display.writtenFilter).toEqual([{ field: 'svSignal', equal: false }])

    // and back to the absent state, with no entry left on the field
    clickMenuItem(
      menuSubItems(
        menuSubItems(display.trackMenuItems(), 'Filter by (1)'),
        'SV evidence',
      ),
      'All reads',
    )
    expect(display.writtenFilter).toEqual([])
  })

  // The group above counts the filter; the row names the category alone
  test('an active category shows in the count, its row keeping its name', () => {
    const display = createDisplay()
    display.setFilterFields({ svSignal: [{ field: 'svSignal', equal: false }] })
    const filters = menuSubItems(display.trackMenuItems(), 'Filter by (1)')
    expect(hasMenuItem(filters, 'SV evidence')).toBe(true)
  })

  // The label is the only place the track chrome admits a filter is hiding
  // reads, and a category not counted there was the bug: three of these used to
  // hide reads while it read "Filter by" with no number at all.
  test('the count is the fields the filter moved', () => {
    const display = createDisplay()
    expect(findMenuItem(display.trackMenuItems(), 'Filter by')).toBeDefined()

    display.setFilterFields({
      name: [{ field: 'name', equal: 'readA' }],
      'tags.HP': [{ field: 'tags.HP', equal: '1' }],
      svSignal: [{ field: 'svSignal', equal: false }],
      split: [{ field: 'split', equal: true }],
    })
    expect(
      findMenuItem(display.trackMenuItems(), 'Filter by (4)'),
    ).toBeDefined()
  })

  // A write names its fields alone, or every Filter menu click would reset the
  // junction and connection tests
  test('a read field write keeps the junction and connection fields', () => {
    const display = createDisplay()
    display.setJunctionFilter({ minReads: 7, nonCanonical: 'exclude' })
    display.setConnectionFilter({ interchrom: 'exclude' })
    display.setFilterFields({ svSignal: [{ field: 'svSignal', equal: false }] })
    expect(display.junctionFilter).toEqual({
      minReads: 7,
      minSplitFraction: { min: 0.01, strict: false },
      nonCanonical: 'exclude',
    })
    expect(display.connectionFilter.interchrom).toBe('exclude')
    expect(display.readPredicates).toContainEqual({
      field: 'svSignal',
      equal: false,
    })
  })

  // the Filter menu's "Clear all filters"
  test('clearing the filter writes back what the config declares', () => {
    const display = createDisplay()
    display.setFilterFields({
      name: [{ field: 'name', equal: 'readA' }],
      'tags.HP': [{ field: 'tags.HP', equal: '1' }],
      split: [{ field: 'split', equal: true }],
      'flags.DUP': [],
    })
    expect(display.filterNarrowing().count).toBe(4)
    display.filterNarrowing().clear()
    expect(display.writtenFilter).toEqual([])
    expect(display.filterPredicates).toEqual(mergeFilter([]))
  })

  // An MST instance's views don't survive a spread, so a Reset built from
  // `{ ...display }` saw no layer drawing and dropped every layer's section
  test('More filters... Reset keeps each drawn layer at its declared values', () => {
    const display = createDisplay()
    display.setShowJunctions(true)
    display.setDrawnReadConnections('link')
    display.setJunctionFilter({ minReads: 7 })
    display.setConnectionFilter({ minInterchromReads: 9 })
    expect(declaredLayerFilterState(display)).toMatchObject({
      junctions: { minReads: `${DEFAULT_MIN_JUNCTION_READS}` },
      connections: { minInterchromReads: `${DEFAULT_MIN_INTERCHROM_READS}` },
    })
  })
})

// openContextMenu sets coord + block + hit kinds as one unit and resets the
// read feature. These invariants are what let the menu builder read a block
// without its hit going missing, and stop a repositioned menu from showing the
// previous read — behavior otherwise guarded only by a comment.
describe('openContextMenu atomic state and stale-read reset', () => {
  test('sets the anchor and the whole hit together', () => {
    const display = createDisplay()
    display.openContextMenu({
      clientX: 10,
      clientY: 20,
      hit: {
        block: makeContextMenuBlock(),
        genomicPos: 42,
        cigarHit: { type: 'mismatch', index: 0, position: 42, length: 1 },
      },
    })
    expect(display.contextMenuInfo).toMatchObject({ clientX: 10, clientY: 20 })
    expect(display.contextMenuHit?.genomicPos).toBe(42)
    expect(display.contextMenuHit?.cigarHit).toEqual({
      type: 'mismatch',
      index: 0,
      position: 42,
      length: 1,
    })
  })

  // A consecutive right-click repositions the still-open menu without a clear,
  // so opening over a new hit must drop the previous read's feature items.
  test('reopening over a new hit resets the previous read feature', () => {
    const display = createDisplay()
    display.setContextMenuFeature(
      new SimpleFeature({
        uniqueId: 'read1',
        refName: 'ctgA',
        start: 0,
        end: 100,
      }),
    )
    expect(display.contextMenuFeature).toBeDefined()

    display.openContextMenu({
      clientX: 1,
      clientY: 2,
      hit: {
        block: makeContextMenuBlock(),
        genomicPos: 5,
        indicatorHit: {
          type: 'indicator',
          position: 5,
          indicatorType: 'insertion',
        },
      },
    })
    expect(display.contextMenuFeature).toBeUndefined()
    expect(display.contextMenuHit?.indicatorHit).toEqual({
      type: 'indicator',
      position: 5,
      indicatorType: 'insertion',
    })
  })

  // The id is what the menu's feature items are built from, so it has to be
  // there the instant the menu opens — the feature it names is a fetch behind,
  // and gating the items on that is what left a right-click showing an empty
  // menu.
  test('the read id lands synchronously, unlike the feature', () => {
    const display = createDisplay()
    display.openContextMenu({
      clientX: 1,
      clientY: 2,
      featureId: 'read1',
    })
    expect(display.contextMenuFeatureId).toBe('read1')
    expect(display.contextMenuFeature).toBeUndefined()
  })

  test('closeContextMenu wipes all context-menu state', () => {
    const display = createDisplay()
    display.openContextMenu({
      clientX: 3,
      clientY: 4,
      hit: {
        block: makeContextMenuBlock(),
        genomicPos: 9,
        cigarHit: { type: 'mismatch', index: 1, position: 9, length: 1 },
      },
      featureId: 'read1',
    })
    display.closeContextMenu()
    expect(display.contextMenuInfo).toBeUndefined()
    expect(display.contextMenuHit).toBeUndefined()
    expect(display.contextMenuFeature).toBeUndefined()
    expect(display.contextMenuFeatureId).toBeUndefined()
  })

  // The pin the menu takes on the hovered read has to come off with the menu.
  // Nothing else drops it: the canvas mouseleave holds it while the menu is up,
  // and after a click that opened a drawer widget the cursor may never return
  // to the pileup to clear it on a move.
  test('closing releases the hover box pinned to the menu target', () => {
    const display = createDisplay()
    display.openContextMenu({
      clientX: 3,
      clientY: 4,
      featureId: 'read1',
    })
    expect(display.featureIdUnderMouse).toBe('read1')

    display.closeContextMenu()
    expect(display.featureIdUnderMouse).toBeUndefined()
  })
})

// What the display asks the adapter for when a menu item needs the whole
// feature behind an id.
describe('the feature-details lookup', () => {
  // One read, id 'read1', spanning 1000-5000 of a loaded ctgA region.
  function seedOneRead(
    display: ReturnType<typeof createDisplay>,
    overrides: Partial<WorkerPileupData> = {},
  ) {
    display.setRpcData(
      0,
      {
        groups: [
          {
            key: '',
            label: '',
            data: {
              ...makeEmptyPileupData(),
              readKeys: ['read1'],
              ...namesToBlock(['readA']),
              readPositions: new Uint32Array([1000, 5000]),
              readFlags: new Uint16Array([0]),
              readMapqs: new Uint8Array([60]),
              ...overrides,
            },
          },
        ],
      },
      {
        refName: 'ctgA',
        start: 0,
        end: 10000,
        assemblyName: 'volvox',
      },
    )
  }

  function rpcCall(display: ReturnType<typeof createDisplay>) {
    const call = jest.fn().mockResolvedValue({ feature: undefined })
    getSession(display).rpcManager.call = call
    return call
  }

  // A single base at the feature's start, not its extent. The adapter returns
  // everything overlapping the region and only the matching id is kept, so the
  // extent only ever made the query bigger — a read's length for a BAM, but the
  // whole block for a synteny alignment, where it re-read a megabase PAF block
  // just to name it.
  //
  // This is only sound because feature ids don't depend on the queried region:
  // every adapter behind this display numbers features from file offsets
  // (BamSlightlyLazyFeature, CramSlightlyLazyFeature, the PAF/PIF row readers).
  // An adapter that numbered per query would break the lookup silently, and
  // this assertion is the only place that says so.
  test('asks for one base at the feature start, not its whole extent', async () => {
    const display = createDisplay()
    seedOneRead(display)
    const call = rpcCall(display)

    await display.selectFeatureById('read1')

    expect(call).toHaveBeenCalledWith(
      expect.any(String),
      'GetBasicFeatureDetails',
      expect.objectContaining({
        featureId: 'read1',
        region: {
          refName: 'ctgA',
          assemblyName: 'volvox',
          start: 1000,
          end: 1001,
        },
      }),
    )
  })

  // refName and assembly come from the region the read was fetched from, not
  // from a scan over the view's regions — that scan could pick another region's
  // assembly, and threw on the one it couldn't resolve.
  test('an id with no loaded data makes no request at all', async () => {
    const display = createDisplay()
    const call = rpcCall(display)

    await display.selectFeatureById('read1')

    expect(call).not.toHaveBeenCalled()
  })

  // `getFeatureInfoById` reports the worker's own normalized strand, not a
  // second derivation from SAM_FLAG_REVERSE. The two agree for BAM/CRAM, but a
  // PAF/synteny block (LGVSyntenyDisplay pushes those through this same model)
  // carries a real `strand` and no flags at all — so the flag read named every
  // reverse-strand block `(+)` in the hover tooltip and in `hoveredFeature`.
  test.each([
    ['a BAM read (strand and SAM_FLAG_REVERSE agree)', 16, -1],
    ['a synteny block (real strand, no flags)', 0, -1],
    ['a forward read', 0, 1],
  ])('reports the feature strand for %s', (_label, flags, strand) => {
    const display = createDisplay()
    seedOneRead(display, {
      readFlags: new Uint16Array([flags]),
      readStrands: new Int8Array([strand]),
    })

    expect(display.getFeatureInfoById('read1')?.strand).toBe(strand)
  })

  // Offering menu items from the id means a lookup can now come back empty
  // under a click. Saying nothing would make the item look broken.
  test('a lookup that finds nothing says so', async () => {
    const display = createDisplay()
    seedOneRead(display)
    rpcCall(display)

    await display.selectFeatureById('read1')

    expect(getSession(display).notify).toHaveBeenCalledWith(
      expect.stringContaining('Could not load details'),
      'warning',
    )
  })
})

// The strip below coverage is reserved for junction arcs that 'auto' pushed down,
// and 'auto' only pushes an arc down to resolve a crossing. So filtering out the
// junctions that did the crossing has to hand that space back to the pileup —
// driven here through the real model (config slot -> getter -> band geometry)
// rather than the pure `laneBands`, so the wiring is covered too.
describe('junction score filter releases the reserved band', () => {
  // A junction reserves the strip only where displayed regions hold its feet,
  // so each case displays the regions its data is fetched from.
  // Two interleaving junctions, the second supported by only 2 reads.
  function seedCrossingJunctions(display: ReturnType<typeof createDisplay>) {
    display.setRpcData(
      0,
      {
        groups: [
          {
            key: '',
            label: '',
            data: {
              ...makeEmptyPileupData(),
              ...junctionData([
                { start: 100, end: 500, count: 20 },
                { start: 300, end: 700, count: 2 },
              ]),
            },
          },
        ],
      },
      region(0),
    )
  }

  test('auto: filtering out the crossing junction gives the strip back to the pileup', () => {
    const display = createDisplay({ regions: [region(0), region(1)] })
    display.setShowJunctions(true)
    display.setJunctionsPlacement('auto')
    display.setJunctionFilter({ minReads: 0 })
    seedCrossingJunctions(display)

    expect(
      display.sections.sections[0]!.bands.reserved.junctions,
    ).toBeGreaterThan(0)
    expect(display.stickyBandHeight).toBe(
      display.coverageHeight + display.junctionsHeight,
    )

    // drops the 2-read junction => nothing left to cross => nothing goes down
    display.setJunctionFilter({ minReads: 5 })
    expect(display.sections.sections[0]!.bands.reserved.junctions).toBe(0)
    expect(display.stickyBandHeight).toBe(display.coverageHeight)
  })

  test('below: the strip stays reserved for any surviving junction', () => {
    const display = createDisplay({ regions: [region(0), region(1)] })
    display.setShowJunctions(true)
    display.setJunctionsPlacement('below')
    display.setJunctionFilter({ minReads: 5 })
    seedCrossingJunctions(display)

    // the 20-read junction survives and still draws below coverage
    expect(
      display.sections.sections[0]!.bands.reserved.junctions,
    ).toBeGreaterThan(0)

    display.setJunctionFilter({ minReads: 50 })
    expect(display.sections.sections[0]!.bands.reserved.junctions).toBe(0)
  })

  test('overlay: arcs draw over coverage, so the strip is never reserved', () => {
    const display = createDisplay({ regions: [region(0), region(1)] })
    display.setShowJunctions(true)
    display.setJunctionsPlacement('overlay')
    display.setJunctionFilter({ minReads: 0 })
    seedCrossingJunctions(display)

    expect(display.sections.sections[0]!.bands.reserved.junctions).toBe(0)
    expect(display.stickyBandHeight).toBe(display.coverageHeight)
  })

  test('unset: the arcs reserve a 60 px strip above coverage', () => {
    const display = createDisplay({ regions: [region(0), region(1)] })
    display.setShowJunctions(true)
    display.setJunctionFilter({ minReads: 0 })
    seedCrossingJunctions(display)

    const { bands } = display.sections.sections[0]!
    expect(display.junctionsPlacement).toBe('above')
    expect(bands.order.indexOf('junctions')).toBeLessThan(
      bands.order.indexOf('coverage'),
    )
    expect(bands.reserved.junctions).toBe(60)
    expect(bands.top.coverage).toBe(bands.top.junctions + 60)
    expect(display.stickyBandHeight).toBe(display.coverageHeight + 60)
  })

  test.each([
    [100, 45, 35],
    [80, 45, 15],
  ])(
    'unset: a %i px track keeps its coverage and the strip takes what is left',
    (height, coverage, strip) => {
      const display = createDisplay({ regions: [region(0), region(1)] })
      display.setHeightMode('fixed')
      display.setHeight(height)
      display.setShowJunctions(true)
      display.setJunctionFilter({ minReads: 0 })
      seedCrossingJunctions(display)

      const { reserved } = display.sections.sections[0]!.bands
      expect([reserved.coverage, reserved.junctions]).toEqual([coverage, strip])
    },
  )

  // The reserved strip and the arcs drawn into it come off one set of junction
  // keys (`junctionsStripKeysByGroup`), so the lane naming the strip has to name
  // WHICH junction claimed it — the overlay places each arc by looking itself up
  // in that same set.
  test('auto: the lane names the junction the overlay will draw below', () => {
    const display = createDisplay({ regions: [region(0), region(1)] })
    display.setShowJunctions(true)
    display.setJunctionsPlacement('auto')
    display.setJunctionFilter({ minReads: 0 })
    seedCrossingJunctions(display)

    expect([...display.junctionsStripLanes]).toEqual([''])
    // heaviest-first: the 20-read junction claims 'up', the 2-read one drops
    expect([...display.junctionsStripKeysByGroup.get('')!]).toEqual([
      'ctgA:300:700',
    ])
  })

  // Junctions on different chromosomes occupy disjoint screen ranges, so they
  // cannot visually collide and 'auto' has nothing to resolve. Pooling them onto
  // one bp number line read them as interleaving and reserved a strip below
  // every lane's coverage that no arc was ever bound for.
  test('auto: two chromosomes in view do not cross each other', () => {
    const display = createDisplay({
      regions: [
        { ...region(0), end: 100_000 },
        { ...region(1), end: 100_000 },
      ],
    })
    display.setShowJunctions(true)
    display.setJunctionsPlacement('auto')
    display.setJunctionFilter({ minReads: 0 })
    const junction = (start: number, end: number): WorkerPileupData => ({
      ...makeEmptyPileupData(),
      ...junctionData([{ start, end, count: 20 }]),
    })
    // interleaving as bare numbers (10k < 30k < 50k < 70k), but one per chrom
    display.setRpcData(
      0,
      {
        groups: [{ key: '', label: '', data: junction(10_000, 50_000) }],
      },
      {
        refName: 'ctgA',
        start: 0,
        end: 100_000,
        assemblyName: 'volvox',
      },
    )
    display.setRpcData(
      1,
      {
        groups: [{ key: '', label: '', data: junction(30_000, 70_000) }],
      },
      {
        refName: 'ctgB',
        start: 0,
        end: 100_000,
        assemblyName: 'volvox',
      },
    )

    expect(display.sections.sections[0]!.bands.reserved.junctions).toBe(0)

    // the same two spans on ONE chromosome do interleave and claim the strip
    display.setRpcData(
      1,
      { groups: [{ key: '', label: '', data: junction(30_000, 70_000) }] },
      { refName: 'ctgA', start: 0, end: 100_000, assemblyName: 'volvox' },
    )
    expect(
      display.sections.sections[0]!.bands.reserved.junctions,
    ).toBeGreaterThan(0)
  })
})

// `renderState.sections` is built from `sections`, which reads `lanes` — and a
// lane is `groupOrder` plus the maps, all derived from `rpcDataMap`. So the
// render autorun observes a data arrival through the render state itself, with
// no help from the `rpcDataMap.size === 0` first-paint gate in the render
// callback. Deleting
// that gate would therefore NOT stop this display double-drawing on arrival.
// Band geometry has to follow the
// laid-out data, so this coupling is structural, not incidental — anything
// claiming to retire that entry has to keep this test green while decoupling
// the two autoruns' ordering.
// Five split reads join ctgA:40,000 to ctgB:4,100, each foot shipped by the
// region holding it with the depth there: shallow at ctgA, 600 deep, or 300,
// at ctgB. The 1% floor answers from both feet whichever is on screen.
describe('a join between chromosomes passes the split floor on both feet, whatever is on screen', () => {
  function joinDisplay(ctgBDepth: number, placement?: 'below') {
    const ctgA = {
      assemblyName: 'volvox',
      refName: 'ctgA',
      start: 39_500,
      end: 40_500,
    }
    const ctgB = {
      assemblyName: 'volvox',
      refName: 'ctgB',
      start: 3500,
      end: 4500,
    }
    const display = createDisplay({ regions: [ctgA, ctgB] })
    display.setShowJunctions(true)
    if (placement) {
      display.setJunctionsPlacement(placement)
    }
    const copy = (
      start: number,
      end: number,
      endRefName: string,
      feet: [number, number],
      depth: number,
    ): WorkerPileupData => ({
      ...makeEmptyPileupData(),
      ...junctionData([
        {
          start,
          end,
          count: 5,
          kind: 'splitInterchrom',
          endRefName,
          feet,
          depth,
        },
      ]),
    })
    display.setRpcData(
      0,
      {
        groups: [
          { key: '', label: '', data: copy(40_000, 4100, 'ctgB', [1, -1], 30) },
        ],
      },
      ctgA,
    )
    display.setRpcData(
      1,
      {
        groups: [
          {
            key: '',
            label: '',
            data: copy(4100, 40_000, 'ctgA', [-1, 1], ctgBDepth),
          },
        ],
      },
      ctgB,
    )
    return display
  }
  // both regions on screen, then ctgA's alone, then ctgB's alone
  const SCROLLS = [
    [2.5, 0],
    [1, 0],
    [1, 1000],
  ] as const
  const drawnAt = (display: ReturnType<typeof joinDisplay>) =>
    SCROLLS.map(([bpPerPx, offsetPx]) => {
      display.view.setNewView(bpPerPx, offsetPx)
      return {
        visible: display.view.visibleBlocks.map(r => r.refName),
        drawn: display.junctionSections.flatMap(sec =>
          sec.junctions.map(j => `${j.key} ${j.splitFraction}`),
        ),
      }
    })

  test('a join under 1% of its deeper foot draws in no scroll state', () => {
    expect(drawnAt(joinDisplay(600))).toEqual([
      { visible: ['ctgA', 'ctgB'], drawn: [] },
      { visible: ['ctgA'], drawn: [] },
      { visible: ['ctgB'], drawn: [] },
    ])
  })

  test('a join over 1% of its deeper foot draws in every scroll state, at that share, and hangs where its placement sends it', () => {
    const display = joinDisplay(300, 'below')
    const key = 'ctgA:40000:ctgB:4100:splitInterchrom:1:-1'
    const drawn = [`${key} ${5 / 300}`]
    expect(drawnAt(display)).toEqual([
      { visible: ['ctgA', 'ctgB'], drawn },
      { visible: ['ctgA'], drawn },
      { visible: ['ctgB'], drawn },
    ])
    expect([...display.junctionsStripKeysByGroup.get('')!]).toEqual([key])
  })
})

// One splice junction from ctgA:900 to ctgA:2100, its two feet in two displayed
// regions. The region at its donor holds 3 reverse-tagged reads of it, the one
// at its acceptor 10 forward-tagged.
describe('a junction draws as the loaded regions merge it, whichever of them is on screen', () => {
  const near = { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 1000 }
  const far = {
    assemblyName: 'volvox',
    refName: 'ctgA',
    start: 2000,
    end: 3000,
  }
  const copy = (count: number, fwd: number, rev: number) => ({
    groups: [
      {
        key: '',
        label: '',
        data: {
          ...makeEmptyPileupData(),
          ...junctionData([{ start: 900, end: 2100, count, fwd, rev }]),
        },
      },
    ],
  })
  function splitDisplay(minReads: number) {
    const display = createDisplay({ regions: [near, far] })
    display.setShowJunctions(true)
    display.setJunctionFilter({ minReads })
    display.setRpcData(0, copy(3, 0, 3), near)
    display.setRpcData(1, copy(10, 10, 0), far)
    return display
  }
  const drawnAt = (display: ReturnType<typeof splitDisplay>) =>
    [
      [2.5, 0],
      [1, 0],
    ].map(([bpPerPx, offsetPx]) => {
      display.view.setNewView(bpPerPx!, offsetPx!)
      return {
        visible: display.view.visibleBlocks.map(r => r.displayedRegionIndex),
        drawn: display.junctionSections.flatMap(sec =>
          sec.junctions.map(j => `${j.key} ${j.count} ${j.strand}`),
        ),
      }
    })

  test('its count and strand are the deeper copy’s with that copy off screen', () => {
    const drawn = ['ctgA:900:2100 10 1']
    expect(drawnAt(splitDisplay(0))).toEqual([
      { visible: [0, 1], drawn },
      { visible: [0], drawn },
    ])
  })

  test('a copy on screen under the read floor draws at the count that passed it', () => {
    const drawn = ['ctgA:900:2100 10 1']
    expect(drawnAt(splitDisplay(5))).toEqual([
      { visible: [0, 1], drawn },
      { visible: [0], drawn },
    ])
  })

  test('a junction draws while its span meets a region on screen, a foot there or not', () => {
    const mid = { ...near, start: 1400, end: 1600 }
    const display = createDisplay({ regions: [near, mid, far] })
    display.setShowJunctions(true)
    display.setJunctionFilter({ minReads: 0 })
    const lane = (spans: [number, number, number][]) => ({
      groups: [
        {
          key: '',
          label: '',
          data: {
            ...makeEmptyPileupData(),
            ...junctionData(
              spans.map(([start, end, count]) => ({ start, end, count })),
            ),
          },
        },
      ],
    })
    display.setRpcData(0, lane([[900, 2100, 4]]), near)
    display.setRpcData(1, lane([[900, 2100, 2]]), mid)
    display.setRpcData(
      2,
      lane([
        [900, 2100, 4],
        [2200, 2800, 4],
      ]),
      far,
    )
    expect(
      [
        [1, 0],
        [0.1, 10_500],
      ].map(([bpPerPx, offsetPx]) => {
        display.view.setNewView(bpPerPx!, offsetPx!)
        return {
          visible: display.view.visibleBlocks.map(r => r.displayedRegionIndex),
          drawn: display.junctionSections.flatMap(sec =>
            sec.junctions.map(j => `${j.key} ${j.count}`),
          ),
        }
      }),
    ).toEqual([
      { visible: [0], drawn: ['ctgA:900:2100 4'] },
      { visible: [1], drawn: ['ctgA:900:2100 4'] },
    ])
  })
})

// The same five reads with ctgA and ctgB displayed whole and the view on the
// ctgA breakend: a region is loaded where its window was fetched.
describe('a join between chromosomes draws only while loaded regions hold both its feet', () => {
  const whole = (refName: 'ctgA' | 'ctgB', end: number) => ({
    assemblyName: 'volvox',
    refName,
    start: 0,
    end,
  })
  const window = (refName: 'ctgA' | 'ctgB', start: number, end: number) => ({
    assemblyName: 'volvox',
    refName,
    start,
    end,
  })
  const join = (
    start: number,
    end: number,
    endRefName: string,
    feet: [number, number],
    depth: number,
  ): WorkerPileupData => ({
    ...makeEmptyPileupData(),
    ...junctionData([
      {
        start,
        end,
        count: 5,
        kind: 'splitInterchrom',
        endRefName,
        feet,
        depth,
      },
    ]),
  })
  const ctgACopy = join(40_000, 4100, 'ctgB', [1, -1], 30)
  const ctgBCopy = (depth: number) => join(4100, 40_000, 'ctgA', [-1, 1], depth)
  const shown = (display: ReturnType<typeof createDisplay>) => ({
    drawn: display.junctionSections.flatMap(sec =>
      sec.junctions.map(j => `${j.key} ${j.splitFraction}`),
    ),
    strip: [...(display.junctionsStripKeysByGroup.get('') ?? [])],
    keyed: [...display.junctionLegendKeys.kinds],
  })
  const NOTHING = { drawn: [], strip: [], keyed: [] }
  function zoomedDisplay() {
    const display = createDisplay({
      regions: [whole('ctgA', 50_000), whole('ctgB', 6079)],
    })
    display.setShowJunctions(true)
    display.setShowLegend(true)
    display.setJunctionsPlacement('below')
    display.view.setNewView(1, 39_600)
    display.setRpcData(
      0,
      { groups: [{ key: '', label: '', data: ctgACopy }] },
      window('ctgA', 39_000, 41_000),
    )
    return display
  }

  test('a displayed partner no fetch has read draws, keys and reserves nothing', () => {
    expect(shown(zoomedDisplay())).toEqual(NOTHING)
  })

  test('the join draws once its partner window loads, on the share of its deeper foot, and goes when that window is evicted', () => {
    const display = zoomedDisplay()
    const key = 'ctgA:40000:ctgB:4100:splitInterchrom:1:-1'
    display.setRpcData(
      1,
      { groups: [{ key: '', label: '', data: ctgBCopy(300) }] },
      window('ctgB', 3500, 4500),
    )
    expect(shown(display)).toEqual({
      drawn: [`${key} ${5 / 300}`],
      strip: [key],
      keyed: ['splitInterchrom'],
    })
    display.dropLoadedRegion(1)
    expect(shown(display)).toEqual(NOTHING)
  })

  test('a join the floor drops on its partner foot stays dropped once that window is evicted', () => {
    const display = zoomedDisplay()
    display.setRpcData(
      1,
      { groups: [{ key: '', label: '', data: ctgBCopy(600) }] },
      window('ctgB', 3500, 4500),
    )
    expect(shown(display)).toEqual(NOTHING)
    display.dropLoadedRegion(1)
    expect(shown(display)).toEqual(NOTHING)
  })
})

// Under a strand facet the five reads' ctgA pieces are forward and their ctgB
// pieces reverse, so each lane ships the copy of the foot it holds.
describe('a join whose pieces a facet puts in two lanes is filed in the lane of its piece at the start', () => {
  function facetedDisplay(ctgBDepth: number) {
    const ctgA = {
      assemblyName: 'volvox',
      refName: 'ctgA',
      start: 39_500,
      end: 40_500,
    }
    const ctgB = {
      assemblyName: 'volvox',
      refName: 'ctgB',
      start: 3500,
      end: 4500,
    }
    const display = createDisplay({ regions: [ctgA, ctgB] })
    display.setShowJunctions(true)
    const copy = (
      start: number,
      end: number,
      endRefName: string,
      feet: [number, number],
      depth: number,
    ): WorkerPileupData => ({
      ...makeEmptyPileupData(),
      ...junctionData([
        {
          start,
          end,
          count: 5,
          kind: 'splitInterchrom',
          endRefName,
          feet,
          depth,
        },
      ]),
    })
    const lanes = (data: WorkerPileupData, lane: string) => ({
      groups: [
        {
          key: '1',
          label: 'Forward strand',
          data: lane === '1' ? data : makeEmptyPileupData(),
        },
        {
          key: '-1',
          label: 'Reverse strand',
          data: lane === '-1' ? data : makeEmptyPileupData(),
        },
      ],
    })
    display.setRpcData(
      0,
      lanes(copy(40_000, 4100, 'ctgB', [-1, -1], 30), '1'),
      ctgA,
    )
    display.setRpcData(
      1,
      lanes(copy(4100, 40_000, 'ctgA', [-1, -1], ctgBDepth), '-1'),
      ctgB,
    )
    display.view.setNewView(2.5, 0)
    return display
  }
  const drawnByLane = (display: ReturnType<typeof facetedDisplay>) =>
    Object.fromEntries(
      display.junctionSections.map(sec => [
        sec.groupKey,
        sec.junctions.map(j => `${j.key} ${j.count} ${j.splitFraction}`),
      ]),
    )

  test('it draws in that lane alone, on the share of its deeper foot, which the other lane read', () => {
    const display = facetedDisplay(300)
    const key = 'ctgA:40000:ctgB:4100:splitInterchrom:-1:-1'
    expect(drawnByLane(display)).toEqual({
      '1': [`${key} 5 ${5 / 300}`],
      '-1': [],
    })
    expect([...display.junctionsStripLanes]).toEqual(['1'])
  })

  test('the floor drops it on the depth the other lane read at its end', () => {
    expect(drawnByLane(facetedDisplay(600))).toEqual({ '1': [], '-1': [] })
  })
})

// The view spells ctgA by its alias chrA, as a saved session's displayed
// regions can; the reads' SA tags spell it ctgA. The merge, the hang rule, the
// feed, the key and the hover all name the region as the assembly does.
describe('a displayed region spelled by an alias', () => {
  const chrA = {
    assemblyName: 'volvox',
    refName: 'chrA',
    start: 39_500,
    end: 40_500,
  }
  const ctgB = {
    assemblyName: 'volvox',
    refName: 'ctgB',
    start: 3500,
    end: 4500,
  }
  const one = (data: WorkerPileupData) => ({
    groups: [{ key: '', label: '', data }],
  })

  test('draws, keys and floors a join to another region on both feet', () => {
    const display = createDisplay({ regions: [chrA, ctgB] })
    display.setShowJunctions(true)
    display.setShowLegend(true)
    const copy = (
      start: number,
      end: number,
      endRefName: string,
      feet: [number, number],
      depth: number,
      count: number,
    ): WorkerPileupData => ({
      ...makeEmptyPileupData(),
      ...junctionData([
        {
          start,
          end,
          count,
          kind: 'splitInterchrom',
          endRefName,
          feet,
          depth,
        },
      ]),
    })
    display.setRpcData(0, one(copy(40_000, 4100, 'ctgB', [1, -1], 30, 5)), chrA)
    display.setRpcData(
      1,
      one(copy(4100, 40_000, 'ctgA', [-1, 1], 300, 4)),
      ctgB,
    )
    display.view.setNewView(2.5, 0)
    const key = 'ctgA:40000:ctgB:4100:splitInterchrom:1:-1'
    expect(
      display.junctionSections.flatMap(sec =>
        sec.junctions.map(j => `${j.key} ${j.count} ${j.splitFraction}`),
      ),
    ).toEqual([`${key} 5 ${5 / 300}`])
    expect([...display.junctionLegendKeys.kinds]).toEqual(['splitInterchrom'])
    expect(
      [...display.themed.junctionFeedsByGroup.get('')!].map(
        ([region, feed]) => [region, feed.crossUp.hits.map(j => j.key)],
      ),
    ).toEqual([[0, [key]]])
  })

  test('lights the reads of a split junction within it', () => {
    const display = createDisplay({
      regions: [{ ...chrA, start: 0, end: 10_000 }],
    })
    display.setShowJunctions(true)
    display.setShowLegend(true)
    const data: WorkerPileupData = {
      ...baseWorkerPileupData(2),
      readPositions: new Uint32Array([1000, 1100, 5000, 5100]),
      readStrands: new Int8Array([1, 1]),
      readFlags: new Uint16Array([0, SAM_FLAG_SUPPLEMENTARY]),
      readClipAtStart: new Uint32Array([0, 100]),
      readAlignedBases: new Uint32Array([100, 100]),
      readSuppAlignments: [
        'ctgA,5001,+,100S100M,60,0;',
        'ctgA,1001,+,100M100S,60,0;',
      ],
      ...junctionData([
        { start: 1100, end: 5000, count: 2, kind: 'splitForward', depth: 2 },
      ]),
    }
    display.setRpcData(0, one(data), { ...chrA, start: 0, end: 10_000 })
    display.view.setNewView(12.5, 0)
    const drawn = display.junctionSections.flatMap(sec => sec.junctions)
    expect(
      drawn.map(j => ({
        refName: j.refName,
        lit: display
          .junctionSupportingReadSlots({ ...j, groupKey: '' })
          .map(s => s.idx),
      })),
    ).toEqual([{ refName: 'ctgA', lit: [0, 1] }])
    expect([...display.junctionLegendKeys.kinds]).toEqual(['splitForward'])
  })

  const wide = { ...chrA, start: 0, end: 10_000 }
  const readOne = SAM_FLAG_PAIRED | SAM_FLAG_FIRST_IN_PAIR
  const readTwo = SAM_FLAG_PAIRED | SAM_FLAG_SECOND_IN_PAIR

  test('chain layout names the inversion class of a split mate within it', () => {
    const display = createDisplay({ regions: [wide] })
    display.setUnit('chain')
    display.setRpcData(
      0,
      one({
        ...baseWorkerPileupData(2),
        ...namesToBlock(['inv', 'inv']),
        readPositions: new Uint32Array([1000, 1060, 300, 400]),
        readFlags: new Uint16Array([readOne, readTwo | SAM_FLAG_REVERSE]),
        readStrands: new Int8Array([1, -1]),
        readClipAtStart: new Uint32Array([0, 0]),
        readAlignedBases: new Uint32Array([60, 100]),
        readSuppAlignments: ['ctgA,5001,-,40M60S,60,0;', ''],
      }),
      wide,
    )
    const fill = display.chainedByGroup.get('')!.get(0)!.readChainHasSupp?.[0]
    expect(fill! & CHAIN_SPLIT_INV_LL).toBe(CHAIN_SPLIT_INV_LL)
  })

  test('a column sort on it orders the reads', () => {
    const display = createDisplay({ regions: [wide] })
    display.setRpcData(
      0,
      one({
        ...baseWorkerPileupData(2),
        readPositions: new Uint32Array([100, 200, 110, 210]),
        readStrands: new Int8Array([-1, 1]),
      }),
      wide,
    )
    display.setSort({ field: 'strand', pos: 150, refName: 'chrA' })
    const ys = display.laidOutByGroupUncolored.get('')!.get(0)!.readYs
    expect(ys[1]).toBeLessThan(ys[0]!)
  })

  test('per-read arcs join a split read once, within one reference', () => {
    const display = createDisplay({ regions: [wide] })
    display.setRpcData(
      0,
      one({
        ...baseWorkerPileupData(2),
        ...namesToBlock(['split', 'split']),
        readPositions: new Uint32Array([1000, 1100, 5000, 5100]),
        readStrands: new Int8Array([1, 1]),
        readFlags: new Uint16Array([0, SAM_FLAG_SUPPLEMENTARY]),
        readClipAtStart: new Uint32Array([0, 100]),
        readAlignedBases: new Uint32Array([100, 100]),
        readSuppAlignments: [
          'ctgA,5001,+,100S100M,60,0;',
          'ctgA,1001,+,100M100S,60,0;',
        ],
      }),
      wide,
    )
    expect(
      display.arcCollection.lanes.flatMap(l =>
        l.pending.map(a => [a.p1Ref, a.p2Ref, a.isSplit]),
      ),
    ).toEqual([['ctgA', 'ctgA', true]])
  })

  test('per-read arcs draw the link to a mate on it', () => {
    const display = createDisplay({ regions: [wide] })
    display.setDrawnReadConnections('link')
    display.setRpcData(
      0,
      one({
        ...baseWorkerPileupData(1),
        ...namesToBlock(['far']),
        readPositions: new Uint32Array([1000, 1150]),
        readFlags: new Uint16Array([readOne]),
        readStrands: new Int8Array([1]),
        readInsertSizes: new Float32Array([4150]),
        readPairOrientations: new Uint8Array([PAIR_DIRECTION_NUM.RL]),
        ...nextRefsToTable(['ctgA']),
        readNextPositions: new Uint32Array([5000]),
      }),
      wide,
    )
    const arcs = display.arcsByGroup.get('')!.get(0)!
    expect([arcs.numArcs, arcs.numArcLines]).toEqual([1, 0])
  })

  // Two regions of one chromosome, one spelled by the alias
  test('connectors and arcs between it and its canonical spelling stay on one chromosome', () => {
    const display = createDisplay()
    const spans = [
      { ...chrA, start: 0, end: 1000 },
      { ...chrA, refName: 'ctgA', start: 2000, end: 3000 },
    ]
    display.view.setDisplayedRegions(spans)
    for (const [i, span] of spans.entries()) {
      display.setRpcData(
        i,
        one({
          ...baseWorkerPileupData(2),
          ...namesToBlock(['del', 'pair']),
          readKeys: [`del-${i}`, `pair-${i}`],
          readPositions: new Uint32Array([
            span.start + 100,
            span.start + 200,
            span.start + 300,
            span.start + 400,
          ]),
          readFlags: new Uint16Array([
            i === 0 ? 0 : SAM_FLAG_SUPPLEMENTARY,
            i === 0 ? readOne : readTwo | SAM_FLAG_REVERSE,
          ]),
          readStrands: new Int8Array([1, i === 0 ? 1 : -1]),
          readPairOrientations: new Uint8Array([0, PAIR_DIRECTION_NUM.LR]),
        }),
        span,
      )
    }
    display.setShowConnectors(true)
    display.setDrawnReadConnections('link')
    display.setConnectionFilter({ interchrom: 'exclude' })
    expect(
      display.connectorsByGroup
        .get('')!
        .overlayPairs.map(({ e1, c }) => [
          readNameAt(e1.data, e1.readIdx),
          c.interchrom,
        ])
        .toSorted(),
    ).toEqual([
      ['del', false],
      ['pair', false],
    ])
    expect(
      display.crossRegionArcsByGroup
        .get('')!
        .map(a => [a.p1RegionIndex, a.p2RegionIndex]),
    ).toEqual([
      [0, 1],
      [0, 1],
    ])
  })

  // Two regions of one read each, the first spelled `refName`, the second ctgA
  function connectorFeeds(
    refName: string,
    spans: { start: number; end: number }[],
    data: (i: number, span: { start: number }) => Partial<WorkerPileupData>,
  ) {
    const display = createDisplay()
    const regions = spans.map((span, i) => ({
      ...chrA,
      ...span,
      refName: i === 0 ? refName : 'ctgA',
    }))
    display.view.setDisplayedRegions(regions)
    for (const [i, region] of regions.entries()) {
      display.setRpcData(
        i,
        one({ ...baseWorkerPileupData(1), ...data(i, region) }),
        region,
      )
    }
    display.setShowConnectors(true)
    return display.themed.connectorFeedsByGroup.get('')!
  }

  test('a discordant connector from it to its canonical spelling dips as one within a chromosome', () => {
    const dips = (refName: string) =>
      [
        ...connectorFeeds(
          refName,
          [
            { start: 0, end: 1000 },
            { start: 2000, end: 3000 },
          ],
          (i, span) => ({
            ...namesToBlock(['pair']),
            readKeys: [`pair-${i}`],
            readPositions: new Uint32Array([
              span.start + 300,
              span.start + 400,
            ]),
            readFlags: new Uint16Array([i === 0 ? readOne : readTwo]),
            readStrands: new Int8Array([i === 0 ? -1 : 1]),
            readPairOrientations: new Uint8Array([PAIR_DIRECTION_NUM.RL]),
          }),
        ).values(),
      ].flatMap(f => [...f.channels.bend])
    expect(dips('chrA')).toHaveLength(1)
    expect(dips('chrA')).toEqual(dips('ctgA'))
  })

  test("a read's end past it lands in the next region, spelled canonically", () => {
    const feeds = connectorFeeds(
      'chrA',
      [
        { start: 0, end: 1000 },
        { start: 1000, end: 2000 },
      ],
      i => ({
        ...namesToBlock(['del']),
        readKeys: [`del-${i}`],
        readPositions: new Uint32Array(i === 0 ? [900, 1100] : [1500, 1600]),
        readFlags: new Uint16Array([i === 0 ? 0 : SAM_FLAG_SUPPLEMENTARY]),
        readStrands: new Int8Array([1]),
      }),
    )
    expect([...feeds].map(([region, f]) => [region, ...f.channels.x])).toEqual([
      [1, 1100],
    ])
  })
})

test('a region arrival invalidates renderState, not just the size gate', () => {
  const display = createDisplay()
  let runs = 0
  const dispose = autorun(() => {
    void display.renderState
    runs++
  })
  expect(runs).toBe(1)

  display.setRpcData(
    0,
    {
      groups: [{ key: '', label: '', data: makeEmptyPileupData() }],
    },
    region(0),
  )
  expect(runs).toBe(2)

  dispose()
})

test('coverage.alleles.show reaches renderState without a refetch', () => {
  const display = createDisplay()
  const rpcProps = display.rpcProps()
  expect(display.renderState.coverage.showAlleles).toBe(true)
  display.setShowCoverageAlleles(false)
  expect(display.renderState.coverage.showAlleles).toBe(false)
  expect(display.rpcProps()).toEqual(rpcProps)
  display.setShowCoverageAlleles(true)
  expect(display.renderState.coverage.showAlleles).toBe(true)
})

// The upload autorun reads `sourceSections`, and `sync` packs ~9 GPU passes per
// region from what it finds there. Which tier a setting lands in therefore
// decides whether flipping it repacks every buffer on the track. Two tiers are
// load-bearing for that and neither is visible from the renderer, so they are
// pinned here:
//
//  - band geometry must not reach the laid-out payloads at all (a resize drag
//    fires the upload autorun on every pointer move),
//  - a recolor must reach them WITHOUT re-running layout, and must leave
//    `readYs` — the token `GpuAlignmentsRenderer` keys its upload memo on —
//    reference-identical.
describe('upload tiers: what a settings change does to the laid-out payloads', () => {
  function displayWithOneRead(color: ColorSlots = { field: 'tags.HP' }) {
    const display = createDisplay()
    // Tag coloring is the CPU-baked field `colorTagMap` feeds; set it before
    // seeding, since the color field is an rpcProps (tier-1) setting and clears data.
    display.applyPlot({ encoding: { color } })
    display.setRpcData(
      0,
      {
        groups: [
          {
            key: '',
            label: '',
            data: {
              ...makeEmptyPileupData(),
              readKeys: ['r1'],
              ...namesToBlock(['r1']),
              readPositions: new Uint32Array([100, 200]),
              readFlags: new Uint16Array(1),
              readMapqs: new Uint8Array(1),
              readInsertSizes: new Float32Array(1),
              readPairOrientations: new Uint8Array(1),
              readStrands: new Int8Array([1]),
              readInterchrom: new Uint8Array(1),
              readTagValues: ['1'],
              segmentPositions: new Uint32Array([100, 200]),
              segmentReadIndices: new Uint32Array([0]),
              segmentEdgeFlags: new Uint8Array([3]),
              numSegments: 1,
            },
          },
        ],
      },
      region(0),
    )
    expect(display.rpcDataMap.size).toBe(1)
    return display
  }

  const region0 = (display: ReturnType<typeof displayWithOneRead>) =>
    display.themed.sourceSections[0]!.laidOutPileupMap.get(0)!

  test('a band resize leaves every laid-out payload identical', () => {
    const display = displayWithOneRead()
    const before = region0(display)

    display.setCoverageHeight(display.coverageHeight + 25)

    // The upload autorun re-fires (sourceSections is a fresh array), but the
    // payload it would pack is the same object, so the renderer skips it.
    expect(region0(display)).toBe(before)
  })

  test('a recolor rebakes the colors without re-running layout', () => {
    const display = displayWithOneRead()
    const beforeLayout = display.laidOutByGroupUncolored
    const before = region0(display)

    display.applyPlot({
      encoding: { color: { field: 'tags.HP', scale: { range: ['#ff0000'] } } },
    })

    const after = region0(display)
    // Layout memoized across the recolor…
    expect(display.laidOutByGroupUncolored).toBe(beforeLayout)
    // …so the payload is a fresh object over the SAME layout arrays, which is
    // what lets the renderer rewrite the read pass alone.
    expect(after).not.toBe(before)
    expect(after.readYs).toBe(before.readYs)
    expect(after.mismatchYs).toBe(before.mismatchYs)
    expect(after.readFillColors).not.toBe(before.readFillColors)
    expect(after.readFillColors[0]).toBe(0xff0000ff)
  })

  test('a tag deals its colors apart from a track dealing over the wide palette', () => {
    const display = displayWithOneRead()
    expect(region0(display).readFillColors[0]).not.toBe(0)
    expect(heldColorSlots(display, display.colorEncoding)!.size).toBe(0)
  })

  test('a color write that leaves a pinned insert-size band alone keeps the layout', () => {
    const pinned = {
      field: 'insertSizeAndOrientation',
      scale: { domain: ['150', '600'] },
    }
    const display = displayWithOneRead(pinned)
    const beforeLayout = display.laidOutByGroupUncolored
    const before = region0(display)

    display.applyPlot({ encoding: { color: { ...pinned, value: 'red' } } })

    expect(display.laidOutByGroupUncolored).toBe(beforeLayout)
    expect(region0(display).readYs).toBe(before.readYs)
  })

  test('moving the pinned insert-size band recolors without relaying', () => {
    const display = displayWithOneRead({ field: 'insertSizeAndOrientation' })
    const raw = display.rpcDataMap.get(0)!.groups[0]!.data
    raw.readInsertSizes[0] = 700
    raw.readPairOrientations[0] = 1
    setConf(display, ['normalInsertSize'], { min: 150, max: 600 })
    const keep = autorun(() => display.laidOutByGroupUncolored)
    const rows = display.laidOutRows
    const before = region0(display)
    const category = () =>
      READ_COLOR_CATEGORY_BY_INDEX[region0(display).readColorCategories[0]!]
    expect(category()).toBe('longInsert')

    setConf(display, ['normalInsertSize'], { min: 100, max: 800 })

    // The layout ran once; only the stamp and the bake re-ran.
    expect(display.laidOutRows).toBe(rows)
    expect(region0(display).readYs).toBe(before.readYs)
    expect(category()).not.toBe('longInsert')
    // The read fills, the arcs' input and the connectors' input classify
    // against the one band.
    const band = { lower: 100, upper: 800 }
    expect(region0(display).insertSizeStats).toEqual(band)
    expect(display.rawDataByGroup.get('')!.get(0)!.insertSizeStats).toEqual(
      band,
    )
    expect(
      display.laidOutByGroupUncolored.get('')!.get(0)!.insertSizeStats,
    ).toEqual(band)
    keep()
  })

  test("collapsing or hiding one lane keeps every other lane's payload", () => {
    const display = displayWithOneRead()
    display.facetByField('tags.HP')
    const lane = display.rpcDataMap.get(0)!.groups[0]!.data
    display.setRpcData(
      0,
      {
        groups: ['1', '2', '3'].map(key => ({
          key,
          label: key,
          data: { ...lane, readTagValues: [key] },
        })),
      },
      region(0),
    )
    const keep = autorun(() => display.themed.sourceSections)
    const payload = (key: string) => display.laidOutByGroup.get(key)!.get(0)!
    const before = payload('2')

    display.toggleGroupCollapsed('1')
    expect(payload('2')).toBe(before)
    display.toggleGroupExpanded('1')
    display.hideGroup('3')
    expect(payload('2')).toBe(before)
    keep()
  })

  test('the read-id index survives the pointer leaving the reads', () => {
    const display = displayWithOneRead()
    const keep = autorun(() => display.hoverInk)
    const hover = (featureIdUnderMouse: string | undefined) => {
      display.setHoverState({
        overCigarItem: false,
        featureIdUnderMouse,
        mouseoverExtraInformation: undefined,
      })
    }
    hover('r1')
    const index = display.readIdIndex
    expect(index.byId.get('r1')).toBeDefined()
    hover(undefined)
    hover('r1')
    expect(display.readIdIndex).toBe(index)
    keep()
  })

  test('a hovered display, once closed, leaves nothing observing its config', () => {
    const { baseSession, mount } = bootAlignmentsDisplay({ config: {} })
    const Session = baseSession.volatile(() => ({
      rpcManager: { call: jest.fn() },
      theme: createJBrowseTheme(),
      palette: resolvePalette(),
      assemblyManager: { get: () => undefined },
      notify: jest.fn(),
      notifyError: jest.fn(),
    }))
    const { view, display } = mount(Session)
    view.setWidth(800)
    // The track config, which outlives the display, owns this facet.
    const facet = display.configuration.facet
    const keep = autorun(() => display.hoverInk)
    display.setHoverState({
      overCigarItem: false,
      featureIdUnderMouse: 'r1',
      mouseoverExtraInformation: undefined,
    })
    keep()
    view.hideTrack('test_track')
    expect(getObserverTree(facet, 'field').observers ?? []).toEqual([])
  })

  test('a read-color field switch keeps the palette and the band feeds', () => {
    const display = displayWithOneRead()
    // As the render autorun does: `renderState` reads the palette too.
    const keep = autorun(() => [
      display.themed.sourceSections,
      display.themed.colors,
      display.themed.arcFeedsByGroup,
    ])
    const colors = display.themed.colors
    const arcFeeds = display.themed.arcFeedsByGroup
    display.applyPlot({ encoding: { color: { field: 'strand' } } })
    expect(display.themed.colors).toBe(colors)
    expect(display.themed.arcFeedsByGroup).toBe(arcFeeds)
    keep()
  })

  test('a declared range is a recolor and not a refetch', () => {
    const display = displayWithOneRead()
    const before = display.rpcProps()

    display.applyPlot({
      encoding: { color: { field: 'tags.HP', scale: { range: ['#ff0000'] } } },
    })

    expect(display.rpcProps()).toStrictEqual(before)
  })

  test('a fit-mode drag frame that changes no row count keeps the layout', () => {
    const display = displayWithOneRead()
    display.setHeightMode('fit')
    const beforeLayout = display.laidOutByGroupUncolored
    const pitch = display.rowHeight

    // The fit autorun rewrites the pitch by a fraction of a px per drag frame.
    display.setFittedHeightPx(display.fittedHeightPx + 0.25)

    expect(display.rowHeight).not.toBe(pitch)
    expect(display.laidOutByGroupUncolored).toBe(beforeLayout)
  })

  test('a relayout replaces the layout arrays', () => {
    const display = displayWithOneRead()
    const before = region0(display)

    // The layout order is a genuine layout input.
    display.setSort('length')

    expect(region0(display).readYs).not.toBe(before.readYs)
  })

  test('a read-height change that clips no read keeps the layout arrays', () => {
    const display = displayWithOneRead()
    const before = region0(display)

    // Read height sets how many rows fit, but one read fits under either
    // cap, so the placement it had is the placement it gets (the per-lane
    // memo in `groupLayout.ts`).
    display.setMarkHeight(display.markHeight + 3)

    expect(region0(display).readYs).toBe(before.readYs)
  })
})

// What the display knows about which base modifications exist, driven through
// the real model rather than the pure legend builders — those take a set and
// cannot see whether anything hands them the right one.
//
// The property under test is that this is REGION-SCOPED. It used to be a
// volatile map `setRpcData` added to and nothing ever cleared, so it grew for
// the life of the tab: every case below would have passed on the accumulating
// form too, except the ones asserting a type is GONE.
describe('modification detection follows the loaded regions', () => {
  const withMods = (...types: string[]) => ({
    groups: [
      {
        key: '',
        label: '',
        data: { ...makeEmptyPileupData(), detectedModifications: types },
      },
    ],
  })

  test('nothing is detected, and nothing claims to be ready, before a fetch', () => {
    const display = createDisplay()
    expect(display.detectedModificationTypes).toEqual([])
    expect(display.modificationsReady).toBe(false)
  })

  test('a landed fetch is what makes the answer ready', () => {
    const display = createDisplay()
    display.setRpcData(0, withMods('m'), region(0))
    expect(display.modificationsReady).toBe(true)
    expect(display.detectedModificationTypes).toEqual(['m'])
    // the color the legend and the marks both resolve from the type code
    expect(display.detectedModifications.get('m')).toBe('#ff0000')
  })

  // The reason for the change: pan off the locus carrying 6mA and the menu
  // must stop offering it.
  test('a type the new region does not carry is dropped', () => {
    const display = createDisplay()
    display.setRpcData(0, withMods('m', 'a'), region(0))
    expect(display.detectedModificationTypes).toEqual(['m', 'a'])
    display.setRpcData(0, withMods('m'), region(0))
    expect(display.detectedModificationTypes).toEqual(['m'])
  })

  test('every loaded region contributes, deduped', () => {
    const display = createDisplay()
    display.setRpcData(0, withMods('m'), region(0))
    display.setRpcData(1, withMods('m', 'h'), region(1))
    expect(display.detectedModificationTypes).toEqual(['m', 'h'])
    // refetching one region takes only what that region alone carried
    display.setRpcData(1, withMods(), region(1))
    expect(display.detectedModificationTypes).toEqual(['m'])
  })

  // `modificationsReady` used to be set true by the fetch and never set back,
  // so it outlived its data: after a clear it still claimed an answer for reads
  // that were no longer loaded, and the menu skipped "Loading modifications..."
  // while the replacing fetch was in flight.
  test('clearing the data un-readies the answer', () => {
    const display = createDisplay()
    display.setRpcData(0, withMods('m'), region(0))
    display.clearAllRpcData()
    expect(display.modificationsReady).toBe(false)
    expect(display.detectedModificationTypes).toEqual([])
  })

  // Every group of every loaded region, including one a subclass hides
  // (`hiddenGroups` is empty on this display and only LGVSyntenyDisplay
  // fills it, so there is no setter here to drive). That is deliberate: the
  // menu is what asks, and a type belonging to a hidden lane is still one the
  // user can reveal. The legend asks `presentModifications` instead, which is
  // off the laid-out map and so hidden-filtered.
  test('groups are unioned within a region', () => {
    const display = createDisplay()
    display.setRpcData(
      0,
      {
        groups: [
          {
            key: 'g1',
            label: 'g1',
            data: { ...makeEmptyPileupData(), detectedModifications: ['m'] },
          },
          {
            key: 'g2',
            label: 'g2',
            data: { ...makeEmptyPileupData(), detectedModifications: ['a'] },
          },
        ],
      },
      region(0),
    )
    expect(display.detectedModificationTypes).toEqual(['m', 'a'])
  })
})

// A collapse and a height override are keyed by group key, and a group key only
// names a lane within the grouping that issued it. `''` is the worst of them:
// the ungrouped lane's key AND the catch-all bucket of tag / pairOrientation /
// mateAssembly grouping. Carried across a grouping change it collapsed the whole
// ungrouped pileup, and an ungrouped lane draws no chip, so nothing on screen
// could expand it again.
describe('per-lane state belongs to one grouping key space', () => {
  // One read spanning the region, in each named group. Enough for a lane with a
  // row in it, which is what a collapse zeroes.
  function seedGroups(
    display: ReturnType<typeof createDisplay>,
    groups: { key: string; label: string }[],
  ) {
    display.setRpcData(
      0,
      {
        groups: groups.map(({ key, label }) => ({
          key,
          label,
          data: {
            ...makeEmptyPileupData(),
            readKeys: [`read-${key}`],
            ...namesToBlock([`read-${key}`]),
            readPositions: new Uint32Array([1000, 5000]),
            readFlags: new Uint16Array([0]),
            readMapqs: new Uint8Array([60]),
          },
        })),
      },
      {
        refName: 'ctgA',
        start: 0,
        end: 10000,
        assemblyName: 'volvox',
      },
    )
  }

  // Grouped by HP with the untagged reads collapsed — the state every case below
  // then carries into a different grouping.
  function collapsedUntaggedLane() {
    const display = createDisplay({ withRegions: true })
    display.facetByField('tags.HP')
    seedGroups(display, [
      { key: '1', label: 'HP: 1' },
      { key: '', label: 'HP: none' },
    ])
    display.toggleGroupCollapsed('')
    expect(display.collapsedGroups.has('')).toBe(true)
    return display
  }

  // The route the setter-only clear missed: the settings editor writes the
  // `facet` object directly, and Reset track settings drops the config delta
  // holding it. Neither calls an action of this display.
  test('a slot write that ungroups drops the collapse it would land on', () => {
    const display = collapsedUntaggedLane()
    display.configuration.setSubschema('facet', {})
    seedGroups(display, [{ key: '', label: '' }])
    expect(display.facet).toBeUndefined()
    expect(display.collapsedGroups.has('')).toBe(false)
    expect(display.lanes.map((l: { maxY: number }) => l.maxY)).toEqual([1])
    // And why that had no way back: the chevron that undoes a collapse hangs
    // off a group label, which the ungrouped lane does not draw.
    expect(display.showsGroupLabels).toBe(false)
  })

  // The height overrides are the same key space and go the same way, rather
  // than needing a rule of their own.
  test('a height override goes with the collapse', () => {
    const display = collapsedUntaggedLane()
    display.toggleGroupExpanded('')
    expect(display.groupSizesInEffect.has('')).toBe(true)
    display.configuration.setSubschema('facet', {})
    expect(display.groupSizesInEffect.has('')).toBe(false)
  })

  // A chain cannot group by a per-read dimension, its reads disagreeing, so
  // the stack degrades to the one ungrouped section; the facet's hidden keys
  // name MAPQ's sections and wait unread rather than hide it.
  test("a chain leaves the facet's hidden sections unread, and a re-pick keeps them", () => {
    const display = createDisplay({ withRegions: true })
    display.facetByField('mapq')
    display.hideGroup('0')
    expect([...display.hiddenGroups]).toEqual(['0'])
    display.setUnit('chain')
    expect(display.groupKeySpace).toBe('')
    expect(display.hiddenGroups.size).toBe(0)
    display.setUnit('read')
    display.facetByField('mapq')
    expect([...display.hiddenGroups]).toEqual(['0'])
  })

  test('groupStateKey carries the hidden sections and the lane heights', () => {
    const display = collapsedUntaggedLane()
    display.toggleGroupExpanded('')
    display.hideGroup('1')
    expect(display.groupStateKey).toEqual([['1'], { '': 'all' }])
  })

  // Kept, it would arrive on the "HP: none" lane.
  test('the ungrouped pileup collapses to nothing a grouping could take up', () => {
    const display = createDisplay({ withRegions: true })
    seedGroups(display, [{ key: '', label: '' }])
    display.toggleGroupCollapsed('')
    expect(display.collapsedGroups.has('')).toBe(false)
    display.facetByField('tags.HP')
    expect(display.collapsedGroups.has('')).toBe(false)
  })

  test('a collapse is written to the facet, and a facet written with one draws it', () => {
    const display = collapsedUntaggedLane()
    expect(getSnapshot(display.configuration.facet)).toEqual({
      field: 'tags.HP',
      coverageOnly: [''],
    })
    display.toggleGroupCollapsed('')
    expect(display.collapsedGroups.size).toBe(0)

    display.applyPlot({ facet: { coverageOnly: ['1'] } })
    expect(display.lanes.map(l => [l.groupKey, l.collapsed, l.maxY])).toEqual([
      ['1', true, 0],
      ['', false, 1],
    ])
  })

  test('ungrouping forgets the collapses, so the next field starts with none', () => {
    const display = collapsedUntaggedLane()
    display.facetByField('')
    display.facetByField('tags.RG')
    expect(display.collapsedGroups.size).toBe(0)
    expect(getSnapshot(display.configuration.facet)).toEqual({
      field: 'tags.RG',
    })
  })

  test('re-picking the grouping keeps its domain, and a reorder keeps the lane state', () => {
    const display = createDisplay({ withRegions: true })
    display.applyPlot({ facet: { field: 'tags.HP', sort: ['2'] } })
    seedGroups(display, [
      { key: '1', label: 'HP: 1' },
      { key: '2', label: 'HP: 2' },
    ])
    display.toggleGroupCollapsed('1')
    display.facetByField('tags.HP')
    expect(display.facet).toEqual({ field: 'tags.HP', sort: ['2'] })
    expect(display.groupOrder.map(g => g.key)).toEqual(['2', '1'])
    display.applyPlot({ facet: { field: 'tags.HP', sort: ['1'] } })
    expect(display.groupOrder.map(g => g.key)).toEqual(['1', '2'])
    expect(display.collapsedGroups.has('1')).toBe(true)
    display.facetByField('tags.RG')
    expect(display.facet).toEqual({ field: 'tags.RG', sort: [] })
  })

  test('a lane drop writes the drawn order as the domain without a refetch, and the track menu offers the reset beside Group by', () => {
    const display = createDisplay({ withRegions: true })
    display.facetByField('tags.HP')
    seedGroups(display, [
      { key: '1', label: 'HP: 1' },
      { key: '2', label: 'HP: 2' },
    ])
    expect(hasMenuItem(display.trackMenuItems(), 'Sections')).toBe(false)
    const resetLabel = 'Reset section order'
    expect(hasMenuItem(display.trackMenuItems(), resetLabel)).toBe(false)
    const fetched = display.rpcProps()
    moveSectionOnto(
      { sections: display.groupOrder, ...sectionSortOf(display)! },
      '1',
      '2',
    )
    expect(display.facet).toEqual({ field: 'tags.HP', sort: ['2', '1'] })
    expect(display.rpcProps()).toEqual(fetched)
    expect(display.groupOrder.map(g => g.key)).toEqual(['2', '1'])
    clickMenuItem(display.trackMenuItems(), resetLabel)
    expect(display.facet).toEqual({ field: 'tags.HP', sort: [] })
  })

  // Chain mode degrades a per-read dimension to ungrouped (`facetForUnit`)
  // with the slot untouched, so the fetch comes back as one '' lane while the
  // menu still reads "Group by MAPQ".
  test('chain mode leaves the collapses of a grouping it degrades unread', () => {
    const display = createDisplay({ withRegions: true })
    display.facetByField('mapq')
    seedGroups(display, [{ key: '0', label: 'MAPQ 30+ (high confidence)' }])
    display.toggleGroupCollapsed('0')
    display.setUnit('chain')
    expect(display.effectiveFacet).toBeUndefined()
    expect(display.collapsedGroups.has('0')).toBe(false)
    display.setUnit('read')
    expect(display.collapsedGroups.has('0')).toBe(true)
  })

  // Switching between two groupings that both hand out digit keys — mapq's
  // confidence buckets and pairOrientation's categories — moves a collapse onto
  // an unrelated lane. Recoverable (both lanes draw a chip) and still wrong.
  test('two digit-keyed dimensions do not inherit one another state', () => {
    const display = createDisplay({ withRegions: true })
    display.facetByField('mapq')
    seedGroups(display, [{ key: '0', label: 'MAPQ 30+ (high confidence)' }])
    display.toggleGroupCollapsed('0')
    display.facetByField('pairOrientation')
    expect(display.collapsedGroups.has('0')).toBe(false)
  })

  // Re-picking the grouping already in effect changes no key, so nothing is
  // dropped: the reaction fires on the key SPACE moving, not on the write.
  test('re-setting the same grouping keeps the state', () => {
    const display = collapsedUntaggedLane()
    display.facetByField('tags.HP')
    expect(display.collapsedGroups.has('')).toBe(true)
  })
})

// The selection used to ride `renderState` so the renderers could frame it,
// which repainted every band on a click and put the box in the SVG export. It
// is the chrome's guide now, like the hover: a click recomputes `selectionInk`
// and nothing the canvas reads.
describe('a selection is the chrome guide, not the canvas', () => {
  test('selecting a read leaves renderState alone', () => {
    const { session, display } = createTestAlignmentsDisplay()
    let renderStates = 0
    const stop = autorun(() => {
      void display.renderState
      renderStates++
    })
    expect(renderStates).toBe(1)
    session.setSelection(
      new SimpleFeature({ uniqueId: 'r1', refName: 'ctgA', start: 5, end: 9 }),
      display.parentTrack.configuration.trackId,
    )
    expect(display.selectedFeatureId).toBe('r1')
    expect(renderStates).toBe(1)
    expect('selectedFeatureId' in display.renderState).toBe(false)
    expect('selectedChainReadIds' in display.renderState).toBe(false)
    // Nothing fetched yet, so no read has ink to light.
    expect(display.selectionInk).toEqual([])
    stop()
  })
})

// A reverse unpaired split segment bakes `revStrand`, its own strand, under the
// orientation field, which the plain fill with no layer derives, and under
// `strand`; every other field paints its own value.
describe('an unpaired split segment in a chain, under each fill and layer', () => {
  const fills = ['', 'strand', 'mapq', 'insertSizeAndOrientation', 'tags.HP']
  const layers: (BaseLayer | undefined)[] = [
    undefined,
    { field: 'baseQuality' },
    { field: 'base' },
    layerForTest({ field: 'modifications' }),
  ]
  const splitSegment = makePileupDataResult({
    readStrands: Int8Array.of(-1),
    readChainHasSupp: Uint8Array.of(CHAIN_SUPP_PRESENT),
  })

  test.each(
    fills.flatMap(fill =>
      layers.map(layer => [fill, layer?.field, fill, layer] as const),
    ),
  )('%s fill under the %s layer', (_fill, _layer, fill, layer) => {
    const display = createDisplay()
    display.setUnit('chain')
    display.colorByField(fill)
    display.setBases(
      layer ? { show: true, field: layer.field } : { show: false },
    )
    const baked = applyReadColorsByGroup(
      new Map([['', new Map([[0, splitSegment]])]]),
      display.readColorContext,
    )
    const category =
      READ_COLOR_CATEGORY_BY_INDEX[
        baked.get('')!.get(0)!.readColorCategories[0]!
      ]
    expect(category === 'revStrand').toBe(
      fill === 'insertSizeAndOrientation' ||
        fill === 'strand' ||
        (fill === '' && layer === undefined),
    )
  })
})

describe('rows the layer menus hand to other menus', () => {
  function labelsUnder(
    display: ReturnType<typeof createDisplay>,
    menu: string,
  ) {
    return menuSubItems(display.trackMenuItems(), menu).flatMap(i =>
      'label' in i ? [i.label] : [],
    )
  }

  test('reach "Filter by" and "Advanced" once their layer draws', () => {
    const display = createDisplay()
    display.setShowJunctions(false)
    expect(labelsUnder(display, 'Filter by')).not.toContain(
      'Inter-chromosomal connections',
    )
    expect(labelsUnder(display, 'Advanced')).toEqual([
      'Edit plot...',
      'Coverage axis...',
      'Coverage mismatch threshold',
      'Track height',
      'Max layout height',
    ])

    // the arcs bring their everyday filter; the rest are in More filters...
    display.setDrawnReadConnections('link')
    display.setShowJunctions(true)
    expect(labelsUnder(display, 'Filter by')).toEqual([
      'Mapping quality',
      'SV evidence',
      'Split reads',
      'Spliced reads',
      'Non-canonical junctions',
      'More filters...',
    ])
    expect(labelsUnder(display, 'Advanced')).toEqual([
      'Edit plot...',
      'Coverage axis...',
      'Coverage mismatch threshold',
      'Track height',
      'Max layout height',
      'Read connections placement',
      'Read connections line width',
      'Aggregate arc placement',
    ])
  })

  test('the junctions toggles sit in "Show"', () => {
    const display = createDisplay()
    display.setShowJunctions(true)
    expect(labelsUnder(display, 'Show')).toEqual(
      expect.arrayContaining([
        'Show aggregate arcs',
        'Show aggregate arc counts',
      ]),
    )
    expect(
      hasMenuItem(display.trackMenuItems(), 'Aggregate arc placement'),
    ).toBe(true)
  })

  // With coverage hidden the choice is still between the strip above, arcs
  // rising, and the strip below, so the row stays.
  test('the junctions placement row stays with coverage hidden', () => {
    const display = createDisplay()
    display.setShowJunctions(true)
    display.setJunctionsPlacement('above')
    display.setShowCoverage(false)
    expect(
      hasMenuItem(display.trackMenuItems(), 'Aggregate arc placement'),
    ).toBe(true)
  })
})

describe('setHoverState', () => {
  test('a mousemove along one junction keeps the hovered junction', () => {
    const display = createDisplay()
    const hover = (start: number) => {
      display.setHoverState({
        overCigarItem: false,
        featureIdUnderMouse: undefined,
        mouseoverExtraInformation: undefined,
        hoveredJunction: {
          groupKey: '',
          refName: 'ctgA',
          start,
          end: 500,
          split: 'splitBack',
        },
      })
      return display.hoveredJunction
    }
    const first = hover(100)
    expect(hover(100)).toBe(first)
    expect(hover(200)).not.toBe(first)
  })

  // An inversion read grouped by strand: its forward piece in one lane, its
  // reverse piece in the other, joined by one LL-type split junction.
  function invertedReadByStrand() {
    const display = createDisplay({ withRegions: true })
    const piece = (
      start: number,
      end: number,
      strand: number,
      clip: number,
      flags: number,
      sa: string,
    ) => ({
      ...baseWorkerPileupData(1),
      ...namesToBlock(['inv']),
      readKeys: [`inv-${strand}`],
      readPositions: new Uint32Array([start, end]),
      readStrands: new Int8Array([strand]),
      readFlags: new Uint16Array([flags]),
      readClipAtStart: new Uint32Array([clip]),
      readSuppAlignments: [sa],
    })
    display.setRpcData(
      0,
      {
        groups: [
          {
            key: 'fwd',
            label: 'fwd',
            data: piece(100, 200, 1, 0, 0, 'ctgA,301,-,200M100S,60,0;'),
          },
          {
            key: 'rev',
            label: 'rev',
            data: piece(
              300,
              500,
              -1,
              100,
              SAM_FLAG_SUPPLEMENTARY,
              'ctgA,101,+,100M200S,60,0;',
            ),
          },
        ],
      },
      region(0),
    )
    display.setDrawnReadConnections('link')
    return display
  }

  const hoverOn = (
    display: ReturnType<typeof createDisplay>,
    hoveredJunction: HoveredJunction | undefined,
  ) => {
    display.setHoverState({
      overCigarItem: false,
      featureIdUnderMouse: undefined,
      mouseoverExtraInformation: undefined,
      hoveredJunction,
    })
  }

  const litLanes = (display: ReturnType<typeof createDisplay>) =>
    display.hoveredJunction
      ? display
          .junctionSupportingReadSlots(display.hoveredJunction)
          .map(s => s.groupKey)
          .toSorted()
      : []

  test("a split arc's hover lights its reads in every lane", () => {
    const display = invertedReadByStrand()
    const hits = [...display.themed.arcFeedsByGroup].flatMap(([, feeds]) =>
      [...feeds].flatMap(([index, feed]) =>
        feed.linkHits.map(hit =>
          arcSplitJunction(hit, display.loadedRegions.get(index)?.refName),
        ),
      ),
    )
    expect(hits).toEqual([
      { refName: 'ctgA', start: 200, end: 500, split: 'splitInvLL' },
    ])
    hoverOn(display, hits[0])
    expect(litLanes(display)).toEqual(['fwd', 'rev'])
    expect(display.hoverInk).toHaveLength(2)
  })

  test("a junction's hover lights its own lane only", () => {
    const display = invertedReadByStrand()
    hoverOn(display, {
      groupKey: 'rev',
      refName: 'ctgA',
      start: 200,
      end: 500,
      split: 'splitInvLL',
    })
    expect(litLanes(display)).toEqual(['rev'])
  })
})
