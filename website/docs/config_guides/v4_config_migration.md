---
title: Migrating a v4 config
description: The v5 slot each v4.3.0 config and session key becomes
guide_category: Core configuration
---

JBrowse v5 opens a v4.3.0 `config.json` or saved session unedited, apart from an
internet account's
[`domains`](/docs/developer_guides/upgrading_v5#an-internet-accounts-domains-matches-a-whole-host),
a quantitative track's `jexl:` color and the features v5
[removed](/docs/developer_guides/upgrading_v5#removals-with-no-replacement). As
the file loads, the app rewrites each retired key into the slot that replaced
it. The table below lists every key the app rewrites, and a script generates it
by running each rewrite.

- **In:** a v4.3.0 key on an adapter, track, display or view
- **Out:** the v5 slot that key becomes, or **dropped** where v5 reads the key
  and discards it

[`jbrowse validate`](/docs/cli#jbrowse-validate) warns on most of these keys in
a file, and fails on a key it does not know.

- **(session)** marks a key a saved session wrote on a display or view. The
  session migration writes it into the track's config, or onto the view. v4 also
  read a display's keys from its `displays` entry in `config.json`, and so does
  v5.
- A `type` row is a v4 display type. It loads as the display named, with the
  settings listed.
- A dotted path is a nested slot: `pileup.mark.height` is
  `{ "pileup": { "mark": { "height": 7 } } }`.
- "on `LinearSyntenyView`" means the setting moves from the display to the view.
- `hideMismatches` hid only the mismatched bases in v4. The
  `pileup.mismatches.show: false` it becomes hides the insertion and deletion
  marks too.
- `drawProperPairs: false` took the proper pairs out of v4's read cloud. It
  carries over where the cloud was drawn by insert size, and a stacked cloud
  draws them again. The closest filter there is
  `{ "field": "pairing", "oneOf": ["discordant", "unpaired", "nonPrimary"] }` in
  the display's `filter`.
- A `jexl:` color on a quantitative track, such as
  `"renderers": { "XYPlotRenderer": { "color": "jexl:..." } }`, is not
  converted: the track opens in its default color, and the console and
  `jbrowse validate` name the setting. Use a plain color, a
  [`threshold` scale](/docs/config/wigglecolor/) to color by score, or a
  [mark display](/docs/config_guides/mark_display), whose color takes a `jexl:`
  callback.
- `filled: false` in `renderers`, and a session's `fill` and `minSize` (**Fill
  mode**), are not read, and the track draws filled bars. `mark: "point"` draws
  a dot at each bin's score, and `mark: "line"` a level across each bin.
- `BigWigAdapter`'s `resolutionMultiplier` is dropped, and the track's
  [`data.resolution`](/docs/config/wiggledata/) is its inverse: write
  `"displayDefaults": { "data": { "resolution": 1000 } }` for a multiplier of
  `0.001`.

<!-- BEGIN GENERATED V4_CONFIG_MIGRATION -->

<!-- prettier-ignore -->
| Type | v4.3.0 key | v5 |
| --- | --- | --- |
| `configuration` | `disableAnalytics: true` | `analytics.enabled: false` |
|  | `formatAbout.hideUris: true` | `formatAbout.uris.show: false` |
|  | `logoPath` | `logoLocation` |
|  | `rpc.drivers` | `rpc.workerCount` |
|  | `formatAbout.conf`, `formatDetails.depth`, `highResolutionScaling` | dropped |
| `BamAdapter` | `chunkSizeLimit` | dropped |
| `BamAdapter`, `CramAdapter`, `HtsgetBamAdapter` | `sequenceAdapter` | dropped |
| `BedAdapter` | `colEnd` | `endColumn` |
|  | `colRef` | `refNameColumn` |
|  | `colStart` | `startColumn` |
| `BedAdapter`, `BedTabixAdapter`, `BigBedAdapter`, `GWASAdapter` | `disableGeneHeuristic: true` | `geneHeuristic.enabled: false` |
| `BgzipTaffyAdapter`, `BigMafAdapter`, `MafTabixAdapter` | `nhLocation` | `treeLocation` |
| `BigWigAdapter`, `HicAdapter` | `resolutionMultiplier` | dropped |
| `CytobandAdapter` | `cytobandsLocation` | `cytobandLocation` |
| `FromConfigAdapter`, `FromConfigRegionsAdapter`, `FromConfigSequenceAdapter` | `featureClass` | dropped |
| `GCContentAdapter` | `windowDelta` | `step` |
|  | `windowSize` | `window` |
| `MafTabixAdapter` | `refAssemblyName` | `refSample` |
| `MCScanAnchorsAdapter` | `subadapters` | dropped |
| `NcbiSequenceReportAliasAdapter` | `useUcscNameOverride` | `useNameOverride` |
| `JBrowse1TextSearchAdapter`, `TrixTextSearchAdapter` | `textSearchAdapterId`, `tracks` | dropped |
| `TrixTextSearchAdapter` | `ixFilePath` | `ixLocation` |
|  | `ixxFilePath` | `ixxLocation` |
|  | `metaFilePath` | dropped |
| Every track | `formatAbout.hideUris: true` | `formatAbout.uris.show: false` |
|  | `formatAbout.conf`, `rpcDriverName` | dropped |
| Every track but `ReferenceSequenceTrack` | `textSearchAdapter`, `textSearching.textSearchAdapter` | `textSearch.adapter` |
|  | `textSearchIndexingAttributes`, `textSearching.indexingAttributes` | `textSearch.attributes` |
|  | `textSearching.indexingFeatureTypesToExclude` | `textSearch.excludeTypes` |
|  | `textSearching` | `textSearch` |
|  | `formatDetails.depth` | dropped |
| `ReferenceSequenceTrack` | `rendering` | dropped |
|  | type `LinearGCContentDisplay`, type `LinearGCContentTrackDisplay`, type `MultiLinearWiggleDisplay` | dropped |
| `SyntenyTrack` | `trackIds` | dropped |
| Every display but `ChordSyntenyDisplay`, `ChordVariantDisplay`, `DotplotDisplay`, `LinearBasicDisplay`, `LinearReferenceSequenceDisplay`, `LinearSyntenyDisplay`, `LinearVariantDisplay`, `MultiWaySyntenyDisplay` | `maxFeatureScreenDensity` | dropped |
| Every display but `ChordSyntenyDisplay`, `ChordVariantDisplay`, `DotplotDisplay`, `LinearReferenceSequenceDisplay`, `LinearSyntenyDisplay`, `MultiWaySyntenyDisplay` | `maxDisplayedBpPerPx` | dropped |
| Every display but `ChordSyntenyDisplay`, `ChordVariantDisplay`, `DotplotDisplay`, `LinearSyntenyDisplay` | `heightPreConfig` (session) | `height` |
| `ChordSyntenyDisplay`, `ChordVariantDisplay`, `DotplotDisplay`, `LinearSyntenyDisplay` | `heightPreConfig` (session) | dropped |
| `ChordVariantDisplay` | `strokeColor` | `encoding.color.value` |
|  | `strokeColorHover`, `strokeColorSelected` | dropped |
| `ChordVariantDisplay`, `LinearVariantDisplay` | `renderer` | `encoding.color.value` |
| `DotplotDisplay` | `alpha` (session) | `encoding.opacity` on `DotplotView` |
|  | `colorBy` (session) | `encoding.color.field` on `DotplotView` |
|  | `minAlignmentLength` (session) | `filter` on `DotplotView` |
| `DotplotDisplay`, `LinearHicDisplay`, `LinearReferenceSequenceDisplay`, `LinearSyntenyDisplay` | `renderer` | dropped |
| `LDTrackDisplay` | `fitToHeight` | `heightMode` |
|  | `ldMetric` | `encoding.color.field` |
|  | `lineZoneHeight` | `connectors.height` |
|  | `showLegend` | `legend.show` |
|  | `useGenomicPositions` | `variantLayout` |
|  | `callRateFilter`, `hweFilterThreshold`, `lengthCutoffFilter`, `minorAlleleFrequencyFilter`, `recombinationZoneHeight`, `showLDTriangle`, `showRecombination`, `showVerticalGuides`, `signedLD`, `tickHeight` | dropped |
| `LDTrackDisplay`, `LGVSyntenyDisplay`, `LinearAlignmentsDisplay` | `colorScheme` | dropped |
| `LDTrackDisplay`, `LGVSyntenyDisplay`, `LinearAlignmentsDisplay`, `LinearMafDisplay`, `LinearWiggleDisplay` | `jexlFilters` | dropped |
| `LDTrackDisplay`, `LinearBasicDisplay` | `showLabels` | `labels.name.show` |
| `LDTrackDisplay`, `LinearBasicDisplay`, `LinearVariantDisplay` | `maxHeight` | dropped |
| `LDTrackDisplay`, `LinearHicDisplay`, `LinearMafDisplay`, `LinearManhattanDisplay`, `LinearMarkDisplay`, `LinearMultiRowFeatureDisplay`, `LinearWiggleDisplay` | `mouseover` | dropped |
| `LGVSyntenyDisplay` | `colorBy` | `encoding.color.field` |
|  | `colorBy` (session), `colorBySetting` (session) | `encoding.color.field` |
|  | `PileupDisplay` (session) | `coverage.show`, `encoding.color.field`, `pileup.maxLayoutHeight`, `pileup.show`, `readConnections.show`, `unit` |
|  | `SNPCoverageDisplay` (session) | `coverage.encoding.y.axis.grid`, `coverage.encoding.y.scale.type`, `coverage.show`, `pileup.show`, `readConnections.show`, `unit` |
| `LGVSyntenyDisplay`, `LinearAlignmentsDisplay` | `autoscale` | `coverage.encoding.y.scale.fenceQuantile` |
|  | `featureHeight` | `pileup.mark.height` |
|  | `hideMismatches: true` | `pileup.mismatches.show: false` |
|  | `lineWidth` | `readConnections.encoding.strokeWidth.value` |
|  | `maxHeight` | `pileup.maxLayoutHeight` |
|  | `maxScore` | `coverage.encoding.y.scale.domainMax` |
|  | `minScore` | `coverage.encoding.y.scale.domainMin` |
|  | `mismatchAlpha` | `pileup.mismatches.encoding.opacity.field`, `pileup.mismatches.encoding.opacity.value` |
|  | `pileupDisplay` | `pileup.mark.height`, `pileup.maxLayoutHeight` |
|  | `renderers` | `pileup.mark.height`, `pileup.maxLayoutHeight`, `pileup.mismatches.encoding.opacity.field`, `pileup.mismatches.encoding.opacity.value`, `pileup.mismatches.show` |
|  | `scaleType` | `coverage.encoding.y.scale.type` |
|  | `snpCoverageDisplay` | `coverage.encoding.y.scale.domainMin`, `coverage.height` |
|  | `defaultRendering`, `hideLargeIndels`, `hideSmallIndels`, `jitter`, `minSubfeatureWidth`, `multiTicks` | dropped |
|  | `autoscale` (session) | `coverage.encoding.y.scale.fenceQuantile` |
|  | `constraints` (session) | `coverage.encoding.y.scale.domainMax`, `coverage.encoding.y.scale.domainMin` |
|  | `displayCrossHatches` (session) | `coverage.encoding.y.axis.grid` |
|  | `drawCloud` (session) | `pileup.show`, `readConnections.mark`, `readConnections.show`, `unit` |
|  | `drawProperPairs` (session) | `readConnections.ordinaryPairs.show` |
|  | `featureHeight` (session) | `pileup.mark.height` |
|  | `drawInter` (session), `drawLongRange` (session), `drawSingletons` (session), `filterBy` (session), `filterBySetting` (session), `minArcScore` (session) | `filter` |
|  | `height` (session) | `height` |
|  | `hideMismatchesSetting` (session) | `pileup.mismatches.show` |
|  | `lineWidth` (session) | `readConnections.encoding.strokeWidth.value` |
|  | `lowerPanelType` (session) | `pileup.show`, `readConnections.show`, `unit` |
|  | `mismatchAlpha` (session) | `pileup.mismatches.encoding.opacity.field`, `pileup.mismatches.encoding.opacity.value` |
|  | `scale` (session) | `coverage.encoding.y.scale.type` |
|  | `showInterbaseCounts` (session), `showInterbaseIndicators` (session) | `coverage.interbase.show` |
|  | `showSoftClipping` (session) | `pileup.softclips.show` |
|  | `snpCovHeight` (session) | `coverage.height` |
|  | `sortedBy` (session) | `sort.field`, `sort.pos`, `sort.refName` |
|  | `trackMaxHeight` (session) | `pileup.maxLayoutHeight` |
| `LGVSyntenyDisplay`, `LinearAlignmentsDisplay`, `LinearBasicDisplay` | `mouseover` | `tooltip.field` |
| `LGVSyntenyDisplay`, `LinearAlignmentsDisplay`, `LinearHicDisplay` | `showLegend` (session) | `legend.show` |
| `LGVSyntenyDisplay`, `LinearAlignmentsDisplay`, `LinearVariantDisplay`, `LinearWiggleDisplay` | `inverted`, `numStdDev` | dropped |
| `LGVSyntenyDisplay`, `LinearHicDisplay` | `fetchSizeLimit` | dropped |
| `LinearAlignmentsDisplay` | `colorBy` | `encoding.color.field`, `pileup.bases.encoding.color.field`, `pileup.bases.show` |
|  | type `LinearPileupDisplay` | `LinearAlignmentsDisplay` with `unit: "read"`, `coverage.show: false`, `junctions.show: false`, `pileup.show: true`, `readConnections.show: false` |
|  | type `LinearReadArcsDisplay` | `LinearAlignmentsDisplay` with `unit: "read"`, `coverage.show: false`, `junctions.show: false`, `pileup.show: false`, `readConnections.show: true` |
|  | type `LinearReadCloudDisplay` | `LinearAlignmentsDisplay` with `unit: "chain"`, `coverage.show: false`, `junctions.show: false`, `pileup.show: true`, `readConnections.show: false` |
|  | type `LinearSNPCoverageDisplay` | `LinearAlignmentsDisplay` with `unit: "read"`, `coverage.show: true`, `junctions.show: true`, `pileup.show: false`, `readConnections.show: false` |
|  | `colorBy` (session), `colorBySetting` (session) | `encoding.color.field`, `pileup.bases.encoding.color.field`, `pileup.bases.show` |
|  | `PileupDisplay` (session) | `coverage.show`, `encoding.color.field`, `junctions.show`, `pileup.maxLayoutHeight`, `pileup.show`, `readConnections.show`, `unit` |
|  | `showArcs` (session) | `junctions.show` |
|  | `SNPCoverageDisplay` (session) | `coverage.encoding.y.axis.grid`, `coverage.encoding.y.scale.type`, `coverage.show`, `junctions.show`, `pileup.show`, `readConnections.show`, `unit` |
| `LinearArcDisplay` | `color`, `renderer` | dropped |
| `LinearBasicDisplay` | `color3` | `utrs.encoding.color.value` |
|  | `containerTypes` | `containers.types` |
|  | `displayDirectionalChevrons` | `chevrons.show` |
|  | `displayMode` | `collapsed`, `compactness` |
|  | `featureHeight` | `mark.height` |
|  | `geneGlyphMode` | `transcripts.mode` |
|  | `renderer` | `encoding.color.value`, `utrs.encoding.color.value` |
|  | `showDescriptions` | `labels.description.show` |
|  | `subfeatureLabels` | `labels.subfeatures.placement`, `labels.subfeatures.show` |
|  | `transcriptTypes` | `transcripts.types` |
|  | type `LinearFeatureDisplay` | `LinearBasicDisplay` |
|  | `color2`, `impliedUTRs`, `outline` | dropped |
|  | `trackDisplayDirectionalChevrons` (session) | `chevrons.show` |
|  | `trackDisplayMode` (session) | `collapsed`, `compactness` |
|  | `trackGeneGlyphMode` (session) | `transcripts.mode` |
|  | `trackShowDescriptions` (session) | `labels.description.show` |
|  | `trackShowLabels` (session) | `labels.name.show` |
|  | `trackSubfeatureLabels` (session) | `labels.subfeatures.placement`, `labels.subfeatures.show` |
|  | `trackMaxHeight` (session) | dropped |
| `LinearBasicDisplay`, `LinearHicDisplay`, `LinearManhattanDisplay`, `LinearMarkDisplay`, `LinearMultiRowFeatureDisplay`, `LinearVariantDisplay` | `jexlFilters` | `filter` |
| `LinearBasicDisplay`, `LinearVariantDisplay` | `color1` | `encoding.color.value` |
|  | `jexlFiltersSetting` (session) | `filter` |
| `LinearHicDisplay` | `activeNormalization` (session) | `data.normalization` |
|  | `colorScheme` (session) | `encoding.color.scale.reverse`, `encoding.color.scale.scheme` |
|  | `useLogScale` (session) | `encoding.color.scale.type` |
|  | `mode` (session) | dropped |
| `LinearHicDisplay`, `LinearWiggleDisplay` | `resolution` (session) | `data.resolution` |
| `LinearMafDisplay`, `LinearVariantDisplay`, `LinearWiggleDisplay` | `subtreeFilter` (session) | `rows.kept` |
|  | `treeAreaWidth` (session) | `rows.axis.width` |
| `LinearMarkDisplay` | type `LinearArcDisplay` | `LinearMarkDisplay` with `marks: [{"mark":"link"}]` |
|  | type `LinearPairedArcDisplay` | `LinearMarkDisplay` with `marks: [{"mark":"link","transform":[{"type":"mate"}],"encoding":{"x2":{"refName":"mate.refName","pos":"mate.start"}}}]` |
| `LinearPairedArcDisplay` | `color`, `renderer` | dropped |
| `LinearReadCloudDisplay` | `drawCloud` | `pileup.show`, `readConnections.mark`, `readConnections.show`, `unit` on `LinearAlignmentsDisplay` |
| `LinearReferenceSequenceDisplay` | `showForward` (session) | `forward.show` |
|  | `showReverse` (session) | `reverse.show` |
|  | `showTranslation` (session) | `translation.show` |
| `LinearSNPCoverageDisplay` | `mouseover` | dropped |
| `LinearSyntenyDisplay` | `middle`, `trackIds` | dropped |
|  | `alpha` (session) | `encoding.opacity` on `LinearSyntenyView` |
|  | `colorBy` (session) | `encoding.color.field` on `LinearSyntenyView` |
|  | `minAlignmentLength` (session) | `filter` on `LinearSyntenyView` |
| `LinearVariantDisplay` | `colorBy` | `rows.color` |
|  | `displayMode` | `records.collapsed`, `records.compactness` |
|  | `featureHeight` | `records.mark.height` |
|  | `maxFeatureScreenDensity` | `records.maxFeatureScreenDensity` |
|  | `minorAlleleFrequencyFilter` | `filter` |
|  | `mouseover` | `records.tooltip.field` |
|  | `renderingMode` | `rows.field` |
|  | `showDescriptions` | `records.labels.description.show` |
|  | `showLabels` | `records.labels.name.show` |
|  | `showReferenceAlleles` | `genotypes.reference.show` |
|  | `showSidebarLabels` | `rows.axis.labels` |
|  | `showTree` | `rows.axis.tree` |
|  | type `LDDisplay`, type `LinearMultiSampleVariantDisplay`, type `MultiLinearVariantDisplay` | `LinearVariantDisplay` |
|  | type `LinearMultiSampleVariantMatrixDisplay`, type `LinearVariantMatrixDisplay` | `LinearVariantDisplay` with `variantLayout: "columns"` |
|  | `autoscale`, `maxScore`, `minScore`, `scaleType` | dropped |
|  | `jexlFilters` (session) | `filter` |
|  | `layout` (session) | `rows.sort` |
|  | `lineZoneHeight` (session) | `connectors.height` |
|  | `referenceDrawingModeSetting` (session) | `genotypes.reference.show` |
|  | `renderingModeSetting` (session) | `rows.field` |
|  | `rowHeightMode` (session) | `rows.step` |
|  | `trackDisplayMode` (session) | `records.collapsed`, `records.compactness` |
|  | `trackShowDescriptions` (session) | `records.labels.description.show` |
|  | `trackShowLabels` (session) | `records.labels.name.show` |
|  | `minorAlleleFrequencyFilterSetting` (session) | dropped |
| `LinearVariantDisplay`, `LinearWiggleDisplay` | `minimalTicks` | dropped |
|  | `clusterTree` (session) | `rows.tree` |
|  | `showSidebarLabelsSetting` (session) | `rows.axis.labels` |
|  | `showTreeSetting` (session) | `rows.axis.tree` |
| `LinearWiggleDisplay` | `autoscale` | `encoding.y.scale.fenceQuantile` |
|  | `defaultRendering` | `mark.interpolate`, `mark.type` |
|  | `displayCrossHatches` | `encoding.y.axis.grid` |
|  | `maxScore` | `encoding.y.scale.domainMax` |
|  | `minScore` | `encoding.y.scale.domainMin` |
|  | `renderers` | `encoding.color.value`, `encoding.y.field`, `mark.extent` |
|  | `scaleType` | `encoding.y.scale.type` |
|  | type `LinearGCContentDisplay`, type `LinearGCContentTrackDisplay`, type `MultiLinearWiggleDisplay` | `LinearWiggleDisplay` |
|  | `autoscale` (session) | `encoding.y.scale.fenceQuantile` |
|  | `color` (session) | `encoding.color.value` |
|  | `constraints` (session) | `encoding.y.scale.domainMax`, `encoding.y.scale.domainMin` |
|  | `displayCrossHatches` (session) | `encoding.y.axis.grid` |
|  | `layout` (session) | `rows.colors`, `rows.sort` |
|  | `negColor` (session), `posColor` (session) | `encoding.color.scale.range` |
|  | `rendererTypeNameState` (session) | `mark.type` |
|  | `scale` (session) | `encoding.y.scale.type` |
|  | `showSidebar` (session) | `encoding.y.axis.show`, `legend.show` |
|  | `summaryScoreMode` (session) | `encoding.y.field`, `mark.extent` |
| `MultiLinearWiggleDisplay` | `defaultRendering` | `mark.interpolate`, `mark.type`, `rows.field` on `LinearWiggleDisplay` |
| `ExternalTokenInternetAccount`, `HTTPBasicInternetAccount` | `validateWithHEAD` | dropped |
| `OAuthInternetAccount` | `needsPKCE`, `state` | dropped |
| `BreakpointSplitView` | `showHeader` (session) | `header.show` |
| `CircularView` | `disableImportForm: true` (session) | `importForm.show: false` |
|  | `hideTrackSelectorButton: true` (session) | `trackSelectorButton.show: false` |
|  | `hideVerticalResizeHandle: true` (session) | `resizeHandle.show: false` |
|  | `trackSelectorType` (session) | dropped |
| `DotplotView` | `alpha` (session) | `encoding.opacity` |
|  | `colorBy` (session) | `encoding.color.field` |
|  | `drawCigar` (session) | `indels.show` |
|  | `viewTrackConfigs` (session) | `tracks[].configuration` |
|  | `trackSelectorType` (session) | dropped |
| `LinearGenomeView` | `colorByCDS` (session) | `translation.frame` |
|  | `hideHeader: true` (session) | `header.show: false` |
|  | `hideHeaderOverview: true` (session) | `header.overview.show: false` |
|  | `hideNoTracksActive: true` (session) | `emptyMessage.show: false` |
|  | `showCenterLine` (session) | `centerLine.show` |
|  | `showCytobandsSetting` (session) | `cytobands.show` |
|  | `showGridlines` (session) | `axis.grid` |
|  | `showTrackOutlines` (session) | `trackOutlines.show` |
|  | `trackSelectorType` (session) | dropped |
| `LinearSyntenyView` | `alpha` (session) | `encoding.opacity` |
|  | `colorBy` (session) | `encoding.color.field` |
|  | `drawCigar` (session) | `indels.show` |
|  | `tracks` (session) | `levels[0].tracks` |
|  | `viewTrackConfigs` (session) | `tracks[].configuration` |
|  | `trackSelectorType` (session) | dropped |
| `SpreadsheetView` | `hideVerticalResizeHandle: true` (session) | `resizeHandle.show: false` |

<!-- END GENERATED V4_CONFIG_MIGRATION -->
