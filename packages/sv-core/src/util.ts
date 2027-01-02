import { assembleLocString, getEnv, getSession } from '@jbrowse/core/util'
import {
  SV_SYMBOLIC_ALLELES,
  breakendKeepsDirections,
  getBreakendMateLocString,
  junctionEnds,
  parseSvAlt,
  readTranslocationMate,
} from '@jbrowse/core/util/svAlt'
import {
  getConfAssemblyNamesOrNone,
  isSameAssemblyName,
  openAssemblyInLinearView,
} from '@jbrowse/core/util/tracks'

import type { Assembly } from '@jbrowse/core/assemblyManager/assembly'
import type { AnyConfiguration } from '@jbrowse/core/configuration'
import type {
  AbstractViewContainer,
  AssemblyHost,
  DialogHost,
  Feature,
  NotificationSink,
} from '@jbrowse/core/util'
import type { JunctionEnd } from '@jbrowse/core/util/svAlt'
import type { IAnyStateTreeNode } from '@jbrowse/mobx-state-tree'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

export {
  SV_SYMBOLIC_ALLELES,
  breakendKeepsDirections,
  getBreakendMateLocString,
  junctionEnds,
  parseSvAlt,
  readTranslocationMate,
}
export type { JunctionEnd }

/** What launching a breakpoint split view asks of its host. */
export interface BreakpointSplitViewHost
  extends AbstractViewContainer, AssemblyHost, NotificationSink, DialogHost {}

/**
 * #api
 * Screen-x of the far end of a breakend's direction tick at screen-x `x`.
 * `keepsDir` is genomic (see `breakendKeepsDirections`); `reversed`, required,
 * is whether the displayed region is reversed, which mirrors it on screen.
 */
export function breakendTickPx(
  x: number,
  keepsDir: number,
  reversed: boolean,
  lengthPx = 20,
) {
  return x + lengthPx * keepsDir * (reversed ? -1 : 1)
}

/**
 * #api
 * Where a record's other end is, in the feature's own refName namespace and
 * 0-based: the junction `junctionEnds` puts there, so a chord lands where the
 * split view opens. `undefined` when the record names no other end (an SNV, an
 * indel).
 */
export function svMateLocus(feature: Feature) {
  const mate = junctionEnds(feature)?.mate
  return mate && { refName: mate.refName, pos: mate.pos }
}

/**
 * #api
 * A paired record's two ends as one loc string an LGV opens side by side,
 * `windowBp` either side of each junction. Across two contigs each panel is
 * turned so the sequence its end keeps reads left to right into the join; on
 * one contig the panels run in genome order, unturned, and merge into the
 * single span between them where they touch. `undefined` for a record with one
 * end.
 */
export function pairedEndsLocString(feature: Feature, windowBp: number) {
  const ends = junctionEnds(feature)
  if (!ends) {
    return undefined
  }
  const { own, mate } = ends
  const window = (refName: string, from: number, to = from) =>
    assembleLocString({
      refName,
      start: Math.max(0, from - windowBp),
      end: to + windowBp,
    })
  if (breakendLocKey(own.refName) === breakendLocKey(mate.refName)) {
    const lo = Math.min(own.pos, mate.pos)
    const hi = Math.max(own.pos, mate.pos)
    return hi - lo < 2 * windowBp
      ? window(own.refName, lo, hi)
      : `${window(own.refName, lo)} ${window(own.refName, hi)}`
  }
  const panel = (end: JunctionEnd, side: 'left' | 'right') =>
    window(end.refName, end.pos) +
    (panelIsTurned(end.keeps, side) ? '[rev]' : '')
  return `${panel(own, 'left')} ${panel(mate, 'right')}`
}

/**
 * #api
 * Whether the panel showing an end has to be turned for the join to read left
 * to right across the seam: an end keeping the sequence to its RIGHT is
 * reversed on the left panel, one keeping its LEFT is reversed on the right.
 */
export function panelIsTurned(keeps: number, side: 'left' | 'right') {
  return keeps === (side === 'left' ? 1 : -1)
}

/**
 * #api
 * Whether the panel on the right of a junction reads against the panel on its
 * left: the two ends, each judged by `panelIsTurned` on its own side, want
 * different turns. Deletions, duplications and translocations join ends that
 * face the same way and are not flipped; an inversion's two ends (both keeping
 * left, or both right) are. A panel's orientation is the parity of these flips
 * along the route from the first panel, which stays forward.
 */
export function junctionFlipsPanel(leftKeeps: number, rightKeeps: number) {
  // an end whose kept side is unknown says nothing about the join
  return (
    leftKeeps !== 0 &&
    rightKeeps !== 0 &&
    panelIsTurned(leftKeeps, 'left') !== panelIsTurned(rightKeeps, 'right')
  )
}

/**
 * #api
 * A breakend locstring reduced to the form two spellings of one locus compare
 * equal in: case-folded, since a record's CHROM and ALT can differ in case
 * (nanomonsv writes `chr3` and `CHR3`).
 *
 * For grouping ends without an assembly, not for navigation: `chr10` against
 * `10` needs `toCanonicalRefName`.
 */
export function breakendLocKey(locString: string) {
  return locString.toLowerCase()
}

/**
 * Resolve a refName read out of a feature or an ALT string through the
 * assembly's aliases, leaving one it doesn't know alone. Shared by
 * `getBreakendCoveringRegions` and `junctionFromFeature` so both name a locus
 * alike.
 */
export function toCanonicalRefName(assembly: Assembly) {
  return (ref: string) => assembly.getCanonicalRefName2(ref)
}

/**
 * #api
 * The two canonical-refName junction positions a breakend/SV feature spans,
 * through `junctionEnds`; a record with no other end spans the feature's
 * extent.
 */
export function getBreakendCoveringRegions({
  feature,
  assembly,
}: {
  feature: Feature
  assembly: Assembly
}) {
  const f = toCanonicalRefName(assembly)
  const ends = junctionEnds(feature)
  const refName = f(feature.get('refName'))
  return ends
    ? {
        pos: ends.own.pos,
        refName,
        mateRefName: f(ends.mate.refName),
        matePos: ends.mate.pos,
      }
    : {
        pos: feature.get('start'),
        refName,
        mateRefName: refName,
        matePos: feature.get('end'),
      }
}

/**
 * #api
 * Whether a launch can open both of a junction's ends: false where either is on
 * a contig the assembly lacks, such as a decoy or a virus. True until the
 * assembly has loaded, when it cannot say.
 */
export function placesBothEnds(
  session: AssemblyHost,
  assemblyName: string,
  { own, mate }: { own: JunctionEnd; mate: JunctionEnd },
) {
  const assembly = session.assemblyManager.get(assemblyName)
  return (
    assembly?.initialized !== true ||
    [own, mate].every(({ refName }) => assembly.isValidRefName(refName))
  )
}

export async function loadAssemblyRegions({
  session,
  assemblyName,
}: {
  session: AssemblyHost
  assemblyName: string
}) {
  const assembly = await session.assemblyManager.requireAssembly(assemblyName)
  if (!assembly.regions) {
    throw new Error(`assembly ${assemblyName} regions not loaded`)
  }
  return assembly
}

/**
 * #api
 * Loads the assembly for a breakend feature and resolves the two regions its
 * endpoints span. Throws if the assembly, its regions, or either endpoint's
 * region cannot be found.
 */
export async function getBreakendAssemblyRegions({
  feature,
  session,
  assemblyName,
}: {
  feature: Feature
  session: AssemblyHost
  assemblyName: string
}) {
  const assembly = await loadAssemblyRegions({ session, assemblyName })
  const covering = getBreakendCoveringRegions({ feature, assembly })
  const { refName, mateRefName } = covering
  const region = assembly.getRegionForRefName(refName)
  const mateRegion = assembly.getRegionForRefName(mateRefName)
  if (!region || !mateRegion) {
    throw new Error(
      `regions ${refName}, ${mateRefName} not found in assembly ${assemblyName}`,
    )
  }
  const coverage = {
    ...covering,
    pos: lastBaseAtMost(covering.pos, region),
    matePos: lastBaseAtMost(covering.matePos, mateRegion),
  }
  // returned so a chain walk resolves further loci against this same object
  return { assembly, coverage, region, mateRegion }
}

/**
 * A junction end keeping the sequence to its right of a contig's last base sits
 * one past it, where no panel can centre or split.
 */
export function lastBaseAtMost(pos: number, region: { end: number }) {
  return Math.min(pos, region.end - 1)
}

export function makeTitle(f: Feature) {
  const name = f.get('name')
  const id = f.get('id')
  const label =
    name !== undefined && name !== ''
      ? name
      : id !== undefined && id !== ''
        ? id
        : 'breakend'
  return `${label} split detail`
}

/**
 * Whether `BreakpointSplitView` is registered at all, so a launch site can hide
 * a menu item a host without that plugin cannot honor. Reads the env off the
 * node itself, not `getSession(node)`, so a session can be passed.
 */
export function hasBreakpointSplitView(model: IAnyStateTreeNode) {
  return getEnv(model).pluginManager.viewTypes.has('BreakpointSplitView')
}

/**
 * #api
 * A feature widget's view when a launch can copy its tracks: a linear genome
 * view, never a circle, whose tracks have displays a linear panel cannot draw.
 */
export function linearGenomeViewOf(view?: {
  type: string
}): LinearGenomeViewModel | undefined {
  return view && isLinearGenomeView(view) ? view : undefined
}

function isLinearGenomeView(view: {
  type: string
}): view is LinearGenomeViewModel {
  return view.type === 'LinearGenomeView'
}

/**
 * #api
 * Navigate a feature widget's view to `locString` on the genome the widget's
 * track is on. A view that cannot navigate to a locus, such as the circular
 * view, opens the locus in a linear genome view of that genome with the track.
 */
export function navToLoc(
  locString: string,
  model: IAnyStateTreeNode,
  grow?: number,
) {
  const session = getSession(model)
  const { view } = model
  // eslint-disable-next-line @typescript-eslint/strict-boolean-expressions
  if (!view) {
    session.notify('No view associated with this widget anymore')
    return
  }
  const assemblyName = widgetAssemblyName(model)
  const trackId: string | undefined = model.trackId
  const navigated =
    'navToLocString' in view
      ? view.navToLocString(locString, assemblyName, grow)
      : assemblyName !== undefined
        ? openAssemblyInLinearView({
            session,
            id: `${view.id}-linear`,
            assemblyName,
            loc: locString,
            tracks: trackId === undefined ? [] : [trackId],
          })
        : Promise.reject(new Error('This view names no assembly to open'))
  navigated.catch((e: unknown) => {
    console.error(e)
    session.notifyError(`${e}`, e)
  })
}

export interface Region {
  refName: string
  start: number
  end: number
  assemblyName?: string
}

export interface ViewWithAssemblyNames {
  assemblyNames?: string[]
}

/**
 * Safely extracts the first assemblyName from a view's assemblyNames getter.
 * Returns undefined if the view or assemblyNames are not available.
 */
export function getAssemblyName(view?: ViewWithAssemblyNames) {
  return view?.assemblyNames?.[0]
}

/**
 * #api
 * The genome of a feature widget's view that its track is on, as
 * `viewAssemblyNameFor` answers for a display, and the view's first where the
 * track names none of them. Read off `trackConfiguration`, which outlives the
 * track being closed.
 */
export function widgetAssemblyName(model: IAnyStateTreeNode) {
  const view: ViewWithAssemblyNames | undefined = model.view
  const conf: AnyConfiguration | undefined = model.trackConfiguration
  const own = conf ? getConfAssemblyNamesOrNone(conf) : []
  return (
    view?.assemblyNames?.find(name =>
      own.some(o =>
        isSameAssemblyName(o, name, getSession(model).assemblyManager),
      ),
    ) ?? getAssemblyName(view)
  )
}

/**
 * #api
 * bpPerPx that fits `windowSize` bp on each side of a breakpoint across the
 * view width. Falls back to a zoomed-in default when no window is requested.
 */
export function breakpointBpPerPx(windowSize: number, width: number) {
  return windowSize > 0 ? (windowSize * 2) / width : 10
}

/**
 * #api
 * Splits a region at `pos` into two halves that both include `pos`, so a
 * breakend there stays visible in each.
 */
export function splitRegionAtPosition<
  T extends { refName: string; start: number; end: number },
>(
  region: T,
  pos: number,
  assemblyName?: string,
): [T & { assemblyName?: string }, T & { assemblyName?: string }] {
  return [
    {
      ...region,
      end: pos + 1,
      ...(assemblyName !== undefined && { assemblyName }),
    },
    {
      ...region,
      start: pos,
      ...(assemblyName !== undefined && { assemblyName }),
    },
  ]
}

/**
 * #api
 * Stable id for the breakpoint split view a given launcher spawns, so repeated
 * launches from the same place reuse one view instead of stacking a new one
 * each time. `ownerId` is the launcher: a spreadsheet view (shared by the
 * sheet's row menu and the SV inspector's chord clicks) or a variant feature
 * widget. Always build the id here: a respelled prefix silently opens a second
 * view.
 */
export function breakpointSplitViewId(ownerId: string, assemblyName: string) {
  return `${ownerId}_${assemblyName}_breakpointsplitview`
}
