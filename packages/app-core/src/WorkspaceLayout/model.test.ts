import TimeTraveller from '@jbrowse/core/util/TimeTraveller'
import { applySnapshot, getSnapshot, types } from '@jbrowse/mobx-state-tree'
import { autorun } from 'mobx'

import { WorkspaceLayoutMixin } from './model.ts'
import { activeTabOf } from './tree.ts'

import type { LayoutSpecNode } from './spec.ts'
import type { PanelNode } from './tree.ts'

const BareSession = types.compose(
  'BareSession',
  types.model({ name: types.string }),
  WorkspaceLayoutMixin(),
)

const TestSession = types
  .compose(
    'TestSession',
    types.model({
      name: types.string,
      views: types.array(types.model({ id: types.identifier })),
    }),
    WorkspaceLayoutMixin(),
  )
  .actions(self => {
    const base = self.addViewToTab
    return {
      addViewToTab(tabId: string, viewId: string) {
        if (!self.views.some(v => v.id === viewId)) {
          self.views.push({ id: viewId })
        }
        base(tabId, viewId)
      },
    }
  })

function createSession() {
  const session = TestSession.create({ name: 'test' })
  session.addViewToTab(session.tabs[0]!.id, 'view-1')
  return session
}

test('a split is one action and the tree is immediately consistent', () => {
  const session = createSession()
  const left = session.panels[0]!.id
  const right = session.splitPanel(left, 'row')!.id

  expect(session.panels.map(p => p.id)).toEqual([left, right])
  expect(session.activePanelId).toBe(right)
  expect(session.panelContainingView('view-1')?.id).toBe(left)
})

test('a new tab lands in the cell it was asked for, and becomes active', () => {
  const session = createSession()
  const panelId = session.panels[0]!.id
  const tab = session.addTab(panelId)!

  const panel = session.panels[0]!
  expect(panel.tabs.map(t => t.id)).toEqual([session.tabs[0]!.id, tab.id])
  expect(panel.activeTabId).toBe(tab.id)
  expect(tab.viewIds).toEqual([])
})

test('closing a tab falls back to its left neighbour', () => {
  const session = createSession()
  const panelId = session.panels[0]!.id
  const first = session.tabs[0]!.id
  const second = session.addTab(panelId)!.id
  const third = session.addTab(panelId)!.id
  expect(activeTabOf(session.tree, panelId)?.id).toBe(third)

  session.closeTab(third)
  expect(activeTabOf(session.tree, panelId)?.id).toBe(second)
  session.closeTab(second)
  expect(activeTabOf(session.tree, panelId)?.id).toBe(first)
})

test('undo is applySnapshot, with nothing to notify', () => {
  const session = createSession()
  const before = getSnapshot(session)

  const right = session.splitPanel(session.panels[0]!.id, 'row')!
  session.addViewToTab(right.tabs[0]!.id, 'view-2')
  expect(session.panels.length).toBe(2)

  applySnapshot(session, before)

  expect(session.panels.length).toBe(1)
  expect(session.panelContainingView('view-1')).toBeDefined()
  expect(session.panelContainingView('view-2')).toBeUndefined()
})

// a snapshot from a settled layout would truncate the redo stack
test('a settled layout produces no further snapshots', () => {
  const session = createSession()
  session.splitPanel(session.panels[0]!.id, 'row')

  let snapshots = 0
  const dispose = autorun(() => {
    getSnapshot(session)
    snapshots++
  })
  expect(snapshots).toBe(1)

  for (let i = 0; i < 10; i++) {
    expect(session.panels.length).toBe(2)
    expect(session.tree).toBeDefined()
  }
  expect(snapshots).toBe(1)
  dispose()
})

test('sizes survive a snapshot round trip at depth', () => {
  const session = createSession()
  const p1 = session.panels[0]!.id
  const p2 = session.splitPanel(p1, 'row')!.id
  session.splitPanel(p2, 'column')

  const branch = session.layout as unknown as { id: string }
  session.setSizes(branch.id, [0.7, 0.3])

  const snapshot = getSnapshot(session)
  const restored = TestSession.create(snapshot)
  const restoredBranch = restored.layout as unknown as {
    children: { size: number }[]
  }
  expect(restoredBranch.children.map(c => Number(c.size.toFixed(2)))).toEqual([
    0.7, 0.3,
  ])
  expect(restored.panels.length).toBe(3)
})

test('homing is one-directional: unassigned views land, departed views leave', () => {
  const session = createSession()
  const right = session.splitPanel(session.panels[0]!.id, 'row')!

  session.homeUnassignedViews(['view-1', 'view-2'])
  expect(session.panelContainingView('view-2')?.id).toBe(right.id)

  session.homeUnassignedViews(['view-1'])
  expect(session.panelContainingView('view-2')).toBeUndefined()
  expect(session.panelContainingView('view-1')).toBeDefined()
})

test('closing a panel drops its tabs from the layout', () => {
  const session = createSession()
  const right = session.splitPanel(session.panels[0]!.id, 'row')!
  session.addViewToTab(right.tabs[0]!.id, 'view-2')

  session.closePanel(right.id)

  expect(session.panels.length).toBe(1)
  expect(session.panelContainingView('view-2')).toBeUndefined()
  expect(session.activePanelId).toBe(session.panels[0]!.id)
})

test('a renamed tab keeps its title; an unnamed one has none to keep', () => {
  const session = createSession()
  const tabId = session.tabs[0]!.id
  expect(session.findTab(tabId)?.tab.title).toBeUndefined()

  session.renameTab(tabId, 'My comparison')
  expect(session.findTab(tabId)?.tab.title).toBe('My comparison')

  session.renameTab(tabId, undefined)
  expect(session.findTab(tabId)?.tab.title).toBeUndefined()
})

// MST finishes one action before reactions run, so the reaction sees no
// half-applied tree
test('a reaction rearranging the workspace during a close is just two actions', () => {
  const session = createSession()
  const right = session.splitPanel(session.panels[0]!.id, 'row')!
  session.addViewToTab(right.tabs[0]!.id, 'view-2')
  session.addViewToTab(right.tabs[0]!.id, 'view-3')

  const allViews = ['view-1', 'view-2', 'view-3']
  let rearrangements = 0
  const dispose = autorun(() => {
    const homeless = allViews.filter(id => !session.panelContainingView(id))
    if (homeless.length > 0) {
      rearrangements++
      session.homeUnassignedViews(allViews)
    }
  })

  session.closePanel(right.id)

  expect(rearrangements).toBe(1)
  for (const id of allViews) {
    expect(session.panelContainingView(id)).toBeDefined()
  }
  expect(session.panels.length).toBe(1)
  dispose()
})

// each tiling shape must reach the tree, not only the spec
test('tiling horizontally gives every view a cell of one row', () => {
  const session = createSession()
  session.addViewToTab(session.tabs[0]!.id, 'view-2')
  session.addViewToTab(session.tabs[0]!.id, 'view-3')

  session.tileViews('horizontal')

  expect(session.panels).toHaveLength(3)
  expect(session.tabs.map(t => [...t.viewIds])).toEqual([
    ['view-1'],
    ['view-2'],
    ['view-3'],
  ])
})

test('tiling into tabs collapses the grid back to one cell', () => {
  const session = createSession()
  const right = session.splitPanel(session.panels[0]!.id, 'row')!
  session.addViewToTab(right.tabs[0]!.id, 'view-2')

  session.tileViews('tabs')

  expect(session.panels).toHaveLength(1)
  expect(session.tabs.map(t => [...t.viewIds])).toEqual([
    ['view-1'],
    ['view-2'],
  ])
})

// a plugin calling `setPendingMove` (protein3d) wants its view on screen, not
// in a background tab
describe('setPendingMove', () => {
  const shownIn = (session: ReturnType<typeof createSession>, i: number) =>
    activeTabOf(session.tree, session.panels[i]!.id)?.viewIds

  test('a new tab is the tab that shows', () => {
    const session = createSession()
    session.addViewToTab(session.tabs[0]!.id, 'view-2')

    session.setPendingMove({ type: 'newTab', viewId: 'view-2' }, [
      'view-1',
      'view-2',
    ])

    expect(session.panels).toHaveLength(1)
    expect(session.tabs.map(t => [...t.viewIds])).toEqual([
      ['view-1'],
      ['view-2'],
    ])
    expect(shownIn(session, 0)).toEqual(['view-2'])
  })

  test('a split right shows the view, and makes its cell the active one', () => {
    const session = createSession()
    session.addViewToTab(session.tabs[0]!.id, 'view-2')

    session.setPendingMove({ type: 'splitRight', viewId: 'view-2' }, [
      'view-1',
      'view-2',
    ])

    expect(session.panels).toHaveLength(2)
    expect(shownIn(session, 1)).toEqual(['view-2'])
    expect(session.activePanelId).toBe(session.panels[1]!.id)
  })

  test('keeps the arrangement it moves the view out of', () => {
    const session = createViewsSession()
    session.moveViewToSplit('v2', 'row')
    const right = session.panels[1]!.id
    const renamed = session.tabs[1]!.id
    session.renameTab(renamed, 'mine')
    session.setSizes(session.tree.id, [0.7, 0.3])

    session.setPendingMove({ type: 'newTab', viewId: 'v3' })

    expect(session.panels.map(p => p.id)).toContain(right)
    expect(session.findTab(renamed)?.tab.title).toBe('mine')
    expect(session.panels.map(p => p.size)).toEqual([0.7, 0.3])
    expect(session.tabs.map(t => [...t.viewIds])).toEqual([
      ['v1'],
      ['v3'],
      ['v2'],
    ])
    expect(activeTabOf(session.tree, session.panels[0]!.id)?.viewIds).toEqual([
      'v3',
    ])
  })

  test('with nothing to move relative to, the view takes the space', () => {
    const session = createSession()

    session.setPendingMove({ type: 'splitRight', viewId: 'view-1' }, ['view-1'])

    expect(session.panels).toHaveLength(1)
    expect(shownIn(session, 0)).toEqual(['view-1'])
  })
})

test('a tiling leaves every view somewhere, and homing after it is a no-op', () => {
  const session = createSession()
  const ids = ['view-1', 'view-2', 'view-3', 'view-4', 'view-5']
  for (const id of ids.slice(1)) {
    session.addViewToTab(session.tabs[0]!.id, id)
  }

  session.tileViews('grid')
  const tiled = getSnapshot(session.layout)
  // otherwise the homing autorun would undo the arrangement
  session.homeUnassignedViews(ids)

  expect(getSnapshot(session.layout)).toEqual(tiled)
  for (const id of ids) {
    expect(session.tabContainingView(id)).toBeDefined()
  }
})

// a `this.` hop binds to the block's own literal and would skip an override;
// only overriding shows the difference
test('the sugars call the applyLayoutSpec the session actually has', () => {
  const calls: string[] = []
  const Overridden = TestSession.actions(self => {
    const base = self.applyLayoutSpec
    return {
      applyLayoutSpec(spec: Parameters<typeof base>[0]) {
        calls.push('override')
        return base(spec)
      },
    }
  })

  const session = Overridden.create({ name: 'test' })
  session.addViewToTab(session.tabs[0]!.id, 'view-1')

  session.tileViews('grid')

  expect(calls).toEqual(['override'])
})

describe('maximize', () => {
  function twoCells() {
    const session = createSession()
    const left = session.panels[0]!.id
    const right = session.splitPanel(left, 'row')!.id
    return { session, left, right }
  }

  test('a toggle maximizes, and toggling the same cell restores', () => {
    const { session, left } = twoCells()

    session.toggleMaximizedPanel(left)
    expect(session.maximizedPanelId).toBe(left)
    expect(session.activePanelId).toBe(left)

    session.toggleMaximizedPanel(left)
    expect(session.maximizedPanelId).toBeUndefined()
  })

  test('maximizing another cell moves the mode', () => {
    const { session, left, right } = twoCells()
    session.toggleMaximizedPanel(left)

    session.toggleMaximizedPanel(right)

    expect(session.maximizedPanelId).toBe(right)
  })

  test('a cell that is not there cannot be maximized', () => {
    const { session } = twoCells()
    session.toggleMaximizedPanel('panel-does-not-exist')
    expect(session.maximizedPanelId).toBeUndefined()
  })

  test('the visible tree is the maximized cell alone, at full size', () => {
    const { session, right } = twoCells()
    session.setSizes(
      (session.layout as unknown as { id: string }).id,
      [0.7, 0.3],
    )

    session.toggleMaximizedPanel(right)

    const visible = session.visibleTree as PanelNode
    expect(visible.id).toBe(right)
    expect(visible.size).toBe(1)
    expect('children' in visible).toBe(false)
  })

  test('with nothing maximized the visible tree is the whole tree', () => {
    const { session } = twoCells()
    expect(session.visibleTree).toEqual(session.tree)
  })

  test('closing the maximized cell restores rather than moving the mode', () => {
    const { session, left, right } = twoCells()
    session.toggleMaximizedPanel(right)

    session.closePanel(right)

    expect(session.maximizedPanelId).toBeUndefined()
    expect(session.activePanelId).toBe(left)
  })

  test('closing the last tab of the maximized cell restores', () => {
    const { session, right } = twoCells()
    session.toggleMaximizedPanel(right)

    session.closeTab(activeTabOf(session.tree, right)!.id)

    expect(session.panels).toHaveLength(1)
    expect(session.maximizedPanelId).toBeUndefined()
  })

  test.each([
    [
      'a split of the maximized cell',
      (s: ReturnType<typeof createSession>, id: string) => {
        s.splitPanel(id, 'row')
      },
    ],
    [
      'an edge drop that makes a new cell',
      (s: ReturnType<typeof createSession>, id: string) => {
        s.dropTabInNewSplit(activeTabOf(s.tree, id)!.id, id, 'column', false)
      },
    ],
    [
      'moving a view out to a split',
      (s: ReturnType<typeof createSession>) => {
        s.moveViewToSplit('view-1', 'row')
      },
    ],
    [
      'a whole-workspace tiling',
      (s: ReturnType<typeof createSession>) => {
        s.tileViews('horizontal')
      },
    ],
  ])('%s leaves the mode', (_name, act) => {
    const { session, left } = twoCells()
    session.toggleMaximizedPanel(left)

    act(session, left)

    expect(session.maximizedPanelId).toBeUndefined()
  })

  test('working inside the maximized cell keeps it maximized', () => {
    const { session, left } = twoCells()
    session.toggleMaximizedPanel(left)

    const tab = session.addTab(left)!
    session.renameTab(tab.id, 'named')
    session.setActiveTab(left, tab.id)
    session.addViewToTab(tab.id, 'view-9')

    expect(session.maximizedPanelId).toBe(left)
  })

  test('the mode is in the snapshot, and undo steps through it', () => {
    const { session, left } = twoCells()
    const before = getSnapshot(session)

    session.toggleMaximizedPanel(left)
    expect(getSnapshot(session)).not.toEqual(before)

    applySnapshot(session, before)
    expect(session.maximizedPanelId).toBeUndefined()
  })
})

const ViewsSession = types.compose(
  'ViewsSession',
  types.model({
    views: types.array(types.model({ id: types.identifier })),
  }),
  WorkspaceLayoutMixin(),
)

function createViewsSession() {
  const session = ViewsSession.create({
    views: [{ id: 'v1' }, { id: 'v2' }, { id: 'v3' }],
  })
  session.homeUnassignedViews(['v1', 'v2', 'v3'])
  return session
}

describe('a session saved before the workspace was always on', () => {
  const split = {
    id: 'branch-1',
    size: 1,
    direction: 'row',
    children: [
      { id: 'panel-1', size: 0.5, tabs: [{ id: 'tab-1', viewIds: ['v1'] }] },
      { id: 'panel-2', size: 0.5, tabs: [{ id: 'tab-2', viewIds: ['v2'] }] },
    ],
  }
  const views = [{ id: 'v1' }, { id: 'v2' }]

  test('with workspaces off opens as the stack it showed', () => {
    const session = ViewsSession.create({
      views,
      layout: split,
      activePanelId: 'panel-2',
      useWorkspaces: false,
    } as never)
    session.homeUnassignedViews(['v1', 'v2'])

    expect(session.panels).toHaveLength(1)
    expect(session.tabs.map(t => [...t.viewIds])).toEqual([['v1', 'v2']])
  })

  test('with workspaces on keeps its arrangement', () => {
    const session = ViewsSession.create({
      views,
      layout: split,
      useWorkspaces: true,
    } as never)

    expect(session.panels.map(p => p.id)).toEqual(['panel-1', 'panel-2'])
  })
})

test('applyLayoutSpec counts a leaf index into session.views, beside ids', () => {
  const session = createViewsSession()

  const stated = session.applyLayoutSpec({
    direction: 'horizontal',
    children: [{ views: [2, 'v1'] }, { views: [1] }],
  })

  expect(stated).toEqual(['v3', 'v1', 'v2'])
  expect(session.tabs.map(t => [...t.viewIds])).toEqual([['v3', 'v1'], ['v2']])
})

describe('layoutViews', () => {
  const order: string[] = []
  const HostSession = ViewsSession.actions(() => ({
    orderViews(ids: string[]) {
      order.push(`order:${ids.join(',')}`)
    },
  }))

  beforeEach(() => {
    order.length = 0
  })

  test('applies the spec and orders the views', () => {
    const session = HostSession.create({
      views: [{ id: 'v1' }, { id: 'v2' }, { id: 'v3' }],
    })
    session.homeUnassignedViews(['v1', 'v2', 'v3'])
    const seated = session.layoutViews({
      direction: 'horizontal',
      children: [{ views: ['v2'] }, { views: [0, 'v3'] }],
    })
    expect(seated).toEqual(['v2', 'v1', 'v3'])
    expect(order).toEqual(['order:v2,v1,v3'])
    expect(session.tabs.map(t => [...t.viewIds])).toEqual([
      ['v2'],
      ['v1', 'v3'],
    ])
  })

  test.each([
    ['seating no view', { children: [] }, /seats no views/],
    ['naming no view the session has', { views: ['nope'] }, /view id "nope"/],
  ])('a layout %s throws before changing anything', (_, spec, message) => {
    const session = HostSession.create({ views: [{ id: 'v1' }] })
    session.homeUnassignedViews(['v1'])
    const before = getSnapshot(session.layout)
    expect(() => session.layoutViews(spec)).toThrow(message)
    expect(order).toEqual([])
    expect(getSnapshot(session.layout)).toEqual(before)
  })

  test('a host with no view list says so', () => {
    const session = createViewsSession()
    expect(() => session.layoutViews({ views: ['v1'] })).toThrow(
      /composed with MultipleViewsSessionMixin/,
    )
  })
})

// shapes an untyped caller (MCP run_javascript) can send, hence the cast
test.each([
  [
    'a leaf spelled viewIds',
    { viewIds: ['v1'] },
    /unrecognized key\(s\) "viewIds"/,
  ],
  [
    'one view seated in two cells',
    { direction: 'horizontal', children: [{ views: ['v1'] }, { views: [0] }] },
    /seats view "v1" in more than one cell/,
  ],
  [
    'an index past the end',
    { views: [3] },
    /view index 3, but the session has 3 view\(s\) \(indexes 0-2\)/,
  ],
  [
    'an id no view has',
    { views: ['nope'] },
    /view id "nope".*ids: "v1", "v2", "v3"/,
  ],
  ['a non-array views', { views: 'v1' }, /"views" is an array.*received "v1"/],
  [
    'the tree’s own word for a direction',
    { direction: 'column', children: [{ views: [0] }, { views: [1] }] },
    /"direction" is "horizontal", "vertical" or "tabs"; received "column"/,
  ],
])(
  'applyLayoutSpec refuses %s, naming what it received, and leaves the tree alone',
  (_, spec, message) => {
    const session = createViewsSession()
    const before = getSnapshot(session.layout)

    expect(() =>
      session.applyLayoutSpec(spec as unknown as LayoutSpecNode),
    ).toThrow(message)
    expect(getSnapshot(session.layout)).toEqual(before)
  },
)

test('a view the spec leaves out joins the first cell', () => {
  const session = createViewsSession()

  session.applyLayoutSpec({
    direction: 'horizontal',
    children: [{ views: [0] }, { views: [1] }],
  })

  expect(session.tabs.map(t => [...t.viewIds])).toEqual([['v1', 'v3'], ['v2']])
})

test('a node stating neither views nor children is one cell of every view', () => {
  const session = createViewsSession()

  session.applyLayoutSpec({})

  expect(session.tabs.map(t => [...t.viewIds])).toEqual([['v1', 'v2', 'v3']])
})

test('an empty leaf beside a populated one costs only its own cell', () => {
  const session = createViewsSession()

  session.applyLayoutSpec({
    direction: 'horizontal',
    children: [{ views: [0, 1, 2] }, { size: 30 }],
  })

  expect(session.tabs.map(t => [...t.viewIds])).toEqual([['v1', 'v2', 'v3']])
})

// a plugin's id list can be stale, and a throw here breaks a launch nobody wraps
describe('a stale id in a caller-supplied list', () => {
  test('costs setPendingMove nothing, since it reads the session', () => {
    const session = createViewsSession()

    expect(() => {
      session.setPendingMove({ type: 'splitRight', viewId: 'v3' }, [
        'v1',
        'gone',
        'v3',
      ])
    }).not.toThrow()
    expect(session.tabs.map(t => [...t.viewIds])).toEqual([
      ['v1', 'v2'],
      ['v3'],
    ])
  })

  test('leaves setPendingMove nothing to move when it is the moved view', () => {
    const session = createViewsSession()
    const before = getSnapshot(session.layout)

    expect(() => {
      session.setPendingMove({ type: 'newTab', viewId: 'gone' })
    }).not.toThrow()
    expect(getSnapshot(session.layout)).toEqual(before)
  })
})

test('an index means nothing on a host with no view list, and says so', () => {
  const session = BareSession.create({ name: 'test' })
  session.addViewToTab(session.tabs[0]!.id, 'view-1')

  expect(() => session.applyLayoutSpec({ views: [0] })).toThrow(
    /no view list for an index to count into/,
  )
  expect(session.applyLayoutSpec({ views: ['view-1'] })).toEqual(['view-1'])
})

test('moveViewToSplit without a view list homes the whole session', () => {
  const session = createViewsSession()

  session.moveViewToSplit('v2', 'row')

  expect(session.panels).toHaveLength(2)
  expect(session.tabs.map(t => [...t.viewIds])).toEqual([['v1', 'v3'], ['v2']])
})

test('splitting out the only view of a cell leaves no blank cell behind', () => {
  const session = createViewsSession()
  session.moveViewToSplit('v2', 'row')

  session.moveViewToSplit('v2', 'row')

  expect(session.panels).toHaveLength(2)
  expect(session.tabs.map(t => [...t.viewIds])).toEqual([['v1', 'v3'], ['v2']])
})

test('moveViewToSplit column puts the new cell below', () => {
  const session = createViewsSession()

  session.moveViewToSplit('v2', 'column')

  const root = session.tree
  expect('direction' in root && root.direction).toBe('column')
  expect(session.tabs.map(t => [...t.viewIds])).toEqual([['v1', 'v3'], ['v2']])
})

describe('moveViewToTab', () => {
  test('into a cell hidden by maximize leaves maximize, so it lands on screen', () => {
    const session = createViewsSession()
    session.moveViewToSplit('v2', 'row')
    const [left, right] = session.panels
    session.toggleMaximizedPanel(left!.id)

    session.moveViewToTab('v3', right!.tabs[0]!.id)
    session.homeUnassignedViews(['v1', 'v2', 'v3', 'v4'])

    expect(session.maximizedPanelId).toBeUndefined()
    expect(session.panelContainingView('v4')?.id).toBe(right!.id)
  })

  test('joins an existing tab in another cell, and shows it', () => {
    const session = createViewsSession()
    session.moveViewToSplit('v2', 'row')
    const target = session.tabs[1]!.id

    session.moveViewToTab('v3', target)

    expect(session.tabs.map(t => [...t.viewIds])).toEqual([
      ['v1'],
      ['v2', 'v3'],
    ])
    expect(session.activePanelId).toBe(session.panels[1]!.id)
    expect(activeTabOf(session.tree, session.panels[1]!.id)?.id).toBe(target)
  })

  test('takes the emptied cell away with it', () => {
    const session = createViewsSession()
    session.moveViewToSplit('v2', 'row')

    session.moveViewToTab('v2', session.tabs[0]!.id)

    expect(session.panels).toHaveLength(1)
    expect(session.tabs.map(t => [...t.viewIds])).toEqual([['v1', 'v3', 'v2']])
  })

  test('to the tab it is already in, or one that is not there, does nothing', () => {
    const session = createViewsSession()
    const before = getSnapshot(session.layout)

    session.moveViewToTab('v1', session.tabs[0]!.id)
    session.moveViewToTab('v1', 'no-such-tab')

    expect(getSnapshot(session.layout)).toEqual(before)
  })
})

test('moveViewToNewTab with one argument keeps the other views homed', () => {
  const session = createViewsSession()

  session.moveViewToNewTab('v2')

  expect(session.panels).toHaveLength(1)
  expect(session.tabs.map(t => [...t.viewIds])).toEqual([['v1', 'v3'], ['v2']])
})

const ClosingSession = types
  .compose(
    'ClosingSession',
    types.model({
      views: types.array(types.model({ id: types.identifier })),
    }),
    WorkspaceLayoutMixin(),
  )
  .actions(self => ({
    addView(id: string) {
      self.views.push({ id })
    },
    removeView(view: { id: string }) {
      self.views.replace(self.views.filter(v => v.id !== view.id))
    },
  }))

function createClosingSession() {
  const session = ClosingSession.create({
    views: [{ id: 'v1' }, { id: 'v2' }, { id: 'v3' }],
  })
  session.homeUnassignedViews(['v1', 'v2', 'v3'])
  return session
}

describe('isViewHidden', () => {
  const hidden = (session: ReturnType<typeof createClosingSession>) =>
    session.views.map(v => v.id).filter(id => session.isViewHidden(id))

  test('a view in a tab that is not showing', () => {
    const session = createClosingSession()
    expect(hidden(session)).toEqual([])

    session.moveViewToNewTab('v2')
    expect(hidden(session)).toEqual(['v1', 'v3'])
  })

  test('a view in a cell another one is maximized over', () => {
    const session = createClosingSession()
    session.moveViewToSplit('v2', 'row')
    expect(hidden(session)).toEqual([])

    session.toggleMaximizedPanel(session.panels[0]!.id)
    expect(hidden(session)).toEqual(['v2'])
  })

  test('not a view no tab holds yet', () => {
    expect(createClosingSession().isViewHidden('v4')).toBe(false)
  })
})

describe('undo after looking around the workspace', () => {
  beforeEach(() => {
    jest.useFakeTimers()
  })
  afterEach(() => {
    jest.useRealTimers()
  })

  test.each([
    [
      'tab switches',
      (session: ReturnType<typeof createClosingSession>, i: number) => {
        const [panel] = session.panels
        session.setActiveTab(panel!.id, panel!.tabs[i % 2]!.id)
      },
    ],
    [
      'maximizing',
      (session: ReturnType<typeof createClosingSession>) => {
        session.toggleMaximizedPanel(session.panels[0]!.id)
      },
    ],
  ])('%s leaves a closed view in reach', (_, look) => {
    const session = createClosingSession()
    session.moveViewToNewTab('v2')
    const undo = TimeTraveller.create({}, { targetStore: session })
    undo.initialize()
    session.closeView('v3')
    jest.advanceTimersByTime(300)

    for (let i = 0; i < 25; i++) {
      look(session, i)
      jest.advanceTimersByTime(300)
    }
    while (undo.canUndo) {
      undo.undo()
    }

    expect(session.views.map(v => v.id)).toEqual(['v1', 'v2', 'v3'])
  })
})

describe('closeView', () => {
  test('takes the view out of the session and the cell it empties', () => {
    const session = createClosingSession()
    session.moveViewToSplit('v2', 'row')
    const [left] = session.panels

    session.closeView('v2')

    expect(session.views.map(v => v.id)).toEqual(['v1', 'v3'])
    expect(session.panels.map(p => p.id)).toEqual([left!.id])
    expect(session.activePanelId).toBe(left!.id)
  })

  test('a launch after it lands in a cell that is still there', () => {
    const session = createClosingSession()
    session.moveViewToSplit('v2', 'row')

    session.closeView('v2')
    session.addView('v4')
    session.homeUnassignedViews(['v1', 'v3', 'v4'])

    expect(session.panels).toHaveLength(1)
    expect(session.tabs.map(t => [...t.viewIds])).toEqual([['v1', 'v3', 'v4']])
  })

  test('takes an emptied tab, and leaves its cell to the other tabs', () => {
    const session = createClosingSession()
    session.moveViewToNewTab('v2')

    session.closeView('v2')

    expect(session.panels).toHaveLength(1)
    expect(session.tabs.map(t => [...t.viewIds])).toEqual([['v1', 'v3']])
  })

  test('closing every view leaves one empty tab showing the launcher', () => {
    const session = createClosingSession()
    session.moveViewToSplit('v2', 'row')
    session.moveViewToNewTab('v3')

    for (const id of ['v1', 'v2', 'v3']) {
      session.closeView(id)
    }

    expect(session.views).toHaveLength(0)
    expect(session.panels).toHaveLength(1)
    expect(session.tabs.map(t => [...t.viewIds])).toEqual([[]])
  })

  test('closing the last view of the maximized cell restores', () => {
    const session = createClosingSession()
    const right = session.moveViewToSplit('v2', 'row')!
    session.toggleMaximizedPanel(right)

    session.closeView('v2')

    expect(session.maximizedPanelId).toBeUndefined()
    expect(session.panels).toHaveLength(1)
  })

  test('undo brings back the view and its cell together', () => {
    const session = createClosingSession()
    session.moveViewToSplit('v2', 'row')
    const before = getSnapshot(session)

    session.closeView('v2')
    applySnapshot(session, before)

    expect(session.views.map(v => v.id)).toEqual(['v1', 'v2', 'v3'])
    expect(session.panels).toHaveLength(2)
    expect(session.panelContainingView('v2')?.id).toBe(session.panels[1]!.id)
  })

  test('session.removeView keeps the emptied cell for a view put in its place', () => {
    const session = createClosingSession()
    session.moveViewToSplit('v2', 'row')

    session.removeView({ id: 'v2' })
    session.homeUnassignedViews(['v1', 'v3'])

    expect(session.panels).toHaveLength(2)
  })

  test('a view that is not in the session changes nothing', () => {
    const session = createClosingSession()
    const before = getSnapshot(session)

    session.closeView('no-such-view')

    expect(getSnapshot(session)).toEqual(before)
  })

  test('a host that cannot remove views keeps its layout', () => {
    const session = createViewsSession()
    const before = getSnapshot(session)

    session.closeView('v1')

    expect(getSnapshot(session)).toEqual(before)
  })
})

const ClosingRoot = types.model('ClosingRoot', { session: ClosingSession })

// attached, so the homing autorun runs and would re-seat a view left behind
function createAttachedClosingSession() {
  const { session } = ClosingRoot.create({
    session: { views: [{ id: 'v1' }, { id: 'v2' }, { id: 'v3' }] },
  })
  return session
}

describe('closing a tab or a cell closes its views', () => {
  test('a closed tab’s views do not come back in the tab beside it', () => {
    const session = createAttachedClosingSession()
    session.moveViewToNewTab('v3')
    const [first, second] = session.tabs

    session.closeTab(first!.id)

    expect(session.tabs.map(t => t.id)).toEqual([second!.id])
    expect(session.tabs.map(t => [...t.viewIds])).toEqual([['v3']])
    expect(session.views.map(v => v.id)).toEqual(['v3'])
  })

  test('a closed cell’s views do not come back in the cell that is left', () => {
    const session = createAttachedClosingSession()
    const right = session.moveViewToSplit('v2', 'row')!
    session.moveViewToTab('v3', session.tabContainingView('v2')!.tab.id)

    session.closePanel(right)

    expect(session.panels).toHaveLength(1)
    expect(session.tabs.map(t => [...t.viewIds])).toEqual([['v1']])
    expect(session.views.map(v => v.id)).toEqual(['v1'])
  })

  test('closing the last tab leaves one empty tab showing the launcher', () => {
    const session = createAttachedClosingSession()

    session.closeTab(session.tabs[0]!.id)

    expect(session.views).toHaveLength(0)
    expect(session.panels).toHaveLength(1)
    expect(session.tabs.map(t => [...t.viewIds])).toEqual([[]])
  })

  test('a view the tab still lists but the session already lost is passed over', () => {
    const session = createClosingSession()
    session.moveViewToNewTab('v3')
    const first = session.tabContainingView('v1')!.tab.id
    session.removeView({ id: 'v2' })
    expect(session.findTab(first)?.tab.viewIds).toContain('v2')

    session.closeTab(first)

    expect(session.views.map(v => v.id)).toEqual(['v3'])
    expect(session.findTab(first)).toBeUndefined()
  })

  test('a tab or cell that is not there closes no views', () => {
    const session = createAttachedClosingSession()

    session.closeTab('no-such-tab')
    session.closePanel('no-such-panel')

    expect(session.views.map(v => v.id)).toEqual(['v1', 'v2', 'v3'])
  })

  test('a host that cannot remove views still closes the tab', () => {
    const session = createViewsSession()
    session.moveViewToNewTab('v2')

    session.closeTab(session.tabContainingView('v2')!.tab.id)

    expect(session.tabs.map(t => [...t.viewIds])).toEqual([['v1', 'v3']])
  })
})
