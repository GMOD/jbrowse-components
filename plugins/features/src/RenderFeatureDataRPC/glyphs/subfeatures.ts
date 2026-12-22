import {
  featureIsoformReader,
  isoformScorer,
  rankIsoforms as rankIsoformsBy,
} from '@jbrowse/core/util/isoformRank'

import { uncutFeatureId } from '../../shared/uncutFeatureId.ts'
import { reservesBelowLabelRow } from '../labelUtils.ts'
import { featureType, getSubfeatures, isCDS, isUTR } from '../util.ts'
import { findGlyph } from './findGlyph.ts'
import { TRANSCRIPT_PADDING_RATIO, hasCDSSubfeature } from './glyphUtils.ts'
import { isPolyprotein } from './matureProteinRegion.ts'

import type { DisplayConfig } from '../renderConfig.ts'
import type { IsoformStack } from '../rpcTypes.ts'
import type { FeatureLayout, LayoutArgs } from '../types.ts'
import type { Feature } from '@jbrowse/core/util'
import type { IsoformScore } from '@jbrowse/core/util/isoformRank'

// Is this child one of the isoforms the gene chooses among, rather than a
// decoration beside them (an NCBI source record, a `biological_region`)?
// Structural first, like findGlyph's dispatch, because `transcriptTypes` names
// none of `lnc_RNA`, `misc_RNA`, `ncRNA` or `pseudogenic_transcript` — the type
// test only catches a childless transcript.
function isIsoform(sub: Feature, transcriptTypes: ReadonlySet<string>) {
  return (
    getSubfeatures(sub).length > 0 ||
    transcriptTypes.has(featureType(sub).toLowerCase())
  )
}

export type IsoformSettings = Pick<
  DisplayConfig,
  'transcriptTypes' | 'canonicalTranscriptField' | 'canonicalTranscriptTags'
>

function transcriptTypeSet(config: IsoformSettings) {
  return new Set(config.transcriptTypes.map(t => t.toLowerCase()))
}

function getIsoforms(
  subfeatures: Feature[],
  transcriptTypes: ReadonlySet<string>,
) {
  const isoforms = subfeatures.filter(sub => isIsoform(sub, transcriptTypes))
  return isoforms.length > 0 ? isoforms : subfeatures
}

// Scored once per child: the ranking reads these for every gene that stacks
// more than one child, not only for the ones `representative` collapses.
function scoreIsoforms(features: Feature[], config: IsoformSettings) {
  const score = isoformScorer(featureIsoformReader, {
    field: config.canonicalTranscriptField,
    tags: config.canonicalTranscriptTags,
  })
  return new Map<string, IsoformScore>(
    features.map(feature => [feature.id(), score(feature)]),
  )
}

type Scores = ReturnType<typeof scoreIsoforms>

function rankIsoforms(isoforms: Feature[], scores: Scores) {
  return rankIsoformsBy(isoforms, f => scores.get(f.id())!)
}

/**
 * The isoform `representative` draws for a gene, or undefined where no child is
 * a transcript and the gene is its own.
 */
export function representativeIsoform(
  feature: Feature,
  config: IsoformSettings,
) {
  const transcriptTypes = transcriptTypeSet(config)
  const isoforms = getSubfeatures(feature).filter(sub =>
    isIsoform(sub, transcriptTypes),
  )
  return isoforms.length > 0
    ? rankIsoforms(isoforms, scoreIsoforms(isoforms, config))[0]
    : undefined
}

function totalLabelRows(layout: FeatureLayout) {
  return (layout.labelRows ?? 0) + (layout.ownsLabelRow ? 1 : 0)
}

// The survivor rides in a Set so the caller's filter keeps the caller's order,
// and a gene under the cap lays out identically with the collapse on and off.
function keepBest(ranked: Feature[], scores: Scores, config: DisplayConfig) {
  const best = ranked[0]!
  return {
    keep: new Set([best.id()]),
    canonicalTag:
      config.canonicalTranscriptTags[scores.get(best.id())!.canonical],
  }
}

// `representative` is the only collapse the worker still makes: it is the user's
// own pick and the payload gate at whole-chromosome zoom. Everything else the
// display gives up, it gives up on the main thread where it can see the pack.
function collapseIsoforms({
  isoforms,
  scores,
  config,
}: {
  isoforms: Feature[]
  scores: Scores
  config: DisplayConfig
}) {
  return config.transcriptMode === 'representative' && isoforms.length > 1
    ? keepBest(rankIsoforms(isoforms, scores), scores, config)
    : undefined
}

function layoutStackedChild(child: Feature, args: LayoutArgs) {
  const { config } = args
  const layout = findGlyph(child, config, false)({ ...args, feature: child })
  layout.ownsLabelRow = reservesBelowLabelRow({
    feature: child,
    config,
    glyphType: layout.glyphType,
    jexl: args.jexl,
  })
  return layout
}

// `rank` is deliberately not the drawn position: the stack sorts by (canonical,
// coding) alone while the ranking also weighs protein length, so "drop a suffix"
// would keep a different set than `representative` does at k = 1.
function buildIsoformStack({
  drawn,
  children,
  isoformSet,
  isoformCount,
  scores,
  boxHeightPx,
  canonicalTag,
  collapsedIsoformCount,
}: {
  drawn: Feature[]
  children: FeatureLayout[]
  isoformSet: ReadonlySet<Feature>
  isoformCount: number
  scores: Scores
  boxHeightPx: number
  canonicalTag: string | undefined
  collapsedIsoformCount: number | undefined
}): IsoformStack {
  const rankById = new Map(
    rankIsoforms(
      drawn.filter(f => isoformSet.has(f)),
      scores,
    ).map((f, i) => [f.id(), i]),
  )
  return {
    isoformCount,
    canonicalTag,
    collapsedIsoformCount,
    boxHeightPx,
    children: drawn.map((child, ordinal) => {
      const layout = children[ordinal]!
      const isoform = isoformSet.has(child)
      return {
        featureId: child.id(),
        ordinal,
        isoform,
        rank: isoform ? rankById.get(child.id())! : Infinity,
        yPx: layout.y,
        heightPx: layout.height,
        labelRows: totalLabelRows(layout),
        startBp: child.get('start'),
        endBp: child.get('end'),
      }
    }),
  }
}

/**
 * Whether a gene holds its proteins with no transcript between, each a CDS over
 * its own rows, as an adapter gives one whose CDS rows name several.
 */
export function stacksProteins(gene: Feature) {
  return getSubfeatures(gene).some(
    sub => isCDS(sub) && hasCDSSubfeature(sub) && !isPolyprotein(sub),
  )
}

// the parts `getSubparts` draws of a gene on one row, or every intron and signal
// beside the proteins would take a row
function stackedChildren(gene: Feature) {
  const subs = getSubfeatures(gene)
  return stacksProteins(gene)
    ? subs.filter(
        sub => isCDS(sub) || isUTR(sub) || getSubfeatures(sub).length > 0,
      )
    : [...subs]
}

export function layoutSubfeatures(args: LayoutArgs): FeatureLayout {
  const { feature, config } = args
  const { transcriptMode } = config

  // Spent only on the inter-transcript gap below — each stacked child carries
  // whatever height its own glyph resolved.
  const heightPx = args.config.featureHeight

  let subfeatures = stackedChildren(feature)

  const scores = scoreIsoforms(subfeatures, config)

  // One list drives both the gene-glyph control's visibility and the
  // representative collapse, so the control appears exactly when switching modes
  // would change something.
  const isoforms = getIsoforms(subfeatures, transcriptTypeSet(config))
  const hasMultipleIsoforms = isoforms.length > 1
  const isoformSet = new Set(isoforms)

  // Ranked BEFORE the stack sort below, which sorts in place over an array
  // `isoforms` can BE, and rankIsoforms breaks a tie by index. An expanded gene
  // draws every isoform whatever the mode says.
  const expanded =
    args.expandedGeneIds?.has(uncutFeatureId(feature.id())) ?? false
  const collapsed = expanded
    ? undefined
    : collapseIsoforms({ isoforms, scores, config })

  // Drops the isoforms that lost and leaves the decorations beside them alone.
  if (collapsed) {
    subfeatures = subfeatures.filter(
      f => !isoformSet.has(f) || collapsed.keep.has(f.id()),
    )
  }

  if (!collapsed) {
    // Leads with the two terms `rankIsoforms` does, and stays stable below them.
    // Gated on the collapse rather than the mode, because `representative`
    // declines to collapse a gene the user EXPANDED and that gene draws every
    // isoform.
    subfeatures.sort((a, b) => {
      const x = scores.get(a.id())!
      const y = scores.get(b.id())!
      return x.canonical - y.canonical || Number(y.coding) - Number(x.coding)
    })
  }

  const children: FeatureLayout[] = []
  let currentYPx = 0
  // Counted, never added to `currentYPx`: a label row's height is the display
  // mode's label font size and only the main thread knows it, so every Y this
  // loop writes stays proportional to `heightPx` and the main thread's uniform
  // compact scale stays exact.
  let labelRows = 0

  for (const [i, child] of subfeatures.entries()) {
    const childLayout = layoutStackedChild(child, args)

    childLayout.y = currentYPx
    childLayout.labelRowsAbove = labelRows

    children.push(childLayout)

    currentYPx += childLayout.height
    labelRows += totalLabelRows(childLayout)
    if (i < subfeatures.length - 1) {
      currentYPx += heightPx * TRANSCRIPT_PADDING_RATIO
    }
  }

  const totalHeightPx = currentYPx > 0 ? currentYPx : heightPx

  return {
    feature,
    glyphType: 'Subfeatures',
    y: 0,
    height: totalHeightPx,
    children,
    labelRows,
    isoformsCollapsed: collapsed !== undefined,
    canonicalTag: collapsed?.canonicalTag,
    hasMultipleIsoforms,
    isoformStack:
      hasMultipleIsoforms || subfeatures.length > 1
        ? buildIsoformStack({
            drawn: subfeatures,
            children,
            isoformSet,
            isoformCount: isoforms.length,
            scores,
            boxHeightPx: heightPx,
            canonicalTag: collapsed?.canonicalTag,
            collapsedIsoformCount:
              transcriptMode === 'representative' && hasMultipleIsoforms
                ? 1
                : undefined,
          })
        : undefined,
  }
}
