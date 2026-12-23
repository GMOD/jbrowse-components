import {
  IntervalTree,
  dedupe,
  doesIntersect2,
  isGeneLikeType,
  isGeneRowType,
} from '@jbrowse/core/util'
import { predicatesOf } from '@jbrowse/core/util/fieldPredicate'
import {
  featureType,
  geneTypeTest,
  getSubfeatures,
  getSubparts,
  isCDS,
  isUTR,
  GENE_GLYPH_DEFAULTS,
  GENE_LIKE_FIELD,
  mergeSpans,
  representativeIsoform,
  subtractSpans,
} from '@jbrowse/plugin-features'

import type { Span } from './layoutMultiWay.ts'
import type { TrackConfigEntry } from '@jbrowse/core/configuration'
import type { Feature } from '@jbrowse/core/util'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type {
  DisplayConfig,
  GlyphSpan,
  IsoformSettings,
} from '@jbrowse/plugin-features'

// an NCBI-style GFF3's `region` row would otherwise paint the lane end to end
const CONTAINER_TYPES = new Set(['region', 'chromosome', 'contig', 'scaffold'])

export function isGeneRow(feature: Feature) {
  return isGeneRowType(feature.get('type'))
}

/** The gene track's settings its genes are picked and drawn by. */
export type LaneGeneSettings = IsoformSettings &
  Pick<DisplayConfig, 'containerTypes'>

export function laneGeneFeatures(
  features: Feature[],
  settings: LaneGeneSettings,
) {
  const unique = dedupe(features, f => f.id())
  const isGeneType = geneTypeTest(settings)
  // a gene may sit under an operon or another grouping row
  const genesIn = (f: Feature): Feature[] =>
    isGeneLikeType(f.get('type')) ? [f] : getSubfeatures(f).flatMap(genesIn)
  const genes = unique.flatMap(f => {
    const type = featureType(f)
    const inside = genesIn(f)
    return (type === '' || isGeneType(type)) && !inside.some(isGeneRow)
      ? [f]
      : inside
  })
  // a transcript that several of the genes share stands beside them
  const geneIds = new Set<unknown>(
    genes.filter(isGeneRow).flatMap(f => f.get('id') ?? []),
  )
  const isShared = (f: Feature) =>
    !isGeneRow(f) && [f.toJSON().parent].flat().some(id => geneIds.has(id))
  const lanes = geneIds.size > 0 ? genes.filter(f => !isShared(f)) : genes
  return (
    lanes.length
      ? lanes
      : unique.filter(f => !CONTAINER_TYPES.has(featureType(f).toLowerCase()))
  ).map(feature => new LaneGene(feature, settings))
}

function strings(value: unknown, fallback: string[]) {
  return Array.isArray(value) && value.every(v => typeof v === 'string')
    ? value
    : fallback
}

function featureDisplayOf(entry?: TrackConfigEntry) {
  const displays = Array.isArray(entry?.displays)
    ? (entry.displays as Record<string, unknown>[])
    : []
  return displays.find(d => d.type === 'LinearBasicDisplay')
}

/**
 * The gene track's own `filter`, which it admits features by, so the lane
 * drops what that track drops. Its `geneLike` test stays the track's: the lane
 * draws the genes alone whatever it says. Takes a preprocessed entry.
 */
export function laneGeneFilter(entry?: TrackConfigEntry): FieldPredicate[] {
  return predicatesOf(featureDisplayOf(entry)?.filter).filter(
    p => p.field !== GENE_LIKE_FIELD,
  )
}

/**
 * What the gene track's own feature display counts as a gene and ranks isoforms
 * by, so the lane draws the genes and transcripts that track draws. Takes a
 * preprocessed entry, whose `displayDefaults` and retired display types are
 * already folded in.
 */
export function laneGeneSettings(entry?: TrackConfigEntry): LaneGeneSettings {
  const display = featureDisplayOf(entry)
  // the raw entry skips the display's lifts, so its v4 names are read too
  const transcripts = (display?.transcripts ?? {}) as Record<string, unknown>
  const containers = (display?.containers ?? {}) as Record<string, unknown>
  const field = transcripts.field ?? display?.canonicalTranscriptField
  return {
    transcriptTypes: strings(
      transcripts.types ?? display?.transcriptTypes,
      GENE_GLYPH_DEFAULTS.transcriptTypes,
    ),
    containerTypes: strings(
      containers.types ?? display?.containerTypes,
      GENE_GLYPH_DEFAULTS.containerTypes,
    ),
    canonicalTranscriptField:
      typeof field === 'string'
        ? field
        : GENE_GLYPH_DEFAULTS.canonicalTranscriptField,
    canonicalTranscriptTags: strings(
      transcripts.sort ?? display?.canonicalTranscriptTags,
      GENE_GLYPH_DEFAULTS.canonicalTranscriptTags,
    ),
  }
}

const DEFAULT_ISOFORM_SETTINGS = laneGeneSettings()

export class LaneGene {
  private resolved?: GeneGlyphShape

  constructor(
    readonly feature: Feature,
    readonly isoforms: IsoformSettings = DEFAULT_ISOFORM_SETTINGS,
  ) {}

  get shape() {
    this.resolved ??= geneGlyphShape(this.feature, this.isoforms)
    return this.resolved
  }

  /** the transcript the lane draws, which every extent and claim reads */
  get drawn() {
    return this.shape.transcript
  }
}

/** The drawn span with the widest strict overlap, the first on a tie. */
export function annotatedSpans(annotated: Span[]) {
  const tree = new IntervalTree<number>()
  for (const [index, a] of annotated.entries()) {
    tree.insert([a[0], a[1]], index)
  }
  return (span: Span) => {
    const lo = Math.min(span[0], span[1])
    const hi = Math.max(span[0], span[1])
    let best: { index: number; overlap: number } | undefined
    for (const index of tree.search([lo, hi])) {
      const a = annotated[index]!
      const alo = Math.min(a[0], a[1])
      const ahi = Math.max(a[0], a[1])
      if (doesIntersect2(alo, ahi, lo, hi)) {
        const overlap = Math.min(ahi, hi) - Math.max(alo, lo)
        if (
          best === undefined ||
          overlap > best.overlap ||
          (overlap === best.overlap && index < best.index)
        ) {
          best = { index, overlap }
        }
      }
    }
    return best
  }
}

export interface GeneGlyphShape {
  // the representative isoform, or the gene where no child is a transcript
  transcript: Feature
  // the boxes `getSubparts` names, merged, its UTRs' apart
  full: [number, number][]
  thin: [number, number][]
}

function spanOf(f: Feature): GlyphSpan {
  return [f.get('start'), f.get('end')]
}

export function geneGlyphShape(
  feature: Feature,
  isoforms: IsoformSettings = DEFAULT_ISOFORM_SETTINGS,
): GeneGlyphShape {
  const transcript = representativeIsoform(feature, isoforms) ?? feature
  const parts = getSubparts(transcript).flatMap(part =>
    isCDS(part) ? getSubparts(part) : [part],
  )
  return {
    transcript,
    full: mergeSpans(parts.filter(part => !isUTR(part)).map(spanOf)),
    thin: mergeSpans(parts.filter(isUTR).map(spanOf)),
  }
}

export interface GeneGlyphGeometry {
  left: number
  right: number
  // the drawn transcript's strand mirrored where the lane is, 0 for none
  pxDir: number
  // the drawn transcript's extent, one piece per side of each hole in it
  pieces: Span[]
  full: Span[]
  thin: Span[]
  // one line per gap, or the chevron pass spaces its marks over the exons
  introns: Span[]
}

function ascending(px: Span): Span {
  return px[0] < px[1] ? px : [px[1], px[0]]
}

/** which way the gene reads on screen: 1 rightwards, -1 leftwards, 0 strandless */
export function genePxDir({ drawn, feature }: LaneGene, [l, r]: Span) {
  const strand: number = drawn.get('strand') ?? feature.get('strand') ?? 0
  return strand === 0 ? 0 : l <= r ? strand : -strand
}

/**
 * Ascending px intervals on the lane; `span` is the drawn transcript's, and
 * `spansOf` cuts at the lane's holes.
 */
export function geneGlyphGeometry(
  gene: LaneGene,
  span: Span,
  spansOf: (start: number, end: number) => Span[],
): GeneGlyphGeometry {
  const [l, r] = span
  const { drawn } = gene
  const pxDir = genePxDir(gene, span)
  const [left, right] = l < r ? [l, r] : [r, l]
  const toPx = (intervals: [number, number][]) =>
    intervals.flatMap(([s, e]) => spansOf(s, e).map(ascending))
  const { full, thin } = gene.shape
  const fullPx = toPx(full)
  const thinPx = toPx(thin)
  const pieces = toPx([[drawn.get('start'), drawn.get('end')]])
  const introns = subtractSpans(pieces, [...fullPx, ...thinPx])
  return { left, right, pxDir, pieces, full: fullPx, thin: thinPx, introns }
}
