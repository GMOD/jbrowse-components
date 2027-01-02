import {
  blockAttributes,
  syntenyBlockLines,
} from '@jbrowse/synteny-core/syntenyBlockLines'

import type { BlockMate } from './readHoverLines.ts'
import type { Feature } from '@jbrowse/core/util'

function textOrUndefined(value: unknown) {
  return typeof value === 'string' && value !== '' ? value : undefined
}

// The block's description, its lines joined by newlines. The block's own side
// carries no name: the hover's title already names it.
export function blockDescription(feature: Feature, mate: BlockMate) {
  return syntenyBlockLines({
    sides: [
      {
        assemblyName: textOrUndefined(feature.get('assemblyName')),
        refName: feature.get('refName'),
        start: feature.get('start'),
        end: feature.get('end'),
      },
      {
        assemblyName: textOrUndefined(mate.assemblyName),
        name: textOrUndefined(mate.name),
        refName: mate.refName,
        start: mate.start,
        end: mate.end,
      },
    ],
    inverted: feature.get('strand') === -1,
    attributes: blockAttributes(feature),
  }).join('\n')
}
