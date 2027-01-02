import { readConfObject } from '@jbrowse/core/configuration'
import { createJBrowseTheme } from '@jbrowse/core/ui'
import { resolvePalette } from '@jbrowse/core/ui/palette'
import { getSession } from '@jbrowse/core/util'
import { findMenuItem, hasMenuItem } from '@jbrowse/display-test-utils'

import { alignmentsSortConfigSchema } from './alignmentsSortConfigSchema.ts'
import {
  bootAlignmentsDisplay,
  createTestAlignmentsDisplay,
  makeEmptyAlignmentsResult,
  oneReadWithMate,
} from './testUtils.ts'

import type { ResolvedBlock } from '../shared/hitTestTypes.ts'
import type { TestRegion } from './testUtils.ts'

// The track-menu sort anchors on the base under the center line. `pxToBp`
// answers with `offset`, a bp count INTO the region, while the sort's `pos` is
// compared against absolute genomic `readPositions` in the worker. The two
// coincide only on a region starting at 0 and drawn forward — which is what
// `navToLocString` builds, and why this survived. Every region here therefore
// starts somewhere else.
function createDisplay({
  start,
  end,
  reversed = false,
}: {
  start: number
  end: number
  reversed?: boolean
}) {
  console.warn = jest.fn()
  const { baseSession, mount } = bootAlignmentsDisplay()
  const Session = baseSession.volatile(() => ({
    rpcManager: {
      call: jest.fn(() => Promise.resolve(makeEmptyAlignmentsResult())),
    },
    theme: createJBrowseTheme(),
    palette: resolvePalette(),
    assemblyManager: {
      get: (name: string) =>
        name === 'volvox'
          ? {
              initialized: true,
              getCanonicalRefName2: (refName: string) => refName,
              configuration: { sequence: undefined },
            }
          : undefined,
    },
    notify: jest.fn(),
    notifyError: jest.fn(),
  }))
  const { view, display } = mount(Session)
  view.setWidth(800)
  view.setDisplayedRegions([
    { assemblyName: 'volvox', refName: 'ctgA', start, end, reversed },
  ])
  // one bp per px, so the center line sits 400bp into the region
  view.setNewView(1, 0)
  return { display, view }
}

test('the sort anchors at an absolute genomic coordinate', () => {
  const { display, view } = createDisplay({ start: 1000, end: 2000 })

  display.sortAtCenterLine('base')

  expect(view.centerLineInfo!.offset).toBeCloseTo(400)
  expect(display.sortColumn?.pos).toBe(1400)
})

// A flip keeps the region's bounds and reverses only the drawing, so `offset`
// is unchanged while the base actually under the center line is mirrored.
// Anchoring on the offset sorted the opposite column.
test('a reversed region anchors on the base drawn under the center line', () => {
  const { display } = createDisplay({
    start: 1000,
    end: 2000,
    reversed: true,
  })

  display.sortAtCenterLine('base')

  expect(display.sortColumn?.pos).toBe(1599)
})

test('a region starting at zero is unaffected', () => {
  const { display } = createDisplay({ start: 0, end: 50_000 })

  display.sortAtCenterLine('base')

  expect(display.sortColumn?.pos).toBe(400)
})

// A column sort replaces the whole-window order in the one `sort` slot. The
// old no-center-line fallback wrote `{pos: -1, refName: ''}` over it — a slot no layout can use (`sortForRegions` matches no
// region named '', and nothing ranks at -1), so picking a strand sort out of
// range threw away an active ordering and replaced it with nothing.
test('a sort with no center line warns and leaves the ordering alone', () => {
  const { display, view } = createDisplay({ start: 1000, end: 2000 })
  display.setSort('length')
  view.setDisplayedRegions([])

  display.sortAtCenterLine('strand')

  expect(display.sortColumn).toBeUndefined()
  expect(display.layoutOrder).toBe('length')
  expect(getSession(display).notify).toHaveBeenCalledWith(
    expect.stringContaining('Cannot sort'),
    'warning',
  )
})

// One slot: a whole-window order replaces a column sort, so the pileup cannot
// hold two orderings at once.
test.each(['position', 'length', 'spliced'] as const)(
  'setSort(%s) writes the order and drops the column sort',
  order => {
    const { display } = createDisplay({ start: 0, end: 50_000 })
    display.sortAtCenterLine('base')

    display.setSort(order)

    expect(display.layoutOrder).toBe(order)
    expect(display.sortColumn).toBeUndefined()
  },
)

test('a string sort is the field, and reads as the layout order', () => {
  // the shorthand lifts on the way in, so the snapshot field does not name it
  const node = alignmentsSortConfigSchema.create('spliced' as never)
  expect(readConfObject(node, 'field')).toBe('spliced')
  expect(readConfObject(node, 'pos')).toBeUndefined()

  const { display } = createDisplay({ start: 0, end: 50_000 })
  display.setSort('split')
  expect(display.layoutOrder).toBe('split')
  expect(display.sortColumn).toBeUndefined()
})

// The layout drops a sort at one position where the reads span chromosomes
test('with reads on two chromosomes the sorts at a position say why they are off', () => {
  const withRead = (refName: string, key: string) => ({
    refName,
    groups: [{ data: oneReadWithMate(undefined, { key, name: key }) }],
  })
  const block = {
    refName: 'ctgA',
    rpcData: {} as ResolvedBlock['rpcData'],
    bpRange: [0, 100] as [number, number],
    blockStartPx: 0,
    blockWidth: 100,
    reversed: false,
  }
  const columnSort = (regions: TestRegion[]) => {
    const { display } = createTestAlignmentsDisplay({ regions })
    display.openContextMenu({
      clientX: 0,
      clientY: 0,
      hit: { block, genomicPos: 50 },
      featureId: 'r0',
    })
    const menu = display.trackMenuItems()
    return {
      base: findMenuItem(menu, 'Base')?.disabledHelpText,
      longest: !!findMenuItem(menu, 'Longest reads first')?.disabled,
      rightClick: hasMenuItem(display.contextMenuItems(), 'Sort by'),
    }
  }
  const one = withRead('ctgA', 'r0')
  expect(columnSort([one, withRead('ctgB', 'r1')])).toEqual({
    base: expect.stringMatching(/several chromosomes/),
    longest: false,
    rightClick: false,
  })
  for (const other of [withRead('ctgA', 'r1'), { refName: 'ctgB' }]) {
    expect(columnSort([one, other])).toEqual({
      base: undefined,
      longest: false,
      rightClick: true,
    })
  }
})
