import { resolveSubMenu } from '@jbrowse/core/ui/menuItems'
import {
  clickMenuItem,
  findMenuItem,
  hasMenuItem,
} from '@jbrowse/display-test-utils'
import { FEATURE_NAME_FIELD } from '@jbrowse/plugin-features'

import { laneRegion } from './laneHeader.ts'
import {
  geneColorMenuItems,
  laneHeaderMenuItems,
  laneLocusMenuItems,
  lanesMenuItem,
  multiWayTrackMenuItems,
  ribbonColorMenuItems,
  showSubMenuItems,
} from './menus.ts'

import type { LaneRowsField } from './copyLane.ts'
import type { LanePlacePin } from './lanePins.ts'
import type { LaneChange } from './layoutMultiWay.ts'
import type { HeaderLane } from './menus.ts'
import type { MenuItem } from '@jbrowse/core/ui'

function labelsOf(items: MenuItem[]) {
  return items.map(i => ('label' in i ? i.label : '—'))
}

function subMenuOf(item: MenuItem | undefined) {
  return item && 'subMenu' in item ? resolveSubMenu(item) : []
}

const click = (item: MenuItem | undefined) => {
  ;(item as { onClick: () => void }).onClick()
}
const disabledOf = (items: MenuItem[]) =>
  items.map(item =>
    'label' in item ? !!(item as { disabled?: boolean }).disabled : undefined,
  )

const peach = {
  assemblyName: 'peach',
  label: 'peach',
  isAnchor: false,
  frame: {
    refName: 'pp1',
    min: 99.6,
    max: 2000.2,
    flipped: false,
    fitMin: 100,
    fitMax: 2000,
    alsoOn: [],
    alsoOnMore: 0,
    alsoAt: [],
  },
  canon: (ref: string) => ref.replace('pp', 'Pp'),
}

const grape: HeaderLane = {
  assemblyName: 'grape',
  label: 'grape',
  isAnchor: true,
  frame: undefined,
  canon: ref => ref,
}

function headerModel({
  held = true,
  pinned,
  flipPinned,
  canReanchor = true,
  hostNavigates = true,
  lanesFrozen = false,
  changes = [],
  colorPins = {},
  laneField = 'assembly',
  sortableLanes = ['peach', 'cacao'],
}: {
  sortableLanes?: string[]
  held?: boolean
  pinned?: string
  flipPinned?: string
  canReanchor?: boolean
  hostNavigates?: boolean
  lanesFrozen?: boolean
  changes?: LaneChange[]
  colorPins?: Record<string, string>
  laneField?: LaneRowsField
} = {}) {
  const calls: string[] = []
  const model = {
    rowAssemblies: ['peach', 'cacao'],
    sortableLanes,
    laneField,
    anchorAssemblyName: 'grape',
    domain: [] as string[],
    setDomain: (domain: string[]) => {
      calls.push(`order ${domain.join(',')}`)
    },
    treeKeepsApart: () => false,
    moveLanes: (moved: readonly string[]) => {
      calls.push(`order ${moved.join(',')}`)
    },
    hideLane: (name: string) => {
      calls.push(`hide ${name}`)
    },
    anchorLocString: 'chr1:1-1,000',
    holdsAssembly: () => held,
    canReanchor,
    hostNavigates,
    pinsInForce: [
      ...(pinned === undefined ? [] : [{ lane: 'peach', refName: pinned }]),
      ...(flipPinned === undefined
        ? []
        : [{ lane: 'peach', refName: flipPinned, flipped: true }]),
    ],
    openInNewView: (name: string, loc: string) => {
      calls.push(`open ${name} ${loc}`)
    },
    reanchor: (name: string, loc: string) => {
      calls.push(`reanchor ${name} ${loc}`)
    },
    zoomTo: (loc: string) => {
      calls.push(`zoom ${loc}`)
    },
    shownChangesOf: () => changes,
    pinLane: (name: string, pin: Omit<LanePlacePin, 'lane'> | undefined) => {
      calls.push(
        `pin ${name} ${pin?.refName}${pin?.at === undefined ? '' : `@${pin.at}`}`,
      )
    },
    flipLane: (name: string) => {
      calls.push(`flip ${name}`)
    },
    unpinLaneFlip: (name: string) => {
      calls.push(`unflip ${name}`)
    },
    lanesFrozen,
    realignLane: (name: string) => {
      calls.push(`realign ${name}`)
    },
    laneGeneAdapters: new Map([
      ['peach', {}],
      ['cacao', {}],
    ]),
    laneTakesFallbackGenes: () => true,
    rowColors: new Map(Object.entries(colorPins)),
    laneKey: (name: string) => name,
    openLaneColorDialog: (name: string) => {
      calls.push(`color ${name}`)
    },
    setLaneColor: (name: string, color: string | undefined) => {
      calls.push(`set color ${name} ${color}`)
    },
  }
  return { model, calls }
}

function trackModel({
  universe = 3,
  laneChoice = [],
  hiddenLanes = [],
  configuredLanes = [],
  domain = [],
  hasLegendKey = false,
  geneColorField,
  geneSolidColor,
}: {
  universe?: number
  laneChoice?: readonly string[]
  hiddenLanes?: readonly string[]
  configuredLanes?: string[]
  domain?: string[]
  hasLegendKey?: boolean
  geneColorField?: string
  geneSolidColor?: string
} = {}) {
  const { model: header, calls } = headerModel()
  const model = {
    ...header,
    domain,
    laneStack: { lanes: [grape, peach] },
    laneStructureOrder: [],
    dataCurrent: true,
    laneField: 'assembly' as const,
    setLanePerCopy: () => {},
    laneUniverse: Array.from({ length: universe }, (_, i) => ({
      name: `lane${i}`,
      placed: true,
      drawn: true,
    })),
    laneChoice,
    configuredLanes,
    defaultLaneCount: (count: number) => Math.min(count, 8),
    hiddenLanes,
    showHiddenLanes: () => {
      calls.push('show hidden')
    },
    chooseLanes: () => {},
    setSelectedLanes: (names: readonly string[] | undefined) => {
      calls.push(`select ${names === undefined ? 'reset' : names.join(',')}`)
    },
    openLaneSelection: () => {
      calls.push('open picker')
    },
    ribbonColorField: undefined,
    setRibbonColorField: () => {},
    openRibbonSolidColorDialog: () => {},
    ribbonColorAttributes: [],
    ribbonAttributeRanges: {},
    ribbonPaint: {},
    opacityLevel: 0.3,
    defaultOpacity: 0.3,
    setOpacity: () => {},
    hideUnlabelled: false,
    setHideUnlabelled: () => {},
    showTree: true,
    setShowTree: () => {},
    showBranchLength: true,
    setShowBranchLength: () => {},
    treeHasBranchLengths: false,
    rowNarrowingClears: false,
    showAllRows: () => {},
    setScrollTop: () => {},
    showLaneTicks: true,
    setShowLaneTicks: () => {},
    offscreenDrawn: true,
    setOffscreenDrawn: () => {},
    showGeneLabels: true,
    setShowGeneLabels: () => {},
    inlineLaneNames: false,
    setInlineLaneNames: () => {},
    interpolate: 'linear' as const,
    setInterpolate: () => {},
    showLegend: true,
    setShowLegend: () => {},
    hasLegendKey,
    geneColorField,
    colorByField: (field: string) => {
      calls.push(`gene color ${field}`)
    },
    geneSolidColor,
    pickDefaultColor: () => {
      calls.push('gene default')
    },
    pickSolidColor: () => {
      calls.push('gene solid')
    },
    setLanesFrozen: (flag: boolean) => {
      calls.push(`freeze ${flag}`)
    },
  }
  return { model, calls }
}

test('the track menu is Color by, Show and Lanes', () => {
  const { model } = trackModel()
  expect(labelsOf(multiWayTrackMenuItems(model))).toEqual([
    'Color by',
    'Opacity',
    'Show',
    'Lanes',
  ])
  expect(labelsOf(showSubMenuItems(model))).toEqual([
    'Show lane ticks',
    'Show off-screen mates',
    'Show gene labels',
    'Show lane names on the gene row',
    'Show curved lines',
  ])
})

test('Color by offers the synteny view modes a lane stack paints', () => {
  const { model } = trackModel()
  expect(labelsOf(ribbonColorMenuItems(model))).toEqual([
    'Strand',
    'Color by value',
    'Solid color...',
  ])
})

test('Color by heads the gene modes and the ribbon modes', () => {
  const { model, calls } = trackModel()
  const colorBy = subMenuOf(multiWayTrackMenuItems(model)[0])
  expect(labelsOf(colorBy)).toEqual([
    'Genes',
    'Default',
    'Ortholog group',
    'Name',
    'Strand',
    'Solid color...',
    'Ribbons',
    'Strand',
    'Color by value',
    'Solid color...',
  ])
  expect(colorBy.map(i => i.type)).toEqual([
    'subHeader',
    'radio',
    'radio',
    'radio',
    'radio',
    'radio',
    'subHeader',
    'radio',
    undefined,
    'radio',
  ])
  click(colorBy[2])
  expect(calls).toEqual(['gene color cluster'])
})

test('Name colors genes by the field their label reads, the name else the ID', () => {
  const { model, calls } = trackModel()
  const genes = genesOf(model)
  click(genes[labelsOf(genes).indexOf('Name')])
  expect(calls).toEqual([`gene color ${FEATURE_NAME_FIELD}`])
})

test('picking a gene color preset shows its key again', () => {
  const { model } = trackModel()
  const shown: boolean[] = []
  const genes = geneColorMenuItems({
    ...model,
    setShowLegend: (flag: boolean) => {
      shown.push(flag)
    },
  })
  click(genes[labelsOf(genes).indexOf('Ortholog group')])
  expect(shown).toEqual([true])
})

// The Genes block of Color by, between its header and the Ribbons one
function genesOf(model: Parameters<typeof multiWayTrackMenuItems>[0]) {
  const colorBy = subMenuOf(multiWayTrackMenuItems(model)[0])
  return colorBy.slice(1, labelsOf(colorBy).indexOf('Ribbons'))
}

test('the gene modes name a configured field, with no pin under it', () => {
  const { model } = trackModel({ geneColorField: 'biotype' })
  const genes = genesOf(model)
  expect(labelsOf(genes)).toEqual([
    'Default',
    'Ortholog group',
    'Name',
    'Strand',
    'biotype',
    'Solid color...',
  ])
  expect(labelsOf(geneColorMenuItems(model))).toEqual(labelsOf(genes))
  expect(genes.map(i => 'checked' in i && i.checked)).toEqual([
    false,
    false,
    false,
    false,
    true,
    false,
  ])
})

test('a constant gene color ticks Solid color..., and Default takes it back', () => {
  const { model, calls } = trackModel({ geneSolidColor: 'teal' })
  const genes = genesOf(model)
  const checked = (label: string) => {
    const item = genes[labelsOf(genes).indexOf(label)]
    return item && 'checked' in item && item.checked
  }
  expect(checked('Solid color...')).toBe(true)
  expect(checked('Default')).toBe(false)
  click(genes[0])
  click(genes.at(-1))
  expect(calls).toEqual(['gene default', 'gene solid'])
})

test('Show offers the legend only when something is keyed, and the hidden lanes once there are some', () => {
  const { model, calls } = trackModel({
    hasLegendKey: true,
    hiddenLanes: ['peach', 'cacao'],
  })
  const show = showSubMenuItems(model)
  expect(labelsOf(show).slice(5)).toEqual([
    'Show 2 hidden lanes',
    'Show legend',
  ])
  click(show[5])
  expect(calls).toEqual(['show hidden'])
})

test('an alignment stack offers its structure order, which writes the domain', () => {
  const { model } = trackModel()
  const order = ['c', 'a', 'b']
  const domains: string[][] = []
  const lanes = lanesMenuItem({
    ...model,
    laneStructureOrder: order,
    setDomain: (domain: string[]) => {
      domains.push(domain)
    },
  }).subMenu
  clickMenuItem(lanes, 'Order lanes by structure')
  expect(domains).toEqual([order])
})

test('Order lanes by structure waits for the records of the window on screen', () => {
  const { model } = trackModel()
  const disabled = (dataCurrent: boolean) =>
    lanesMenuItem({
      ...model,
      laneStructureOrder: ['c', 'a', 'b'],
      dataCurrent,
    }).subMenu.flatMap(item =>
      'label' in item && item.label === 'Order lanes by structure'
        ? ['disabled' in item && item.disabled]
        : [],
    )
  expect(disabled(true)).toEqual([false])
  expect(disabled(false)).toEqual([true])
})

test('Lanes lists each lane under its own header menu', () => {
  const { model } = trackModel()
  const lanes = lanesMenuItem(model).subMenu
  expect(labelsOf(lanes)).toEqual([
    'Choose lanes...',
    'One lane per copy',
    'Freeze lanes',
    'Lane menus',
    'grape',
    'peach',
  ])
  expect(labelsOf(subMenuOf(lanes[4]))).toEqual(
    labelsOf(laneHeaderMenuItems(model, grape)),
  )
  expect(labelsOf(subMenuOf(lanes[5]))).toEqual(
    labelsOf(laneHeaderMenuItems(model, peach)),
  )
})

test('Freeze lanes toggles, and a frozen lane offers Re-align lane', () => {
  const { model, calls } = trackModel()
  clickMenuItem(lanesMenuItem(model).subMenu, 'Freeze lanes')
  expect(calls).toEqual(['freeze true'])
  expect(labelsOf(laneHeaderMenuItems(model, peach))).not.toContain(
    'Re-align lane',
  )
  const frozen = headerModel({ lanesFrozen: true })
  const items = laneHeaderMenuItems(frozen.model, peach)
  clickMenuItem(items, 'Re-align lane')
  expect(frozen.calls).toEqual(['realign peach'])
})

test('the picker is offered once there are lanes to choose among, and a choice offers its undo', () => {
  const lanesOf = (opts: Parameters<typeof trackModel>[0]) => {
    const { model, calls } = trackModel(opts)
    return { lanes: lanesMenuItem(model).subMenu, calls }
  }
  expect(labelsOf(lanesOf({ universe: 1 }).lanes)[0]).toBe('One lane per copy')
  expect(labelsOf(lanesOf({ universe: 1, domain: ['peach'] }).lanes)[0]).toBe(
    'Reset lane order',
  )

  const { lanes, calls } = lanesOf({ laneChoice: ['lane0'] })
  expect(labelsOf(lanes).slice(0, 2)).toEqual([
    'Choose lanes...',
    'Show every lane (3)',
  ])
  click(lanes[0])
  click(lanes[1])
  expect(calls).toEqual(['open picker', 'select reset'])

  expect(
    labelsOf(
      lanesOf({ laneChoice: ['lane2'], configuredLanes: ['lane1'] }).lanes,
    )[1],
  ).toBe("Show the track's lanes (1)")
  expect(labelsOf(lanesOf({ hiddenLanes: ['lane2'] }).lanes)[1]).toBe(
    'One lane per copy',
  )
})

test('a lane moves and hides through the display', () => {
  const { model, calls } = headerModel()
  const row = laneHeaderMenuItems(model, { ...peach, assemblyName: 'cacao' })
  expect(labelsOf(row.slice(0, 3))).toEqual([
    'Move up',
    'Move down',
    'Hide lane',
  ])
  expect(disabledOf(row.slice(0, 3))).toEqual([false, true, false])
  click(row[0])
  click(row[2])
  expect(calls).toEqual(['order cacao,peach', 'hide cacao'])
})

test('the last lane drawn cannot be hidden', () => {
  const { model } = headerModel()
  expect(
    disabledOf(
      laneHeaderMenuItems(
        { ...model, rowAssemblies: ['peach'], sortableLanes: ['peach'] },
        peach,
      ).slice(0, 3),
    ),
  ).toEqual([true, true, true])
})

test('a lane names its other contigs and offers each, and a pin offers its release', () => {
  const twoCopies = {
    ...peach,
    frame: { ...peach.frame, alsoOn: ['pp5', 'pp7'] },
  }
  const { model, calls } = headerModel()
  const items = laneHeaderMenuItems(model, twoCopies)
  expect(labelsOf(items).slice(5)).toEqual([
    'Show Pp5 in this lane',
    'Show Pp7 in this lane',
    'Horizontally flip lane',
    'Color...',
  ])
  click(items[5])
  expect(calls).toEqual(['pin peach pp5'])

  const pinnedModel = headerModel({ pinned: 'pp5' })
  const pinnedItems = laneHeaderMenuItems(pinnedModel.model, {
    ...twoCopies,
    frame: { ...twoCopies.frame, refName: 'pp5', alsoOn: ['pp1'] },
  })
  expect(labelsOf(pinnedItems).slice(5)).toEqual([
    'Show Pp1 in this lane',
    'Unpin Pp5',
    'Horizontally flip lane',
    'Color...',
  ])
  click(pinnedItems[6])
  expect(pinnedModel.calls).toEqual(['pin peach undefined'])
})

test('a lane offers each block of its contig it names', () => {
  const split = {
    ...peach,
    frame: { ...peach.frame, alsoAt: [{ start: 9000, end: 9400 }] },
  }
  const { model, calls } = headerModel()
  const items = laneHeaderMenuItems(model, split)
  expect(labelsOf(items).slice(5, 6)).toEqual([
    'Show Pp1:9,001..9,400 in this lane',
  ])
  click(items[5])
  expect(calls).toEqual(['pin peach pp1@9200'])
})

test("a mate lane's frame becomes a locstring in the lane assembly's own names", () => {
  expect(laneRegion(peach)).toEqual({ refName: 'Pp1', start: 100, end: 2000 })
  expect(laneRegion({ ...peach, frame: undefined })).toBeUndefined()
  expect(
    laneRegion({ ...peach, frame: { ...peach.frame, min: -40, max: 0.2 } }),
  ).toEqual({ refName: 'Pp1', start: 0, end: 1 })
  // a small genome, whose lane reaches past both its ends
  expect(
    laneRegion({
      ...peach,
      frame: { ...peach.frame, min: -40, max: 2034 },
      contig: { start: 0, end: 2000 },
    }),
  ).toEqual({ refName: 'Pp1', start: 0, end: 2000 })
})

test('a mate lane header opens its assembly elsewhere or re-anchors the track on it', () => {
  const { model, calls } = headerModel()
  const items = laneHeaderMenuItems(model, peach)
  expect(labelsOf(items)).toEqual([
    'Move up',
    'Move down',
    'Hide lane',
    'Open peach at the matching region',
    'Re-anchor on peach',
    'Horizontally flip lane',
    'Color...',
  ])
  click(items[3])
  click(items[4])
  expect(calls).toEqual([
    'open peach Pp1:101..2000',
    'reanchor peach Pp1:101..2000',
  ])
})

test('a lane drawn [rev] opens and re-anchors its assembly reversed', () => {
  const { model, calls } = headerModel()
  const items = laneHeaderMenuItems(model, {
    ...peach,
    frame: { ...peach.frame, flipped: true },
  })
  for (const label of [
    'Open peach at the matching region',
    'Re-anchor on peach',
  ]) {
    clickMenuItem(items, label)
  }
  expect(calls).toEqual([
    'open peach Pp1:101..2000[rev]',
    'reanchor peach Pp1:101..2000[rev]',
  ])
})

test('a source aligned to one anchor offers no re-anchor', () => {
  expect(
    labelsOf(
      laneHeaderMenuItems(headerModel({ canReanchor: false }).model, peach),
    ),
  ).toEqual([
    'Move up',
    'Move down',
    'Hide lane',
    'Open peach at the matching region',
    'Horizontally flip lane',
    'Color...',
  ])
})

test('a lane flips from its menu, and a flip pin offers its release', () => {
  const { model, calls } = headerModel()
  click(laneHeaderMenuItems(model, peach)[5])
  expect(calls).toEqual(['flip peach'])
  expect(
    labelsOf(laneHeaderMenuItems(model, { ...peach, frame: undefined })),
  ).not.toContain('Horizontally flip lane')

  const pinned = headerModel({ flipPinned: 'pp1' })
  const items = laneHeaderMenuItems(pinned.model, peach)
  expect(labelsOf(items).slice(5)).toEqual([
    'Horizontally flip lane',
    'Unpin orientation on Pp1',
    'Color...',
  ])
  click(items[6])
  expect(pinned.calls).toEqual(['unflip peach'])
})

test('the two hops show only with a frame and the genome in the session', () => {
  const hops = (items: MenuItem[]) =>
    labelsOf(items).filter(
      label =>
        label === 'Open peach at the matching region' ||
        label === 'Re-anchor on peach',
    )
  expect(hops(laneHeaderMenuItems(headerModel().model, peach))).toHaveLength(2)
  expect(
    hops(
      laneHeaderMenuItems(headerModel().model, { ...peach, frame: undefined }),
    ),
  ).toEqual([])
  expect(
    hops(laneHeaderMenuItems(headerModel({ held: false }).model, peach)),
  ).toEqual([])
})

test('a lane with no gene track says so once, as a dead menu line', () => {
  const { model } = headerModel()
  const items = laneHeaderMenuItems(
    { ...model, laneGeneAdapters: new Map() },
    peach,
  )
  expect(labelsOf(items).at(-1)).toBe('No gene track for this genome')
  expect(disabledOf(items).at(-1)).toBe(true)
  expect(labelsOf(laneHeaderMenuItems(model, peach))).not.toContain(
    'No gene track for this genome',
  )
})

test('the anchor lane header opens the view region elsewhere and picks its color', () => {
  const { model, calls } = headerModel()
  const items = laneHeaderMenuItems(model, grape)
  expect(labelsOf(items)).toEqual(['Open grape in a new view', 'Color...'])
  click(items[0])
  expect(calls).toEqual(['open grape chr1:1-1,000'])
})

test('among copy lanes the anchor moves between them, and the sort then names it', () => {
  const { model, calls } = headerModel({
    laneField: 'refName',
    sortableLanes: ['grape', 'peach', 'cacao'],
  })
  const items = laneHeaderMenuItems(model, grape)
  expect(labelsOf(items).slice(0, 2)).toEqual(['Move up', 'Move down'])
  expect(disabledOf(items.slice(0, 2))).toEqual([true, false])
  click(items[1])
  expect(calls).toEqual(['order peach,grape,cacao'])
})

test('a genome lane moves among the lanes below the anchor', () => {
  const { model, calls } = headerModel()
  const items = laneHeaderMenuItems(model, peach)
  expect(disabledOf(items.slice(0, 2))).toEqual([true, false])
  click(items[1])
  expect(calls).toEqual(['order cacao,peach'])
})

test('a copy lane moved down past an anchor in the middle swaps with it', () => {
  const { model, calls } = headerModel({ laneField: 'refName' })
  const middle = {
    ...model,
    sortableLanes: ['peach', 'grape', 'cacao'],
    domain: ['peach', 'grape'],
  }
  click(laneHeaderMenuItems(middle, peach)[1])
  expect(calls).toEqual(['order grape,peach,cacao'])
})

test('One lane per copy is ticked while a lane is a copy, and toggles', () => {
  const { model } = trackModel()
  const written: boolean[] = []
  const pick = (laneField: 'assembly' | 'refName' | 'piece') => {
    const { subMenu } = lanesMenuItem({
      ...model,
      laneField,
      setLanePerCopy: flag => {
        written.push(flag)
      },
    })
    clickMenuItem(subMenu, 'One lane per copy')
  }
  pick('assembly')
  pick('piece')
  pick('refName')
  expect(written).toEqual([true, true, false])
})

describe('a lane glyph menu', () => {
  const locus = { refName: 'pp1', start: 99, end: 500, name: 'GENE1' }
  const withZoom = (model: ReturnType<typeof headerModel>) => model.model

  test('opens or re-anchors on the lane at the glyph', () => {
    const model = headerModel()
    const items = laneLocusMenuItems(withZoom(model), peach, locus)
    expect(labelsOf(items)).toEqual([
      'Open peach at GENE1',
      'Re-anchor on peach at GENE1',
    ])
    items.forEach(click)
    expect(model.calls).toEqual([
      'open peach pp1:100..500',
      'reanchor peach pp1:100..500',
    ])
  })

  test('a flipped lane opens reversed, as its header menu does', () => {
    const model = headerModel()
    const flipped = { ...peach, frame: { ...peach.frame, flipped: true } }
    laneLocusMenuItems(withZoom(model), flipped, locus).forEach(click)
    expect(model.calls).toEqual([
      'open peach pp1:100..500[rev]',
      'reanchor peach pp1:100..500[rev]',
    ])
  })

  test('an unheld lane offers no hop', () => {
    expect(
      laneLocusMenuItems(withZoom(headerModel({ held: false })), peach, locus),
    ).toEqual([])
  })

  test('an anchor glyph zooms the view to it', () => {
    const model = headerModel()
    const items = laneLocusMenuItems(withZoom(model), grape, locus)
    expect(labelsOf(items)).toEqual(['Zoom to GENE1'])
    items.forEach(click)
    expect(model.calls).toEqual(['zoom pp1:100..500'])
  })
})

test('a lane menu goes to each change its chip names, largest first', () => {
  const changes: LaneChange[] = [
    {
      at: 0,
      laneEnd: 0,
      laneBp: 0,
      anchorBp: 935_000,
      kind: 'deletion',
      anchor: { refName: 'chr1', start: 2_000_000, end: 2_935_000 },
    },
    {
      at: 0,
      laneEnd: 30_000,
      laneBp: 30_000,
      anchorBp: 0,
      kind: 'insertion',
      anchor: { refName: 'chr1', start: 5_000_000, end: 5_000_000 },
    },
  ]
  const ring = headerModel({ changes, hostNavigates: false }).model
  expect(labelsOf(laneHeaderMenuItems(ring, peach))).not.toContain('Go to')
  const { model, calls } = headerModel({ changes })
  const goTo = subMenuOf(
    findMenuItem(laneHeaderMenuItems(model, peach), 'Go to'),
  )
  expect(labelsOf(goTo)).toEqual(['935 kb deletion', '30 kb insertion'])
  goTo.forEach(click)
  expect(calls).toEqual([
    'zoom chr1:1532501..3402500',
    'zoom chr1:4985001..5015000',
  ])
})

test("a lane menu, the anchor's included, picks the lane's color, and clears a pin", () => {
  const { model, calls } = headerModel({ colorPins: { peach: 'red' } })
  const rowsOf = (lane: HeaderLane) => laneHeaderMenuItems(model, lane)
  clickMenuItem(rowsOf(grape), 'Color...')
  expect(hasMenuItem(rowsOf(grape), 'Clear lane color')).toBe(false)
  clickMenuItem(rowsOf(peach), 'Color...')
  clickMenuItem(rowsOf(peach), 'Clear lane color')
  expect(calls).toEqual([
    'color grape',
    'color peach',
    'set color peach undefined',
  ])
})

test('a lane the window places nothing of has no move, and the lane above it none past it', () => {
  const { model } = headerModel({ sortableLanes: ['peach'] })
  const disabled = (lane: HeaderLane) =>
    laneHeaderMenuItems(model, lane).flatMap(item =>
      'label' in item && `${item.label}`.startsWith('Move ')
        ? ['disabled' in item && item.disabled]
        : [],
    )
  expect(disabled({ ...peach, assemblyName: 'cacao' })).toEqual([true, true])
  expect(disabled(peach)).toEqual([true, true])
})

test('a mate lane whose gene track a crowded stack skipped is not said to have none', () => {
  const { model } = headerModel()
  const labels = (laneTakesFallbackGenes: () => boolean) =>
    laneHeaderMenuItems(
      { ...model, laneGeneAdapters: new Map(), laneTakesFallbackGenes },
      peach,
    ).map(item => ('label' in item ? item.label : undefined))
  expect(labels(() => true)).toContain('No gene track for this genome')
  expect(labels(() => false)).not.toContain('No gene track for this genome')
})

test('Order lanes by structure keeps the pin of a lane it does not draw', () => {
  const { model, calls } = trackModel({
    domain: ['{grape}chr4', 'd', 'c', 'grape', 'a'],
  })
  const { subMenu } = lanesMenuItem({
    ...model,
    laneStructureOrder: ['a', 'b', 'c'],
  })
  const item = subMenu.find(
    entry => 'label' in entry && entry.label === 'Order lanes by structure',
  )
  if (item && 'onClick' in item) {
    item.onClick()
  }
  expect(calls).toEqual(['order a,b,c,{grape}chr4,d'])
})

test("a spanned lane's region is the part of its span the frame shows", () => {
  const frame = { ...peach.frame, min: 200, max: 998 }
  const region = (span: { start: number; end: number }) =>
    laneRegion({ ...peach, frame: { ...frame, span } })
  expect(region({ start: 100, end: 300 })).toMatchObject({
    start: 200,
    end: 300,
  })
  expect(region({ start: 2000, end: 3000 })).toBeUndefined()
})
