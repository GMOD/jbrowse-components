import calculateDynamicBlocks from '@jbrowse/core/util/calculateDynamicBlocks'
import calculateStaticBlocks from '@jbrowse/core/util/calculateStaticBlocks'

import {
  withInsertionCollapsed,
  withInsertionExpanded,
  withoutInsertions,
} from './insertionGap.ts'
import { joinAbutting } from './util.ts'

const chr = { assemblyName: 'hg19', refName: 'chr1', start: 0, end: 1000 }
const site = { refName: 'chr1', pos: 400, length: 50 }

test('an insertion opens between the two halves of its contig', () => {
  const regions = withInsertionExpanded([chr], site)!
  expect(regions.map(r => [r.start, r.end, r.insertion?.pos])).toEqual([
    [0, 400, undefined],
    [0, 50, 400],
    [400, 1000, undefined],
  ])
  expect(withInsertionCollapsed(regions, 1)).toEqual([chr])
})

test('a reversed contig keeps its high coordinates on the left', () => {
  const rev = { ...chr, reversed: true }
  const regions = withInsertionExpanded([rev], site)!
  expect(regions.map(r => [r.start, r.end])).toEqual([
    [400, 1000],
    [0, 50],
    [0, 400],
  ])
  expect(withInsertionCollapsed(regions, 1)).toEqual([rev])
})

test('several insertions open at once, and none opens twice', () => {
  const one = withInsertionExpanded([chr], site)!
  const two = withInsertionExpanded(one, { ...site, pos: 401 })!
  expect(two).toHaveLength(5)
  expect(withInsertionExpanded(two, site)).toBeUndefined()
  expect(withoutInsertions(two)).toEqual([chr])
})

test('its columns shift what follows and are never a content block', () => {
  const view = {
    displayedRegions: withInsertionExpanded([chr], site)!,
    bpPerPx: 1,
    offsetPx: 0,
    width: 800,
    minimumBlockWidth: 3,
  }
  for (const { blocks } of [
    calculateDynamicBlocks(view, false),
    calculateStaticBlocks(view, false),
  ]) {
    expect(blocks.map(b => [b.type, b.offsetPx])).toEqual([
      ['ContentBlock', 0],
      ['InsertionBlock', 400],
      ['ContentBlock', 450],
    ])
  }
})

test('the halves on screen read as one span, float error at the cut included', () => {
  const { contentBlocks } = calculateDynamicBlocks({
    displayedRegions: withInsertionExpanded([{ ...chr, end: 249250621 }], {
      refName: 'chr1',
      pos: 5934288,
      length: 286,
    })!,
    bpPerPx: 0.27,
    offsetPx: 5934230 / 0.27,
    width: 1490,
    minimumBlockWidth: 3,
  })
  expect(contentBlocks).toHaveLength(2)
  expect(joinAbutting(contentBlocks)).toHaveLength(1)
})
