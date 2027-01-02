import { Fragment } from 'react'

import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import {
  assembleLocStringShort,
  bezierConnectorPath,
  canonicalizeViewRefName,
  fetchAdapterRecord,
  fetchAdapterRecordById,
  getContainingTrack,
  getContainingView,
  getSession,
  getStrokeProps,
  openFeatureWidget,
  selectFeature,
  showsFeatureDetails,
  truncateMiddle,
  viewAssemblyNameFor,
  withFeatureDetails,
} from '@jbrowse/core/util'
import { createAdapterMetadataFetch } from '@jbrowse/core/util/adapterMetadata'
import SimpleFeature from '@jbrowse/core/util/simpleFeature'
import { observer } from 'mobx-react'

import { readIdOf } from '../readChains.ts'
import { computeOverlayRect } from '../util.ts'
import BreakpointTooltip from './BreakpointTooltip.tsx'

import type { BreakpointViewModel } from '../model.ts'
import type { ReadEntry } from '../readChains.ts'
import type { LayoutRecord, OverlayLevel, OverlayMatch } from '../types.ts'
import type { OverlayDisplay, OverlayTrack } from '../util.ts'
import type { Assembly } from '@jbrowse/core/assemblyManager/assembly'
import type { RpcHandles } from '@jbrowse/core/rpc/RpcRegistry'
import type { Feature } from '@jbrowse/core/util'
import type { ViewLayout } from '@jbrowse/core/util/Base1DUtils'
import type { JunctionRecord } from '@jbrowse/core/util/svAlt'

export interface OverlayProps {
  model: BreakpointViewModel
  trackId: string
  /** SVG export: each row's track top, none where the row minimizes it */
  yOffsetsOverride?: (number | undefined)[]
}

// The record over its whole span, for when the adapter answers no record with
// its id over its first base: the curve holds only the record's id, span and
// ends, and a widget on those alone shows no ALT or INFO.
function recordOverSpan(
  display: OverlayDisplay,
  { id, refName, start, end }: JunctionRecord,
  handles: RpcHandles,
) {
  const assemblyName = viewAssemblyNameFor(display)
  return assemblyName
    ? fetchAdapterRecordById(
        display,
        id,
        {
          assemblyName,
          refName: canonicalizeViewRefName(display, refName),
          start,
          end: Math.max(end, start + 1),
        },
        handles,
      )
    : undefined
}

// Opened from the row's display, whichever display draws the row, on the
// record as the adapter holds it, so the widget gets the view, track, header
// descriptions and the record's samples, and the session its selection.
export function variantWidgetOpener(
  display: OverlayDisplay | undefined,
  junction: JunctionRecord,
) {
  return () => {
    if (display) {
      const { id, refName, start, end, name } = junction
      const feature = new SimpleFeature({
        uniqueId: id,
        refName,
        start,
        end,
        name,
      })
      const fetchMetadata = createAdapterMetadataFetch(display)
      let descriptions: unknown
      const read = async (handles: RpcHandles) => {
        const record =
          (await fetchAdapterRecord(display, feature, handles)) ??
          (await recordOverSpan(display, junction, handles))
        descriptions = await fetchMetadata()
        return record ?? feature
      }
      void withFeatureDetails(
        display,
        () => display.clickRotation?.run(read) ?? read({}),
        feat => {
          openFeatureWidget(display, feat.toJSON(), {
            widget: display.featureWidgetType,
            extra: { descriptions },
            feature: feat,
          })
        },
      )
    }
  }
}

function readDetails(display: OverlayDisplay, feature: Feature) {
  return {
    featureData: feature.toJSON(),
    view: getContainingView(display),
    track: getContainingTrack(display),
  }
}

// The overlay holds a read's arrays, not its record, so a click fetches both
// full reads from their own rows' displays, each shown with its row's view and
// track. Serialized at click time: every overlay path would otherwise pay a
// `toJSON` per pan/zoom frame.
export function alignmentWidgetOpener(
  session: ReturnType<typeof getSession>,
  tracks: Pick<OverlayTrack, 'displays'>[],
  e1: ReadEntry,
  e2: ReadEntry,
) {
  return () => {
    const d1 = tracks[e1.level]?.displays[0]
    const d2 = tracks[e2.level]?.displays[0]
    void d1?.withFeatureById?.(readIdOf(e1), f1 => {
      void d2?.withFeatureById?.(readIdOf(e2), f2 => {
        if (!showsFeatureDetails(d1)) {
          selectFeature(d1, f1)
          return
        }
        const widget = session.addWidget?.(
          'BreakpointAlignmentsWidget',
          'breakpointAlignments',
          { read1: readDetails(d1, f1), read2: readDetails(d2, f2) },
        )
        if (widget) {
          session.showWidget?.(widget)
        }
      })
    })
  }
}

export function getTestId(trackId: string, hasMatches: boolean) {
  return hasMatches ? `${trackId}-loaded` : trackId
}

/**
 * The assembly of each row, index-aligned with `views` — `model.assemblies`.
 * A row still loading its assembly is `undefined`, which drops that row's
 * features the same way an unresolvable refName does.
 */
export type RowAssemblies = (Assembly | undefined)[]

/** One placed end of a junction, in overlay px. */
export interface JunctionPoint {
  x: number
  y: number
  /** where the foot over the kept arm ends, from `breakendTickPx` */
  tick: number
  /** which way the sequence this end keeps runs: 1 right, -1 left, 0 unknown */
  keeps: number
  reversed: boolean
}

// A variant call's junction: a foot over the arm each end keeps, joined by a
// straight line between rows so the call crosses the read curves it sits among.
// Ends at one height have no line to draw, so they take the connector cubic,
// which leaves each end on the side it joins and bows over the row.
export function buildJunctionPath(a: JunctionPoint, b: JunctionPoint) {
  const join =
    a.y === b.y
      ? `L${bezierConnectorPath({
          x1: a.x,
          y1: a.y,
          x2: b.x,
          y2: b.y,
          s1: -a.keeps,
          s2: -b.keeps,
          reversed1: a.reversed,
          reversed2: b.reversed,
        }).slice(1)}`
      : `L ${a.x} ${a.y} L ${b.x} ${b.y}`
  return `M ${a.tick} ${a.y} ${join} L ${b.tick} ${b.y}`
}

/** One end of a hovered curve: a record's name and span, or a label. */
type TooltipEnd =
  | Pick<JunctionRecord, 'name' | 'refName' | 'start' | 'end'>
  | string

function endpointLabel(end: TooltipEnd) {
  return typeof end === 'string'
    ? end
    : readTooltipLabel(end.name ?? '', assembleLocStringShort(end))
}

export function readTooltipLabel(name: string, loc: string) {
  return name ? `${truncateMiddle(name)} (${loc})` : loc
}

// shared by every overlay type's hover tooltip: two endpoint labels plus any
// reasons (e.g. why the connecting curve is colored a certain way)
export function buildPairTooltip(
  from: TooltipEnd,
  to: TooltipEnd,
  reasons: string[] = [],
) {
  return [`${endpointLabel(from)} → ${endpointLabel(to)}`, ...reasons]
}

export interface PathSpec {
  id: string
  path: string
  /**
   * Lazy, and for one reason: only the hovered spec's tooltip and boxes are
   * ever built, and each walks the features behind the curve, so they resolve
   * on hover rather than for all N every frame.
   */
  tooltip?: () => string[]
  highlights?: () => HighlightRect[]
  /** Resolved at click time, for the reason `alignmentWidgetOpener` gives. */
  openWidget?: () => void
  /**
   * Every spec sharing this reads as hovered together — for an alignments
   * track that is the read chain, so a hover on one junction, or on the read
   * in a panel's pileup, emphasizes the rest of the read's route. Defaults to the spec's own id, which is one
   * curve emphasizing only itself.
   */
  emphasisGroup?: string
  stroke?: string
}

export interface OverlayContext {
  session: ReturnType<typeof getSession>
  match: OverlayMatch
  assemblies: RowAssemblies
  views: BreakpointViewModel['views']
  tracks: ReturnType<BreakpointViewModel['getTrackOverlayData']>['tracks']
  levels: ReturnType<BreakpointViewModel['getTrackOverlayData']>['levels']
  layouts: ReturnType<BreakpointViewModel['getTrackOverlayData']>['layouts']
  getX: ReturnType<BreakpointViewModel['getTrackOverlayData']>['getX']
  getY: ReturnType<BreakpointViewModel['getTrackOverlayData']>['getY']
}

interface OverlayPathsProps extends OverlayProps {
  pathTestId?: string
  /** stroke width at rest, and the one an emphasized path takes */
  strokeWidth: number
  hoverStrokeWidth: number
  /** group stroke, for a kind whose specs do not each name their own */
  stroke?: string
  render: (ctx: OverlayContext) => PathSpec[]
}

const HIT_STROKE_WIDTH = 10

// what the other curves of a track drop to while one chain is lit
const FADED_OPACITY = 0.3

// Every overlay kind draws the same thing: a set of hoverable curves, the boxes
// the hovered one asks for, and its tooltip. Only what goes into a PathSpec
// differs, which is what `render` supplies — the alignments and the variant
// half each carried their own copy of the walk from hover state to <g>, so a
// fix to one of them (the chain emphasis, the lazy tooltip) had to be made
// twice.
export const OverlayPaths = observer(function OverlayPaths({
  model,
  trackId,
  yOffsetsOverride,
  pathTestId,
  strokeWidth,
  hoverStrokeWidth,
  stroke,
  render,
}: OverlayPathsProps) {
  const { views, assemblies } = model
  const palette = usePalette()
  const session = getSession(model)
  const { hoveredOverlay } = model
  const match = model.overlayMatches.get(trackId)
  const overlayData = model.getTrackOverlayData(trackId, yOffsetsOverride)
  const live = yOffsetsOverride === undefined
  const hoveredId =
    live && hoveredOverlay?.trackId === trackId ? hoveredOverlay.id : undefined
  const readChain = live ? model.hoveredReadChain : undefined

  if (!match) {
    return null
  }
  const specs = render({ session, match, assemblies, views, ...overlayData })
  const hovered = specs.find(spec => spec.id === hoveredId)
  const groupOf = (spec: PathSpec) => spec.emphasisGroup ?? spec.id
  const lit =
    hovered ??
    (readChain?.trackId === trackId
      ? specs.find(spec => groupOf(spec) === readChain.emphasisGroup)
      : undefined)
  const emphasis = lit && groupOf(lit)
  const isEmphasized = (spec: PathSpec) => groupOf(spec) === emphasis
  return (
    <g
      stroke={stroke}
      strokeWidth={strokeWidth}
      fill="none"
      data-testid={getTestId(
        trackId,
        (match.kind === 'variant' ? match.layoutMatches : match.chains).length >
          0,
      )}
    >
      {lit?.highlights?.().map(({ key, ...rect }) => (
        <rect
          key={key}
          data-testid="chain-highlight"
          {...rect}
          fill={palette.featureHoverStrong}
        />
      ))}
      {specs
        .toSorted((a, b) => Number(isEmphasized(a)) - Number(isEmphasized(b)))
        .map(spec => (
          <Fragment key={spec.id}>
            <path
              d={spec.path}
              data-testid={pathTestId}
              strokeWidth={isEmphasized(spec) ? hoverStrokeWidth : strokeWidth}
              opacity={lit && !isEmphasized(spec) ? FADED_OPACITY : undefined}
              {...(spec.stroke ? getStrokeProps(spec.stroke) : undefined)}
            />
            {live ? (
              <path
                d={spec.path}
                stroke="transparent"
                strokeWidth={Math.max(hoverStrokeWidth, HIT_STROKE_WIDTH)}
                pointerEvents="stroke"
                onClick={spec.openWidget}
                onMouseOver={() => {
                  model.setHoveredOverlay({ trackId, id: spec.id })
                }}
                onMouseOut={() => {
                  model.setHoveredOverlay(undefined)
                }}
              />
            ) : null}
          </Fragment>
        ))}
      {hovered?.tooltip ? (
        <BreakpointTooltip lines={hovered.tooltip()} />
      ) : null}
    </g>
  )
})

export interface HighlightRect {
  key: string
  x: number
  y: number
  width: number
  height: number
}

// Boxes over every on-screen segment of one chunk, i.e. of one read chain — what
// a hovered connector is pointing at, which is the thing the overlay could not
// say before.
//
// The whole chunk rather than the hovered connector's two ends: a multi-hop
// rearrangement opens one panel per segment of the route, so a chain routinely
// runs across three or four of them and the chain is what the hover is asking
// about. It also picks up the segments no connector is drawn for, an intra-view
// junction the pileup links itself (`linksReads`), which would otherwise leave
// a visible gap in the middle of the highlighted read.
export function chainHighlightRects({
  entries,
  entryLayouts,
  rows,
  levels,
  layouts,
}: {
  entries: ReadEntry[]
  entryLayouts: ReadonlyMap<ReadEntry, LayoutRecord>
  rows: Pick<OverlayTrack, 'minimized'>[]
  levels: OverlayLevel[]
  layouts: ViewLayout[]
}) {
  const rects: HighlightRect[] = []
  for (const e of entries) {
    const layout = entryLayouts.get(e)
    if (layout && !rows[e.level]?.minimized) {
      const rect = computeOverlayRect({
        level: levels[e.level]!,
        layout,
        refName: e.refName,
        viewLayout: layouts[e.level]!,
      })
      if (rect) {
        // One record fetched by two overlapping windows of a panel is in the
        // chain once per window, so the window is part of the key.
        rects.push({
          key: `${e.level}-${e.displayedRegionIndex}-${readIdOf(e)}`,
          ...rect,
        })
      }
    }
  }
  return rects
}
