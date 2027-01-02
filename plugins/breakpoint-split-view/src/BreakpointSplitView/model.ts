import { lazy } from 'react'

import { readConfObject, setConf } from '@jbrowse/core/configuration'
import { viewPartConfigSchema } from '@jbrowse/core/configuration/viewPartConfigSchema'
import { BaseViewModel } from '@jbrowse/core/pluggableElementTypes/models'
import { exportViewSvg } from '@jbrowse/core/svg/exportViewSvg'
import { makeShowSubMenu } from '@jbrowse/core/ui/showSubMenu'
import {
  getDialogHost,
  getSession,
  notEmpty,
  scheduleDetachedDestroy,
} from '@jbrowse/core/util'
import { installClearHoverOnSurfaceMove } from '@jbrowse/core/util/installClearHoverOnSurfaceMove'
import { viewLoading } from '@jbrowse/core/util/viewStatus'
import {
  pendingLaunch,
  withLaunchInput,
} from '@jbrowse/core/util/withLaunchInput'
import { stableIdentityComputed } from '@jbrowse/display-kit/stableIdentityComputed'
import { cast, detach, types } from '@jbrowse/mobx-state-tree'
import {
  exportLaidOut,
  headerless,
  installLinkedViewSync,
  multiLevelRowClickMenuItems,
  multiLevelRowMenuItems,
  pageLayout,
  rowLabels,
  searchBoxMenuItems,
  stackLayout,
  stackTrackLabels,
  storedSearchBoxPrefs,
} from '@jbrowse/plugin-linear-genome-view'
import { namedAutorun } from '@jbrowse/render-core/namedReactions'
import CropFreeIcon from '@mui/icons-material/CropFree'
import FolderOpenIcon from '@mui/icons-material/FolderOpen'
import PhotoCamera from '@mui/icons-material/PhotoCamera'

import { drawnVariantJunctions } from './components/connectedJunctions.ts'
import { breakpointSplitLaunchKeys } from './launchKeys.ts'
import {
  buildReadChains,
  chainEmphasisGroup,
  drawnChainIndex,
  isOverlayConnection,
  layOutConnections,
  layoutReadChains,
  pickCopies,
  placeConnections,
  throughHiddenStyle,
} from './readChains.ts'
import { breakpointPageSubject } from './svgcomponents/pageSubject.ts'
import {
  VIEW_DIVIDER_HEIGHT,
  computeOverlayY,
  layoutUnknown,
  linksOwnReads,
  featureLayoutIn,
  makeOffscreenLayout,
  overlayKind,
  overlayLevel,
  placeOnRow,
  readSourceOf,
  inEveryRow,
  trackIdOf,
} from './util.ts'
import { getVariantJunctions } from './variantJunctions.ts'

import type { VariantJunction } from './components/connectedJunctions.ts'
import type { PlacedConnection, ReadChain } from './readChains.ts'
import type {
  BreakpointSplitViewCommands,
  BreakpointSplitViewInitView,
  ConnectorRow,
  ExportSvgOptions,
  LayoutMatch,
  LayoutRecord,
  OverlayLevel,
  OverlayHover,
  OverlayMatch,
} from './types.ts'
import type { OverlayTrack } from './util.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { MenuItem } from '@jbrowse/core/ui'
import type { JBrowsePalette } from '@jbrowse/core/ui/palette'
import type { ViewLayout } from '@jbrowse/core/util/Base1DUtils'
import type { JunctionRecord } from '@jbrowse/core/util/svAlt'
import type { LaunchInput } from '@jbrowse/core/util/withLaunchInput'
import type { Instance } from '@jbrowse/mobx-state-tree'

// lazies
const ExportSvgDialog = lazy(() => import('./components/ExportSvgDialog.tsx'))
const ReturnToImportFormDialog = lazy(
  () => import('@jbrowse/core/ui/ReturnToImportFormDialog'),
)

/**
 * #stateModel BreakpointSplitView
 * #category view
 * Stacks linear genome views of the regions on each side of a
 * structural-variant breakpoint, and draws the reads and variant calls that
 * join them across the panels.
 *
 * #example
 * Hand-authored under `defaultSession.views`, with every setting written
 * directly on the view object. `views` is one entry per stacked panel, each
 * declaring the `assembly`, a `loc`, and the `tracks` to show. The two panels
 * flank a structural-variant breakpoint:
 * ```js
 * {
 *   type: 'BreakpointSplitView',
 *   views: [
 *     { assembly: 'hg38', loc: 'chr1:1,000,000-1,100,000', tracks: ['alignments'] },
 *     { assembly: 'hg38', loc: 'chr5:2,000,000-2,100,000', tracks: ['alignments'] },
 *   ],
 * }
 * ```
 * Each `tracks` entry can also be an object with display settings beside its
 * `trackId`. `{ trackId: 'alignments', height: 140 }` sets the height in that
 * panel alone. Any other setting, such as a color or a filter, belongs to the
 * track, so the panels showing it share one value and the last one written
 * holds.
 */
export default function stateModelFactory(pluginManager: PluginManager) {
  const model = types
    .compose(
      'BreakpointSplitView',
      BaseViewModel,
      types.model({
        /**
         * #property
         */
        type: types.literal('BreakpointSplitView'),
        /**
         * #property
         * sync scroll and zoom across the panels, so panning one pans them all
         */
        linkViews: types.stripDefault(types.boolean, false),
        /**
         * #property
         * the view's own header bar, above the panels' own, a
         * [](/docs/config/viewpart) object: `{ show: false }` drops it
         */
        header: types.stripDefault(viewPartConfigSchema, {}),
        /**
         * #property
         */
        views: types.array(
          pluginManager.getViewType('LinearGenomeView').stateModel,
        ),
        /**
         * #property
         * transient launch state: the declarative panels written on the view
         * object as `views`, which need a measured width before they can be
         * built rows. `preProcessSnapshot` moves them here off the snapshot,
         * the afterAttach autorun applies them and clears this, so a saved
         * session never retains it. Not written by hand: author every setting
         * directly on the view.
         */
        launch: types.frozen<
          LaunchInput<BreakpointSplitViewCommands> | undefined
        >(),
      }),
    )
    .volatile<{
      width: number | undefined
      hoveredOverlay: OverlayHover | undefined
    }>(() => ({
      /**
       * #volatile
       * undefined until `ViewContainer` measures the view; an autorun passes it
       * to every panel, including panels opened after the measure
       */
      width: undefined,
      /**
       * #volatile
       * Which overlay curve the pointer is on, and the reason it lives here
       * rather than in each overlay's React state: a hover the viewport can
       * invalidate needs one place to be cleared from, and
       * `overlayTransformKey` and the `afterAttach` reaction clear it here.
       */
      hoveredOverlay: undefined,
    }))
    .views(self => ({
      /**
       * #getter
       * The census entry for this view: its panels are separate
       * views, and it holds no tracks outside them.
       */
      get ownViews() {
        return [...self.views]
      },
      /**
       * #getter
       * Declares that this view draws the junctions its panels' displays
       * offer (`JunctionSource`), so a display that finds its junction
       * records only on request asks its worker for them here and nowhere
       * else.
       */
      get readsJunctionRecords() {
        return true
      },
      /**
       * #getter
       * `header.show`
       */
      get showHeader(): boolean {
        return readConfObject(self.header, 'show')
      },
      /**
       * #getter
       * scroll-to-zoom is a global, personal preference resolved from the
       * session; toggling it in any view applies everywhere
       */
      get scrollZoom() {
        return getSession(self).scrollZoom
      },

      /**
       * #getter
       * the launch state that still has something to apply — the gate the
       * loading and import-form paths below read.
       */
      get pendingLaunch() {
        return pendingLaunch(self.launch)
      },
      /**
       * #getter
       */
      get hasSomethingToShow() {
        return self.views.length > 0 || this.pendingLaunch !== undefined
      },

      /**
       * #getter
       * True on the import form too: with no panels and none pending there is
       * nothing left to initialize, and `AppReadyMarker` reads a false here as
       * the app still loading — which held `data-app-phase` at `loading` for
       * as long as an empty split view stayed open.
       */
      get initialized() {
        return (
          this.pendingLaunch === undefined &&
          self.views.every(v => v.initialized)
        )
      },
      /**
       * #getter
       * the track label mode the panels share, which the export dialog opens
       * on; `offset` when they differ
       */
      get effectiveTrackLabels() {
        return stackTrackLabels(self.views)
      },

      /**
       * #getter
       * Resolved, like LGV's and linear-comparative's: it folds in the
       * sub-views, and `initialized` waits on their assemblies. Without
       * them a failed assembly leaves `initialized` false forever with nothing
       * to report, and an SVG export waiting on it hangs behind the dialog's
       * spinner instead of raising the error (see `awaitViewInitialized`).
       */
      get error(): unknown {
        return self.views.find(v => v.error)?.error
      },

      /**
       * #getter
       * Spinner instead of content, i.e. sub-views exist but haven't loaded their
       * assemblies yet. Named to match LGV/dotplot/synteny/circular, since
       * ViewContainer reads this name to publish `data-view-phase`.
       */
      get showLoading() {
        return this.hasSomethingToShow && !this.initialized && !this.error
      },

      /**
       * #getter
       * The assembly whose load the spinner is waiting on. Delegated to the
       * first sub-view that hasn't initialized, since each LGV already resolves
       * this for itself; before the sub-views exist, `init` is what names them.
       */
      get loadingAssembly() {
        return self.views.length > 0
          ? self.views.find(v => !v.initialized)?.loadingAssembly
          : getSession(self).assemblyManager.loadingAssembly(
              this.pendingLaunch?.views?.map(v => v.assembly) ?? [],
            )
      },

      /**
       * #getter
       * The loading screen's text while `showLoading`, taken from the
       * assembly being waited on; undefined otherwise.
       */
      get loading() {
        return viewLoading(this.showLoading, () => this.loadingAssembly)
      },

      /**
       * #getter
       * A failed assembly counts: the views it left behind never initialize, so
       * there is nothing to show and no second attempt coming in this session.
       * The form — which reports `error` in its banner — is then the only way
       * forward, matching LGV/synteny/dotplot/circular rather than spinning on a
       * `showLoading` that can never resolve.
       */
      get showImportForm() {
        return !this.hasSomethingToShow || !!this.error
      },

      /**
       * #getter
       * the assemblies the rows show, once each
       */
      get assemblyNames() {
        return [...new Set(self.views.flatMap(v => v.assemblyNames))]
      },

      /**
       * #getter
       * One assembly per row, index-aligned with `views`.
       *
       * Per row and not one for the view, because the rows are independently
       * assembly-picked (the import form has an assembly selector per row, and
       * `init` holds one per entry). Resolving every row's refNames through
       * row 0's assembly is right only while they all name the same one: on a
       * genuinely cross-assembly view the strict resolver returns `undefined`
       * for every contig belonging to any other row, so the overlay would draw
       * no connectors at all.
       *
       * A row whose assembly has not loaded is `undefined` rather than a hole,
       * so a level index stays a level index; its features drop, as they do for
       * any unresolvable refName.
       */
      get assemblies() {
        const { assemblyManager } = getSession(self)
        return self.views.map(view => {
          const name = view.assemblyNames[0]
          return name ? assemblyManager.get(name) : undefined
        })
      },
    }))
    .views(self => ({
      /**
       * #method
       * renders the view to SVG markup, which it returns; saves it through
       * FileSaver unless `save: false`. A `pageWidth` lays every row out to
       * fill a figure that wide, and puts the on-screen width back after. One
       * export runs at a time.
       */
      // Promise<string> is stated: renderToSvg is typed against this very
      // model, so an inferred return makes the type reference itself (TS2456)
      async exportSvg(opts: ExportSvgOptions = {}): Promise<string> {
        const model = self as BreakpointViewModel
        return exportLaidOut(
          breakpointPageSubject(model, opts),
          opts,
          stackLayout(model),
          laidOut =>
            exportViewSvg(
              model,
              laidOut,
              () => import('./svgcomponents/SVGBreakpointSplitView.tsx'),
            ),
        )
      },
    }))
    .views(self => ({
      /**
       * #getter
       * The tracks open in every row, in the first row's order
       */
      // The OverlayTrack annotation is load-bearing: `view.tracks` is an MST
      // pluggable union TS widens to `any`, so without it every field read
      // through this getter is unchecked. A `display.notReady?.()` guard against
      // a method no display defines survived here for exactly that reason.
      get matchedTracks(): OverlayTrack[] {
        return inEveryRow(
          self.views.map(view => view.tracks as OverlayTrack[]),
          trackIdOf,
        )
      },

      /**
       * #getter
       * The matched tracks the overlay draws for — alignments and variants.
       */
      get overlayTracks(): OverlayTrack[] {
        return this.matchedTracks.filter(
          track => overlayKind(track.type) !== undefined,
        )
      },

      /**
       * #getter
       * The overlay tracks whose junctions come off their displays'
       * `junctionRecords`: the variant tracks. An alignments track's reads
       * come off its display's read arrays instead.
       */
      get variantTracks(): OverlayTrack[] {
        return this.overlayTracks.filter(
          track => overlayKind(track.type) === 'variant',
        )
      },

      /**
       * #getter
       * Every number that moves the overlay under a stationary cursor, in one
       * value — what `installClearHoverOnSurfaceMove` watches.
       *
       * Per row, `offsetPx` and `bpPerPx`, which covers a pan or a zoom from
       * any entry point: the wheel, the header buttons, a locstring search, or
       * a `linkViews` echo of the row next to it. Per matched track and per
       * row, where the track sits and the body's `scrollTop` and `height`,
       * since a pileup scrolls and a track above it resizes under a pointer
       * that never moved, plus `regionTooLarge`, whose flip swaps the body for
       * the banner and back.
       *
       * Scoped to what places the overlay tracks: a track below them growing
       * moves nothing the overlay draws on, and clearing the hover for it
       * would read as a flicker.
       */
      get overlayTransformKey() {
        const parts: (number | boolean)[] = []
        for (const [level, view] of self.views.entries()) {
          parts.push(view.offsetPx, view.bpPerPx)
          if (level < self.views.length - 1) {
            parts.push(view.height)
          }
        }
        for (const { configuration } of this.overlayTracks) {
          const { trackId } = configuration
          for (const view of self.views) {
            parts.push(view.getTrackYOffset(trackId) ?? 0)
          }
          for (const track of this.getMatchedTracks(trackId)) {
            const d = track.displays[0]
            parts.push(
              d?.scrollTop ?? 0,
              d?.height ?? 0,
              d?.regionTooLarge ?? false,
            )
          }
        }
        return parts.join(' ')
      },

      /**
       * #method
       * Get tracks with a given trackId across multiple views. Callers that
       * index the result by view level (getTrackOverlayData,
       * getMatchedFeaturesInLayout) rely on it staying aligned with `views` —
       * which holds only because overlays are driven by `overlayMatches`, whose
       * trackIds come from `matchedTracks` (the intersect across all views), so
       * the track is present in every view and `filter` drops nothing. Don't
       * level-index the result for an arbitrary trackId.
       */
      getMatchedTracks(trackConfigId: string): OverlayTrack[] {
        return self.views
          .map(view => view.getTrack(trackConfigId))
          .filter(notEmpty)
      },

      /**
       * #method
       * Per row, whether the track is minimized and whether the track's
       * pileup draws a junction's connector, so the overlay leaves it out. Reads no
       * scroll or zoom.
       */
      connectorRows(trackId: string): ConnectorRow[] {
        return this.getMatchedTracks(trackId).map(t => ({
          minimized: t.minimized,
          linksReads: linksOwnReads(t.displays[0]!),
        }))
      },

      /**
       * #method
       * The reads each row's alignments display lays out, one entry per row.
       */
      readSources(trackId: string) {
        return this.getMatchedTracks(trackId).map(t =>
          readSourceOf(t.displays[0]),
        )
      },

      /**
       * #method
       * Each drawn connection's color and key label in `theme`, and how its
       * ends relate, as the alignments display in the row of its first end
       * paints it, so a curve between panels agrees with the arcs and
       * connectors inside them: one through regions not shown greys as
       * the display's does (`throughHiddenStyle`).
       */
      connectionStylerIn(trackId: string, theme: JBrowsePalette) {
        const stylers = this.readSources(trackId).map(s =>
          s?.connectorStylerIn(theme),
        )
        return ({
          connection: { e1, e2, isSplit, hiddenSegmentsBetween },
        }: PlacedConnection) =>
          throughHiddenStyle(
            stylers[e1.level]!(e1, e2, isSplit, e1.refName !== e2.refName),
            hiddenSegmentsBetween,
            theme,
          )
      },

      /**
       * #method
       * Per-render precompute for an overlay track. Resolves an OverlayLevel of
       * geometry per view level, then returns getX/getY closures for converting
       * feature layout records to SVG coordinates.
       *
       * `yOffsetsOverride` — SVG export: fixed track tops. Each track keeps
       * its scroll, which the exported bodies draw at too.
       * Live rendering stacks each view's `height` and reads its
       * `getTrackYOffset`, which the LGV keeps equal to the pixels (its label
       * bands are measured into the model), so the overlay re-renders from
       * MobX alone rather than polling the DOM.
       */
      getTrackOverlayData(
        trackId: string,
        yOffsetsOverride?: (number | undefined)[],
      ) {
        const { views } = self
        const tracks = this.getMatchedTracks(trackId)
        const levels: OverlayLevel[] = []
        // Plain-object projection of each view, snapshotted once per render:
        // getX resolves a bpToPx per connection endpoint, and routing that
        // through the MST view re-reads displayedRegions/bpPerPx/offsetPx
        // through MobX getters on every call, which dominated the overlay's
        // render profile on alignments tracks. The caller's observer re-runs
        // this per render, which keeps the offsetPx snapshot current.
        const layouts: ViewLayout[] = []

        let viewTop = 0
        for (const [level, view] of views.entries()) {
          // Every read here is plain layout state, valid whether or not the view
          // has initialized, so no level is skipped: a gap would read back as
          // NaN coordinates and would drop that level's height from viewTop,
          // shifting every level below it. An uninitialized view resolves no
          // bpToPx, so getX already returns undefined and callers drop the
          // connection.
          // present in every view, the same invariant `tracks[level]` leans on
          const d = tracks[level]!.displays[0]!
          levels.push(
            overlayLevel({
              display: d,
              screenTop: viewTop + view.getTrackYOffset(trackId)!,
              exportedTop: yOffsetsOverride?.[level],
              offsetPx: view.offsetPx,
            }),
          )
          layouts.push({
            displayedRegions: view.displayedRegions,
            bpPerPx: view.bpPerPx,
            offsetPx: view.offsetPx,
            width: view.width,
            minimumBlockWidth: view.minimumBlockWidth,
          })
          viewTop += view.height + VIEW_DIVIDER_HEIGHT
        }

        function getY(level: number, layout: LayoutRecord, at?: number) {
          return computeOverlayY({ ...levels[level]!, layout, at })
        }

        function getX(level: number, refName: string, coord: number) {
          return placeOnRow(layouts[level]!, refName, coord)
        }

        return { tracks, levels, layouts, getX, getY }
      },

      /**
       * #method
       * Each junction's records with their rect in every row. A display that
       * lays a record out nowhere gives it the off-screen rect, so its
       * connector still draws, to the track's bottom edge.
       */
      getMatchedFeaturesInLayout(
        trackConfigId: string,
        junctions: JunctionRecord[][],
      ): LayoutMatch[][] {
        const tracks = this.getMatchedTracks(trackConfigId)
        return junctions.map(junction =>
          junction.map(record => ({
            record,
            layouts: tracks.map(
              track =>
                featureLayoutIn(track, record.id) ??
                (layoutUnknown(track)
                  ? undefined
                  : makeOffscreenLayout(record.start, record.end)),
            ),
          })),
        )
      },

      /**
       * #getter
       * Each variant track's junctions, keyed by trackId: the records each
       * row's display shows (`junctionRecords`), once each, paired. A row
       * whose display failed or is over its limit adds none, its records
       * being stale. Reads no layout, so a track resize re-runs only
       * `overlayMatches`. `jb2export batch --vcf` reads a callset's
       * junctions apart from this, out of the file
       * (`products/jbrowse-img/src/vcfJunctions.ts`).
       */
      get variantJunctionsByTrack(): Map<string, JunctionRecord[][]> {
        const result = new Map<string, JunctionRecord[][]>()
        for (const track of this.variantTracks) {
          const trackId = trackIdOf(track)
          const records = new Map<string, JunctionRecord>()
          for (const t of this.getMatchedTracks(trackId)) {
            const d = t.displays[0]
            if (d && !d.error && !d.regionTooLarge) {
              for (const record of d.junctionRecords ?? []) {
                records.set(record.id, record)
              }
            }
          }
          result.set(trackId, getVariantJunctions(records.values()))
        }
        return result
      },

      /**
       * #getter
       * Each alignments track's split reads and discordant pairs, read off the
       * displays in every row and resolved into connections, keyed by trackId.
       * Reads no row, so a resize or a scroll leaves it alone.
       */
      get readChainsByTrack(): Map<string, ReadChain[]> {
        const result = new Map<string, ReadChain[]>()
        for (const track of this.overlayTracks) {
          if (overlayKind(track.type) === 'alignment') {
            const trackId = trackIdOf(track)
            result.set(
              trackId,
              buildReadChains(this.readSources(trackId), self.assemblies),
            )
          }
        }
        return result
      },

      /**
       * #getter
       * Every overlay track's connections with their layout rects, keyed by
       * trackId. Cached, so scrolling within loaded data does not look a row
       * up again.
       */
      get overlayMatches(): Map<string, OverlayMatch> {
        const result = new Map<string, OverlayMatch>()
        for (const [trackId, matched] of this.variantJunctionsByTrack) {
          result.set(trackId, {
            kind: 'variant',
            layoutMatches: this.getMatchedFeaturesInLayout(trackId, matched),
          })
        }
        for (const [trackId, chains] of this.readChainsByTrack) {
          const layouts = layoutReadChains(
            chains,
            this.readSources(trackId),
            self.views.map(view => view.staticBlocks.contentBlocks),
          )
          result.set(trackId, {
            kind: 'alignment',
            chains,
            layouts,
            connections: layOutConnections(
              chains,
              layouts,
              this.connectorRows(trackId),
            ),
          })
        }
        return result
      },
    }))
    .views(self => {
      const copyPicks = stableIdentityComputed(() => {
        const result = new Map<string, number[]>()
        for (const [trackId, match] of self.overlayMatches) {
          if (match.kind === 'alignment') {
            result.set(
              trackId,
              pickCopies(match.connections, () =>
                self.getTrackOverlayData(trackId),
              ),
            )
          }
        }
        return result
      })
      const drawn = stableIdentityComputed(() => {
        const result = new Map<string, VariantJunction[]>()
        for (const [trackId, match] of self.overlayMatches) {
          if (match.kind === 'variant') {
            result.set(
              trackId,
              drawnVariantJunctions({
                match,
                assemblies: self.assemblies,
                ...self.getTrackOverlayData(trackId),
              }),
            )
          }
        }
        return result
      })
      return {
        /**
         * #getter
         * Every alignment connection with both ends laid out in a row,
         * classified, each end in the row it is drawn from, keyed by trackId.
         */
        get placedConnectionsByTrack(): Map<string, PlacedConnection[]> {
          const result = new Map<string, PlacedConnection[]>()
          for (const [trackId, picks] of copyPicks.get()) {
            const match = self.overlayMatches.get(trackId)
            if (match?.kind === 'alignment') {
              result.set(
                trackId,
                placeConnections(match.connections, match.layouts, picks),
              )
            }
          }
          return result
        },

        /**
         * #getter
         * The alignment connectors the overlay draws, keyed by trackId: what
         * the overlay paints and the connection key lists.
         */
        get drawnConnectionsByTrack(): Map<string, PlacedConnection[]> {
          const result = new Map<string, PlacedConnection[]>()
          for (const [trackId, placed] of this.placedConnectionsByTrack) {
            const rows = self.connectorRows(trackId)
            result.set(
              trackId,
              placed.filter(c => isOverlayConnection(c, rows)),
            )
          }
          return result
        },

        /**
         * #getter
         * The variant junctions the overlay draws a connector for, keyed by
         * trackId: what the overlay paints and the connection key lists. One
         * map while a pan keeps the same ones, so the key renders only when
         * they change.
         */
        get drawnVariantJunctionsByTrack(): Map<string, VariantJunction[]> {
          return drawn.get()
        },

        /**
         * #getter
         * The read chain under the cursor in some panel's pileup, where the
         * overlay draws a connector of it, as its track and the emphasis group
         * its connectors share.
         */
        get hoveredReadChain() {
          for (const [trackId, connections] of this.drawnConnectionsByTrack) {
            const match = self.overlayMatches.get(trackId)
            const readIds = self.getMatchedTracks(trackId).flatMap(t => {
              const d = t.displays[0]
              return [
                ...(d?.featureIdUnderMouse ? [d.featureIdUnderMouse] : []),
                ...(d?.hoveredConnectorReadIds ?? []),
              ]
            })
            const chainIndex =
              match?.kind === 'alignment' && readIds.length > 0
                ? drawnChainIndex(readIds, connections, match.chains)
                : undefined
            if (chainIndex !== undefined) {
              return { trackId, emphasisGroup: chainEmphasisGroup(chainIndex) }
            }
          }
          return undefined
        },
      }
    })
    .actions(self => ({
      /**
       * #action
       */
      setWidth(newWidth: number) {
        self.width = newWidth
      },

      /**
       * #action
       * `undefined` when the pointer leaves a curve, and when the picture moves
       * out from under it — see `overlayTransformKey`.
       */
      setHoveredOverlay(arg: OverlayHover | undefined) {
        self.hoveredOverlay = arg
      },

      /**
       * #action
       */
      setLinkViews(arg: boolean) {
        self.linkViews = arg
      },

      /**
       * #action
       */
      setScrollZoom(arg: boolean) {
        getSession(self).setScrollZoom(arg)
      },

      /**
       * #action
       */
      setShowHeader(arg: boolean) {
        setConf(self.header, 'show', arg)
      },

      /**
       * #action
       */
      reverseViewOrder() {
        self.views.reverse()
      },

      /**
       * #action
       * Every row onto the coarsest row's bp/px, each keeping its center, or
       * onto the coarsest every row can reach.
       */
      squareView() {
        const rows = self.views.filter(v => v.hasDisplayedRegions)
        const bpPerPx = Math.min(
          Math.max(...rows.map(v => v.bpPerPx)),
          ...rows.map(v => v.maxBpPerPx),
        )
        for (const view of rows) {
          view.zoomTo(bpPerPx)
          view.settleCoarseBlocks()
        }
      },

      /**
       * #action
       */
      setLaunch(launch?: LaunchInput<BreakpointSplitViewCommands>) {
        self.launch = launch
      },

      /**
       * #action
       */
      setViews(viewInits: BreakpointSplitViewInitView[]) {
        self.views = cast(
          viewInits.map(init => ({
            type: 'LinearGenomeView' as const,
            ...headerless(init),
          })),
        )
      },

      /**
       * #action
       * Back to the import form
       */
      clearView() {
        for (const row of [...self.views]) {
          detach(row)
          scheduleDetachedDestroy(row)
        }
        self.launch = undefined
        // it named the rows just cleared
        self.displayName = undefined
      },
    }))
    .actions(self => ({
      afterAttach() {
        // The overlay is one SVG over every row, so the view owns the hover
        // and the view answers for invalidating it. The pointer handlers cover
        // the pointer moving; this covers the picture moving instead, which
        // fires no pointer event at all. It replaced a `window` wheel listener
        // per overlay track, which caught the one axis its author had in hand
        // and left a header zoom, a locstring search, a pileup scroll and the
        // too-large banner naming a junction the cursor was no longer on.
        installClearHoverOnSurfaceMove(self, {
          transform: () => self.overlayTransformKey,
          clear: () => {
            self.setHoveredOverlay(undefined)
          },
          name: 'BreakpointSplitViewClearHoverOnOverlayMove',
        })
        installLinkedViewSync(self)
        namedAutorun(
          self,
          function breakpointSplitViewWidthAutorun() {
            const { width } = self
            if (width) {
              for (const view of self.views) {
                view.setWidth(width)
              }
            }
          },
          { name: 'BreakpointSplitViewWidth' },
        )
        namedAutorun(
          self,
          function breakpointSplitViewInitAutorun() {
            const { pendingLaunch } = self
            if (pendingLaunch?.views) {
              self.setViews(pendingLaunch.views)
              self.setLaunch(undefined)
            }
          },
          { name: 'BreakpointSplitViewInit' },
        )
      },

      /**
       * #method
       */
      menuItems(): MenuItem[] {
        if (self.showImportForm) {
          return []
        }
        return [
          // named the way the synteny view's rows are named — the assembly,
          // numbered only where one repeats. Both views stack the same rows and
          // this one had been calling them "Row 1" and "Row 2".
          ...rowLabels(self.views).map((label, idx) => ({
            label,
            subMenu: self.views[idx]!.menuItems(),
          })),

          ...(self.views.length > 1
            ? [
                {
                  label: 'Reverse row order',
                  onClick: () => {
                    self.reverseViewOrder()
                  },
                },
                {
                  label: 'Square view - same bp per pixel',
                  icon: CropFreeIcon,
                  onClick: () => {
                    if (self.initialized) {
                      self.squareView()
                    }
                  },
                },
              ]
            : []),
          ...makeShowSubMenu([
            {
              label: 'Show header',
              type: 'checkbox',
              checked: self.showHeader,
              // opts out of the checkbox "stay open" default: this menu is
              // rendered by a button in the very header the row hides, so
              // staying open would leave it anchored to a removed node
              keepMenuOpen: false,
              onClick: () => {
                self.setShowHeader(!self.showHeader)
              },
            },
            ...searchBoxMenuItems(
              storedSearchBoxPrefs('bsv', self.views.length),
              { keepMenuOpen: false, disabled: !self.showHeader },
            ),
          ]),
          {
            label: 'Link views',
            type: 'checkbox',
            checked: self.linkViews,
            onClick: () => {
              self.setLinkViews(!self.linkViews)
            },
          },
          {
            label: 'Export image...',
            icon: PhotoCamera,
            onClick: () => {
              getDialogHost(self).queueDialog(handleClose => [
                ExportSvgDialog,
                {
                  model: self,
                  handleClose,
                  figureLayout: {
                    pageLayout: (opts: ExportSvgOptions) =>
                      pageLayout(
                        breakpointPageSubject(
                          self as BreakpointViewModel,
                          opts,
                        ),
                        opts,
                      ),
                  },
                },
              ])
            },
          },
          {
            label: 'Return to import form',
            icon: FolderOpenIcon,
            onClick: () => {
              getDialogHost(self).queueDialog(handleClose => [
                ReturnToImportFormDialog,
                { model: self, handleClose },
              ])
            },
          },
        ]
      },

      /**
       * #method
       */
      rubberBandMenuItems(): MenuItem[] {
        // captured here rather than read inside onClick: the menu's onClose
        // runs first and releases the selection, so a live read sees undefined
        // and the zoom silently no-ops
        const selection = self.views.map(view => ({
          view,
          leftOffset: view.leftOffset,
          rightOffset: view.rightOffset,
        }))
        return [
          {
            label: 'Zoom to region(s)',
            onClick: () => {
              for (const { view, leftOffset, rightOffset } of selection) {
                if (leftOffset && rightOffset) {
                  view.moveTo(leftOffset, rightOffset)
                }
              }
            },
          },
          ...multiLevelRowMenuItems(self.views),
        ]
      },
      /**
       * #method
       * What a bare click on the shared rubberband strip offers: one row per
       * panel, each holding that panel's own click menu at the base it paints
       * under `px`. A pixel rather than an offset, since each panel maps it
       * through that panel's `pxToBp`.
       */
      rubberbandClickMenuItemsAtPx(px: number): MenuItem[] {
        return multiLevelRowClickMenuItems(self.views, px)
      },
    }))

  return withLaunchInput(model, breakpointSplitLaunchKeys, {
    registry: pluginManager,
    materialized: snap => !!snap.views?.length,
  })
}

export type BreakpointViewStateModel = ReturnType<typeof stateModelFactory>

declare module '@jbrowse/core/PluginManager' {
  interface ViewTypeRegistry {
    BreakpointSplitView: BreakpointViewStateModel
  }
}
export type BreakpointViewModel = Instance<BreakpointViewStateModel>
