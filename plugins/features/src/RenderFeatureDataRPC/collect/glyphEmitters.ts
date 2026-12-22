import { valueText } from '@jbrowse/core/util/groupKeys'
import { transcriptCDS } from '@jbrowse/core/util/translateTranscript'

import { INSET_HEIGHT_FRACTION } from '../../LinearBasicDisplay/passes/shaders/rectInstance.generated.ts'
import { subtractSpans } from '../../shared/mergeSpans.ts'
import { LITERAL } from '../colorClasses.ts'
import { DEFAULT_TOOLTIP } from '../featureTooltip.ts'
import {
  createFeatureFloatingLabels,
  createSubfeatureLabel,
} from '../floatingLabels.ts'
import { PAM_LABEL, findPamSubfeature } from '../glyphs/crisprGuide.ts'
import { collectPolyproteins } from '../glyphs/matureProteinRegion.ts'
import { transcriptCoords } from '../glyphs/transcriptCoords.ts'
import {
  productLabelText,
  readFeatureLabels,
  subfeatureLabelPlacement,
  subfeatureLabelText,
} from '../labelUtils.ts'
import { collapsibleIntronsOf } from '../splicedParts.ts'
import { featureType, hasVisibleText, isUTR } from '../util.ts'
import {
  centerShrink,
  emitCodonRects,
  emitIntronLines,
  emitStrandArrow,
  emitTopLevelStrandArrow,
  pushBoxRect,
} from './emitPrimitives.ts'
import {
  CRISPR_PAM_COLOR,
  CUT_SITE_COLOR,
  boxColor,
  featureTooltip,
  isRetrotransposonBody,
  matureProteinColor,
  repeatSubpartColor,
  THEMED_STROKE,
} from './glyphColors.ts'
import { aminoAcidsByFeature, aminoAcidsInSpans } from './peptideMapping.ts'

import type { Span } from '../../shared/mergeSpans.ts'
import type { AggregatedAminoAcid } from '../peptides/aggregateAminoAcids.ts'
import type { TranscriptCoords } from '../rpcTypes.ts'
import type { FeatureLayout, GlyphType } from '../types.ts'
import type { BoxRectArgs } from './emitPrimitives.ts'
import type {
  Collector,
  GlyphPlacement,
  RenderContext,
} from './renderContext.ts'
import type { Feature } from '@jbrowse/core/util'

// Codons tinted from the color the box would have painted, or the box itself
// (one per part) when nothing translated.
function emitCodonsOrBoxes(
  aminoAcids: AggregatedAminoAcid[] | undefined,
  box: BoxRectArgs & { parts?: Feature[] },
  strand: number,
  ctx: RenderContext,
  collector: Collector,
) {
  const { feature, parts = [feature], level, glyphDefault } = box
  if (aminoAcids?.length) {
    const { topPx, height, flatbushIdx, labelRowsAbove } = box
    emitCodonRects(
      {
        aminoAcids,
        baseColor: boxColor(
          feature,
          ctx,
          collector.colorKey,
          level,
          glyphDefault,
        ),
        topPx,
        height,
        strand,
        flatbushIdx,
        labelRowsAbove,
      },
      collector,
    )
  } else {
    for (const part of parts) {
      pushBoxRect({ ...box, feature: part }, ctx, collector)
    }
  }
}

function emitExonRects(
  transcript: FeatureLayout,
  place: GlyphPlacement,
  ctx: RenderContext,
  collector: Collector,
) {
  const { baseTopPx, flatbushIdx, labelRowsAbove } = place
  const height = transcript.height
  const transcriptFeature = transcript.feature
  const aminoAcidsBySeg = aminoAcidsByFeature(transcriptFeature, ctx)
  // The residues are deduped and the CHILDREN are not, so two copies of one CDS
  // row resolve the same map entry and would emit every residue of it twice. A
  // repeat is skipped outright rather than falling through to a box, which would
  // paint a flat rect over the codons it duplicates.
  const drawnSegments = new Set<string>()
  const strand = transcriptFeature.get('strand') ?? 0

  for (const { feature } of transcript.children) {
    const key = `${feature.get('start')}-${feature.get('end')}`
    const aminoAcids = aminoAcidsBySeg?.get(key)
    if (aminoAcids?.length) {
      if (drawnSegments.has(key)) {
        continue
      }
      drawnSegments.add(key)
    }
    emitCodonsOrBoxes(
      aminoAcids,
      {
        feature,
        topPx: baseTopPx,
        height,
        flatbushIdx,
        labelRowsAbove,
        level: transcriptFeature,
      },
      strand,
      ctx,
      collector,
    )
  }
}

function processTranscriptLayout(
  transcript: FeatureLayout,
  place: GlyphPlacement,
  ctx: RenderContext,
  collector: Collector,
) {
  const {
    baseTopPx: transcriptTopPx,
    flatbushIdx,
    isRoot,
    parentFeature,
    labelRowsAbove,
  } = place
  const transcriptFeature = transcript.feature
  const stroke = THEMED_STROKE

  emitIntronLines(
    {
      transcript,
      topPx: transcriptTopPx,
      labelRowsAbove,
      stroke,
      flatbushIdx,
    },
    collector,
  )

  emitExonRects(transcript, place, ctx, collector)

  // A standalone mRNA already has its own flatbush entry and name label, so
  // self-registering would double-draw the label and shadow its own tooltip.
  if (!isRoot) {
    registerSubfeature(
      {
        feature: transcriptFeature,
        parentFeatureId: parentFeature.id(),
        type: transcriptFeature.get('type'),
        topPx: transcriptTopPx,
        heightPx: transcript.height,
        labelRowsAbove,
        ownsLabelRow: transcript.ownsLabelRow,
        displayLabel: subfeatureLabelText(
          transcriptFeature,
          ctx.config,
          ctx.jexl,
        ),
        transcript: transcriptCoords(transcript),
      },
      ctx,
      collector,
    )
  }

  emitStrandArrow(
    {
      feature: transcriptFeature,
      ctx,
      topPx: transcriptTopPx,
      height: transcript.height,
      stroke,
      flatbushIdx,
      labelRowsAbove,
    },
    collector,
  )
}

// Every glyph registers its children here rather than pushing the hit entry and
// the label itself, so the recorded metadata cannot drift between them.
function registerSubfeature(
  args: {
    feature: Feature
    parentFeatureId: string
    // The context menu's noun fallback keys on undefined, which `''` defeats.
    type: string | undefined
    topPx: number
    heightPx: number
    labelRowsAbove: number
    ownsLabelRow?: boolean
    // Drawn thinned within its row, so an overlay label shrinks to sit on it.
    inset?: boolean
    // Labelled in one row with its siblings, so `forEachDisplayLabel` weighs
    // its label against theirs.
    sharesLabelRow?: boolean
    displayLabel: string | undefined
    transcript?: TranscriptCoords
    // The bp span the floating label anchors on, the feature's own by default;
    // null draws none, for a line whose row another line already labels.
    labelSpan?: Span | null
  },
  ctx: RenderContext,
  collector: Collector,
) {
  const { feature, parentFeatureId, type, topPx, heightPx, displayLabel } = args
  const { labelRowsAbove, ownsLabelRow, inset, transcript, labelSpan } = args
  const { sharesLabelRow } = args
  const featureId = feature.id()
  const startBp = feature.get('start')
  const endBp = feature.get('end')
  collector.subfeatureInfos.push({
    kind: 'subfeature',
    featureId,
    parentFeatureId,
    type,
    startBp,
    endBp,
    topPx,
    bottomPx: topPx + heightPx,
    labelRowsAbove,
    ownsLabelRow,
    displayLabel,
    transcript,
  })
  const placement = subfeatureLabelPlacement(ctx.config, feature)
  if (
    labelSpan !== null &&
    placement !== 'none' &&
    hasVisibleText(displayLabel)
  ) {
    const [minX, maxX] = labelSpan ?? [startBp, endBp]
    const [topY, featureHeight] =
      inset && placement === 'overlay'
        ? centerShrink(topPx, heightPx, INSET_HEIGHT_FRACTION)
        : [topPx, heightPx]
    collector.floatingLabelsData.set(featureId, {
      featureId,
      minX,
      maxX,
      topY,
      labelRowsAbove,
      featureHeight,
      parentFeatureId,
      sharesLabelRow,
      subfeatureLabel: createSubfeatureLabel(displayLabel, placement),
    })
  }
}

// The coding bases no product covers, such as the stop codon or the rest of a
// CDS that names only its signal peptide, overlap no row's product, so they
// draw on the first row as plain CDS.
function emitUncoveredCoding(
  layout: FeatureLayout,
  productSpans: Span[],
  aminoAcids: AggregatedAminoAcid[] | undefined,
  place: GlyphPlacement,
  ctx: RenderContext,
  collector: Collector,
) {
  const { feature } = layout
  const firstRow = layout.children[0]
  if (firstRow) {
    const coding = transcriptCDS(feature).map(({ start, end }): Span => [
      start,
      end,
    ])
    for (const span of subtractSpans(coding, productSpans)) {
      emitCodonsOrBoxes(
        aminoAcids && aminoAcidsInSpans(aminoAcids, [span]),
        {
          feature,
          span,
          topPx: place.baseTopPx + firstRow.y,
          height: firstRow.height,
          flatbushIdx: place.flatbushIdx,
          labelRowsAbove: place.labelRowsAbove + (firstRow.labelRowsAbove ?? 0),
        },
        feature.get('strand') ?? 0,
        ctx,
        collector,
      )
    }
  }
}

// The strand arrow draws unconditionally, unlike a leaf glyph's: an enclosing
// gene renders as a Subfeatures container that draws none, so a nested
// polyprotein CDS would otherwise show no direction at all.
function processMatureProteinLayout(
  layout: FeatureLayout,
  place: GlyphPlacement,
  ctx: RenderContext,
  collector: Collector,
) {
  const { baseTopPx, flatbushIdx, parentFeature: rootFeature } = place
  const cdsFeature = layout.feature
  // Keyed on the CDS, not the enclosing gene: a gene can own two overlapping
  // polyproteins whose residues must not be stitched into one ORF.
  const byCdsSegment = aminoAcidsByFeature(cdsFeature, ctx)
  const aminoAcids = byCdsSegment && [...byCdsSegment.values()].flat()

  const cdsLabel = productLabelText(cdsFeature, ctx.config, ctx.jexl)

  // Two polyprotein CDS children of one gene carry the same cleavage products at
  // identical coordinates, so their labels need the owning CDS to tell them
  // apart; a single-polyprotein gene would just repeat one suffix on every row.
  const disambiguateWithCds = collectPolyproteins(rootFeature).length > 1
  const productSpans: Span[] = []

  for (const [i, row] of layout.children.entries()) {
    const lines = row.children.length > 0 ? row.children : [row]
    const rowFeature = row.feature
    const topPx = baseTopPx + row.y
    const labelRowsAbove = place.labelRowsAbove + (row.labelRowsAbove ?? 0)
    const glyphDefault = matureProteinColor(i)
    const spans = lines.map(({ feature }): Span => [
      feature.get('start'),
      feature.get('end'),
    ])
    productSpans.push(...spans)
    const rowAminoAcids = aminoAcids && aminoAcidsInSpans(aminoAcids, spans)

    emitCodonsOrBoxes(
      rowAminoAcids,
      {
        feature: rowFeature,
        parts: lines.map(l => l.feature),
        topPx,
        height: row.height,
        flatbushIdx,
        labelRowsAbove,
        glyphDefault,
      },
      cdsFeature.get('strand') ?? 0,
      ctx,
      collector,
    )
    const rowLabel = subfeatureLabelText(rowFeature, ctx.config, ctx.jexl)
    const displayLabel =
      disambiguateWithCds &&
      rowLabel &&
      cdsLabel &&
      cdsLabel !== rowLabel &&
      cdsLabel !== valueText(cdsFeature.get('id'))
        ? `${rowLabel} (${cdsLabel})`
        : rowLabel
    const labelSpan: Span = [
      Math.min(...spans.map(([start]) => start)),
      Math.max(...spans.map(([, end]) => end)),
    ]

    for (const [j, { feature }] of lines.entries()) {
      registerSubfeature(
        {
          feature,
          parentFeatureId: rootFeature.id(),
          type: featureType(feature),
          topPx,
          heightPx: row.height,
          labelRowsAbove,
          ownsLabelRow: row.ownsLabelRow,
          displayLabel,
          labelSpan: j === 0 ? labelSpan : null,
        },
        ctx,
        collector,
      )
    }
  }
  emitUncoveredCoding(layout, productSpans, aminoAcids, place, ctx, collector)
  emitStrandArrow(
    {
      feature: layout.feature,
      ctx,
      topPx: baseTopPx,
      height: layout.height,
      stroke: THEMED_STROKE,
      flatbushIdx,
      labelRowsAbove: place.labelRowsAbove,
    },
    collector,
  )
}

// The subparts share one row and overlap, so the parent draws no box of its own
// — just the connecting line the children sit on.
function processRepeatRegionLayout(
  layout: FeatureLayout,
  place: GlyphPlacement,
  ctx: RenderContext,
  collector: Collector,
) {
  const { baseTopPx, flatbushIdx, labelRowsAbove } = place
  const { feature } = layout
  const stroke = THEMED_STROKE
  collector.lines.push({
    start: feature.get('start'),
    end: feature.get('end'),
    y: baseTopPx + layout.height / 2,
    height: layout.height,
    color: stroke.color,
    colorClass: stroke.colorClass,
    direction: 0,
    flatbushIdx,
    labelRowsAbove,
  })

  // The body draws first so the LTRs and TSDs that overlap it land on top.
  const sortedChildren = [...layout.children].sort((a, b) => {
    const aBody = isRetrotransposonBody(featureType(a.feature))
    const bBody = isRetrotransposonBody(featureType(b.feature))
    return aBody === bBody ? 0 : aBody ? -1 : 1
  })

  for (const childLayout of sortedChildren) {
    const childFeature = childLayout.feature
    const childType = featureType(childFeature)
    // The internal body draws short so the full-height LTRs/TSDs painted over
    // it still read as flanking caps.
    const inset = isRetrotransposonBody(childType)
    const topPx = baseTopPx + childLayout.y
    const heightPx = childLayout.height

    pushBoxRect(
      {
        feature: childFeature,
        topPx,
        height: heightPx,
        inset,
        flatbushIdx,
        labelRowsAbove,
        glyphDefault: repeatSubpartColor(childType),
      },
      ctx,
      collector,
    )

    const displayLabel = subfeatureLabelText(childFeature, ctx.config, ctx.jexl)
    registerSubfeature(
      {
        feature: childFeature,
        parentFeatureId: feature.id(),
        type: childType,
        topPx,
        heightPx,
        labelRowsAbove,
        inset,
        sharesLabelRow: true,
        displayLabel,
      },
      ctx,
      collector,
    )
  }

  emitTopLevelStrandArrow(layout, place, ctx, collector)
}

// Two pinned cuts draw half-height so the stagger between them reads as the
// enzyme's overhang; a single cut draws full-height, because half would imply a
// second cut nothing specified.
function pushCutTicks(
  args: {
    feature: Feature
    topPx: number
    height: number
    flatbushIdx: number
    labelRowsAbove: number
  },
  collector: Collector,
) {
  const {
    feature,
    topPx: baseTopPx,
    height,
    flatbushIdx,
    labelRowsAbove,
  } = args
  const strand = feature.get('strand') ?? 0
  const rawTop: unknown = feature.get('cutSite')
  const rawBottom: unknown = feature.get('cutSiteBottom')
  const topCut = typeof rawTop === 'number' ? rawTop : undefined
  const bottomCut = typeof rawBottom === 'number' ? rawBottom : undefined
  const pushCut = (at: number, y: number, cutHeight: number) => {
    collector.rects.push({
      start: at,
      end: at,
      y,
      height: cutHeight,
      color: CUT_SITE_COLOR,
      colorClass: LITERAL,
      strand,
      flatbushIdx,
      labelRowsAbove,
    })
  }
  if (topCut !== undefined && bottomCut !== undefined) {
    const half = height / 2
    pushCut(topCut, baseTopPx, half)
    pushCut(bottomCut, baseTopPx + half, half)
  } else {
    // Keyed on whichever cut exists, so a feature carrying only `cutSiteBottom`
    // still draws a tick.
    const soleCut = topCut ?? bottomCut
    if (soleCut !== undefined) {
      pushCut(soleCut, baseTopPx, height)
    }
  }
}

function processCrisprGuideLayout(
  layout: FeatureLayout,
  place: GlyphPlacement,
  ctx: RenderContext,
  collector: Collector,
) {
  const { baseTopPx, flatbushIdx, labelRowsAbove } = place
  const { feature, height } = layout
  const strand = feature.get('strand') ?? 0

  pushBoxRect(
    { feature, topPx: baseTopPx, height, flatbushIdx, labelRowsAbove },
    ctx,
    collector,
  )

  const pam = findPamSubfeature(feature)
  if (pam) {
    collector.rects.push({
      start: pam.get('start'),
      end: pam.get('end'),
      y: baseTopPx,
      height,
      color: CRISPR_PAM_COLOR,
      colorClass: LITERAL,
      strand,
      flatbushIdx,
      labelRowsAbove,
    })
    registerSubfeature(
      {
        feature: pam,
        parentFeatureId: place.parentFeature.id(),
        type: 'PAM',
        topPx: baseTopPx,
        heightPx: height,
        labelRowsAbove,
        displayLabel: PAM_LABEL,
      },
      ctx,
      collector,
    )
  }

  pushCutTicks(
    { feature, topPx: baseTopPx, height, flatbushIdx, labelRowsAbove },
    collector,
  )

  emitTopLevelStrandArrow(layout, place, ctx, collector)
}

function emitBox(
  layout: FeatureLayout,
  place: GlyphPlacement,
  ctx: RenderContext,
  collector: Collector,
) {
  const { baseTopPx, flatbushIdx, isRoot, parentFeature, labelRowsAbove } =
    place
  const { feature, height } = layout
  const bySegment = aminoAcidsByFeature(feature, ctx)
  const aminoAcids = bySegment && [...bySegment.values()].flat()
  emitCodonsOrBoxes(
    aminoAcids,
    { feature, topPx: baseTopPx, height, flatbushIdx, labelRowsAbove },
    feature.get('strand') ?? 0,
    ctx,
    collector,
  )
  if (isRoot) {
    emitTopLevelStrandArrow(layout, place, ctx, collector)
  } else {
    registerSubfeature(
      {
        feature,
        parentFeatureId: parentFeature.id(),
        // The raw slot, not featureType(): Box is the glyph a typeless child
        // lands on, and `''` would slip past the context menu's noun fallback.
        type: feature.get('type'),
        topPx: baseTopPx,
        heightPx: height,
        labelRowsAbove,
        // `Box` labels itself, so a leaf child of a gene spends its own `below`
        // row and the parent's `labelRows` already counts it.
        ownsLabelRow: layout.ownsLabelRow,
        inset: isUTR(feature),
        displayLabel: subfeatureLabelText(feature, ctx.config, ctx.jexl),
      },
      ctx,
      collector,
    )
  }
}

// Forwards `place.parentFeature` rather than its own `layout.feature`, so a
// grandchild under a nested container still registers against the record's root
// instead of the intermediate container.
function emitSubfeaturesGlyph(
  layout: FeatureLayout,
  place: GlyphPlacement,
  ctx: RenderContext,
  collector: Collector,
) {
  for (const [ordinal, child] of layout.children.entries()) {
    const mark = place.isRoot ? markCollector(collector) : undefined
    emitGlyph(
      child,
      {
        baseTopPx: place.baseTopPx + child.y,
        labelRowsAbove: place.labelRowsAbove + (child.labelRowsAbove ?? 0),
        flatbushIdx: place.flatbushIdx,
        isRoot: false,
        parentFeature: place.parentFeature,
      },
      ctx,
      collector,
    )
    if (mark) {
      stampChildOrdinal(collector, mark, ordinal)
    }
  }
}

type CollectorMark = ReturnType<typeof markCollector>

function markCollector(collector: Collector) {
  return {
    rects: collector.rects.length,
    lines: collector.lines.length,
    arrows: collector.arrows.length,
    subfeatureInfos: collector.subfeatureInfos.length,
    aminoAcidOverlay: collector.aminoAcidOverlay.length,
  }
}

// Stamps the emitted RANGE rather than threading the ordinal through every
// emitter, which is what makes it hold at depth: a grandchild lands inside its
// root child's range whatever `parentFeatureId` it registers under, and that
// linkage aliases every depth to the root.
function stampChildOrdinal(
  collector: Collector,
  mark: CollectorMark,
  ordinal: number,
) {
  for (let i = mark.rects; i < collector.rects.length; i++) {
    collector.rects[i]!.childOrdinal = ordinal
  }
  for (let i = mark.lines; i < collector.lines.length; i++) {
    collector.lines[i]!.childOrdinal = ordinal
  }
  for (let i = mark.arrows; i < collector.arrows.length; i++) {
    collector.arrows[i]!.childOrdinal = ordinal
  }
  for (
    let i = mark.subfeatureInfos;
    i < collector.subfeatureInfos.length;
    i++
  ) {
    const info = collector.subfeatureInfos[i]!
    info.childOrdinal = ordinal
    const label = collector.floatingLabelsData.get(info.featureId)
    if (label) {
      label.childOrdinal = ordinal
    }
  }
  for (
    let i = mark.aminoAcidOverlay;
    i < collector.aminoAcidOverlay.length;
    i++
  ) {
    collector.aminoAcidOverlay[i]!.childOrdinal = ordinal
  }
}

type GlyphEmitter = (
  layout: FeatureLayout,
  place: GlyphPlacement,
  ctx: RenderContext,
  collector: Collector,
) => void

// Keyed by `GlyphType`, so a new glyph type is a compile error here until it
// names an emitter.
const GLYPH_EMITTERS: Record<GlyphType, GlyphEmitter> = {
  Subfeatures: emitSubfeaturesGlyph,
  ProcessedTranscript: processTranscriptLayout,
  Segments: processTranscriptLayout,
  MatureProteinRegion: processMatureProteinLayout,
  RepeatRegion: processRepeatRegionLayout,
  CrisprGuide: processCrisprGuideLayout,
  Box: emitBox,
}

function emitGlyph(
  layout: FeatureLayout,
  place: GlyphPlacement,
  ctx: RenderContext,
  collector: Collector,
) {
  GLYPH_EMITTERS[layout.glyphType](layout, place, ctx, collector)
}

export function processFeatureRecord(
  layout: FeatureLayout,
  ctx: RenderContext,
  collector: Collector,
) {
  const { feature } = layout
  // A collapsed gene still carries a start/end spanning every hidden transcript,
  // so the label and hit box anchor to what actually drew rather than floating
  // over empty track.
  const drawn = layout.isoformsCollapsed ? layout.children : undefined
  const wholeStart = feature.get('start')
  const wholeEnd = feature.get('end')
  const featureStart = drawn
    ? Math.min(...drawn.map(c => c.feature.get('start')))
    : wholeStart
  const featureEnd = drawn
    ? Math.max(...drawn.map(c => c.feature.get('end')))
    : wholeEnd
  const strand = feature.get('strand') ?? 0

  const { name, description } = readFeatureLabels(ctx.config, feature, ctx.jexl)
  const { nameLabel, descriptionLabel } = createFeatureFloatingLabels({
    name,
    description,
  })

  if (nameLabel || descriptionLabel) {
    collector.floatingLabelsData.set(feature.id(), {
      featureId: feature.id(),
      minX: featureStart,
      maxX: featureEnd,
      topY: 0,
      featureHeight: layout.height,
      labelRows: layout.labelRows,
      nameLabel,
      descriptionLabel,
    })
  }

  const groupKey =
    ctx.readGroupKey === undefined
      ? undefined
      : valueText(ctx.readGroupKey(feature))
  collector.flatbushItems.push({
    kind: 'feature',
    featureId: feature.id(),
    type: feature.get('type'),
    gene: !!ctx.isGeneType?.(featureType(feature)),
    startBp: featureStart,
    endBp: featureEnd,
    wholeSpan:
      featureStart !== wholeStart || featureEnd !== wholeEnd
        ? [wholeStart, wholeEnd]
        : undefined,
    topPx: 0,
    bottomPx: layout.height,
    featureHeightPx: layout.height,
    tooltip: featureTooltip(feature, ctx),
    name,
    description:
      ctx.config.tooltip === DEFAULT_TOOLTIP ? description : undefined,
    strand: strand !== 0 ? strand : undefined,
    hideArrow: ctx.config.hideArrows ? true : undefined,
    groupKey,
    // A standalone transcript registers no SubfeatureInfo, so its exon bounds
    // ride here instead.
    transcript: transcriptCoords(layout),
    collapsibleIntrons: collapsibleIntronsOf(feature),
    // Fade eligibility, per feature — the per-rect decision is layout's alone.
    densityFade: layout.glyphType === 'Box',
    labelRows: layout.labelRows,
    isoformStack: layout.isoformStack,
  })
  const flatbushIdx = collector.flatbushItems.length - 1

  collector.colorKey?.enterRecord({
    strand: strand !== 0 ? strand : undefined,
    groupKey,
  })

  emitGlyph(
    layout,
    {
      baseTopPx: 0,
      labelRowsAbove: 0,
      flatbushIdx,
      isRoot: true,
      parentFeature: feature,
    },
    ctx,
    collector,
  )
}
