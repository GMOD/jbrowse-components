import { bandLabelWidth } from './SvgBandLabels.tsx'
import { rowLabelsBoxWidth } from './rowLabelsBoxWidth.ts'
import { sidebarPanelWidth, svgSidebarWidth } from './svgSidebarWidth.ts'

const rows = [{ name: 'a' }, { name: 'longer name' }]
const base = {
  showTree: false,
  hierarchy: undefined,
  rows,
  rowHeight: 20,
  treeAreaWidth: 80,
}

test('the labels alone reserve the widest label box', () => {
  expect(svgSidebarWidth(base)).toBe(rowLabelsBoxWidth(rows, 20))
})

test('hidden labels and no tree reserve nothing, whatever the inset', () => {
  expect(svgSidebarWidth({ ...base, showLabels: false, leftInset: 50 })).toBe(0)
})

test('the inset sits past the sidebar, and only when there is one', () => {
  const labels = rowLabelsBoxWidth(rows, 20)
  expect(svgSidebarWidth({ ...base, leftInset: 50 })).toBe(labels + 50)
})

test('the panel an on-screen axis sits past leaves the inset out', () => {
  expect(sidebarPanelWidth({ ...base, leftInset: 50 })).toBe(
    rowLabelsBoxWidth(rows, 20),
  )
})

test('a band strip adds its column ahead of the labels', () => {
  const bands = [{ key: 'x', label: 'x', start: 0, end: 2 }]
  expect(svgSidebarWidth({ ...base, bands })).toBe(
    rowLabelsBoxWidth(rows, 20) + bandLabelWidth(bands, 20),
  )
})

test('a tree that is showing takes its area width', () => {
  const hierarchy = { name: 'root', x: 0, y: 0, children: [] }
  expect(
    svgSidebarWidth({
      ...base,
      showTree: true,
      showLabels: false,
      hierarchy: hierarchy as never,
    }),
  ).toBe(80)
})

test('the labels measure in the export text', () => {
  const plain = svgSidebarWidth(base)
  expect(svgSidebarWidth(base, { fontFamily: 'monospace' })).toBeGreaterThan(
    plain,
  )
  expect(svgSidebarWidth(base, { fontSize: 18 })).toBeGreaterThan(plain)
  expect(svgSidebarWidth(base, { fontSize: 18 })).toBe(
    rowLabelsBoxWidth(rows, 20, { fontSize: 18 }),
  )
})
