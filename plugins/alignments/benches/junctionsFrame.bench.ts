// How much of a junctions frame is the merge, which the frame does not owe?
//
//   node --expose-gc plugins/alignments/benches/junctionsFrame.bench.ts
//
// Flags: --rounds=<n> (default 60), --copies=<n> (region copies per junction,
// default 1)
//
// The harness rules — interleave, min-of-rounds, run a control, check identity
// before believing timing — are in `agent-docs/reference/BENCHMARKING.md`.
//
// THE QUESTION, as it stood. `junctionArcSections` read `view.visibleBlocks` and
// `makeBpToScreenX(view)`, so it invalidates on every pan and zoom frame, and
// inside it `mergeJunctions` rebuilds a string-keyed Map with one object per
// junction from scratch. The merge answers to loaded data and two filter
// settings; only the projection answers to the pan. So the frame pays for both
// halves and owes one. This measures which half it is.
//
// ARMS. Each is a whole frame's worth for ONE lane, written out longhand — a
// shared driver goes polymorphic and puts the control off 1.00.
//
//   whole    the frame before the split: `mergeJunctions` then `projectJunctionArcs`
//   project  what a frame owes: `projectJunctionArcs` off a merge held elsewhere
//   control  a second, separately-declared driver over the same two calls
//
// THE FIXTURE is real: 651 distinct junctions with their true read support
// (mean 41.7, max 2424), from `samtools view` over
// `https://jbrowse.org/demos/cancer_sv/K562_isoseq.bam` at
// chr22:23,000,000-24,000,000 — a megabase of K562 Iso-Seq, which is a wide
// window on a gene-dense arm and so an upper end of what one lane carries.
// `k562-chr22-junctions.tsv` beside this file is that output; the header of
// `junctions-frame-split` in agent-docs/measurements has the command.
//
// `--copies` is the collapsed-intron multiplier: the per-region worker re-emits
// a junction in every region its reads reach, so a gene drawn as N exon regions
// hands the merge N copies of each of its junctions and one lane's projection
// still draws one arc each.
//
// ---------------------------------------------------------------------------
// WHAT IT SAYS: see the table in
// agent-docs/reference/BENCHMARKING.md. Short version, one lane at 651
// junctions: the merge is a small part of the frame and the frame is small.
import { CUBIC_APEX_RATIO, measureText } from '@jbrowse/core/util'
import { YSCALEBAR_LABEL_OFFSET } from '@jbrowse/wiggle-core/constants'

import { mergeJunctions } from '../src/features/junctions/junctions.ts'
import { encodeDinucleotide } from '../src/features/junctions/motif.ts'

import type { WorkerPileupData } from '../src/RenderAlignmentDataRPC/types.ts'
import type {
  MergedJunction,
  RegionJunctions,
} from '../src/features/junctions/junctions.ts'

// ---------------------------------------------------------------------------
// THE PROJECTION AS IT RAN, frozen here. The arcs are link marks since ADR-222:
// their feed is in bp and a pan writes a uniform, so the display no longer has
// this function and a frame runs neither half for them. It stays so the
// published split can be taken again.
// ---------------------------------------------------------------------------
interface JunctionArc {
  d: string
  strokeWidth: number
  start: number
  end: number
  refName: string
  score: number
  strand: number
  motif: number
  labelX: number
  labelY: number
  // false when the arc is too narrow on screen to fit its count text
  showLabel: boolean
}

interface JunctionArcsBySide {
  up: JunctionArc[]
  down: JunctionArc[]
}

// Every field here moves during a gesture; the merge's inputs do not.
interface ProjectJunctionArcsOpts {
  bpToScreenX: (refName: string, bp: number) => number | undefined
  // the box both hosts draw into, so the cull cannot drop an arc either shows
  viewWidthPx: number
  coverageHeight: number
  junctionsHeight: number
  // by `junctionKey`, decided in `junctions.ts` from the loaded data so the
  // strip the layout reserved and the arcs drawn into it are one decision
  downJunctionKeys: ReadonlySet<string>
}

// Owned here because `labelSpanPx` and the apex clearance both depend on them.
const JUNCTION_LABEL_FONT_SIZE = 9
const JUNCTION_LABEL_HALO_WIDTH = 2.5

const MIN_LABEL_SPAN_PX = 22
const LABEL_PADDING_PX = 6

// The digit term: a 4-5 digit count on deep RNA-seq overflowed its arc under a
// flat 22px threshold.
function labelSpanPx(count: number) {
  return Math.max(
    MIN_LABEL_SPAN_PX,
    measureText(count, JUNCTION_LABEL_FONT_SIZE) + LABEL_PADDING_PX,
  )
}

// Arc height follows the junction's genomic span on a fixed log scale, so it is
// zoom-invariant and independent of which other arcs are on screen.
const MIN_ARC_FRAC = 0.3
const MAX_ARC_FRAC = 0.95
const SPAN_REF_MIN_BP = 50
const SPAN_REF_MAX_BP = 100_000

// Room the count label needs past a down arc's apex. Only the down band pays
// it, because only the down band is clipped; an up arc's label draws into the
// histogram's scalebar margin. Charging the up band too took 16% off every arc
// in the default 45px coverage band to avoid a rare overlap with the axis text.
const JUNCTION_APEX_CLEARANCE_PX =
  JUNCTION_LABEL_FONT_SIZE / 2 + JUNCTION_LABEL_HALO_WIDTH / 2

// Screen-ordered: a reversed region maps start to the larger x.
function screenSpan(x1: number, x2: number) {
  const [left, right] = x1 <= x2 ? [x1, x2] : [x2, x1]
  return { left, right, spanPx: right - left }
}

// Floored at 1px: a thinner stroke can be neither seen nor hovered.
function strokeWidthForCount(count: number) {
  return Math.max(1, Math.log(count + 1))
}

function arcHeightFraction(genomicSpan: number) {
  const logRefMin = Math.log(SPAN_REF_MIN_BP)
  const logRefRange = Math.log(SPAN_REF_MAX_BP) - logRefMin
  const norm = Math.min(
    1,
    Math.max(0, (Math.log(Math.max(1, genomicSpan)) - logRefMin) / logRefRange),
  )
  return MIN_ARC_FRAC + (MAX_ARC_FRAC - MIN_ARC_FRAC) * norm
}

// Band-local geometry per side. Both bands floor at 0: nothing floors a
// config-declared height, and a negative band flips the arcs through the
// neighbouring band instead of collapsing them flat.
function bandGeometry(
  side: keyof JunctionArcsBySide,
  heights: { effectiveHeight: number; junctionsHeight: number },
) {
  return side === 'down'
    ? {
        band: Math.max(0, heights.junctionsHeight - JUNCTION_APEX_CLEARANCE_PX),
        baseline: 0,
        dir: 1,
      }
    : {
        band: heights.effectiveHeight,
        baseline: heights.effectiveHeight,
        dir: -1,
      }
}

function arcCubic(
  span: { left: number; right: number },
  baseline: number,
  apexY: number,
) {
  const { left, right } = span
  const ctrl = baseline + (apexY - baseline) / CUBIC_APEX_RATIO
  return {
    d: `M ${left} ${baseline} C ${left} ${ctrl}, ${right} ${ctrl}, ${right} ${baseline}`,
    labelX: (left + right) / 2,
    labelY: apexY,
  }
}

const byScore = (a: JunctionArc, b: JunctionArc) => a.score - b.score

/**
 * The frame-owed half: merged junctions in, screen geometry out, each side
 * ascending by score. That order is document order, so a heavy junction paints
 * over, and takes the hover from, a light one drawn near it.
 */
function projectJunctionArcs(
  merged: Iterable<MergedJunction>,
  opts: ProjectJunctionArcsOpts,
): JunctionArcsBySide {
  const {
    bpToScreenX,
    viewWidthPx,
    coverageHeight,
    junctionsHeight,
    downJunctionKeys,
  } = opts
  // Up arcs hang off the histogram's zero line, one scalebar offset above the
  // band bottom; the overlay already places the band at the histogram top, a
  // second offset down.
  const effectiveHeight = Math.max(
    0,
    coverageHeight - 2 * YSCALEBAR_LABEL_OFFSET,
  )
  const out: JunctionArcsBySide = { up: [], down: [] }
  for (const j of merged) {
    const x1 = bpToScreenX(j.refName, j.start)
    const x2 = bpToScreenX(j.refName, j.end)
    // an end inside a collapsed intron has no pixel to hang from
    if (x1 === undefined || x2 === undefined) {
      continue
    }
    const span = screenSpan(x1, x2)
    const strokeWidth = strokeWidthForCount(j.count)
    // A cull, not a filter or a cap: an arc's ink runs foot to foot in x, so
    // one whose span misses the box paints nothing, and nothing has to decide
    // which junctions matter. Blocks extend past the viewport, so these are
    // common.
    const inkPad = strokeWidth / 2
    if (span.right < -inkPad || span.left > viewWidthPx + inkPad) {
      continue
    }
    // 'up' reserves no strip, so it is the safe side for a junction the
    // layout's merge somehow never saw
    const side = downJunctionKeys.has(j.key) ? 'down' : 'up'
    const { band, baseline, dir } = bandGeometry(side, {
      effectiveHeight,
      junctionsHeight,
    })
    const arcHeight = band * arcHeightFraction(Math.abs(j.end - j.start))
    out[side].push({
      ...arcCubic(span, baseline, baseline + dir * arcHeight),
      strokeWidth,
      start: j.start,
      end: j.end,
      refName: j.refName,
      score: j.count,
      strand: j.strand,
      motif: j.motif,
      showLabel: span.spanPx >= labelSpanPx(j.count),
    })
  }
  out.up.sort(byScore)
  out.down.sort(byScore)
  return out
}

const arg = (name: string, dflt: string) =>
  process.argv
    .find(a => a.startsWith(`--${name}=`))
    ?.slice(`--${name}=`.length) ?? dflt

const ROUNDS = Number(arg('rounds', '60'))
const COPIES = Number(arg('copies', '1'))

const FIXTURE = new URL('k562-chr22-junctions.tsv', import.meta.url)

interface Junction {
  refName: string
  start: number
  end: number
  count: number
}

async function loadFixture(): Promise<Junction[]> {
  const { readFile } = await import('node:fs/promises')
  const text = await readFile(FIXTURE, 'utf8')
  return text
    .split('\n')
    .filter(Boolean)
    .map(line => {
      const [key, count] = line.split('\t')
      const [refName, start, end] = key!.split(':')
      return {
        refName: refName!,
        start: Number(start),
        end: Number(end),
        count: Number(count),
      }
    })
}

// The worker's output shape for one region: seven parallel arrays, one entry per
// distinct junction. Only the junctions fields are read, so the rest is absent.
function regionData(junctions: Junction[]) {
  const n = junctions.length
  const junctionX1 = new Uint32Array(n)
  const junctionX2 = new Uint32Array(n)
  const junctionCounts = new Uint32Array(n)
  const junctionFwd = new Uint32Array(n)
  const junctionRev = new Uint32Array(n)
  const junctionDonors = new Uint8Array(n)
  const junctionAcceptors = new Uint8Array(n)
  for (let i = 0; i < n; i++) {
    const j = junctions[i]!
    junctionX1[i] = j.start
    junctionX2[i] = j.end
    junctionCounts[i] = j.count
    junctionFwd[i] = i % 2 === 0 ? j.count : 0
    junctionRev[i] = i % 2 === 0 ? 0 : j.count
    // GT / AG — a canonical junction, so nothing is filtered on the motif and
    // both arms carry every junction through.
    junctionDonors[i] = encodeDinucleotide('GT')
    junctionAcceptors[i] = encodeDinucleotide('AG')
  }
  return {
    junctionX1,
    junctionX2,
    junctionCounts,
    junctionFwd,
    junctionRev,
    junctionDonors,
    junctionAcceptors,
    junctionSplitClass: new Uint8Array(n),
    junctionDepths: new Uint32Array(n),
    junctionMapq0: new Uint32Array(2 * n),
    junctionReadGaps: new Int32Array(n),
    junctionReadGapReads: new Uint32Array(n),
    junctionPartnerIndices: new Uint32Array(0),
    junctionPartnerRefNames: [],
    junctionPartnerFeet: new Int8Array(0),
  } as unknown as WorkerPileupData
}

// A megabase across a 1000px-wide view, which is the zoom the fixture's window
// is read at.
const VIEW_WIDTH_PX = 1000
const SPAN_BP = 1_000_000
const FIRST_BP = 23_000_000
const bpToScreenX = (_refName: string, bp: number) =>
  ((bp - FIRST_BP) / SPAN_BP) * VIEW_WIDTH_PX

const NO_DOWN_KEYS: ReadonlySet<string> = new Set()

function visibleRegionJunctions(
  rpcDataMap: ReadonlyMap<number, WorkerPileupData>,
  visibleBlocks: { refName: string; displayedRegionIndex: number }[],
) {
  return visibleBlocks.flatMap(region => {
    const data = rpcDataMap.get(region.displayedRegionIndex)
    return data ? [{ refName: region.refName, data }] : []
  })
}

const projectOpts = {
  bpToScreenX,
  viewWidthPx: VIEW_WIDTH_PX,
  coverageHeight: 100,
  junctionsHeight: 40,
  downJunctionKeys: NO_DOWN_KEYS,
}

const mergeOpts = { minReads: 2 }

// ARM 1: whole — the frame before the split. Merges the visible regions, then projects.
function frameWhole(
  rpcDataMap: ReadonlyMap<number, WorkerPileupData>,
  visibleBlocks: { refName: string; displayedRegionIndex: number }[],
) {
  return projectJunctionArcs(
    mergeJunctions(
      visibleRegionJunctions(rpcDataMap, visibleBlocks),
      mergeOpts,
    ).values(),
    projectOpts,
  )
}

// ARM 2: project — what a frame owes once the merge is memoized off the pan.
function frameProject(merged: MergedJunction[]) {
  return projectJunctionArcs(merged, projectOpts)
}

// ARM 3: control — a second, separately-declared driver over the same call as
// arm 1. Whatever it scores is what this harness could resolve; a row whose
// control is far from 1.00 measured nothing. The duplication is deliberate.
function frameControl(
  rpcDataMap: ReadonlyMap<number, WorkerPileupData>,
  visibleBlocks: { refName: string; displayedRegionIndex: number }[],
) {
  return projectJunctionArcs(
    mergeJunctions(
      visibleRegionJunctions(rpcDataMap, visibleBlocks),
      mergeOpts,
    ).values(),
    projectOpts,
  )
}

function time(fn: () => unknown) {
  globalThis.gc?.()
  const t0 = performance.now()
  fn()
  return performance.now() - t0
}

function firstDifference(sa: JunctionArcsBySide, sb: JunctionArcsBySide) {
  const a: JunctionArc[] = [...sa.up, ...sa.down]
  const b: JunctionArc[] = [...sb.up, ...sb.down]
  if (a.length !== b.length) {
    return `length ${a.length} vs ${b.length}`
  }
  for (let i = 0; i < a.length; i++) {
    const x = a[i]!
    const y = b[i]!
    for (const k of Object.keys(x) as (keyof JunctionArc)[]) {
      if (x[k] !== y[k]) {
        return `arc ${i} field ${k}: ${String(x[k])} vs ${String(y[k])}`
      }
    }
  }
  return ''
}

async function main() {
  if (!globalThis.gc) {
    console.error('run with --expose-gc\n')
  }
  const junctions = await loadFixture()
  const data = regionData(junctions)
  const rpcDataMap = new Map<number, WorkerPileupData>()
  const visibleBlocks: { refName: string; displayedRegionIndex: number }[] = []
  const regions: RegionJunctions[] = []
  for (let c = 0; c < COPIES; c++) {
    rpcDataMap.set(c, data)
    visibleBlocks.push({
      refName: junctions[0]!.refName,
      displayedRegionIndex: c,
    })
    regions.push({ refName: junctions[0]!.refName, data })
  }
  const merged = [...mergeJunctions(regions, mergeOpts).values()]

  const outWhole = frameWhole(rpcDataMap, visibleBlocks)
  const outProject = frameProject(merged)
  const outControl = frameControl(rpcDataMap, visibleBlocks)
  const diffProject = firstDifference(outWhole, outProject)
  const diffControl = firstDifference(outWhole, outControl)
  if (diffControl) {
    throw new Error(
      `the control disagrees with the arm it was copied from (${diffControl}) — the harness is broken`,
    )
  }

  const best = { whole: Infinity, project: Infinity, ctl: Infinity }
  const sides = [
    {
      k: 'whole' as const,
      run: () => frameWhole(rpcDataMap, visibleBlocks),
    },
    { k: 'project' as const, run: () => frameProject(merged) },
    {
      k: 'ctl' as const,
      run: () => frameControl(rpcDataMap, visibleBlocks),
    },
  ]
  for (let round = 0; round < ROUNDS; round++) {
    for (let i = 0; i < sides.length; i++) {
      const side = sides[(round + i) % sides.length]!
      best[side.k] = Math.min(best[side.k], time(side.run))
    }
  }
  const x = (v: number) => `${(v / best.whole).toFixed(3)}x`
  const ms = (v: number) => v.toFixed(4).padStart(9)
  console.log(
    `junctions frame, ${junctions.length} junctions x ${COPIES} region cop${COPIES === 1 ? 'y' : 'ies'}, ` +
      `${merged.length} merged, ${outWhole.up.length + outWhole.down.length} arcs drawn, min of ${ROUNDS} rotated rounds\n` +
      `  whole (was)   ${ms(best.whole)} ms\n` +
      `  project (is)  ${ms(best.project)} ms   ${x(best.project)}   ` +
      `output ${diffProject ? `DIFFERS — ${diffProject}` : 'identical'}\n` +
      `  control       ${ms(best.ctl)} ms   ${x(best.ctl)}   <- noise floor\n` +
      `  merge saved   ${ms(best.whole - best.project)} ms/frame/lane\n`,
  )
}

await main()
