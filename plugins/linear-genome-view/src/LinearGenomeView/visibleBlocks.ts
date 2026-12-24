import type {
  ContentBlock,
  InsertionBlock,
} from '@jbrowse/core/util/blockTypes'
import type { VisibleBlock } from '@jbrowse/display-kit/regionHost'

export function visibleBlocksOf(
  contentBlocks: readonly (ContentBlock | InsertionBlock)[],
  offsetPx: number,
): VisibleBlock[] {
  return contentBlocks.map(block => {
    const screenStartPx = block.offsetPx - offsetPx
    return {
      refName: block.refName,
      start: block.start,
      end: block.end,
      assemblyName: block.assemblyName,
      reversed: block.reversed,
      displayedRegionIndex: block.displayedRegionIndex!,
      screenStartPx,
      screenEndPx: screenStartPx + block.widthPx,
    }
  })
}
