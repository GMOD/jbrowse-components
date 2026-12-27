import { ConfigurationReference } from '@jbrowse/core/configuration'
import { BaseDisplay } from '@jbrowse/core/pluggableElementTypes/models'
import { getContainingView, getSession } from '@jbrowse/core/util'
import { abgrToCssRgba } from '@jbrowse/core/util/colorBits'
import { runLazyAfterAttach } from '@jbrowse/core/util/lazyAfterAttach'
import { types } from '@jbrowse/mobx-state-tree'
import { sharedBackendKey } from '@jbrowse/render-core/sharedBackendKey'
import {
  ComparativeFetchMixin,
  LodTierInfoMixin,
  comparativeDisplayPhase,
  instancePlacements,
  lodTierAt,
  refNamePositionFor,
  swappedAssembliesWarning,
  syntenyFetchRegions,
  unreadFilterWarnings,
} from '@jbrowse/synteny-core'

import {
  matchStretchEnds,
  matchStretchRange,
  segmentCigarOp,
} from './dotplotCigarDetail.ts'
import { computeDotplotColors } from './dotplotColors.ts'
import { featureSegmentRange } from './dotplotPickEngine.ts'
import { cumBpToPxH, cumBpToPxV } from './dotplotProject.ts'
import { getDotplotTooltipLines } from './dotplotTooltip.ts'
import { dotplotFetchKey } from './fetchKey.ts'
import { renderSvg } from './renderSvg.tsx'

import type {
  DotplotViewModel,
  ExportSvgOptions,
} from '../DotplotView/model.ts'
import type { DotplotDisplayConfigSchema } from './configSchema.ts'
import type { DotplotInstanceData } from './dotplotRenderingBackendTypes.ts'
import type { DotplotHoverHighlight, DotplotRpcData } from './types.ts'
import type { Region } from '@jbrowse/core/util'
import type { Instance } from '@jbrowse/mobx-state-tree'
import type { DisplayStatusPhase } from '@jbrowse/render-core/displayPhase'
import type {
  ComparativeWarning,
  FilterExtras,
  LodTier,
  RefNamePosition,
} from '@jbrowse/synteny-core'
import type { ThemeOptions } from '@mui/material'

// Path coordinates to a tenth of a pixel. Full float precision makes the `d`
// string several times longer for differences nothing can display.
function px(n: number) {
  return Math.round(n * 10) / 10
}

/**
 * #stateModel DotplotDisplay
 * #displayFoundation ComparativeFetchMixin
 * #category display
 * Draws a `SyntenyTrack` as a dot plot inside a `DotplotView`.
 */
export function stateModelFactory(configSchema: DotplotDisplayConfigSchema) {
  return types
    .compose(
      'DotplotDisplay',
      BaseDisplay,
      ComparativeFetchMixin(),
      LodTierInfoMixin(),
      types
        .model({
          /**
           * #property
           */
          type: types.literal('DotplotDisplay'),
          /**
           * #property
           */
          configuration: ConfigurationReference(configSchema),
        })
        .volatile(() => ({
          /**
           * #volatile
           * RPC-computed feature data
           */
          rpcData: undefined as DotplotRpcData | undefined,
          /**
           * #volatile
           * GPU-instance positions produced from rpcData, self-describing via
           * embedded bpPerPx, with no colors in them. Rebuilt only when the
           * data or the zoom changes; the palette is joined on top by the
           * `geometry` getter.
           */
          instanceData: undefined as DotplotInstanceData | undefined,
          /**
           * #volatile
           * The `regionSignature` the fetch behind `rpcData` was laid out
           * under — its positions are cumBp over the displayed regions' order,
           * so they draw only while the axes still show it
           * (`geometryCurrent`). The synteny twin stamps the same thing.
           */
          geometryRegionSignature: undefined as string | undefined,
          /**
           * #volatile
           * What the last completed fetch had to say about itself, written with
           * the data it describes (see `setRpcData`).
           */
          fetchWarnings: [] as ComparativeWarning[],
          /**
           * #volatile
           * Index into `instanceData`'s per-SEGMENT arrays of the line the
           * pointer is nearest, or -1.
           *
           * The segment rather than the feature, even though the tooltip and the
           * highlight are both about the feature: the feature index derives from
           * this one (`hoveredFeatureIdx` below), and the CIGAR operator under
           * the cursor derives from nothing else — a CIGAR-detailed alignment is
           * a staircase of segments and the pointer is on one step of it. `LinearSyntenyDisplay.hoveredInstanceIdx` makes the same choice,
           * with `getFeature` translating.
           *
           * It addresses `instanceData`, so both writers of that drop it —
           * a zoom rebuilds the geometry without refetching.
           */
          hoveredSegmentIdx: -1,
        })),
    )
    .views(self => ({
      /**
       * #getter
       * The plot this display draws into. One getter rather than a
       * `getContainingView` cast per reader, the same way
       * `LinearSyntenyDisplay.view` answers it.
       *
       * This names the view type even though the view names this display back
       * (`dotplotDisplays`). That mutual reference resolves only because both
       * model types are declared as `interface … extends Instance<…>` rather
       * than `type … = Instance<…>` — see ADR-055.
       */
      get view() {
        return getContainingView(self) as DotplotViewModel
      },
      /**
       * #getter
       * Stable slot on the view-shared backend. Hashed from the node id, not
       * taken from the track's index, so hiding or reordering a sibling can't
       * hand this display another's buffer.
       */
      get displayKey() {
        return sharedBackendKey(self.id)
      },
      /**
       * #getter
       * `ComparativeFetchMixin`'s hook: a fetch has completed (data is present,
       * even if it mapped zero features). Not a feature-count test — an
       * empty-but-finished fetch has landed, otherwise an empty plot spins the
       * loading overlay forever.
       */
      get fetchLanded() {
        return self.rpcData !== undefined
      },
      /**
       * #getter
       * `ComparativeFetchMixin`'s hook, answered with the instance geometry
       * rather than `fetchLanded` or the `geometry` computed: `svgReady` is polled
       * outside any reactive context, and a `geometry` read there recolors
       * every segment per poll.
       */
      get hasDrawable() {
        return self.instanceData !== undefined
      },
      /**
       * #getter
       * Main-thread-computed per-segment colors — the gpuProps half of the
       * rpcProps/gpuProps split. A color change recomputes this alone,
       * without re-walking a single CIGAR.
       *
       * This getter does not read the opacity level. It rides the shader's `alpha`
       * uniform (and `drawDotplotInstances`' param) off
       * `DotplotView.dotplotRenderState`, so the slider is a redraw, not a
       * recolor — the same split synteny makes. A field's fade is
       * (`opacityFade`).
       * Baking it in would make every drag frame recompute this array, re-pack every
       * instance and re-upload the buffer.
       */
      get computedColors(): Uint32Array | undefined {
        const { instanceData, rpcData } = self
        return instanceData && rpcData
          ? computeDotplotColors({
              instanceData,
              rpcData,
              field: this.paintedField,
              trackColor: this.trackColor,
              valueColor: this.view.colorValue,
              namePosition: this.paintedRefNamePosition,
              attributeRanges: this.view.attributeRanges,
              filter: {
                predicates: this.view.predicates,
                extras: this.filterExtras,
              },
              paint: this.view.colorPaint,
              opacity: this.view.opacityFade,
            })
          : undefined
      },
      /**
       * #getter
       * Where a refName sits in whichever axis' assembly `encoding.color` names —
       * `Assembly.getRefNamePosition`, alias-aware — which the
       * chromosome-painting modes hand the palette out by. Undefined for every
       * other mode, and while the assembly is still loading — the color
       * function falls back to its hash there.
       *
       * It has to come from the assembly rather than from the features, because
       * a color must not change with which chromosomes happen to be in view.
       *
       * The dotplot twin of `LinearSyntenyDisplay.paintedRefNamePosition`, off
       * the two axes instead of two stacked levels: 'query' is the horizontal
       * axis (the feature's own refName lane) and 'target' the vertical (the
       * mate's).
       */
      get paintedRefNamePosition(): RefNamePosition | undefined {
        return refNamePositionFor(
          this.paintedField,
          this.view.assemblyNames,
          getSession(self).assemblyManager,
        )
      },
      /**
       * #getter
       * The view's `colorField` as this plot paints it. 'reference' is the
       * horizontal axis, the one diagonalize orders the vertical against, so it
       * paints as 'query' — the dotplot twin of `LinearSyntenyDisplay.paintedField`,
       * which resolves it per level.
       */
      get paintedField(): string | undefined {
        const field = this.view.colorField
        return field === 'reference' ? 'query' : field
      },
      /**
       * #getter
       * This track's slot in the plot's palette, used by the `track` field.
       * Assigned by the view, not locally: pinning a color on one track shifts
       * which automatic slots its siblings can take.
       */
      get trackColor(): string {
        return this.view.trackColorFor(this.trackId)
      },
      /**
       * #getter
       * What a `filter` reads beyond the color inputs: each alignment's length
       * on the horizontal axis, and this track
       */
      get filterExtras(): FilterExtras {
        const { rpcData } = self
        return {
          trackId: this.trackId,
          lengthOf: rpcData
            ? i => Math.abs(rpcData.ends[i]! - rpcData.starts[i]!)
            : undefined,
        }
      },
      /**
       * #getter
       */
      get trackId(): string {
        return self.parentTrack.configuration.trackId
      },
      /**
       * #getter
       * Both axes' region sets as one string, from each axis' own precomputed
       * `regionSignature` — the dotplot twin of
       * `LinearSyntenyDisplay.regionSignature`.
       */
      get regionSignature(): string {
        const { view } = this
        return `${view.hview.regionSignature}_${view.vview.regionSignature}`
      },
      /**
       * #getter
       * The held positions were laid out under the regions the axes show now.
       * Re-ordering the chromosomes moves every cumBp coordinate and nothing
       * rebuilds them main-thread, so without this the canvas draws the old
       * layout for the debounce plus the round trip — every alignment against
       * the wrong chromosome. `LinearSyntenyDisplay.geometryCurrent` is the
       * same call.
       */
      get geometryCurrent(): boolean {
        return self.geometryRegionSignature === this.regionSignature
      },
      /**
       * #getter
       * Instance positions joined with the computed colors: what the backends
       * upload and what SVG export draws. The view's upload autorun reads this,
       * so a palette change re-uploads without rebuilding geometry. Undefined
       * while the geometry describes a region order the axes have left.
       */
      get geometry() {
        const { instanceData } = self
        const colors = this.computedColors
        return instanceData && colors && this.geometryCurrent
          ? { ...instanceData, colors }
          : undefined
      },
      /**
       * #getter
       * Index into `rpcData`'s per-FEATURE arrays of the alignment the pointer is
       * over, or -1. Derived rather than stored, so it cannot disagree with
       * `hoveredSegmentIdx` about which alignment that is.
       *
       * Not `instanceFeatureIdx[i] ?? i`: an out-of-range segment index reads
       * `undefined` there, and falling back to the raw index would answer with a
       * different feature rather than with nothing. Same reasoning as
       * `LinearSyntenyDisplay.getFeature`.
       *
       * Gated on `geometryCurrent` with the drawing: a reorder does not go
       * through `setRpcData`, so a surviving index would name the wrong
       * alignment over a canvas drawing nothing.
       */
      get hoveredFeatureIdx(): number {
        const { hoveredSegmentIdx, instanceData } = self
        return hoveredSegmentIdx < 0 || !this.geometryCurrent
          ? -1
          : (instanceData?.instanceFeatureIdx[hoveredSegmentIdx] ?? -1)
      },
      /**
       * #getter
       * The hovered feature's tooltip, as lines, or undefined when nothing is
       * hovered. The dotplot twin of `LinearSyntenyDisplay.tooltipLines`; both
       * feed `ComparativeTooltip`, which renders lines as text nodes — see
       * `getDotplotTooltipLines`.
       */
      get tooltipLines(): string[] | undefined {
        const { hoveredSegmentIdx, instanceData, rpcData } = self
        const featureIdx = this.hoveredFeatureIdx
        return featureIdx < 0 || !rpcData || !instanceData
          ? undefined
          : getDotplotTooltipLines({
              rpcData,
              featureIdx,
              placementIdx: instancePlacements(instanceData)[hoveredSegmentIdx],
              hview: this.view.hview,
              vview: this.view.vview,
              // The operator under the CURSOR, so it comes off the hovered
              // segment rather than the feature — one alignment's staircase can
              // hold a dozen of them.
              cigarOp: segmentCigarOp(instanceData, hoveredSegmentIdx),
              segment: matchStretchEnds(instanceData, hoveredSegmentIdx),
            })
      },
      /**
       * #getter
       * The hovered feature redrawn over the canvas: an SVG path of its segments
       * in plot px, plus its packed color as CSS.
       *
       * The hover shading comes entirely from this getter; neither renderer draws it. Synteny boosts alpha and darkens rgb per fragment from
       * a `hoveredFeatureId` uniform, which costs an instance lane, a uniform, a
       * hand-written Canvas2D twin of the same arithmetic, and a broken color
       * run in `drawDotplotInstances`' batcher. Restroking one feature — a
       * handful of segments — over the shared canvas needs none of that, and is
       * backend-agnostic by construction: it draws the same over the GPU canvas
       * and the Canvas2D fallback because it never asks which one painted.
       * `renderSvg` deliberately does not draw it — an off-screen export has no
       * pointer, and a transient hover has no business in a figure.
       *
       * The cue is opacity + width, not hue: the plot's `alpha` slider
       * routinely sits at 0.2, so restroking opaque and a few px wider is
       * exactly synteny's "the hovered one goes solid". The highlight adds no
       * color, because every hue is already in use — category10 paints
       * the chromosome modes, and red/blue/black are the strand and default
       * schemes.
       *
       * Recomputes on pan (through `plotTransform`'s `viewBpH`/`viewBpV`), so
       * the highlight stays on its feature, and only while something is
       * hovered. `plotTransform` rather than `dotplotRenderState`, which also holds
       * `alpha` and `lineWidth` — an opacity drag would rebuild this path
       * once a frame for a value it does not read.
       */
      get hoveredFeatureHighlight(): DotplotHoverHighlight | undefined {
        const range = this.hoveredSegmentRange
        const colors = this.computedColors
        return range && colors
          ? {
              path: this.segmentsPath(range[0], range[1]),
              color: abgrToCssRgba(colors[range[0]]!),
            }
          : undefined
      },
      /**
       * #getter
       * The hovered feature's segments as `[start, end)`, or undefined when
       * nothing is hovered or the feature has no segments any more, as when
       * `minAlignmentLength` was raised past it while the pointer sat still.
       */
      get hoveredSegmentRange(): readonly [number, number] | undefined {
        const { instanceData } = self
        const hoveredFeatureIdx = this.hoveredFeatureIdx
        const range =
          hoveredFeatureIdx >= 0 && instanceData
            ? featureSegmentRange(
                instanceData.instanceFeatureIdx,
                instanceData.instanceCount,
                hoveredFeatureIdx,
              )
            : undefined
        return range && range[0] < range[1] ? range : undefined
      },
      /**
       * #getter
       * The stretch of matches or the indel under the pointer, restroked
       * heavier over `hoveredFeatureHighlight`. Undefined where that stretch
       * is the whole alignment, which the feature's own restroke already is.
       * Its own getter, so a pointer moving segment to segment rebuilds this
       * short path and not the whole alignment's.
       */
      get hoveredStretchPath(): string | undefined {
        const { instanceData, hoveredSegmentIdx } = self
        const range = this.hoveredSegmentRange
        const stretch = instanceData
          ? (matchStretchRange(instanceData, hoveredSegmentIdx) ?? {
              first: hoveredSegmentIdx,
              last: hoveredSegmentIdx,
            })
          : undefined
        return range &&
          stretch &&
          (stretch.first > range[0] || stretch.last + 1 < range[1])
          ? this.segmentsPath(stretch.first, stretch.last + 1)
          : undefined
      },
      /**
       * #method
       * Segments `[from, to)` as an SVG path in plot px, through the shared
       * reconstruction, so a restroke lands on the pixels the canvas painted.
       */
      segmentsPath(from: number, to: number): string {
        const { instanceData } = self
        const { viewBpH, viewBpV, bpPerPxHInv, bpPerPxVInv, viewHeight } =
          this.view.plotTransform
        let path = ''
        if (instanceData) {
          const { x1, y1, x2, y2 } = instanceData
          for (let s = from; s < to; s++) {
            const sx1 = cumBpToPxH(x1[s]!, viewBpH, bpPerPxHInv)
            const sy1 = cumBpToPxV(y1[s]!, viewBpV, bpPerPxVInv, viewHeight)
            const sx2 = cumBpToPxH(x2[s]!, viewBpH, bpPerPxHInv)
            const sy2 = cumBpToPxV(y2[s]!, viewBpV, bpPerPxVInv, viewHeight)
            path += `M${px(sx1)} ${px(sy1)}L${px(sx2)} ${px(sy2)}`
          }
        }
        return path
      },
      /**
       * #getter
       * The h-axis fetch window: the visible content blocks expanded by the
       * shared pan buffer and snapped outward to a buffer-sized grid, so a pan
       * within the buffer neither refetches nor exposes an unfetched strip, and
       * zoomed out it becomes the whole displayed region. The v axis is
       * deliberately not scoped: the fetch is one-dimensional (h regions in,
       * every mate out), so a vertical pan needs no data the h window didn't
       * already bring, and must never trigger a refetch.
       *
       * Unlike synteny, nothing culls this window again in the worker —
       * executeDotplotFeaturesAndPositions maps every feature it is handed — so
       * the window's only job is to be a superset of what's on screen.
       */
      get fetchRegions(): Region[] {
        return syntenyFetchRegions(this.view.hview)
      },
      /**
       * #getter
       * `KeyedFetchMixin`'s hook, this display's half of `currentFetchKey`: the
       * fetch-input signature (see fetchKey.ts) for the view's current state.
       * The mixin appends the settings and adapter axes. Reactive: recomputes
       * when either axis's zoom or displayed-region order/orientation changes,
       * or when a pan moves the h axis into a new snapped fetch window. As a
       * computed it only notifies when the string itself changes, which is
       * what lets the fetch autorun track it and stay quiet through sub-buffer
       * pans.
       */
      get viewSignature(): string {
        const { view } = this
        return dotplotFetchKey(
          this.lodTier,
          view.hview,
          view.vview,
          this.fetchRegions,
        )
      },
      /**
       * #getter
       * The detail tier this plot's fetch asks the adapter for. Resolved here on
       * the main thread, not adapter-side from `bpPerPx`, so it is part of
       * `currentFetchKey` — see `resolveLodTier`. Both axes feed it: CIGAR detail
       * is worth drawing when a block is wide on either one, so dropping to the
       * no-CIGAR tier is only safe once both are past the threshold. The tier
       * the adapter will serve once `lodTierInfo` has landed: a file with no
       * coarse tier is 'fine' at any zoom, and the threshold is clamped up to
       * the file's `--coarse` bound.
       */
      get lodTier(): LodTier {
        const { view } = this
        return lodTierAt(
          self,
          Math.min(view.hview.bpPerPx, view.vview.bpPerPx),
          view.resolution,
        )
      },
      /**
       * #getter
       * The display's own mutually-exclusive state, the way every LGV display
       * publishes one — so `AppReadyMarker` counts this display's fetch, and the
       * app stops reporting itself ready over a plot that is still
       * working. Ranked by `comparativeDisplayPhase`, off the shared canvas's
       * `surfaceReadiness` and this display's own fetch state.
       *
       * `DisplayStatusPhase`, not `DisplayPhase`: the view owns the
       * rendering backend, so this display can never be the one to report a
       * backend failure.
       */
      get displayPhase(): DisplayStatusPhase {
        return comparativeDisplayPhase(self, this.view.surfaceReadiness)
      },
      /**
       * #getter
       * Per-render fetch warnings, plus the load-time reversed-assembly hint
       * and a filter naming a field no alignment has.
       */
      get warnings(): ComparativeWarning[] {
        return [
          ...self.fetchWarnings,
          ...(self.assembliesSwapped
            ? [
                swappedAssembliesWarning(
                  'The chromosome names in the file match the opposite axis. Try switching the X and Y assemblies in the dotplot import form.',
                ),
              ]
            : []),
          ...unreadFilterWarnings(
            this.view.predicates,
            self.rpcData,
            this.filterExtras,
          ),
        ]
      },
    }))
    .views(self => ({
      /**
       * #method
       */
      renderSvg(opts: ExportSvgOptions & { theme?: ThemeOptions }) {
        return renderSvg(self, opts)
      },
    }))
    .actions(self => ({
      /**
       * #action
       * Commits a fetch result and the warnings it raised, tagged with the key
       * it was fetched for. One action, not three: the warnings describe this
       * result, so writing them separately let a failed refetch leave the last
       * result's warnings standing over data they no longer describe, and each
       * extra action is another round of the view's warning/upload observers
       * per RPC completion. `LinearSyntenyDisplay.setRpcData` takes its feature and instance data
       * together for the same reason.
       *
       * This action leaves the loading flags alone: it runs as
       * `installComparativeFetchAutorun`'s `commit`, whose `finally` clears
       * `isLoading` and the status line under the same staleness guard.
       *
       * This display does not override `setError`: the two callers that set one
       * (the fetch skeleton's `catch`, `afterAttach`'s) already log it, so an
       * override would print every fetch failure twice, and would have to
       * special-case `undefined` because the skeleton clears the error through
       * the same setter before every fetch.
       */
      setRpcData(
        data: DotplotRpcData,
        warnings: ComparativeWarning[],
        regionSignature: string,
      ) {
        self.rpcData = data
        self.fetchWarnings = warnings
        // captured at issue, never re-read here: the axes can have moved
        self.geometryRegionSignature = regionSignature
        // The hover index describes the geometry built from the OUTGOING
        // rpcData, so it is meaningless against what replaces it: a surviving
        // index points at an unrelated alignment. Same reason, same place, as
        // `LinearSyntenyDisplay.setRpcData` clearing its own. The next
        // pointermove re-picks anyway — a refetch is a zoom/pan/mode change,
        // after which the pointer is no longer over whatever it was hovering.
        self.hoveredSegmentIdx = -1
      },
      setInstanceData(data: DotplotInstanceData | undefined) {
        self.instanceData = data
        // ...and the other writer of the arrays the index addresses. This one is
        // the reason the hover is stored as a segment index rather than a
        // feature index: a zoom, an `indels` edit or a `minAlignmentLength`
        // change rebuilds the geometry WITHOUT a refetch, which renumbers every
        // segment while leaving the feature numbering alone.
        self.hoveredSegmentIdx = -1
      },
      /**
       * #action
       * Written by the view's `setHoveredFeature`, which points the whole plot's
       * hover at one hit — never per display from a component, so the N writes
       * form one MobX batch.
       */
      setHoveredSegmentIdx(idx: number) {
        self.hoveredSegmentIdx = idx
      },
    }))
    .actions(self => ({
      afterAttach() {
        runLazyAfterAttach(
          self,
          async () => (await import('./afterAttach.ts')).doAfterAttach,
        )
      },
    }))
}

// An interface, not `type … = Instance<…>`: this display names its view
// (`self.view`) and the view names this list of displays back, and only the
// interface form defers that mutual reference instead of collapsing it. See
// ADR-055.
export type DotplotDisplayStateModel = ReturnType<typeof stateModelFactory>
export interface DotplotDisplayModel extends Instance<DotplotDisplayStateModel> {}

declare module '@jbrowse/core/PluginManager' {
  interface DisplayTypeRegistry {
    DotplotDisplay: DotplotDisplayStateModel
  }
}
