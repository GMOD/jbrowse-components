import { createMarkBackend } from '@jbrowse/render-core/marks/backend'

import { multiwayBlockBand } from './multiwayMarks.ts'

import type { MultiWayMark } from './multiwayMarks.ts'

export function MultiWayRenderer(
  canvas: HTMLCanvasElement,
  marks: readonly MultiWayMark[],
) {
  return createMarkBackend(canvas, marks, { blockBand: multiwayBlockBand })
}
