import { clipBlock } from '@jbrowse/render-core/blockClipUtils'
import { recordingContext } from '@jbrowse/render-core/marks/drawAgainstHit'

import {
  PILEUP_UNIFORMS_SIZE_BYTES,
  pileupUniformViews,
  writePileupFrame,
} from '../LinearAlignmentsDisplay/renderers/pileupUniforms.ts'
import { makeTestRenderState } from '../LinearAlignmentsDisplay/testUtils.ts'
import { hairlinePx } from '../shaders/slang/alignmentsUniforms.js.generated.ts'
import {
  GAP_DELETION,
  GAP_SKIP,
} from '../shaders/slang/gap.consts.generated.ts'
import { UNIFORM_OFFSET_F32 } from '../shaders/slang/read.generated.ts'
import { INTERBASE_INSERTION, INTERBASE_SOFTCLIP } from '../shared/types.ts'
import { CLIP_MARK } from './clip/mark.ts'
import { DELETION_MARK, SKIP_MARK } from './gap/mark.ts'
import { INSERTION_MARK } from './insertion/mark.ts'
import { MISMATCH_MARK } from './mismatch/mark.ts'
import { MODIFICATION_MARK } from './modification/mark.ts'

import type { PileupMark } from '../LinearAlignmentsDisplay/renderers/pileupMarks.ts'
import type { RenderBlock } from '@jbrowse/render-core/renderBlock'

test.each([1, 2])('a hairline is 1 CSS px at dpr %p', dpr => {
  expect(hairlinePx(dpr)).toBe(1)
})

test.each([
  [0.5, 1],
  [0.8, 1],
  [1.1, 1],
  [1.25, 1],
  [1.5, 2],
  [1.75, 2],
])('a hairline at dpr %p is %p device px', (dpr, devicePx) => {
  expect(hairlinePx(dpr) * dpr).toBeCloseTo(devicePx, 12)
})

// 0.625 px a base, so one base is narrower than any hairline here
const BLOCK: RenderBlock = {
  displayedRegionIndex: 0,
  start: 1000,
  end: 1160,
  screenStartPx: 0,
  screenEndPx: 100,
  reversed: false,
}

// A block's edges round to device px, so its viewport is a fraction of a px
// wider or narrower than its CSS width. A hairline measured against the CSS
// width comes out at 0.95 px in the narrowest of these, and misses every pixel
// center on some positions.
describe.each([1.1, 1.25, 1.33, 1.5, 1.75])('at dpr %p', dpr => {
  test.each([
    [0, 41],
    [2, 1001],
    [10.3, 20.7],
    [45.7, 89.4],
    [333.6, 934],
  ])('a hairline on a block from %p to %p is whole device px', (from, to) => {
    const block = { ...BLOCK, screenStartPx: from, screenEndPx: to }
    const state = makeTestRenderState({ canvasWidth: 1200 })
    const clip = clipBlock(block, 1200, 100, { x: dpr, y: dpr })!
    const views = pileupUniformViews(
      new ArrayBuffer(PILEUP_UNIFORMS_SIZE_BYTES),
    )
    writePileupFrame(views, clip, block, state)
    const canvasW = views.f32[UNIFORM_OFFSET_F32.canvasW]!
    expect((hairlinePx(dpr) / canvasW) * clip.pxW).toBeCloseTo(
      Math.round(dpr),
      4,
    )
  })
})

const interbase = (type: number, insertions: number) => ({
  interbasePositions: new Uint32Array([1053]),
  interbaseYs: new Uint16Array([0]),
  interbaseLengths: new Uint32Array([2]),
  interbaseFrequencies: new Uint8Array([255]),
  interbaseTypes: new Uint8Array([type]),
  numInsertions: insertions,
  numSoftclips: 1 - insertions,
  numHardclips: 0,
})

const gap = (type: number, length: number) => ({
  gapPositions: new Uint32Array([1053, 1053 + length]),
  gapYs: new Uint16Array([0]),
  gapTypes: new Uint8Array([type]),
  gapFrequencies: new Uint8Array([255]),
})

const MARKS: [string, PileupMark, unknown, 'w' | 'h'][] = [
  [
    'mismatch',
    MISMATCH_MARK,
    {
      mismatchPositions: new Uint32Array([1053]),
      mismatchYs: new Uint16Array([0]),
      mismatchBases: new Uint8Array([65]),
      mismatchFrequencies: new Uint8Array([255]),
      mismatchQuals: new Uint8Array([60]),
    },
    'w',
  ],
  [
    'modification',
    MODIFICATION_MARK,
    {
      modificationPositions: new Uint32Array([1053]),
      modificationYs: new Uint16Array([0]),
      modificationColors: new Uint32Array([0xff0000ff]),
    },
    'w',
  ],
  ['softclip', CLIP_MARK, interbase(INTERBASE_SOFTCLIP, 0), 'w'],
  ['small insertion', INSERTION_MARK, interbase(INTERBASE_INSERTION, 1), 'w'],
  ['deletion', DELETION_MARK, gap(GAP_DELETION, 1), 'w'],
  ['intron line', SKIP_MARK, gap(GAP_SKIP, 50), 'h'],
]

describe.each([1.25, 1.5])('at dpr %p', dpr => {
  const width = hairlinePx(dpr)
  const state = makeTestRenderState({
    hairlinePx: width,
    showMismatches: true,
    basesField: 'modifications',
    featureHeight: 7,
  })

  test.each(MARKS)('the %s paints one hairline', (_, mark, region, axis) => {
    const { ctx, calls } = recordingContext()
    mark.paintBlock(ctx, region as never, BLOCK, state)
    expect(calls).toHaveLength(1)
    expect(calls[0]![axis]).toBeCloseTo(width, 12)
  })

  test('the intron line stands on the hairline grid', () => {
    const { ctx, calls } = recordingContext()
    SKIP_MARK.paintBlock(ctx, gap(GAP_SKIP, 50), BLOCK, {
      ...state,
      pileupTopOffset: 13.3,
    })
    const row = calls[0]!.y / width
    expect(row).toBeCloseTo(Math.round(row), 9)
  })
})
