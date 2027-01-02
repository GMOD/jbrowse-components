import {
  applyConfSettings,
  getConf,
  setConf,
} from '@jbrowse/core/configuration'
import { SimpleFeature } from '@jbrowse/core/util'
import { getSnapshot } from '@jbrowse/mobx-state-tree'
import { autorun, when } from 'mobx'

import { laneHeaderMenuItems, showSubMenuItems } from './menus.ts'
import { createDisplayWithSession } from './testEnv.ts'

import type { LaneRowsSetting } from './copyLane.ts'
import type { ClusterHierarchyNode } from '@jbrowse/tree-sidebar'

// volvox is the anchor, which the tree is written with last
const TREE = '((a,(b,c)),((d,e),volvox));'

const oneEach = (lanes: string[]) =>
  lanes.map((lane): [string, string] => [lane, 'c1'])

const featuresAt = (places: [string, string][]) =>
  places.map(
    ([assemblyName, refName], i) =>
      new SimpleFeature({
        uniqueId: `${assemblyName}-${refName}-${i}`,
        refName: 'ctgA',
        start: 0,
        end: 12_000,
        strand: 1,
        mate: { assemblyName, refName, start: 0, end: 12_000 },
      }),
  )

async function displayWith(
  rows: Record<string, unknown>,
  {
    places = oneEach(['a', 'b', 'c', 'd', 'e']),
    laneField,
  }: { places?: [string, string][]; laneField?: LaneRowsSetting } = {},
) {
  const { display } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', 'e', 'd', 'c', 'b', 'a', 'x'],
    geneTracks: [],
    laneField,
  })
  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  expect(applyConfSettings(display.configuration, { rows }).failed).toEqual([])
  display.setFeatures(featuresAt(places), 'volvox')
  return display
}

type Display = Awaited<ReturnType<typeof displayWith>>

function tipNodes(display: Display) {
  const out: ClusterHierarchyNode[] = []
  const walk = (node: ClusterHierarchyNode) => {
    if (node.children?.length) {
      for (const child of node.children) {
        walk(child)
      }
    } else {
      out.push(node)
    }
  }
  if (display.hierarchy) {
    walk(display.hierarchy)
  }
  return out
}

const tips = (display: Display) => tipNodes(display).map(n => n.data.name)

test('lanes stack down the tree, turned to put the anchor first', async () => {
  const display = await displayWith({ tree: TREE })
  expect(display.laneOrder).toEqual(['volvox', 'd', 'e', 'a', 'b', 'c'])
  expect(tips(display)).toEqual(display.laneOrder)
})

test('says nothing of the tree while fewer than two lanes have a leaf', async () => {
  const unplaced = await displayWith({ tree: TREE }, { places: [] })
  expect(unplaced.hierarchy).toBeUndefined()
  expect(unplaced.staleTreeHint).toBeUndefined()
  const unnamed = await displayWith({ tree: TREE }, { places: oneEach(['x']) })
  expect(unnamed.staleTreeHint).toBeUndefined()
})

// a new layout drops the hovered clade, so a refetch must not be one
test('a refetch of the same lanes keeps the tree as laid out', async () => {
  const display = await displayWith({ tree: TREE, sort: ['e'] })
  const dispose = autorun(() => display.hierarchy)
  const before = display.hierarchy
  expect(before).toBeDefined()
  display.setFeatures(featuresAt(oneEach(['a', 'b', 'c', 'd', 'e'])), 'volvox')
  expect(display.hierarchy).toBe(before)
  dispose()
})

test('with no tree the lanes keep the track order and no gutter opens', async () => {
  const display = await displayWith({})
  expect(display.laneOrder).toEqual(['volvox', 'e', 'd', 'c', 'b', 'a'])
  expect(display.hierarchy).toBeUndefined()
  expect(display.treeGutterPx).toBe(0)
  expect(display.staleTreeHint).toBeUndefined()
})

test('a sort some rotation lists turns the tree', async () => {
  const display = await displayWith({ tree: TREE, sort: ['e', 'c'] })
  expect(display.laneOrder).toEqual(['volvox', 'e', 'd', 'c', 'b', 'a'])
  expect(tips(display)).toEqual(display.laneOrder)
})

test('a sort that splits a clade places the lanes, hides the tree and says so; a reset returns both', async () => {
  const display = await displayWith({ tree: TREE, sort: ['b', 'd', 'c'] })
  expect(display.laneOrder.slice(0, 4)).toEqual(['volvox', 'b', 'd', 'c'])
  expect(display.hierarchy).toBeUndefined()
  expect(display.treeGutterPx).toBe(0)
  expect(display.staleTreeHint?.text).toMatch(/Tree hidden/)
  display.setDomain([])
  expect(display.laneOrder).toEqual(['volvox', 'd', 'e', 'a', 'b', 'c'])
  expect(display.staleTreeHint).toBeUndefined()
  expect(tips(display)).toEqual(display.laneOrder)
})

test('a lane the tree does not name stacks below it with no tip, and a leaf with no lane is left out', async () => {
  const display = await displayWith(
    { tree: TREE },
    { places: oneEach(['x', 'a', 'c', 'd']) },
  )
  expect(display.laneOrder).toEqual(['volvox', 'd', 'a', 'c', 'x'])
  expect(tips(display)).toEqual(['volvox', 'd', 'a', 'c'])
})

test('a tree without the anchor starts at the first mate lane', async () => {
  const display = await displayWith({ tree: '((a,b),c);' })
  expect(display.laneOrder.slice(0, 4)).toEqual(['volvox', 'a', 'b', 'c'])
  expect(tips(display)).toEqual(['a', 'b', 'c'])
  const { rows, glyphHeight } = display.stackGeometry
  expect(tipNodes(display)[0]!.x).toBeCloseTo(
    rows[1]!.glyphTop + glyphHeight / 2,
  )
})

test.each([240, 600, 1200])(
  "each tip is level with its lane's genes at %i px",
  async height => {
    const display = await displayWith({ tree: TREE })
    display.setHeight(height)
    const { rows, glyphHeight } = display.stackGeometry
    const nodes = tipNodes(display)
    expect(nodes).toHaveLength(rows.length)
    for (const [i, node] of nodes.entries()) {
      expect(node.x).toBeCloseTo(rows[i]!.glyphTop + glyphHeight / 2)
    }
  },
)

const COPIES: [string, string][] = [
  ['a', 'c1'],
  ['a', 'c2'],
  ['b', 'c1'],
]

test('a genome with two copy lanes forks into them', async () => {
  const display = await displayWith(
    { tree: '((b,a),volvox);' },
    { laneField: 'refName', places: COPIES },
  )
  expect(display.laneOrder.slice(0, 2)).toEqual(['volvox', '{b}c1'])
  expect(display.laneOrder.slice(2).sort()).toEqual(['{a}c1', '{a}c2'])
  expect(tips(display)).toEqual(display.laneOrder)
})

test("copy lanes a sort interleaves with another genome's hide the tree", async () => {
  const display = await displayWith(
    { tree: '((a,b),volvox);', sort: ['{a}c1', 'b', '{a}c2'] },
    { laneField: 'refName', places: COPIES },
  )
  expect(display.laneOrder).toEqual(['volvox', '{a}c1', '{b}c1', '{a}c2'])
  expect(display.hierarchy).toBeUndefined()
})

test('a clade pick draws its lanes under the anchor, and Show all rows returns the choice it replaced', async () => {
  const kept = ['a', 'b', 'c', 'd']
  const display = await displayWith({ tree: TREE, kept })
  display.setRowFocus(['volvox', 'd'])
  expect(display.laneChoice).toEqual(['d'])
  display.setRowFocus(['b', 'c'])
  expect(display.laneOrder).toEqual(['volvox', 'b', 'c'])
  expect(tips(display)).toEqual(['volvox', 'b', 'c'])
  expect(display.rowNarrowingClears).toBe(true)
  expect(
    showSubMenuItems(display).some(
      item => 'label' in item && item.label === 'Show all rows',
    ),
  ).toBe(true)
  display.showAllRows()
  expect(display.laneChoice).toEqual(kept)
  expect(display.rowNarrowingClears).toBe(false)
})

test('choosing lanes ends the clade pick', async () => {
  const display = await displayWith({ tree: TREE })
  display.setRowFocus(['b', 'c'])
  display.setSelectedLanes(['a', 'd'])
  expect(display.rowNarrowingClears).toBe(false)
  display.showAllRows()
  expect(display.laneChoice).toEqual(['a', 'd'])
})

test('hiding the tree keeps its order and frees the gutter', async () => {
  const display = await displayWith({ tree: TREE })
  expect(display.treeGutterPx).toBe(80)
  expect(display.treeRightEdge).toBeGreaterThan(80)
  display.setHostHeight(60)
  expect(display.treeRightEdge).toBe(0)
  display.setHostHeight(undefined)
  display.setShowTree(false)
  expect(display.laneOrder).toEqual(['volvox', 'd', 'e', 'a', 'b', 'c'])
  expect(display.treeGutterPx).toBe(0)
  expect(display.treeRightEdge).toBe(0)
})

test('the Show menu offers the tree where there is one, and branch lengths where it has them', async () => {
  const labels = (display: Display) =>
    showSubMenuItems(display).flatMap(item =>
      'label' in item ? [item.label] : [],
    )
  expect(labels(await displayWith({}))).not.toContain('Show tree')
  const plain = labels(await displayWith({ tree: TREE }))
  expect(plain).toContain('Show tree')
  expect(plain).not.toContain('Show tree branch lengths')
  expect(
    labels(await displayWith({ tree: '((a:1,b:2):1,volvox:3);' })),
  ).toContain('Show tree branch lengths')
})

describe('the anchor among its own copy lanes', () => {
  const tree = '((volvox,a),b);'
  const places: [string, string][] = [
    ['a', 'c1'],
    ['b', 'c1'],
    ['volvox', 'ctgB'],
  ]

  test('its copy forks nothing endlessly, and the anchor stays first', async () => {
    const display = await displayWith(
      { tree },
      { laneField: 'refName', places },
    )
    expect(display.laneOrder[0]).toBe('volvox')
    expect(display.laneOrder).toHaveLength(4)
    expect(tips(display).slice(0, 3)).toEqual(display.laneOrder.slice(0, 3))
  })

  test.each([[['{volvox}ctgB']], [['b', '{volvox}ctgB']]])(
    'a sort of %j names a copy, not the anchor, so the anchor stays first',
    async sort => {
      const display = await displayWith(
        { tree, sort },
        { laneField: 'refName', places },
      )
      expect(display.laneOrder.slice(0, 2)).toEqual(['volvox', '{volvox}ctgB'])
      expect(tips(display)).toEqual(display.laneOrder)
    },
  )

  test('a sort naming the anchor places it, the tree turned to follow', async () => {
    const display = await displayWith(
      { tree, sort: ['b', 'volvox'] },
      { laneField: 'refName', places: places.slice(0, 2) },
    )
    expect(display.laneOrder).toEqual(['{b}c1', 'volvox', '{a}c1'])
    expect(tips(display)).toEqual(display.laneOrder)
  })

  test('an anchor the tree lacks leads the tree, or drops the tree where a sort puts it lower', async () => {
    const at = async (sort: string[]) =>
      displayWith(
        { tree: '(a,b);', sort },
        { laneField: 'refName', places: places.slice(0, 2) },
      )
    const first = await at(['volvox', '{a}c1', '{b}c1'])
    expect(first.laneOrder).toEqual(['volvox', '{a}c1', '{b}c1'])
    expect(tips(first)).toEqual(['{a}c1', '{b}c1'])
    const lower = await at(['{a}c1', 'volvox', '{b}c1'])
    expect(lower.laneOrder).toEqual(['{a}c1', 'volvox', '{b}c1'])
    expect(lower.hierarchy).toBeUndefined()
    expect(lower.staleTreeHint?.text).toMatch(/Tree hidden/)
  })
})

test('piece lanes keep the anchor first whatever the sort names', async () => {
  const display = await displayWith(
    { tree: '((a,b),volvox);', sort: ['b', 'volvox'] },
    { laneField: 'piece', places: oneEach(['a', 'b']) },
  )
  expect(display.laneOrder[0]).toBe('volvox')
  expect(tips(display)).toEqual(display.laneOrder)
})

test('a full sort a drag wrote under one anchor still turns the tree under another', async () => {
  // what dragging e above d writes, then re-anchored on a
  const display = await displayWith({
    tree: '((volvox,(b,c)),((d,e),a));',
    sort: ['e', 'd', 'a', 'volvox', 'b', 'c'],
  })
  expect(display.laneOrder).toEqual(['volvox', 'b', 'c', 'e', 'd', 'a'])
  expect(tips(display)).toEqual(display.laneOrder)
})

test('genome lanes read a sort of interleaved copies by each genome once', async () => {
  const display = await displayWith(
    { tree: '((a,b),volvox);', sort: ['{a}c1', 'b', '{a}c2'] },
    { places: oneEach(['a', 'b']) },
  )
  expect(display.laneOrder).toEqual(['volvox', 'a', 'b'])
  expect(tips(display)).toEqual(display.laneOrder)
})

test.each(['((a,a),(b,c),volvox);', '((a,),(b,c),volvox);'])(
  'leaves of %s do not match the lanes, so no tip is drawn beside a wrong one',
  async tree => {
    const display = await displayWith(
      { tree },
      { places: oneEach(['a', 'b', 'c']) },
    )
    for (const [i, node] of tipNodes(display).entries()) {
      expect(node.data.name).toBe(display.laneOrder[i])
    }
    expect(display.hierarchy ?? display.staleTreeHint).toBeDefined()
  },
)

test('a newick that does not parse leaves the lanes in the track order and is named as a problem', async () => {
  const tree = '(a,b)),c);'
  const display = await displayWith({ tree })
  expect(display.laneOrder).toEqual(['volvox', 'e', 'd', 'c', 'b', 'a'])
  expect(display.configProblemsOf(display.configuration).join(',')).toMatch(
    /rows\.tree/,
  )
  expect(
    showSubMenuItems(display).some(
      item => 'label' in item && item.label === 'Show tree',
    ),
  ).toBe(false)
})

test('a clade pick of every copy a genome draws keeps the genome, so its lanes follow a pan', async () => {
  const display = await displayWith(
    { tree: '((a,b),volvox);' },
    { laneField: 'refName', places: COPIES },
  )
  display.setRowFocus(['{a}c1', '{a}c2'])
  expect(display.laneChoice).toEqual(['a'])
})

test('Show all rows is offered only while the pick stands, and outlives a reload', async () => {
  const display = await displayWith({ tree: TREE, kept: ['a', 'd', 'e'] })
  display.hideLane('e')
  display.setRowFocus(['volvox', 'd'])
  expect(getSnapshot(display)).toMatchObject({
    cladePick: { before: { kept: ['a', 'd', 'e'] } },
  })
  display.showAllRows()
  expect(display.laneChoice).toEqual(['a', 'd', 'e'])
  expect(display.hiddenLanes).toEqual(['e'])

  display.setRowFocus(['volvox', 'd'])
  setConf(display, ['rows', 'kept'], ['b', 'c'])
  expect(display.rowNarrowingClears).toBe(false)
  display.showAllRows()
  expect(display.laneChoice).toEqual(['b', 'c'])
  display.setRowFocus(['volvox', 'b'])
  display.showAllRows()
  expect(display.laneChoice).toEqual(['b', 'c'])
})

const sortOf = (display: Display) => getConf(display, ['rows', 'sort'])

function moveItem(display: Display, name: string, label: string) {
  const lane = display.laneStack.lanes.find(l => l.assemblyName === name)!
  const item = laneHeaderMenuItems(display, lane).find(
    i => 'label' in i && i.label === label,
  )
  if (!item || !('onClick' in item)) {
    throw new Error(`no ${label}`)
  }
  return item
}

function move(display: Display, name: string, label: string) {
  const item = moveItem(display, name, label)
  expect(item.disabled).toBe(false)
  item.onClick()
}

const LADDER = '((((volvox,a),b),(c,d)),e);'

test('a lane moved past the clade its anchor sits in stays where it was put and hides the tree', async () => {
  const display = await displayWith({ tree: LADDER })
  expect(display.laneOrder).toEqual(['volvox', 'a', 'b', 'c', 'd', 'e'])
  for (const order of [
    ['volvox', 'b', 'a', 'c', 'd', 'e'],
    ['volvox', 'b', 'c', 'a', 'd', 'e'],
    ['volvox', 'b', 'c', 'd', 'a', 'e'],
    ['volvox', 'b', 'c', 'd', 'e', 'a'],
  ]) {
    move(display, 'a', 'Move down')
    expect(display.laneOrder).toEqual(order)
    expect(display.staleTreeHint?.text).toMatch(/Tree hidden/)
  }
  display.setDomain([])
  expect(tips(display)).toEqual(['volvox', 'a', 'b', 'c', 'd', 'e'])
})

test.each([
  [['volvox', 'e', 'a', 'b', 'c', 'd']],
  [['volvox', 'b', 'a', 'c', 'd', 'e']],
])('a drop stacking %j is the order drawn', async order => {
  const display = await displayWith({ tree: LADDER })
  display.moveLanes(order)
  expect(display.laneOrder).toEqual(order)
  expect(display.hierarchy).toBeUndefined()
})

test('a drop inside a clade turns the tree', async () => {
  const display = await displayWith({ tree: LADDER })
  display.moveLanes(['volvox', 'a', 'b', 'd', 'c', 'e'])
  expect(tips(display)).toEqual(['volvox', 'a', 'b', 'd', 'c', 'e'])
})

test('after a re-anchor, a move from the menu is kept rather than bent', async () => {
  const display = await displayWith(
    { tree: '((volvox,a),b);', sort: ['b', 'volvox', 'a'] },
    { places: oneEach(['a', 'b']) },
  )
  expect(display.laneOrder).toEqual(['volvox', 'a', 'b'])
  move(display, 'a', 'Move down')
  expect(display.laneOrder).toEqual(['volvox', 'b', 'a'])
  expect(display.hierarchy).toBeUndefined()
})

test('a hidden lane the sort names above an old anchor does not bend a move', async () => {
  const display = await displayWith(
    { tree: '(((volvox,a),(b,c)),d);', sort: ['b', 'c', 'volvox', 'a'] },
    { places: oneEach(['a', 'b', 'c', 'd']) },
  )
  display.hideLane('b')
  expect(display.laneOrder).toEqual(['volvox', 'a', 'c', 'd'])
  move(display, 'a', 'Move down')
  expect(display.laneOrder).toEqual(['volvox', 'c', 'a', 'd'])
  expect(display.staleTreeHint?.text).toMatch(/Tree hidden/)
})

test('a lane the tree does not name has no move past one it does, and a drop there writes nothing', async () => {
  const display = await displayWith(
    { tree: '((volvox,a),(b,c));' },
    { places: oneEach(['a', 'b', 'c', 'x']) },
  )
  expect(moveItem(display, 'x', 'Move up').disabled).toBe(true)
  expect(moveItem(display, 'c', 'Move down').disabled).toBe(true)
  const before = getSnapshot(display.configuration)
  display.moveLanes(['volvox', 'x', 'a', 'b', 'c'])
  expect(display.laneOrder).toEqual(['volvox', 'a', 'b', 'c', 'x'])
  expect(sortOf(display)).toEqual([])
  expect(getSnapshot(display.configuration)).toEqual(before)
})

test('with no tree, a drop lifting a lane the window places nothing of writes nothing', async () => {
  const display = await displayWith(
    { kept: ['a', 'b', 'x'], sort: ['a', 'b'] },
    { places: oneEach(['a', 'b']) },
  )
  expect(display.laneOrder).toEqual(['volvox', 'a', 'b', 'x'])
  display.moveLanes(['volvox', 'x', 'a', 'b'])
  expect(sortOf(display)).toEqual(['a', 'b'])
  display.moveLanes(['volvox', 'b', 'x', 'a'])
  expect(display.laneOrder).toEqual(['volvox', 'b', 'a', 'x'])
})

test('a lane the tree does not name can part the copies of a genome it does, which hides the tree', async () => {
  const display = await displayWith(
    { tree: '((b,a),volvox);' },
    { laneField: 'refName', places: [...COPIES, ['x', 'c1']] },
  )
  expect(display.laneOrder.at(-1)).toBe('{x}c1')
  const last = display.laneOrder.at(-2)
  move(display, '{x}c1', 'Move up')
  expect(display.laneOrder.slice(-2)).toEqual(['{x}c1', last])
  expect(display.hierarchy).toBeUndefined()
})

test('a clade can hide every lane but the anchor', async () => {
  const display = await displayWith({ tree: TREE })
  expect(display.focusableRows.map(row => row.name)).toEqual(
    display.laneOrder.slice(1),
  )
})
