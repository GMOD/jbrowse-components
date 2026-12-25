import { getConf, readConfObject } from '@jbrowse/core/configuration'
import { parseLocString } from '@jbrowse/core/util'
import { isSameAssemblyName, spellingAmong } from '@jbrowse/core/util/tracks'
import { sameAsLast } from '@jbrowse/display-kit/stableIdentityComputed'

import { laneGenome, laneKeyWith } from './copyLane.ts'
import { groupsByLane } from './layoutMultiWay.ts'

import type { ConfigSlotSelf } from './configSlotViews.ts'
import type { LaneAssemblies } from './copyLane.ts'
import type { AnchorCoord, LaneDecision } from './laneDecision.ts'
import type { laneRowsConfigSchema } from './laneRowsConfigSchema.ts'
import type { MultiWayGroup } from './layoutMultiWay.ts'
import type { AnyConfigurationModel } from '@jbrowse/core/configuration'
import type { Instance } from '@jbrowse/mobx-state-tree'

/**
 * The stretch of its contig a row draws, `rows.spans`: 0-based half-open,
 * `reversed` drawing it right to left against the anchor's order
 */
export interface RowSpan {
  refName: string
  start: number
  end: number
  reversed: boolean
}

/**
 * A `rows.spans` value read with the locstring parser, 1-based as everywhere
 * in JBrowse, `[rev]` marking a reversed row; a string where it cannot be
 * read, naming what is wrong
 */
export function parseRowSpan(locString: string): RowSpan | string {
  try {
    const written = locString.replaceAll(/\s/g, '')
    // the last colon splits the refName from the coordinates, so a name holding
    // one is a refName where another follows it
    const { refName, start, end, reversed } = parseLocString(
      written,
      name => !name.includes(':') || written.includes(`${name}:`),
    )
    return start === undefined || end === undefined || end <= start
      ? `"${locString}" needs a start and an end, as in chr1:1,001-2,000`
      : { refName, start, end, reversed: !!reversed }
  } catch (e) {
    return `"${locString}": ${e instanceof Error ? e.message : String(e)}`
  }
}

/** `rows.spans` off a display config, its slot name checked by the schema */
export function readRowSpans(conf: AnyConfigurationModel) {
  return readConfObject(laneRowsOf(conf), 'spans')
}

/** a multi-way display config's `rows`, typed so its slot names are checked */
export function laneRowsOf(conf: AnyConfigurationModel) {
  return (conf as unknown as { rows: Instance<typeof laneRowsConfigSchema> })
    .rows
}

/**
 * What `rowSpanProblems` reads off the session: the anchor, whether a lane
 * name answers to an assembly or a lane of the track, and a lane's contig
 * extent, `undefined` until its assembly is loaded and `null` where the
 * loaded assembly has no such contig
 */
export interface RowSpanContext {
  isAnchor: (lane: string) => boolean
  laneKnown: (lane: string) => boolean
  contigOf: (
    lane: string,
    refName: string,
  ) => { start: number; end: number } | null | undefined
}

/**
 * Each `rows.spans` value that cannot draw as written, as a line: one that
 * does not read as a span, a `[rev]` on the anchor, a lane name nothing
 * answers to, and once the lane's assembly is loaded, a contig it lacks or
 * a span past its contig's end
 */
export function rowSpanProblems(
  spans: Record<string, string>,
  context?: RowSpanContext,
) {
  return Object.entries(spans).flatMap(([lane, locString]) => {
    const span = parseRowSpan(locString)
    const say = (text: string) => [`rows.spans.${lane}: ${text}`]
    if (typeof span === 'string') {
      return say(span)
    }
    if (!context) {
      return []
    }
    if (context.isAnchor(lane)) {
      return span.reversed
        ? say("[rev] is ignored on the anchor, whose orientation is the view's")
        : []
    }
    if (!context.laneKnown(lane)) {
      return say(`no assembly, and no lane of this track, is named ${lane}`)
    }
    const contig = context.contigOf(lane, span.refName)
    return contig === null
      ? say(`${lane} has no contig ${span.refName}, so the row draws no line`)
      : contig && span.end > contig.end
        ? say(
            `runs past the end of ${span.refName} at ${contig.end.toLocaleString('en-US')}, where the row's line stops`,
          )
        : []
  })
}

interface DisplayedRegion {
  refName: string
  start: number
  end: number
  reversed?: boolean
}

/**
 * Where a spanned row's first base sits on the anchor: the anchor span's
 * first base in the displayed region holding it; where none does, the start
 * of the first region holding part of the span, `moved` the bp the rows
 * shift by so they still line up with the anchor's drawn bases; with no
 * anchor span, the first displayed region's start. Undefined where no
 * region holds any of the anchor span. A flipped view lists its regions last
 * first, and answers as it does unflipped.
 */
export function rowSpanPivot(
  regions: readonly DisplayedRegion[],
  anchor: { refName: string; start: number; end: number } | undefined,
) {
  const inOrder = regions.every(r => r.reversed)
    ? regions.toReversed()
    : regions
  if (!anchor) {
    const first = inOrder[0]
    return first && { refName: first.refName, coord: first.start, moved: 0 }
  }
  const { refName, start, end } = anchor
  const onContig = inOrder.filter(r => r.refName === refName)
  if (onContig.some(r => r.start <= start && start < r.end)) {
    return { refName, coord: start, moved: 0 }
  }
  const later = onContig.find(r => r.start < end && r.end > start)
  return later && { refName, coord: later.start, moved: later.start - start }
}

/**
 * A spanned row's decision: at the anchor's bp per px (rung 1), its span's
 * first base on the anchor's `pivot`, its last where it is reversed, each
 * moved by the pivot's `moved`
 */
export function rowSpanDecision(
  span: RowSpan,
  pivot: AnchorCoord & { moved: number },
): LaneDecision {
  const { moved } = pivot
  return {
    refName: span.refName,
    flipped: span.reversed,
    rung: 1,
    pivotAnchor: { refName: pivot.refName, coord: pivot.coord },
    pivotLaneBp: span.reversed ? span.end - moved : span.start + moved,
    pivotInHoleBp: 0,
    fitMin: span.start,
    fitMax: span.end,
    alsoOn: [],
    alsoOnMore: 0,
    alsoAt: [],
    pinned: false,
    orientationPinned: false,
    span: { start: span.start, end: span.end },
  }
}

/**
 * `decide`, with each spanned lane of `lanes` given its span's decision.
 * The decision goes in as a frozen one only so that a lane below it with no
 * span votes against the row as it draws; `decideLaneFrames` drops a frozen
 * decision whose pivot is off the displayed regions and lets the vote place
 * that lane, and has no frozen form for an undefined decision, so the span's
 * decision then overrides the result for every spanned lane
 */
export function decideWithRowSpans(
  lanes: readonly string[],
  keyOf: (lane: string) => string,
  spanDecisions: ReadonlyMap<string, LaneDecision | undefined>,
  frozen: ReadonlyMap<string, LaneDecision>,
  decide: (
    held: ReadonlyMap<string, LaneDecision>,
  ) => Map<string, LaneDecision | undefined>,
) {
  const spanned = new Map<string, LaneDecision | undefined>()
  for (const lane of lanes) {
    const key = keyOf(lane)
    if (spanDecisions.has(key)) {
      spanned.set(lane, spanDecisions.get(key))
    }
  }
  const held = new Map(frozen)
  for (const [lane, decision] of spanned) {
    if (decision) {
      held.set(lane, decision)
    } else {
      held.delete(lane)
    }
  }
  const decided = decide(held)
  for (const [lane, decision] of spanned) {
    decided.set(lane, decision)
  }
  return decided
}

const NONE: readonly never[] = []

export interface RowSpanHost extends ConfigSlotSelf {
  laneKey: (lane: string) => string
  anchorAssemblyName: string
  anchorCanon: (refName: string) => string
  laneAssemblies: LaneAssemblies
  /** the genomes the adapter answers for, as it spells them */
  adapterGenomes: readonly string[]
  lgv: { displayedRegions: readonly DisplayedRegion[] }
  groups: readonly MultiWayGroup[]
}

/** a spanned lane's span, `lane` naming its genome as the adapter does */
export interface NamedRowSpan extends RowSpan {
  lane: string
}

export function rowSpanViews(self: RowSpanHost) {
  const sameRefNames = sameAsLast<Map<string, string>>()
  // as `laneKey` reads a contig: its canonical name once the lane's assembly
  // loads, and as written until then
  const canonOn = (genome: string, refName: string) =>
    (self.laneAssemblies.has(genome) &&
      self.laneAssemblies.get(genome)?.getCanonicalRefName2(refName)) ||
    refName
  const adapterGenome = (genome: string) =>
    spellingAmong(self.adapterGenomes, genome, name =>
      isSameAssemblyName(name, genome, self.laneAssemblies),
    )
  return {
    /**
     * #getter
     * `rows.spans` read, by `laneKey`, the values that do not read left out
     * (`configProblemsOf` names them)
     */
    get rowSpans(): ReadonlyMap<string, NamedRowSpan> {
      const spans: Record<string, string> = getConf(self, ['rows', 'spans'])
      const anchor = self.laneKey(self.anchorAssemblyName)
      const out = new Map<string, NamedRowSpan>()
      for (const [lane, locString] of Object.entries(spans)) {
        const span = parseRowSpan(locString)
        if (typeof span !== 'string') {
          const key = self.laneKey(lane)
          const refName =
            key === anchor
              ? self.anchorCanon(span.refName)
              : canonOn(laneGenome(key), span.refName)
          out.set(key, {
            ...span,
            refName,
            lane: laneKeyWith(lane, adapterGenome, (_genome, name) => name),
          })
        }
      }
      return out
    },
    /**
     * #getter
     * the mate lanes `rows.spans` names, each genome as the adapter spells
     * it, as a lane its records place is named: each draws a row whether or
     * not a record places it
     */
    get spannedLanes(): readonly string[] {
      const anchor = self.laneKey(self.anchorAssemblyName)
      return [...this.rowSpans]
        .filter(([key]) => key !== anchor)
        .map(([, { lane }]) => lane)
    },
    /**
     * #getter
     * the anchor's span, its refName as the anchor spells it, undefined
     * where `rows.spans` names none
     */
    get anchorSpan(): NamedRowSpan | undefined {
      return this.rowSpans.get(self.laneKey(self.anchorAssemblyName))
    },
    /**
     * #getter
     * each spanned mate lane's contig as the records placing the lane there
     * spell it, by `laneKey`, one object while no spelling changes
     */
    get recordRefNames(): ReadonlyMap<string, string> {
      const out = new Map<string, string>()
      if (this.rowSpans.size > 0) {
        for (const [lane, groups] of groupsByLane(self.groups)) {
          const key = self.laneKey(lane)
          const span = this.rowSpans.get(key)
          const placement =
            span &&
            groups
              .flatMap(group => group.mates.get(lane)!)
              .find(p => canonOn(laneGenome(key), p.refName) === span.refName)
          if (placement) {
            out.set(key, placement.refName)
          }
        }
      }
      return sameRefNames(out)
    },
    /**
     * #getter
     * each spanned mate lane's decision by `laneKey`, on its contig as the
     * lane's records spell it, one object per lane while the config,
     * displayed regions and that spelling hold, so a caller comparing
     * decisions by identity sees no change; undefined where no displayed
     * region holds any of the anchor's span
     */
    get rowSpanDecisions(): ReadonlyMap<string, LaneDecision | undefined> {
      const pivot = rowSpanPivot(self.lgv.displayedRegions, this.anchorSpan)
      const anchorKey = self.laneKey(self.anchorAssemblyName)
      const refNames = this.recordRefNames
      const out = new Map<string, LaneDecision | undefined>()
      for (const [key, span] of this.rowSpans) {
        if (key !== anchorKey) {
          const refName = refNames.get(key) ?? span.refName
          out.set(key, pivot && rowSpanDecision({ ...span, refName }, pivot))
        }
      }
      return out
    },
    /**
     * #method
     * whether `rows.spans` holds a readable span for the lane, under any name
     * the lane answers to
     */
    isSpannedLane(lane: string) {
      return this.rowSpans.has(self.laneKey(lane))
    },
    /**
     * #method
     * `read()`, or nothing for a spanned lane: a span sets the row, so it
     * opens no hole and states no change against the anchor
     */
    spannedOrNone<T>(lane: string, read: () => readonly T[]): readonly T[] {
      return this.isSpannedLane(lane) ? NONE : read()
    },
  }
}
