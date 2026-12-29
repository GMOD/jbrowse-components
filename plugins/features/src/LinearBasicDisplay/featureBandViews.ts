import { sameAsLast } from '@jbrowse/display-kit/stableIdentityComputed'
import { createEncodeMemo } from '@jbrowse/render-core/encodeMemo'
import { observable } from 'mobx'

import { scaleLaidOutData, unplaceBelow } from './applyLayout.ts'
import { indexById } from './baseModelHelpers.ts'
import {
  buildFeatureFlatbushIndex,
  buildSubfeatureFlatbushIndex,
} from './components/hitTesting.ts'
import { FIT_DENSITY_COLLAPSE_DEPTH } from './densityCollapse.ts'
import { featureGroupSections } from './facet.ts'
import { buildRegionInstanceIndex } from './featureHighlightInk.ts'
import {
  MAX_KEPT_NAME_CANDIDATES,
  MIN_FIT_BOX_PX,
  fitLadderRungs,
  genesOnlyFactors,
  keepNamesThatFit,
  labeledBodyFloorScale,
  renderedLabelContext,
  resolveFitLadder,
  solveBodyScale,
  solveIsoformCount,
  solveLabelRoomFactor,
  solveLabelRoomFactors,
  squeezeFloorScale,
} from './fitLadder.ts'
import { fitDrops, fitLadderNote, labelFitHints } from './fitNotes.ts'
import { maxIsoformCount } from './isoformTrim.ts'
import { namedFeatureIsGene, namedLabelTiers } from './labelReservation.ts'
import {
  createContentHeightProbe,
  createIncrementalLayout,
  createIsoformCountProbe,
  createPackHeightCache,
  createPackHeightProbe,
} from './layout.ts'
import {
  createMembershipMemo,
  foldsNames,
  holdsBelowLabelRow,
  holdsDescription,
  keepsAnyName,
  maxDrawnBoxHeight,
  minDrawnBoxHeight,
} from './layoutQueries.ts'
import { isPlacedRow } from './rowPlacement.ts'

import type {
  FeatureDataResult,
  LabelKinds,
} from '../RenderFeatureDataRPC/rpcTypes.ts'
import type { FlatbushRegionIndexes } from './components/hitTesting.ts'
import type { LabelPlacementContext } from './components/labelPositioning.ts'
import type { FeatureFacet, FeatureGroupSection } from './facet.ts'
import type { RegionInstanceIndex } from './featureHighlightInk.ts'
import type { FitRung, FitStage, LabelReservation } from './fitLadder.ts'
import type { IncrementalLayout, PackHeightCache } from './layout.ts'
import type {
  IsoformCountFreeInputs,
  LabelRoomFactorFreeInputs,
  LabelRoomFactors,
  LayoutInputs,
  LayoutRegionData,
} from './layoutInputs.ts'

export const EMPTY_LAID_OUT_DATA = new Map<number, FeatureDataResult>()

const BODIES_RESERVATION: LabelReservation = {
  showLabels: false,
  showDescriptions: false,
  dropBelowLabelRows: false,
}

const BARE_RESERVATION: LabelReservation = {
  showLabels: false,
  showDescriptions: false,
  dropBelowLabelRows: true,
}

// Structural, so a host that is not a LinearBasicDisplay (the variant
// display's records band, the R export) carries the band without importing a
// model type.
export interface FeatureBandHost {
  rpcDataMap: ReadonlyMap<number, LayoutRegionData>
  layoutReady: boolean
  // Whether `rpcDataMap` covers what is on screen.
  viewportWithinLoadedData: boolean
  // `expandedGeneIds` is Required, not merely picked: every rung spreads
  // these inputs, and a host that could omit it re-collapses the gene the
  // user opened at the `full` rung. `sectionHeadPx` too, since the band lays
  // its sections out with the chip row the packer reserved: left to the
  // packer's default, the two could part.
  layoutInputs: Pick<
    LayoutInputs,
    | 'bpPerPx'
    | 'compactness'
    | 'collapsed'
    | 'pinnedFeatureIds'
    | 'facet'
    | 'hiddenGroupKeys'
    | 'geneNamesOnly'
  > &
    Required<Pick<LayoutInputs, 'expandedGeneIds' | 'sectionHeadPx'>>
  showLabels: boolean
  effectiveShowDescriptions: boolean
  facet: FeatureFacet | undefined
  fitMeasureFeatureIds: ReadonlySet<string> | undefined
  fitHeightToDisplay: boolean
  autoHeight: boolean
  showsEveryIsoform: boolean
  reservesBelowLabelRows: boolean
  fitTargetHeight: number
  labelFontSize: number
  // Past the ladder's last rung, leave unplaced what overflows
  // `fitTargetHeight` rather than squeeze the stack into it.
  hidesOverflow: boolean
  showGeneBars?: boolean
}

interface HitIndexSource {
  laidOutDataMap: ReadonlyMap<number, FeatureDataResult>
}

// `bpPerPx` is the layout's, the throttled `coarseBpPerPx` the rows were
// packed at. Per region, since the incremental layout keeps an unchanged
// region's object and a Flatbush rebuild costs a Hilbert sort.
function createHitIndexes(self: FeatureBandHost, band: HitIndexSource) {
  const sameInputs = sameAsLast<{ bpPerPx: number }>()
  return {
    flatbush: createEncodeMemo(
      () => band.laidOutDataMap,
      () => sameInputs({ bpPerPx: self.layoutInputs.bpPerPx }),
      (data, { bpPerPx }): FlatbushRegionIndexes => ({
        feature: buildFeatureFlatbushIndex(data.flatbushItems, bpPerPx),
        subfeature: buildSubfeatureFlatbushIndex(data.subfeatureInfos),
      }),
    ),
    instances: createEncodeMemo(
      () => band.laidOutDataMap,
      undefined,
      data => buildRegionInstanceIndex(data),
    ),
  }
}

/**
 * The feature pipeline from fetched regions to what a band draws and picks:
 * the fit ladder, the kept stack, the labels it reserved, its sections, its
 * id lookups and its hit indexes. LinearBasicDisplay mixes it into its views;
 * the variant display's records band hosts it on a plain object, the tables
 * export on `FeatureStaticHost`.
 */
export function featureBandViews(self: FeatureBandHost) {
  // One memo per reservation config, since an instance caches one config at a
  // time. Closure state, so MobX sees neither the memos nor their caches.
  const covered = () => self.viewportWithinLoadedData
  const incrementalLayout = createIncrementalLayout({ covered })
  const incrementalLayoutLabelsOnly = createIncrementalLayout({ covered })
  const incrementalLayoutBodiesOnly = createIncrementalLayout({ covered })
  // Unseeded where the rung's knob is chosen by measuring unseeded candidate
  // packs, and the commit has to match what was measured.
  const incrementalLayoutDecimated = createIncrementalLayout({
    seedPriorRows: false,
  })
  // The kept-name stack is a second config of that rung, committed right after
  // the solved factors' stack is asked whether it keeps a name; sharing one
  // instance, each would evict the other on every solve.
  const incrementalLayoutKeptNames = createIncrementalLayout({
    seedPriorRows: false,
  })
  const sameKeptNames = createMembershipMemo()
  const incrementalLayoutIsoforms = createIncrementalLayout({
    seedPriorRows: false,
  })
  const incrementalLayoutThinned = createIncrementalLayout({
    seedPriorRows: false,
  })
  const incrementalLayoutDescriptions = createIncrementalLayout({
    seedPriorRows: false,
  })
  const packHeightsDescriptions = createPackHeightCache()
  const incrementalLayoutBare = createIncrementalLayout({ covered })
  const packHeightsIsoforms = createPackHeightCache()
  const packHeightsThinned = createPackHeightCache()
  const packHeightsDecimated = createPackHeightCache()
  // A settle or a track resize re-resolves the fit stage onto the same
  // layout, scale and cut, and fresh clones would re-index and re-upload every
  // region.
  let drawn:
    | {
        layout: ReadonlyMap<number, FeatureDataResult>
        scale: number
        facet: FeatureFacet | undefined
        hideBelowPx: number | undefined
        out: ReadonlyMap<number, FeatureDataResult>
      }
    | undefined
  // A settle re-resolves the fit stage onto the same labels, and a fresh
  // context would re-run every label layer and ink reading it.
  const sameLabels = sameAsLast<LabelPlacementContext>()
  // Built on the first read, off the band as hosted: an MST node or a MobX
  // observable, which the memos must read through to see its computeds.
  let hitIndexes: ReturnType<typeof createHitIndexes> | undefined
  // A rung the ladder stops reaching would otherwise keep its cloned layout
  // and the raw regions it was packed from alive, so each solve empties what
  // this mode cannot reach and drops what the store has since evicted from the
  // rest.
  const releaseUnreachedMemos = () => {
    const live = self.rpcDataMap
    if (!self.fitHeightToDisplay) {
      incrementalLayoutLabelsOnly.clear()
      incrementalLayoutDescriptions.clear()
      packHeightsDescriptions.clear()
      incrementalLayoutDecimated.clear()
      incrementalLayoutKeptNames.clear()
      incrementalLayoutThinned.clear()
      incrementalLayoutBodiesOnly.clear()
      incrementalLayoutBare.clear()
      packHeightsThinned.clear()
      packHeightsDecimated.clear()
    }
    if (self.autoHeight || self.showsEveryIsoform) {
      incrementalLayoutIsoforms.clear()
      packHeightsIsoforms.clear()
    }
    for (const memo of [
      incrementalLayout,
      incrementalLayoutLabelsOnly,
      incrementalLayoutDescriptions,
      packHeightsDescriptions,
      incrementalLayoutBodiesOnly,
      incrementalLayoutDecimated,
      incrementalLayoutKeptNames,
      incrementalLayoutIsoforms,
      incrementalLayoutThinned,
      incrementalLayoutBare,
      packHeightsIsoforms,
      packHeightsThinned,
      packHeightsDecimated,
    ]) {
      memo.prune(live)
    }
  }
  return {
    /**
     * #method
     * One fit-escalation candidate: the stack packed with the given label
     * reservation, via that config's own memo instance so each keeps stable
     * references across renders.
     */
    fitLayoutAt(
      memo: IncrementalLayout,
      reserved: LabelReservation,
    ): Map<number, FeatureDataResult> {
      return self.layoutReady
        ? memo(self.rpcDataMap, { ...self.layoutInputs, ...reserved })
        : EMPTY_LAID_OUT_DATA
    },
    /**
     * #getter
     * What the `full` rung reserves: the names and descriptions the settings
     * ask for.
     */
    get fullReservation(): LabelReservation {
      return {
        showLabels: self.showLabels,
        showDescriptions: self.effectiveShowDescriptions,
        dropBelowLabelRows: false,
      }
    },
    /**
     * #getter
     * The `labels` and `decimated` rungs' reservation: names kept,
     * descriptions dropped.
     */
    get labelsReservation(): LabelReservation {
      return {
        showLabels: self.showLabels,
        showDescriptions: false,
        dropBelowLabelRows: false,
      }
    },
    /**
     * #getter
     * The `isoforms` rung's reservation: the `labels` rung's when fitting to
     * the display, else the `full` rung's.
     */
    get isoformsReservation(): LabelReservation {
      return self.fitHeightToDisplay
        ? this.labelsReservation
        : this.fullReservation
    },
    /**
     * #method
     * The `decimated` rung's layout inputs minus the whitespace factor, with
     * the bodies at `floor`.
     */
    decimatedInputsAt(floor: number): LabelRoomFactorFreeInputs {
      return {
        ...self.layoutInputs,
        ...this.labelsReservation,
        labelDecimation: 'fitWidth',
        // The rungs below `isoforms` inherit the count that rung failed at:
        // every isoform goes before any name does.
        maxIsoformsPerGene: this.fitIsoformCount,
        // The factor is solved with the bodies at their floor, so no name
        // goes while a body could still give up height instead.
        bodyScale: floor,
        densityCollapseDepth: this.fitFoldDepth,
      }
    },
    /**
     * #getter
     * The depth the rungs below `thinned` fold sub-pixel piles at, so a pile
     * gives up its rows before the gene names do. Read over the fetched
     * regions rather than the screen, so a pan cannot flip it. A track naming
     * no gene keeps ADR-037's bar: its names are records, not landmarks.
     */
    get fitFoldDepth() {
      return self.showLabels && namedLabelTiers(self.rpcDataMap.values()).gene
        ? FIT_DENSITY_COLLAPSE_DEPTH
        : undefined
    },
    /**
     * #getter
     * Which of the decimation's two name tiers hold an on-screen name.
     */
    get fitNameTiers() {
      const tiers = namedLabelTiers(
        self.rpcDataMap.values(),
        self.fitMeasureFeatureIds,
      )
      return self.layoutInputs.geneNamesOnly
        ? { ...tiers, other: false }
        : tiers
    },
    /**
     * #getter
     * The floor gene names are solved at: the squeeze floor `bodies` would
     * draw down to, since a gene name is a landmark worth a shorter body,
     * except on a host that hides overflow and never squeezes.
     */
    get fitGeneNameFloor() {
      return self.hidesOverflow
        ? this.fitLabeledBodyFloor
        : Math.min(this.fitMinScale, this.fitLabeledBodyFloor)
    },
    /**
     * #method
     * The floor the `decimated` stack at `factors` packs down to: the
     * labelled floor while any name other than a gene's is kept, else the
     * gene names' floor.
     */
    decimatedFloor(factors: LabelRoomFactors) {
      const { gene, other } = this.fitNameTiers
      return gene && !(other && factors.labelRoomFactor < Infinity)
        ? this.fitGeneNameFloor
        : this.fitLabeledBodyFloor
    },
    /**
     * #method
     * Layout inputs for the `decimated` rung at one pair of whitespace
     * factors.
     */
    decimatedLayoutInputs(factors: LabelRoomFactors): LayoutInputs {
      return {
        ...this.decimatedInputsAt(this.decimatedFloor(factors)),
        ...factors,
      }
    },
    /**
     * #method
     * Measures the `decimated` stack's height at any whitespace factor with
     * the bodies at `floor`, against the features the ladder measures its
     * rungs with — so the factor the solve picks is judged on the same stack
     * the rung is then kept or rejected on.
     */
    decimatedHeightProbeAt(floor: number) {
      return createContentHeightProbe(
        self.rpcDataMap,
        this.decimatedInputsAt(floor),
        self.fitMeasureFeatureIds,
        packHeightsDecimated,
      )
    },
    /**
     * #method
     * The whitespace factors the `decimated` rung commits at: gene names
     * first, over bodies at their own floor, then the rest beside them over
     * bodies at the labelled floor, each the smallest whose packed stack fits
     * `trackHeight` (smallest = most names kept), or undefined when even the
     * most aggressive decimation overflows.
     */
    solveLabelRoomFactors(trackHeight: number) {
      return solveLabelRoomFactors(
        this.decimatedHeightProbeAt(this.fitLabeledBodyFloor),
        trackHeight,
        this.fitNameTiers,
        this.decimatedHeightProbeAt(this.fitGeneNameFloor),
      )
    },
    /**
     * #getter
     * The `isoforms` rung's layout inputs minus the count itself, typed
     * without it so the solve's shared preparation provably cannot depend on
     * it. Fit mode solves the count over bodies at their floor, so rows
     * squash before any is cut: the labelled floor under text, the squeeze
     * floor with none. A fixed height keeps its bodies.
     */
    get isoformsBaseInputs(): IsoformCountFreeInputs {
      return {
        ...self.layoutInputs,
        ...this.isoformsReservation,
        bodyScale: self.fitHeightToDisplay
          ? this.fitKeepsLabelText
            ? this.fitLabeledBodyFloor
            : this.fitMinScale
          : undefined,
      }
    },
    /**
     * #getter
     * Whether the rungs down to `thinned` draw text at its font size, names or
     * `below` subfeature labels, which keeps bodies at the labelled floor.
     */
    get fitKeepsLabelText() {
      return self.showLabels || self.reservesBelowLabelRows
    },
    /**
     * #getter
     * The body scale the `isoforms` rung commits at: the largest, down to the
     * floor its count was solved at, whose stack of that count fits.
     */
    get fitIsoformBodyScale() {
      const maxIsoformsPerGene = this.fitIsoformCount
      const floor = this.isoformsBaseInputs.bodyScale
      return maxIsoformsPerGene === undefined || floor === undefined
        ? undefined
        : (solveBodyScale(
            this.bodyScaleHeightProbe(packHeightsIsoforms, {
              ...this.isoformsBaseInputs,
              maxIsoformsPerGene,
            }),
            self.fitTargetHeight,
            floor,
          ) ?? floor)
    },
    /**
     * #getter
     * Measures the `isoforms` rung's stack height at any isoform count,
     * against the features the ladder measures its rungs with.
     */
    get isoformsHeightProbe(): (maxIsoforms: number) => number {
      return createIsoformCountProbe(
        self.rpcDataMap,
        this.isoformsBaseInputs,
        self.fitMeasureFeatureIds,
        packHeightsIsoforms,
      )
    },
    /**
     * #getter
     * The most isoforms any trimmable gene on screen has — the top of the
     * solve's bracket, and the count above which a trim can take nothing
     * away.
     */
    get maxIsoformsOnScreen() {
      return maxIsoformCount(
        self.rpcDataMap.values(),
        self.fitMeasureFeatureIds,
        self.layoutInputs.expandedGeneIds,
      )
    },
    /**
     * #getter
     * The isoform count the `isoforms` rung commits at: the largest whose
     * names-kept stack fits `fitTargetHeight`, so the most transcripts are
     * kept without giving up a name.
     */
    get fitIsoformCount(): number | undefined {
      return self.layoutReady && !self.autoHeight && !self.showsEveryIsoform
        ? solveIsoformCount(
            this.isoformsHeightProbe,
            self.fitTargetHeight,
            this.maxIsoformsOnScreen,
            self.fitHeightToDisplay ? 1 : undefined,
          )
        : undefined
    },
    /**
     * #getter
     * The `isoforms` stack: every gene trimmed to `fitIsoformCount`
     * transcripts, names intact, bodies grown back to `fitIsoformBodyScale`.
     */
    get fitIsoformsSolved(): Map<number, FeatureDataResult> {
      const maxIsoformsPerGene = this.fitIsoformCount
      if (maxIsoformsPerGene === undefined) {
        return self.fitHeightToDisplay
          ? this.fitLabelsOnlyLayout
          : this.baseLaidOutDataMap
      }
      return incrementalLayoutIsoforms(self.rpcDataMap, {
        ...this.isoformsBaseInputs,
        maxIsoformsPerGene,
        bodyScale: this.fitIsoformBodyScale,
      })
    },
    /**
     * #getter
     * The `thinned` rung's layout inputs minus the body scale: every name,
     * no descriptions, the `isoforms` rung's count.
     */
    get thinnedBaseInputs(): LabelRoomFactorFreeInputs {
      return {
        ...self.layoutInputs,
        ...this.labelsReservation,
        maxIsoformsPerGene: this.fitIsoformCount,
      }
    },
    /**
     * #method
     * Measures a labelled stack's height at any body scale, every scale
     * over one prep.
     */
    bodyScaleHeightProbe(
      cache: PackHeightCache,
      inputs: LabelRoomFactorFreeInputs,
      factors?: LabelRoomFactors,
    ): (bodyScale: number) => number {
      const heightAt = createPackHeightProbe(
        self.rpcDataMap,
        inputs,
        self.fitMeasureFeatureIds,
        cache,
      )
      return bodyScale =>
        heightAt({
          bodyScale,
          maxIsoformsPerGene: inputs.maxIsoformsPerGene,
          labelRoomFactor: factors?.labelRoomFactor,
          geneLabelRoomFactor: factors?.geneLabelRoomFactor,
          keptNameIds: factors?.keptNameIds,
          descriptionRoomFactor: undefined,
        })
    },
    /**
     * #getter
     * The smallest body scale the labelled rungs may pack at: the tallest
     * body stays `LABELED_BODY_TO_FONT_RATIO` of the label font, and the
     * shortest stays drawn.
     */
    get fitLabeledBodyFloor() {
      return labeledBodyFloorScale(
        maxDrawnBoxHeight(this.baseLaidOutDataMap, self.fitMeasureFeatureIds),
        this.fitSmallestBoxPx,
        self.labelFontSize,
      )
    },
    /**
     * #getter
     * The body scale the `thinned` rung commits at: the largest whose
     * stack, every name and subfeature label kept, fits `fitTargetHeight`,
     * or undefined when no text draws or even the floor overflows.
     */
    get fitBodyScale(): number | undefined {
      if (!self.layoutReady || !this.fitKeepsLabelText) {
        return undefined
      }
      return solveBodyScale(
        this.bodyScaleHeightProbe(packHeightsThinned, this.thinnedBaseInputs),
        self.fitTargetHeight,
        this.fitLabeledBodyFloor,
      )
    },
    /**
     * #getter
     * The `thinned` stack: every name at its font size over bodies shortened
     * to `fitBodyScale`.
     */
    get fitThinnedSolved(): Map<number, FeatureDataResult> {
      const bodyScale = this.fitBodyScale
      // Falls back to a stack the ladder already rejected, so it moves on.
      return bodyScale === undefined
        ? this.fitIsoformsSolved
        : incrementalLayoutThinned(self.rpcDataMap, {
            ...this.thinnedBaseInputs,
            bodyScale,
          })
    },
    /**
     * #getter
     * Full reservation (names + descriptions): rendered at fit stage `full`
     * and in non-fit modes, and the first stack `fitStage` probes.
     */
    get baseLaidOutDataMap(): Map<number, FeatureDataResult> {
      return this.fitLayoutAt(incrementalLayout, this.fullReservation)
    },
    /**
     * #getter
     * The whitespace factor the `descriptions` rung commits at: the smallest
     * from 1 up whose stack fits, so the most descriptions stay.
     */
    get fitDescriptionFactor(): number | undefined {
      if (!self.layoutReady || !this.wantedLabelKinds.description) {
        return undefined
      }
      const heightAt = createPackHeightProbe(
        self.rpcDataMap,
        { ...self.layoutInputs, ...this.fullReservation },
        self.fitMeasureFeatureIds,
        packHeightsDescriptions,
      )
      const solved = solveLabelRoomFactor(
        descriptionRoomFactor =>
          heightAt({
            descriptionRoomFactor,
            bodyScale: undefined,
            maxIsoformsPerGene: undefined,
            labelRoomFactor: undefined,
            geneLabelRoomFactor: undefined,
            keptNameIds: undefined,
          }),
        self.fitTargetHeight,
      )
      // below 1 a description runs past the next feature and pushes it down a row
      return solved === undefined ? undefined : Math.max(1, solved)
    },
    /**
     * #getter
     * The `descriptions` stack: every name, and the descriptions with the
     * most room.
     */
    get fitDescriptionsLayout(): Map<number, FeatureDataResult> {
      const descriptionRoomFactor = this.fitDescriptionFactor
      if (descriptionRoomFactor === undefined) {
        return this.baseLaidOutDataMap
      }
      const layout = incrementalLayoutDescriptions(self.rpcDataMap, {
        ...self.layoutInputs,
        ...this.fullReservation,
        descriptionRoomFactor,
      })
      // With no description left it is the `labels` stack under the wrong
      // name, so it hands back the stack the ladder already rejected.
      return holdsDescription(layout, self.fitMeasureFeatureIds)
        ? layout
        : this.baseLaidOutDataMap
    },
    /**
     * #getter
     * Names reserved, descriptions dropped — the `labels` stage's stack.
     */
    get fitLabelsOnlyLayout(): Map<number, FeatureDataResult> {
      return self.effectiveShowDescriptions
        ? this.fitLayoutAt(incrementalLayoutLabelsOnly, this.labelsReservation)
        : this.baseLaidOutDataMap
    },
    /**
     * #getter
     * The whitespace factors the `decimated` rung commits at: the smallest
     * whose packed stack fits `fitTargetHeight`, so the most names are kept.
     * When those keep no name, or no factor fits, the names that fit anyway
     * ride along as `keptNameIds`.
     */
    get fitDecimatedFactors(): LabelRoomFactors | undefined {
      // Memoized so `rowGeometrySignature` reads the same answer the rung
      // packed at without a second bisection.
      const ready = self.layoutReady && self.showLabels
      const solved = ready
        ? this.solveLabelRoomFactors(self.fitTargetHeight)
        : undefined
      const unnamed = solved ?? { labelRoomFactor: Infinity }
      const keepsNoName =
        ready &&
        (solved === undefined
          ? this.decimatedHeightProbeAt(this.decimatedFloor(unnamed))(
              Infinity,
              Infinity,
            ) <= self.fitTargetHeight
          : !this.keepsOnScreenName(solved))
      const withKept = keepsNoName ? this.withKeptNames(unnamed) : undefined
      // Names off screen cost no measured height, so the other tier can solve
      // to a factor keeping none on screen, and past the candidate cap the
      // fallback keeps none; the gene names alone may still keep some.
      const genesOnly =
        keepsNoName && !withKept ? genesOnlyFactors(solved) : undefined
      const fromGenes =
        genesOnly &&
        (this.keepsOnScreenName(genesOnly)
          ? genesOnly
          : this.withKeptNames(genesOnly))
      return withKept ?? fromGenes ?? solved
    },
    /**
     * #method
     * Whether the `decimated` stack at `factors` keeps an on-screen name.
     */
    keepsOnScreenName(factors: LabelRoomFactors) {
      return keepsAnyName(
        this.decimatedLayoutAt(factors),
        self.fitMeasureFeatureIds,
      )
    },
    /**
     * #method
     * `factors` with the names that fit anyway riding along as
     * `keptNameIds`, or undefined when none does: an empty set would repack
     * the stack the ladder is about to reject. Kept by membership, since the
     * layout memo compares inputs by reference and a fresh set of the same
     * names would repack.
     */
    withKeptNames(factors: LabelRoomFactors) {
      const keptNameIds = this.namesThatFit(factors)
      return keptNameIds.size
        ? { ...factors, keptNameIds: sameKeptNames(keptNameIds) }
        : undefined
    },
    /**
     * #method
     * The names among the on-screen ones, genes first, whose stack still
     * fits at the floor `factors` pack down to, with `factors` dropping the
     * rest, and only gene names below the labelled floor; none past
     * `MAX_KEPT_NAME_CANDIDATES` on screen, where the pick would be arbitrary
     * and change with every pan.
     */
    namesThatFit(factors: LabelRoomFactors) {
      const floor = this.decimatedFloor(factors)
      const geneNamesOnly =
        self.layoutInputs.geneNamesOnly || floor < this.fitLabeledBodyFloor
      const candidates = [
        ...namedFeatureIsGene(
          self.rpcDataMap.values(),
          self.fitMeasureFeatureIds,
        ),
      ]
        .filter(([, gene]) => gene || !geneNamesOnly)
        .sort(([, a], [, b]) => Number(b) - Number(a))
        .map(([id]) => id)
      return candidates.length <= MAX_KEPT_NAME_CANDIDATES
        ? keepNamesThatFit(
            candidates,
            keptNameIds =>
              this.bodyScaleHeightProbe(
                packHeightsDecimated,
                this.decimatedInputsAt(floor),
                { ...factors, keptNameIds },
              )(floor) <= self.fitTargetHeight,
          )
        : new Set<string>()
    },
    /**
     * #method
     * The `decimated` stack at `factors`, its bodies grown back into
     * whatever height the dropped names freed.
     */
    decimatedLayoutAt(factors: LabelRoomFactors) {
      // Probe and commit must pack identically, hence the unseeded memos;
      // seeding this rung from the `labels` stack was tried and moved zero
      // rows.
      const memo = factors.keptNameIds
        ? incrementalLayoutKeptNames
        : incrementalLayoutDecimated
      return memo(self.rpcDataMap, {
        ...this.decimatedLayoutInputs(factors),
        bodyScale: this.decimatedBodyScale(factors),
      })
    },
    /**
     * #getter
     * The `decimated` stack: names kept only on features with at least
     * their tier's `fitDecimatedFactors ×` their label width in neighbour
     * whitespace (plus pinned/highlighted, always).
     */
    get fitDecimatedSolved(): Map<number, FeatureDataResult> {
      const factors = this.fitDecimatedFactors
      // Falls back to the `isoforms` stack, not `labels`: this rung is below
      // that one, and falling past its trim packs a stack the ladder already
      // rejected.
      if (factors === undefined) {
        return this.fitIsoformsSolved
      }
      const layout = this.decimatedLayoutAt(factors)
      // With no name left it is the `bodies` stack under the wrong name.
      return keepsAnyName(layout, self.fitMeasureFeatureIds)
        ? layout
        : this.fitIsoformsSolved
    },
    /**
     * #method
     * The largest body scale, down to the floor `factors` pack down to,
     * whose stack with the names `factors` keep fits `fitTargetHeight`.
     */
    decimatedBodyScale(factors: LabelRoomFactors) {
      const floor = this.decimatedFloor(factors)
      return (
        solveBodyScale(
          this.bodyScaleHeightProbe(
            packHeightsDecimated,
            this.decimatedInputsAt(floor),
            factors,
          ),
          self.fitTargetHeight,
          floor,
        ) ?? floor
      )
    },
    /**
     * #getter
     * The body scale the `decimated` rung commits at.
     */
    get fitDecimatedBodyScale(): number | undefined {
      const factors = this.fitDecimatedFactors
      return factors === undefined
        ? undefined
        : this.decimatedBodyScale(factors)
    },
    get fitBodiesOnlyLayout(): Map<number, FeatureDataResult> {
      const maxIsoformsPerGene = this.fitIsoformCount
      // Shared by reference only while there is no trim to apply, or the
      // reuse drops it; with no names there is no fold either.
      return self.showLabels || maxIsoformsPerGene !== undefined
        ? incrementalLayoutBodiesOnly(self.rpcDataMap, {
            ...self.layoutInputs,
            ...BODIES_RESERVATION,
            maxIsoformsPerGene,
            densityCollapseDepth: this.fitFoldDepth,
          })
        : this.fitLabelsOnlyLayout
    },
    /**
     * #getter
     * The `bare` stack: `bodies` with the `below` subfeature-label rows spent
     * at zero height, so the last reduction before a squeeze gives back rows
     * whose text the squeeze was about to hide anyway.
     */
    get fitBareLayout(): Map<number, FeatureDataResult> {
      return incrementalLayoutBare(self.rpcDataMap, {
        ...self.layoutInputs,
        ...BARE_RESERVATION,
        maxIsoformsPerGene: this.fitIsoformCount,
        densityCollapseDepth: this.fitFoldDepth,
      })
    },
    /**
     * #getter
     * The shortest box the layout draws on screen, read off the layout rather
     * than `mark.height`, which some boxes draw short of: a UTR or a repeat's
     * internal body at `INSET_HEIGHT_FRACTION` of its row, a cleavage product
     * padded inside its row.
     */
    get fitSmallestBoxPx() {
      return minDrawnBoxHeight(
        this.baseLaidOutDataMap,
        self.fitMeasureFeatureIds,
      )
    },
    /**
     * #getter
     * Floor on the fit squeeze: the smallest vertical scale that still leaves
     * every drawn box at least `MIN_FIT_BOX_PX` tall.
     */
    get fitMinScale() {
      return squeezeFloorScale(this.fitSmallestBoxPx, MIN_FIT_BOX_PX)
    },
    /**
     * #getter
     * The resolved fit outcome — which reservation `level` survived, its
     * unscaled `layout`, and the vertical `scale` to fill the track — bundled
     * so the three can never disagree.
     */
    get fitStage(): FitStage {
      const base = this.baseLaidOutDataMap
      const fit = self.fitHeightToDisplay
      // Non-fit mode routes through `resolveFitLadder` too, with minScale =
      // 1, so FitStage is assembled in one place.
      const trimmed = () => this.fitIsoformCount
      const full = {
        level: 'full',
        reserved: this.fullReservation,
        layout: () => base,
      } satisfies FitRung
      // "All transcripts" leaves no isoform rung rather than one that trims
      // nothing: as the last rung of the fixed ladder it would report `level:
      // 'isoforms'` over a stack every transcript survived.
      const isoformRung = self.showsEveryIsoform
        ? []
        : [
            {
              level: 'isoforms',
              reserved: this.isoformsReservation,
              layout: () => this.fitIsoformsSolved,
              maxIsoforms: trimmed,
              bodyScale: () => this.fitIsoformBodyScale ?? 1,
            } satisfies FitRung,
          ]
      // Only where the settings reserve `below` rows, or the rung packs a
      // byte-identical copy of `bodies` and reports a reduction that reduced
      // nothing.
      const bareRung = self.reservesBelowLabelRows
        ? [
            {
              level: 'bare',
              reserved: BARE_RESERVATION,
              layout: () => this.fitBareLayout,
              maxIsoforms: trimmed,
            } satisfies FitRung,
          ]
        : []
      const stage = resolveFitLadder(
        fit
          ? fitLadderRungs({
              full: [full],
              descriptions: [
                {
                  level: 'descriptions',
                  reserved: this.fullReservation,
                  layout: () => this.fitDescriptionsLayout,
                },
              ],
              labels: [
                {
                  level: 'labels',
                  reserved: this.labelsReservation,
                  layout: () => this.fitLabelsOnlyLayout,
                },
              ],
              isoforms: isoformRung,
              thinned: [
                {
                  level: 'thinned',
                  reserved: this.labelsReservation,
                  layout: () => this.fitThinnedSolved,
                  maxIsoforms: trimmed,
                  bodyScale: () => this.fitBodyScale ?? 1,
                },
              ],
              decimated: [
                {
                  level: 'decimated',
                  reserved: this.labelsReservation,
                  layout: () => this.fitDecimatedSolved,
                  maxIsoforms: trimmed,
                  bodyScale: () => this.fitDecimatedBodyScale ?? 1,
                },
              ],
              bodies: [
                {
                  level: 'bodies',
                  reserved: BODIES_RESERVATION,
                  layout: () => this.fitBodiesOnlyLayout,
                  maxIsoforms: trimmed,
                },
              ],
              bare: bareRung,
            })
          : self.autoHeight
            ? [full]
            : [full, ...isoformRung],
        self.fitTargetHeight,
        fit ? this.fitMinScale : 1,
        self.fitMeasureFeatureIds,
        // The chip rows keep their height under the squeeze, so the scale is
        // solved over the rows alone. A section stacked wholly below the
        // measured rows puts no chip among them.
        (layout, contentHeight) => {
          const { facet } = self
          const { sectionHeadPx } = self.layoutInputs
          return facet
            ? featureGroupSections(layout, facet, sectionHeadPx).filter(
                s => s.top + sectionHeadPx < contentHeight,
              ).length * sectionHeadPx
            : 0
        },
      )
      releaseUnreachedMemos()
      return stage
    },
    /**
     * #getter
     * What every consumer (hit test, GPU upload, React render) reads: the
     * kept stack, cloned and scaled only when squeezed, or with what
     * overflows left unplaced on a host that hides it.
     */
    get laidOutDataMap(): ReadonlyMap<number, FeatureDataResult> {
      const { layout, scale } = this.fitStage
      const { facet } = self
      const hideBelowPx = self.hidesOverflow ? self.fitTargetHeight : undefined
      if (hideBelowPx === undefined && scale === 1) {
        return layout
      }
      if (
        drawn?.layout !== layout ||
        drawn.scale !== scale ||
        drawn.facet !== facet ||
        drawn.hideBelowPx !== hideBelowPx
      ) {
        drawn = {
          layout,
          scale,
          facet,
          hideBelowPx,
          out:
            hideBelowPx === undefined
              ? scaleLaidOutData(
                  layout,
                  scale,
                  facet && { facet, chipPx: self.layoutInputs.sectionHeadPx },
                )
              : unplaceBelow(layout, hideBelowPx),
        }
      }
      return drawn.out
    },
    /**
     * #getter
     * The labels the kept rung reserved room for, and the size it priced
     * them at: what the canvas, the DOM layer, the hit test, the highlight
     * and the SVG export all draw or measure.
     */
    get renderedLabels(): LabelPlacementContext {
      return sameLabels(
        renderedLabelContext(
          this.fitStage,
          self.reservesBelowLabelRows,
          self.labelFontSize,
          self.showGeneBars,
        ),
      )
    },
    /**
     * #getter
     * The label kinds the full stack draws among the features the ladder
     * measures: what a rung can take away.
     */
    get wantedLabelKinds(): LabelKinds {
      const full = this.baseLaidOutDataMap
      const { fitMeasureFeatureIds } = self
      return {
        name: self.showLabels && keepsAnyName(full, fitMeasureFeatureIds),
        description:
          self.effectiveShowDescriptions &&
          holdsDescription(full, fitMeasureFeatureIds),
        subfeature:
          self.reservesBelowLabelRows &&
          holdsBelowLabelRow(full, fitMeasureFeatureIds),
      }
    },
    /**
     * #getter
     * What the ladder took from the labels it would otherwise draw, and how
     * far it squeezed — the one derivation both user-facing notes read.
     */
    get fitDrops() {
      return fitDrops(
        this.fitStage,
        this.wantedLabelKinds,
        // Solving for one costs a bisection, and only this rung reports
        // it.
        this.fitStage.level === 'decimated'
          ? this.fitDecimatedFactors
          : undefined,
        foldsNames(this.fitStage.layout, self.fitMeasureFeatureIds),
        this.fitStage.level === 'descriptions'
          ? this.fitDescriptionFactor
          : undefined,
      )
    },
    /**
     * #getter
     * The track-sizing control's account of what fit mode gave up, or
     * undefined when nothing.
     */
    get fitNote() {
      return fitLadderNote(this.fitDrops)
    },
    /**
     * #getter
     * The note on the Names and Descriptions checkboxes while the ladder
     * is not honouring them.
     */
    get labelFitHints() {
      return labelFitHints(this.fitDrops)
    },
    /**
     * #getter
     * The stacked sections in stacking order, each with the chip row the
     * packer reserved above it, read off the same rows the glyphs paint;
     * empty while ungrouped.
     */
    get groupSections(): FeatureGroupSection[] {
      const { facet } = self
      return facet
        ? featureGroupSections(
            this.laidOutDataMap,
            facet,
            self.layoutInputs.sectionHeadPx,
          )
        : []
    },
    /**
     * #getter
     */
    get featureIdIndex() {
      return indexById(this.laidOutDataMap, d => d.flatbushItems)
    },
    /**
     * #getter
     */
    get subfeatureIdIndex() {
      return indexById(this.laidOutDataMap, d => d.subfeatureInfos)
    },
    /**
     * #method
     * Where a feature drew, `[startBp, top, endBp, bottom]`. A feature the
     * layout left unplaced, truncated or in a hidden section, is not found.
     */
    searchFeatureByID(id: string) {
      const item = this.featureIdIndex.get(id)
      return item && isPlacedRow(item.topPx)
        ? ([item.startBp, item.topPx, item.endBp, item.bottomPx] as const)
        : undefined
    },
    /**
     * #getter
     * Per-region hit index over the kept stack's bodies and strand arrows; a
     * label is hit where it is placed instead.
     */
    get flatbushIndexes(): ReadonlyMap<number, FlatbushRegionIndexes> {
      if (!hitIndexes) {
        hitIndexes = createHitIndexes(self, this)
      }
      return hitIndexes.flatbush()
    },
    /**
     * #getter
     * Feature and subfeature ids to the primitives they painted, per
     * laid-out region. Deliberately held by no autorun: nothing builds it
     * until a hover or a selection asks which instances to light, and the
     * per-region memo outlives the computed that MobX drops between hovers.
     */
    get regionInstanceIndexes(): ReadonlyMap<number, RegionInstanceIndex> {
      if (!hitIndexes) {
        hitIndexes = createHitIndexes(self, this)
      }
      return hitIndexes.instances()
    },
  }
}

/**
 * The band on a plain host, for a host that is no MST model: `observable`
 * caches each getter as a computed, as mixing it into a model's views does,
 * and leaves its methods plain.
 */
export function hostFeatureBand(host: FeatureBandHost) {
  return observable(featureBandViews(host), {
    fitLayoutAt: false,
    decimatedInputsAt: false,
    decimatedHeightProbeAt: false,
    decimatedFloor: false,
    decimatedLayoutInputs: false,
    solveLabelRoomFactors: false,
    bodyScaleHeightProbe: false,
    decimatedLayoutAt: false,
    decimatedBodyScale: false,
    namesThatFit: false,
    keepsOnScreenName: false,
    withKeptNames: false,
    searchFeatureByID: false,
  })
}
