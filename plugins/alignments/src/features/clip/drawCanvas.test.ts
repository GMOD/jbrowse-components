import { recordingContext } from '@jbrowse/render-core/marks/drawAgainstHit'

import {
  makeTestPalette,
  makeTestRenderState,
} from '../../LinearAlignmentsDisplay/testUtils.ts'
import { INTERBASE_SOFTCLIP } from '../../shared/types.ts'
import { CLIP_MARK } from './mark.ts'

import type { RenderState } from '../../LinearAlignmentsDisplay/renderers/rendererTypes.ts'
import type { InterbaseUploadData } from '../../shared/uploadTypes.ts'
import type { RenderBlock } from '@jbrowse/render-core/renderBlock'

function baseState(overrides: Partial<RenderState> = {}): RenderState {
  return makeTestRenderState({
    featureSpacing: 0,
    canvasWidth: 100,
    colors: makeTestPalette({ colorSoftclip: [1, 0, 0] }),
    ...overrides,
  })
}

// The merged interbase array with one entry, in the softclip slice: the worker
// lays it out as (insertions, softclips, hardclips) and the clip mark reads
// the counts to find its own slice.
function oneSoftclip(frequency: number): InterbaseUploadData {
  return {
    interbasePositions: new Uint32Array([100]),
    interbaseYs: new Uint16Array([0]),
    interbaseLengths: new Uint32Array([5]),
    interbaseFrequencies: new Uint8Array([frequency]),
    interbaseTypes: new Uint8Array([INTERBASE_SOFTCLIP]),
    numInsertions: 0,
    numSoftclips: 1,
    numHardclips: 0,
  }
}

// bp 100..1100 across 100px => pxPerBp 0.1, so the sub-pixel frequency fade
// branch fires: a zeroed clip draws at 0.1, a kept one at 1.
const ZOOMED_OUT: RenderBlock = {
  displayedRegionIndex: 0,
  start: 100,
  end: 1100,
  screenStartPx: 0,
  screenEndPx: 100,
  reversed: false,
}
// bp 100..110 across 100px => pxPerBp 10, above the fade threshold.
const ZOOMED_IN: RenderBlock = { ...ZOOMED_OUT, end: 110 }

function drawOne(
  state: RenderState,
  frequency: number,
  block: RenderBlock = ZOOMED_OUT,
) {
  const { ctx, calls } = recordingContext()
  CLIP_MARK.paintBlock(ctx, oneSoftclip(frequency), block, state)
  return calls[0]?.fillStyle
}

// A clip the worker zeroed under the read-count floor keeps the sub-pixel
// floor, and one it kept draws opaque whatever its share. clip.slang once gated
// on nothing at all, so the clip pass is pinned on its own.
describe('clip bar frequency fade', () => {
  test('zoomed out: a zeroed clip fades to pxPerBp', () => {
    expect(drawOne(baseState(), 0)).toBe('rgba(255,0,0,0.1)')
  })

  test('zoomed out: a kept clip is opaque at any share', () => {
    expect(drawOne(baseState(), 64)).toBe('rgb(255,0,0)')
    expect(drawOne(baseState(), 255)).toBe('rgb(255,0,0)')
  })

  test('zoomed in past 1px/bp: no fade regardless of frequency', () => {
    expect(drawOne(baseState(), 0, ZOOMED_IN)).toBe('rgb(255,0,0)')
  })
})
