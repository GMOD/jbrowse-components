import { featureType, getSubfeatures, isCDS } from '../util.ts'
import { layoutBox } from './box.ts'
import { layoutCrisprGuide } from './crisprGuide.ts'
import { hasCDSSubfeature, hasContainerChildren } from './glyphUtils.ts'
import {
  isPolyprotein,
  layoutMatureProteinRegion,
  stacksProteins,
} from './matureProteinRegion.ts'
import { layoutProcessedTranscript } from './processed.ts'
import { isRepeatRegion, layoutRepeatRegion } from './repeatRegion.ts'
import { layoutSegments } from './segments.ts'
import { layoutSubfeatures } from './subfeatures.ts'

import type { DisplayConfig } from '../renderConfig.ts'
import type { FeatureLayout, LayoutArgs } from '../types.ts'
import type { Feature } from '@jbrowse/core/util'

// Keyed lowercase, so the lookup below matches whatever casing the file used.
const TYPE_GLYPHS: Record<string, (args: LayoutArgs) => FeatureLayout> = {
  guide_rna: layoutCrisprGuide,
  motif: layoutCrisprGuide,
}

// A per-type record of layout and emit was declined: precedence is a statement
// between glyphs, and `glyphs/` imports no rendering code.
export function findGlyph(
  feature: Feature,
  config: DisplayConfig,
  isTopLevel?: boolean,
): (args: LayoutArgs) => FeatureLayout {
  isTopLevel ??= !feature.parent?.()
  const type = featureType(feature)
  const subfeatures = getSubfeatures(feature)

  const typeGlyph = TYPE_GLYPHS[type.toLowerCase()]
  if (typeGlyph) {
    return typeGlyph
  }
  // A frameshift polyprotein's CDS carries a CDS segment per reading frame
  // beside its cleavage products, and still draws the products. A CDS whose
  // rows are only CDS is a discontinuous one, drawn below as a transcript.
  if (isPolyprotein(feature)) {
    return layoutMatureProteinRegion
  }
  if (isCDS(feature) && !hasCDSSubfeature(feature)) {
    return layoutBox
  }
  if (subfeatures.length > 0) {
    const { containerTypes } = config

    // Deliberately NOT gated on isTopLevel, unlike the heuristics below: the
    // same shape appears a level deeper as gene → mRNA → CDS → mat_peptide, and
    // dispatch recurses only through layoutSubfeatures — so a top-level-only
    // test drops every cleavage product to a flat CDS box, and draws the introns
    // of an operon's gene as coding where the gene stacks its proteins.
    if (subfeatures.some(isPolyprotein) || stacksProteins(feature)) {
      return layoutSubfeatures
    }

    // Checked before the shapes below: a repeat_region matches none of the
    // transcript/container heuristics and would fall through to Segments.
    if (isTopLevel && isRepeatRegion(feature)) {
      return layoutRepeatRegion
    }

    // Container shapes are chosen structurally; `containerTypes` is the one
    // explicit override. `featureAdmission` lowercases the same slot, so a
    // case-sensitive test here would let the `geneLike` filter field admit a feature the
    // dispatch then refuses to stack.
    if (
      isTopLevel &&
      (containerTypes.some(t => t.toLowerCase() === type.toLowerCase()) ||
        hasContainerChildren(feature))
    ) {
      return layoutSubfeatures
    }
    if (hasCDSSubfeature(feature)) {
      return layoutProcessedTranscript
    }
    return layoutSegments
  }
  return layoutBox
}

/**
 * The features whose glyph draws codons, which are the ones the worker
 * translates: walking the dispatch itself keeps a box from asking for a
 * peptide nobody fetched.
 */
export function peptideTargets(
  feature: Feature,
  config: DisplayConfig,
  isTopLevel?: boolean,
): Feature[] {
  const glyph = findGlyph(feature, config, isTopLevel)
  if (
    glyph === layoutProcessedTranscript ||
    glyph === layoutMatureProteinRegion ||
    (glyph === layoutBox && isCDS(feature))
  ) {
    return [feature]
  }
  return glyph === layoutSubfeatures
    ? getSubfeatures(feature).flatMap(sub => peptideTargets(sub, config, false))
    : []
}
