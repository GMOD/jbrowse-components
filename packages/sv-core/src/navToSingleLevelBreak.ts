import { hydrateTrackConfig, readConfObject } from '@jbrowse/core/configuration'
import { getEnv, getNotificationSink, stripTrackIds } from '@jbrowse/core/util'
import { bpToOffset, compareBpOffsets } from '@jbrowse/core/util/Base1DUtils'
import { deepEqual } from '@jbrowse/core/util/deepEqual'
import { isStateTreeNode } from '@jbrowse/mobx-state-tree'

import { gatherOverlapsInOrder } from './gatherOverlapsInOrder.ts'
import { placeStops } from './navToMultiLevelBreak.ts'
import { awaitLaunchSettled, openOrReuseRow } from './openSplitView.ts'
import {
  breakpointBpPerPx,
  junctionEnds,
  makeTitle,
  panelIsTurned,
} from './util.ts'

import type { PanelStop, PlacedStop } from './navToMultiLevelBreak.ts'
import type {
  AnyConfigurationModel,
  AnyTrackConfig,
} from '@jbrowse/core/configuration'
import type { DisplayConfigNode } from '@jbrowse/core/pluggableElementTypes/models'
import type {
  AbstractViewContainer,
  AssemblyHost,
  Feature,
} from '@jbrowse/core/util'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type { TrackSnapshot } from '@jbrowse/core/util/tracks'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

/** either side of a locus the row passes through, when no window is asked for */
const PASSING_WINDOW_BP = 5000

const LINK_DISPLAY = 'LinearMarkDisplay'

const mate = [{ type: 'mate' }]
const LINK = { mark: { type: 'link' }, transform: mate }
const NAME = { mark: { type: 'text' }, transform: mate }

interface SavedMark {
  /** absent for a bar, the default type */
  mark?: { type: string }
  filter?: FieldPredicate[]
}

/**
 * Whether a row may replace these marks: none, the default the display saves
 * for a paired callset, or an earlier row's under any launcher's filter.
 */
function areReplaceable(marks: SavedMark[]) {
  return (
    marks.length === 0 ||
    deepEqual(marks, [LINK]) ||
    deepEqual(
      marks.map(({ filter: _filter, ...mark }) => mark),
      [LINK, NAME],
    )
  )
}

/** The callset a record came from, as a launcher names it. */
export interface Callset {
  trackId: string
  /**
   * The record predicates the callset was read through, none for a launcher
   * that read all of it, so the row links those records and no others. Left out
   * by a launcher that cannot say, the links keep the filter they have.
   */
  filters?: FieldPredicate[]
}

/**
 * The row's loci left to right, each turned the way the route reads across its
 * seams (`panelIsTurned`, as `pairedEndsLocString`). Two ends of one contig are
 * laid out genomically and turn nothing: which window an end lands on is not
 * the record's to say, and a mate upstream (`]chr1:1000000]` at chr1:2000000)
 * would frame a negative span.
 */
async function rowStops(args: {
  feature: Feature
  session: AssemblyHost
  assemblyName: string
  stops?: PanelStop[]
}) {
  const placed = await placeStops({
    ...args,
    startTurned: first => panelIsTurned(first.keeps ?? 0, 'left'),
  })
  const [a, b] = placed
  return placed.length === 2 && a!.region.refName === b!.region.refName
    ? placed
        .map(stop => ({ ...stop, turned: false }))
        .sort((x, y) => x.pos - y.pos)
    : placed
}

/**
 * The regions the row displays. Focused, `windowSize` either side of each stop,
 * windows that touch merged, and then the row's two outer sides run on to the
 * end of their contig, so it pans away from the rearrangement and never into
 * the middle it leaves out. An outer side stays shut where the row shows more
 * of the same contig out that way. Unfocused, every contig is whole.
 */
function rowRegions({
  stops,
  assemblyName,
  windowSize,
  focused,
}: {
  stops: PlacedStop[]
  assemblyName: string
  windowSize: number
  focused: boolean
}) {
  // two loci with no window are cut at the join, which a third would vanish at
  const reach = windowSize || (stops.length > 2 ? PASSING_WINDOW_BP : 0)
  const windows = gatherOverlapsInOrder(
    stops.map(({ region, pos, turned }) => ({
      ...region,
      ...(focused && {
        start: Math.max(region.start, pos - reach),
        end: Math.min(region.end, pos + 1 + reach),
      }),
      assemblyName,
      reversed: turned,
    })),
  )
  const openSide = (idx: number, screenLeft: boolean) => {
    const w = windows[idx]!
    const towardLow = screenLeft !== w.reversed
    const contig = stops.find(s => s.region.refName === w.refName)!.region
    const blocked = windows.some(
      o =>
        o !== w &&
        o.refName === w.refName &&
        (towardLow ? o.start < w.start : o.end > w.end),
    )
    if (!blocked) {
      windows[idx] = towardLow
        ? { ...w, start: contig.start }
        : { ...w, end: contig.end }
    }
  }
  if (focused) {
    openSide(0, true)
    openSide(windows.length - 1, false)
  }
  return windows
}

/**
 * Frame every locus of the row, with `pad` bp outside the outermost. Over all
 * of them rather than the first and last, since a route returning to its first
 * contig can share that window and leave the others past it. Clamped into the
 * region holding each locus: near a contig's end the padded coordinate is in no
 * displayed region.
 */
function frameStops(
  view: LinearGenomeViewModel,
  stops: PlacedStop[],
  pad: number,
) {
  const { displayedRegions } = view
  const offsets = stops
    .flatMap(({ region: { refName }, pos }) => {
      const r = displayedRegions.find(
        d => d.refName === refName && pos >= d.start && pos <= d.end,
      )
      return [pos - pad, pos + pad].map(coord =>
        bpToOffset({
          refName,
          coord: r ? Math.min(Math.max(coord, r.start), r.end) : coord,
          displayedRegions,
        }),
      )
    })
    .filter(offset => offset !== undefined)
    .sort(compareBpOffsets)
  if (offsets.length > 0) {
    view.moveTo(offsets[0], offsets.at(-1))
  } else {
    getNotificationSink(view).notify('Unable to navigate to breakpoint')
  }
}

/**
 * Whether the callset's own glyphs leave a join in this row undrawn: its loci
 * are on more than one contig, or the record covers only its own end, as a
 * breakend and a paired adapter's row do. A symbolic call covers both of its.
 */
function leavesJoinUndrawn(feature: Feature, stops: PlacedStop[]) {
  const ends = junctionEnds(feature)
  return (
    new Set(stops.map(s => s.region.refName)).size > 1 ||
    (ends !== undefined &&
      (feature.get('start') > Math.min(ends.own.pos, ends.mate.pos) ||
        feature.get('end') < Math.max(ends.own.pos, ends.mate.pos)))
  )
}

/** What a session offers for looking up a track's displays, where it is one. */
interface TrackConfigHost {
  getTrackById?: (id: string) => AnyTrackConfig | undefined
}

/**
 * The callset's link display, by the id a track gives a display it does not
 * write out, and the settings that draw it as named links. The launcher's
 * filter goes on the marks, since the display's own is the reader's; marks
 * somebody wrote stand. Undefined where the host has no such display for the
 * track, or the reader made it a plot with no links in it.
 */
function linkDisplayOf(
  session: AbstractViewContainer & TrackConfigHost,
  { trackId, filters }: Callset,
) {
  const entry = isStateTreeNode(session)
    ? session.getTrackById?.(trackId)
    : undefined
  if (!entry) {
    return undefined
  }
  const { pluginManager } = getEnv(session)
  // a config.json track is its authored JSON, in whichever spelling it used
  const conf = isStateTreeNode(entry)
    ? entry
    : hydrateTrackConfig(pluginManager, entry)
  const written: DisplayConfigNode | undefined = conf?.displays.find(
    (d: { type: string }) => d.type === LINK_DISPLAY,
  )
  const saved: unknown =
    written && readConfObject(written as AnyConfigurationModel, 'marks')
  const marks = (saved ?? []) as SavedMark[]
  const replaceable = areReplaceable(marks)
  const filter = filters ?? marks[0]?.filter ?? []
  return written && (replaceable || marks.some(m => m.mark?.type === 'link'))
    ? {
        displayId: written.displayId,
        settings: {
          type: LINK_DISPLAY,
          ...(replaceable && {
            marks: [LINK, NAME].map(mark => ({ ...mark, filter })),
          }),
        },
      }
    : undefined
}

/**
 * The copied tracks with the callset already in its link display. Switching it
 * once the view is up would show the variant display for a moment and drop it
 * mid-fetch.
 */
function withDisplay(
  tracks: TrackSnapshot[],
  trackId: string,
  displayId: string,
) {
  return tracks.map(t =>
    t.configuration === trackId
      ? {
          ...t,
          displays: [
            { id: displayId, type: LINK_DISPLAY, configuration: displayId },
          ],
        }
      : t,
  )
}

/** The alignments display's read layout, met structurally: it imports this package. */
interface UnitDisplay {
  unit: string
  setUnit: (unit: 'read' | 'chain') => void
}

function isUnitDisplay(display: object): display is UnitDisplay {
  return 'unit' in display && 'setUnit' in display
}

/**
 * Put each read's pieces, and a pair's two mates, on one line joined by a
 * connector: the read evidence of a junction no read is split across.
 */
function linkReads(view: LinearGenomeViewModel) {
  for (const track of view.tracks) {
    for (const display of track.displays as object[]) {
      if (isUnitDisplay(display) && display.unit !== 'chain') {
        display.setUnit('chain')
      }
    }
  }
}

/** Open a junction's loci side by side in one linear genome view. */
export async function navToSingleLevelBreak({
  stableViewId,
  feature,
  assemblyName,
  session,
  tracks,
  defaultTrackIds,
  windowSize = 0,
  focusOnBreakends = false,
  stops: route,
  callset,
  linkedReads = false,
}: {
  stableViewId?: string
  feature: Feature
  assemblyName: string
  windowSize?: number
  session: AbstractViewContainer & AssemblyHost & TrackConfigHost
  /**
   * The row's tracks. `undefined` (no source view to copy from) lets a relaunch
   * re-navigate the view it already opened; see `openOrReuse`.
   */
  tracks?: TrackSnapshot[]
  /**
   * Tracks a view this call builds opens when the launcher has no source view;
   * a reused view already has them.
   */
  defaultTrackIds?: string[]
  /**
   * Hide what lies between the loci. Off, the row shows each contig whole and
   * is framed over all of them.
   */
  focusOnBreakends?: boolean
  /** As `navToMultiLevelBreak`'s: omit for the record's own two ends. */
  stops?: PanelStop[]
  callset?: Callset
  /**
   * Link each read's pieces and mates. The layout is the track's setting, so it
   * changes wherever else the track is open.
   */
  linkedReads?: boolean
}) {
  const stops = await rowStops({ feature, session, assemblyName, stops: route })
  const displayedRegions = rowRegions({
    stops,
    assemblyName,
    windowSize,
    focused: focusOnBreakends,
  })
  const displayName = makeTitle(feature)
  const linkDisplay =
    callset && leavesJoinUndrawn(feature, stops)
      ? linkDisplayOf(session, callset)
      : undefined
  const { view, reused } = await openOrReuseRow({
    session,
    stableViewId,
    tracks:
      callset && linkDisplay && tracks
        ? withDisplay(tracks, callset.trackId, linkDisplay.displayId)
        : tracks,
    defaultTrackIds,
    displaySettings:
      callset && linkDisplay
        ? { [callset.trackId]: linkDisplay.settings }
        : undefined,
    snapshot: built => ({
      type: 'LinearGenomeView',
      displayName,
      displayedRegions,
      tracks: stripTrackIds(built),
    }),
  })
  if (reused) {
    view.setDisplayedRegions(displayedRegions)
    view.setDisplayName(displayName)
  }
  await awaitLaunchSettled(view)
  const defaultPad = (breakpointBpPerPx(0, view.width) * view.width) / 2
  frameStops(
    view,
    stops,
    focusOnBreakends && windowSize === 0 ? defaultPad : windowSize,
  )
  // on a reused row too: the call before this one may have needed no links
  if (callset && linkDisplay && view.getTrack(callset.trackId)) {
    await view.launchTrack(callset.trackId, { settings: linkDisplay.settings })
  }
  if (linkedReads) {
    linkReads(view)
  }
}
