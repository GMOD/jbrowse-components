import { clipBlock } from '@jbrowse/render-core/blockClipUtils'
import { devicePxBand } from '@jbrowse/render-core/canvas2dUtils'
import { uploadPass } from '@jbrowse/render-core/instancePass'
import { planMarks } from '@jbrowse/render-core/marks'
import {
  MarkTextureBinder,
  drawMarks,
  drawPlannedPasses,
  uploadMarks,
} from '@jbrowse/render-core/marks/backend'
import { canvasWideBlock } from '@jbrowse/render-core/renderBlock'
import { GpuRenderingBackendBase } from '@jbrowse/render-core/renderingBackendBase'

import { EMPTY_ARC_BAND_FEED } from '../../features/arcs/bandFeed.ts'
import { EMPTY_JUNCTIONS_BAND_FEED } from '../../features/junctions/bandFeed.ts'
import { LINKED_READ_LINE_MARK } from '../../features/linkedReads/mark.ts'
import { READ_MARK } from '../../features/read/mark.ts'
import { ARC_BAND_MARKS } from './arcMarks.ts'
import { forEachBandPass } from './bandPasses.ts'
import { CONNECTOR_MARK, EMPTY_CONNECTOR_FEED } from './connectorMarks.ts'
import {
  ALIGNMENTS_COVERAGE_MARKS,
  type AlignmentsCoverageRegion,
  coverageRegionOf,
  emptyCoverageRegion,
} from './coverageMarks.ts'
import { JUNCTION_MARKS } from './junctionMarks.ts'
import { PILEUP_MARKS } from './pileupMarks.ts'
import {
  PILEUP_UNIFORMS_SIZE_BYTES,
  pileupUniformViews,
  writePileupFrame,
  writePileupPalette,
} from './pileupUniforms.ts'
import { sectionRegionKey, sectionRenderState } from './rendererTypes.ts'

import type { PileupDataResult } from '../../RenderAlignmentDataRPC/types.ts'
import type { ArcBandFeed } from '../../features/arcs/bandFeed.ts'
import type { JunctionsBandFeed } from '../../features/junctions/bandFeed.ts'
import type { ConnectorFeed } from '../../features/linkedReads/connectorFeed.ts'
import type { PileupUniformViews } from './pileupUniforms.ts'
import type {
  AlignmentsRenderingBackend,
  AlignmentsSources,
  DisplayRenderState,
  RenderBlock,
  RenderState,
  SectionRender,
  SectionSource,
} from './rendererTypes.ts'
import type { BlockClipResult } from '@jbrowse/render-core/blockClipUtils'
import type { CanvasScale } from '@jbrowse/render-core/canvas2dUtils'
import type { GpuHal, PipelineDescriptor } from '@jbrowse/render-core/hal'
import type { MarkPlan } from '@jbrowse/render-core/marks'

export { PALETTE_UNIFORM_FIELDS } from './pileupUniforms.ts'

// What a region's GPU buffers were last packed from. Only the identities are
// held, never the payload itself — a region evicted from `rpcDataMap` must not
// stay alive through the renderer's upload bookkeeping.
interface UploadedRegion {
  // Main-thread layout allocates a fresh `readYs` per run (`cloneWithLayout`),
  // and the color overlay spreads over the laid-out result without touching it,
  // so an identical `readYs` means "same layout run" — i.e. every array feeding
  // every pass but the read pass is the same object the GPU already holds.
  // `undefined` for an arcs-only region.
  layout: Uint16Array | undefined
  // The two per-read arrays the color tier rebakes (`overlayReadFillColors` /
  // `overlayReadColorCategories`). Only the read pass carries them.
  fillColors: Uint32Array | undefined
  colorCategories: Uint8Array | undefined
  // The straight-line pass's records, which spread over the laid-out data
  // after the color bake (`attachLinkedReadLinesByGroup`), so a
  // curved-connector toggle changes them within one layout run.
  lines: Uint32Array | undefined
  // The coverage band's buffers, which the worker packs and layout never
  // touches, so a relayout over the same fetch leaves them uploaded.
  coverage: AlignmentsCoverageRegion | undefined
  arcs: ArcBandFeed | undefined
  junctions: JunctionsBandFeed | undefined
  connectors: ConnectorFeed | undefined
}

// Everything the HAL compiles, derived from the four mark lists, so that
// registering a pass is not a fourth wiring point a new mark can be missed
// from. `drawPass` on an unregistered id draws nothing and throws nothing.
export const ALIGNMENTS_PASSES: PipelineDescriptor[] = [
  ...PILEUP_MARKS.map(m => m.pass),
  ...ALIGNMENTS_COVERAGE_MARKS.map(m => m.pass),
  ...ARC_BAND_MARKS.map(m => m.pass),
  ...JUNCTION_MARKS.map(m => m.pass),
  CONNECTOR_MARK.pass,
]

// Whether two payloads carry the same coverage band: every field the band's
// marks read, by identity, so whatever derives them keeps them or not.
function sameCoverage(
  a: AlignmentsCoverageRegion,
  b: AlignmentsCoverageRegion,
) {
  for (const k of Object.keys(a) as (keyof AlignmentsCoverageRegion)[]) {
    if (a[k] !== b[k]) {
      return false
    }
  }
  return true
}

export class GpuAlignmentsRenderer
  extends GpuRenderingBackendBase
  implements AlignmentsRenderingBackend
{
  private uData: ArrayBuffer
  private uViews: PileupUniformViews
  private uBand: ArrayBuffer
  // The coverage band's scratch: its layers are render-core's, shared with
  // the MAF display, and write `CoverageBandUniforms` or, for the indicator
  // triangles, the point shader's larger struct, so it is sized as `uBand` is.
  private uCoverage: ArrayBuffer
  private regions = new Map<number, AlignmentsCoverageRegion>()
  // Upload memo, written only by `upload`. Lives on the renderer rather than in a
  // model-side `createRegionUploadSync` because this backend is whole-map synced
  // (one `upload('sources', …)` call owns every section), and because the renderer is
  // rebuilt with its HAL on a context loss — so the memo drops exactly when the
  // GPU buffers do, which is the part a hand-rolled model-side memo forgets.
  private uploaded = new Map<number, UploadedRegion>()
  private sections: readonly SectionSource[] = []
  // Each lane's slot in the region keys, by group key, and each uploaded
  // section's slot in order. Keyed by lane rather than by stacking position,
  // so a lane hidden, collapsed or moved leaves every other lane's keys, and
  // so its upload memo, where they were.
  private laneSlots = new Map<string, number>()
  private sectionSlots: number[] = []
  private textures: MarkTextureBinder

  constructor(hal: GpuHal) {
    // The base owns `hal`, `dispose`, and the `setErrorHandler` that routes a
    // HAL over-limit allocation to renderError.
    super(hal)
    this.uData = new ArrayBuffer(PILEUP_UNIFORMS_SIZE_BYTES)
    this.uViews = pileupUniformViews(this.uData)
    this.uBand = new ArrayBuffer(hal.uniformByteSize)
    this.uCoverage = new ArrayBuffer(hal.uniformByteSize)
    this.textures = new MarkTextureBinder(hal)
  }

  release() {}

  upload(_key: 'sources', sources: AlignmentsSources) {
    // Stale-buffer hygiene is two deleteRegion calls, not a HAL transaction: a
    // key absent this sync is swept in the loop below, and a key that lost its
    // pileup, or gained one, is wiped whole at the head of syncRegion's
    // rebuild branch. The renderer-side metadata map is rebuilt
    // unconditionally: cleared up front and repopulated only for regions
    // present this sync, so it can never hold a stale entry. Each (lane,
    // region) pair is namespaced via sectionRegionKey on the lane's slot
    // (`assignLaneSlots`); the first lane's keys equal the raw region index,
    // so the ungrouped path is byte-identical to pre-grouping.
    this.regions.clear()
    this.sections = sources.sections
    this.assignLaneSlots(sources.sections)
    const seen = new Set<number>()
    sources.sections.forEach((section, s) => {
      const { laidOutPileupMap, arcFeeds, junctionFeeds, connectorFeeds } =
        section
      // A region with connections or junctions and no pileup (a far foot's
      // region) gets its own key.
      for (const regionIdx of new Set([
        ...laidOutPileupMap.keys(),
        ...arcFeeds.keys(),
        ...junctionFeeds.keys(),
        ...connectorFeeds.keys(),
      ])) {
        const idx = sectionRegionKey(this.sectionSlots[s]!, regionIdx)
        seen.add(idx)
        this.syncRegion(
          idx,
          laidOutPileupMap.get(regionIdx),
          arcFeeds.get(regionIdx),
          junctionFeeds.get(regionIdx),
          connectorFeeds.get(regionIdx),
        )
      }
    })
    // Sweep keys that went away — the HAL's buffers, and the memo entry, so a
    // region that later returns with a reference-identical payload re-uploads
    // instead of trusting buffers this sweep destroyed.
    for (const key of this.uploaded.keys()) {
      if (!seen.has(key)) {
        this.hal.deleteRegion(key)
        this.uploaded.delete(key)
      }
    }
  }

  // A lane keeps its slot while it is uploaded; a new lane takes the lowest
  // free one, so the first (and an ungrouped display's only) lane is slot 0
  // and its keys equal the raw region index.
  private assignLaneSlots(sections: readonly SectionSource[]) {
    const keys = new Set(sections.map(s => s.groupKey))
    for (const key of this.laneSlots.keys()) {
      if (!keys.has(key)) {
        this.laneSlots.delete(key)
      }
    }
    const used = new Set(this.laneSlots.values())
    let next = 0
    this.sectionSlots = sections.map(({ groupKey }) => {
      let slot = this.laneSlots.get(groupKey)
      if (slot === undefined) {
        while (used.has(next)) {
          next++
        }
        slot = next
        used.add(slot)
        this.laneSlots.set(groupKey, slot)
      }
      return slot
    })
  }

  // The region key a drawn section reads, undefined for a section the last
  // upload did not carry.
  private regionKeyOf(sectionIdx: number, regionIdx: number) {
    const slot = this.sectionSlots[sectionIdx]
    return slot === undefined ? undefined : sectionRegionKey(slot, regionIdx)
  }

  /**
   * Upload one (section, region) key, skipping the pack when the GPU already
   * holds these bytes.
   *
   * The upload autorun re-fires on far more than new data: `sourceSections` is
   * derived through `sections`, so every band-resize drag frame, arc-mode flip
   * and group-collapse rebuilds the array and lands here with the same laid-out
   * payloads. Repacking ~9 passes per region for those cost more than the draw
   * they were preparing for.
   *
   * The wipe that opens the rebuild branch, for a key that gained or lost its
   * pileup, is what preserves "a pass whose data went empty leaves no stale
   * buffer": a pileup that vanished uploads nothing, so only the wipe releases
   * its buffers.
   *
   * An unchanged `readYs` is what lets the two narrow paths skip that wipe: it
   * means the payload is the *same layout run*, so every array feeding every
   * pileup and coverage pass is the object the GPU already holds, and only what
   * spreads over it can differ. Two things do, and each rewrites its own passes:
   *
   * - the two per-read color arrays the color tier rebakes
   *   (`overlayReadFillColors` / `overlayReadColorCategories`) → the read pass.
   *   Same shape as `syntenyInstanceCache`'s geometry/color split.
   * - the band's feed → `ARC_BAND_MARKS`' passes. The feeds are rebuilt for every
   *   arc-tier setting (`minInterchromSupport` is a live slider), so without
   *   this each tick repacked all eighteen pileup and coverage passes for a
   *   change confined to the band.
   *
   * They can land together, and then both narrow uploads run.
   *
   * A new layout run over a payload the key already held repacks every pileup
   * pass in place, with no wipe: each upload replaces its pass's buffer, an
   * empty one included, so nothing stale survives. The coverage passes repack
   * only when their buffers changed (a new fetch), and the band feeds only
   * when they did, as on the narrow path.
   */
  private syncRegion(
    idx: number,
    data: PileupDataResult | undefined,
    arcs: ArcBandFeed | undefined,
    junctions: JunctionsBandFeed | undefined,
    connectors: ConnectorFeed | undefined,
  ) {
    const coverage = data ? coverageRegionOf(data) : undefined
    this.regions.set(idx, coverage ?? emptyCoverageRegion())
    const prev = this.uploaded.get(idx)
    this.uploaded.set(idx, {
      layout: data?.readYs,
      fillColors: data?.readFillColors,
      colorCategories: data?.readColorCategories,
      lines: data?.linkedReadLinePositions,
      coverage,
      arcs,
      junctions,
      connectors,
    })

    const sameLayoutRun = prev !== undefined && prev.layout === data?.readYs
    const relayout =
      prev?.coverage !== undefined && data !== undefined && !sameLayoutRun

    if (sameLayoutRun || relayout) {
      if (relayout) {
        uploadMarks(this.hal, idx, PILEUP_MARKS, data)
        if (!sameCoverage(prev.coverage!, coverage!)) {
          uploadMarks(this.hal, idx, ALIGNMENTS_COVERAGE_MARKS, data)
        }
      } else if (data) {
        if (
          prev.fillColors !== data.readFillColors ||
          prev.colorCategories !== data.readColorCategories
        ) {
          uploadPass(this.hal, idx, READ_MARK.pass, data)
        }
        if (prev.lines !== data.linkedReadLinePositions) {
          uploadPass(this.hal, idx, LINKED_READ_LINE_MARK.pass, data)
        }
      }
      if (prev.arcs !== arcs) {
        // An empty feed rather than a skip: a zero-instance upload IS the
        // per-pass delete this path needs in place of the whole-region wipe.
        uploadMarks(this.hal, idx, ARC_BAND_MARKS, arcs ?? EMPTY_ARC_BAND_FEED)
      }
      if (prev.junctions !== junctions) {
        uploadMarks(
          this.hal,
          idx,
          JUNCTION_MARKS,
          junctions ?? EMPTY_JUNCTIONS_BAND_FEED,
        )
      }
      if (prev.connectors !== connectors) {
        uploadMarks(
          this.hal,
          idx,
          [CONNECTOR_MARK],
          connectors ?? EMPTY_CONNECTOR_FEED,
        )
      }
    } else {
      this.hal.deleteRegion(idx)
      if (data) {
        // Every pileup mark and every coverage-band mark. Uploads are
        // unconditional: a mark's gate belongs to the DRAW.
        uploadMarks(this.hal, idx, PILEUP_MARKS, data)
        uploadMarks(this.hal, idx, ALIGNMENTS_COVERAGE_MARKS, data)
      }
      if (arcs) {
        uploadMarks(this.hal, idx, ARC_BAND_MARKS, arcs)
      }
      if (junctions) {
        uploadMarks(this.hal, idx, JUNCTION_MARKS, junctions)
      }
      if (connectors) {
        uploadMarks(this.hal, idx, [CONNECTOR_MARK], connectors)
      }
    }
  }

  // The color half of the UBO is frame-constant — every input is display-wide
  // (`sectionRenderState` overrides two Y offsets and nothing else) — so it is
  // written once ahead of the block loop rather than up to 120 times a frame
  // at MAX_GROUPS. The palette slots and the per-section ones are disjoint by
  // construction, each one field of the generated struct; `uData` persists
  // between the writes and the arc band writes its own struct.
  private writeUniforms(
    state: RenderState,
    clip: BlockClipResult,
    block: RenderBlock,
  ) {
    writePileupFrame(this.uViews, clip, block, state)
    this.hal.writeUniforms(this.uData)
  }

  renderBlocks(blocks: RenderBlock[], state: DisplayRenderState) {
    const { canvasWidth, canvasHeight } = state
    // Every rect below is device px, so it derives from the scale the canvas
    // actually got, never from `getDpr()`: a capped backing store or a
    // browser-shrunk WebGL drawing buffer falls below it, and a viewport built
    // from the true dpr then overruns the target. The `dpr` UNIFORM stays the
    // true one: it scales stroke widths, which want screen density.
    const scale = this.hal.resize(canvasWidth, canvasHeight)
    const bufH = Math.round(canvasHeight * scale.y)
    this.hal.beginFrame(0, 0, 0, 0)

    // Once, ahead of the loop. Nothing below rewrites these slots.
    writePileupPalette(this.uViews, state)
    // Each section's state and the pileup marks it draws, resolved once per
    // frame; per section block the walk is the plan's `drawPass` list against
    // the section's own write.
    const sectionFrames = state.sections.map(sec => {
      const sectionState = sectionRenderState(state, sec)
      return {
        sec,
        sectionState,
        pileup: planMarks(PILEUP_MARKS, sectionState),
      }
    })

    let hasDrawn = false
    for (const block of blocks) {
      const clip = clipBlock(block, canvasWidth, canvasHeight, scale)
      if (clip) {
        // Each stacked section sets its own vertical offsets and clip bands.
        // Section 0's region key equals the raw region index, so the ungrouped
        // (single-section) case reproduces the prior draw exactly.
        sectionFrames.forEach((frame, s) => {
          if (this.drawSection(block, clip, frame, s, scale.y, bufH)) {
            hasDrawn = true
          }
        })
      }
    }

    this.drawBands(blocks, state, scale, bufH)

    this.hal.clearScissor()
    this.hal.clearViewport()
    this.hal.endFrame()
    // No second clearing bracket for the nothing-drawn case: `beginFrame`
    // already cleared the canvas, and a frame with no draws submits that clear.
    return hasDrawn
  }

  // Draw one stacked section of one block. Returns whether the section had data
  // to paint from, so the caller can flip `canvasDrawn`.
  //
  // **The test is the region, not the pixels.** A section whose fetch has landed
  // paints the frame it should paint — including the blank one an empty region
  // deserves — and a display that never paints anything else is finished, not
  // loading. Gating this on a band having non-zero height instead is what left a
  // SyntenyTrack lane in a plain LGV stuck at "Loading" forever on any window its
  // file has no records for: `LGVSyntenyDisplay` turns the coverage band off, so
  // with no reads there is no band of any kind, `canvasDrawn` never flipped and
  // the scrim never came down. Read-cloud had the same bug one band earlier
  // (coverage- and arcs-only sections were the exceptions carved out then); this
  // is that rule taken to its end rather than a third exception.
  private drawSection(
    block: RenderBlock,
    clip: BlockClipResult,
    {
      sec,
      sectionState,
      pileup,
    }: {
      sec: SectionRender
      sectionState: RenderState
      pileup: MarkPlan<PileupDataResult, RenderState>
    },
    sectionIdx: number,
    // The canvas's ACTUAL vertical scale, not `getDpr()`: every band offset
    // below is a device-px rect inside `bufH`.
    scaleY: number,
    bufH: number,
  ) {
    const regionKey = this.regionKeyOf(sectionIdx, block.displayedRegionIndex)
    const region =
      regionKey === undefined ? undefined : this.regions.get(regionKey)
    if (regionKey === undefined || !region) {
      return false
    }

    this.hal.setViewport(clip.pxX, 0, clip.pxW, bufH)

    // The coverage band goes FIRST, and that ordering is load-bearing: the band
    // writes its own uniform struct, so the pileup's write has to be the later
    // one. `hal.writeUniforms` stages one ring slot and every `drawPass` after
    // it reads that slot, which is exactly the handoff the arc band below
    // relies on as well — and, within the band, what lets its five marks share
    // one write per section (`StagedUniforms`).
    const cov = devicePxBand(
      sec.coverageTopOffset,
      sectionState.coverage.height,
      scaleY,
      bufH,
    )
    if (sectionState.coverage.height > 0 && cov.height > 0) {
      this.hal.setScissor(clip.pxX, cov.top, clip.pxW, cov.height)
      drawMarks(
        this.hal,
        this.uCoverage,
        ALIGNMENTS_COVERAGE_MARKS,
        block,
        clip,
        region,
        sectionState,
        regionKey,
        this.textures,
      )
    }

    this.writeUniforms(sectionState, clip, block)

    // Pileup passes are skipped when the band collapses to zero height
    // (read-cloud draws no stacked pileup); the arc band below is
    // decoupled and still draws.
    const band = devicePxBand(
      sec.pileupClipTop,
      sec.pileupClipHeight,
      scaleY,
      bufH,
    )
    if (band.height > 0) {
      this.hal.setScissor(clip.pxX, band.top, clip.pxW, band.height)
      drawPlannedPasses(this.hal, pileup, regionKey)
    }

    return true
  }

  // The bands over the blocks, in `forEachBandPass`' order, which the Canvas2D
  // painter draws too, each scissored to its strip.
  private drawBands(
    blocks: RenderBlock[],
    state: DisplayRenderState,
    scale: CanvasScale,
    bufH: number,
  ) {
    const { hal, uBand, textures } = this
    const { canvasWidth, canvasHeight } = state
    const keyOf = (section: number, regionIdx: number) =>
      this.regionKeyOf(section, regionIdx)
    forEachBandPass(this.sections, state, {
      visit(pass) {
        const strip = devicePxBand(pass.top, pass.height, scale.y, bufH)
        if (strip.height <= 0) {
          return
        }
        for (const mark of pass.spanning) {
          for (const [regionIdx, feed] of pass.feeds) {
            const block = canvasWideBlock(regionIdx, canvasWidth)
            const clip = clipBlock(block, canvasWidth, canvasHeight, scale)
            const key = keyOf(pass.section, regionIdx)
            if (clip && key !== undefined) {
              hal.setScissor(clip.pxX, strip.top, clip.pxW, strip.height)
              drawMarks(
                hal,
                uBand,
                [mark],
                block,
                clip,
                feed,
                pass.state,
                key,
                textures,
              )
            }
          }
        }
        const { perBlock } = pass
        if (perBlock) {
          for (const block of blocks) {
            const feed = pass.feeds.get(block.displayedRegionIndex)
            const clip = clipBlock(block, canvasWidth, canvasHeight, scale)
            const key = keyOf(pass.section, block.displayedRegionIndex)
            if (feed && clip && key !== undefined) {
              hal.setScissor(clip.pxX, strip.top, clip.pxW, strip.height)
              const wide = canvasWideBlock(
                block.displayedRegionIndex,
                canvasWidth,
              )
              const wideClip = clipBlock(wide, canvasWidth, canvasHeight, scale)
              if (wideClip) {
                drawMarks(
                  hal,
                  uBand,
                  perBlock.wide,
                  wide,
                  wideClip,
                  feed,
                  pass.state,
                  key,
                  textures,
                )
              }
              drawMarks(
                hal,
                uBand,
                perBlock.own,
                block,
                clip,
                feed,
                pass.state,
                key,
                textures,
              )
            }
          }
        }
      },
    })
  }

  override dispose() {
    for (const key of this.regions.keys()) {
      this.hal.deleteRegion(key)
    }
    this.regions.clear()
    this.uploaded.clear()
    super.dispose()
  }
}
