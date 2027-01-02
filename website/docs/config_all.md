---
title: Every config setting
sidebar_label: Every setting on one page
description:
  Every setting a JBrowse config or session accepts, on one page, with its type,
  default, allowed values and retired spellings.
---

Every setting that a JBrowse config or session accepts, on one page to search.
[](/docs/config) has a page per type with descriptions and examples, and
[](/docs/config_guide) explains how a config fits together.

- A line reads path, type, then the default after `=`. The path
  `encoding.color.field` is written `"encoding": { "color": { "field": ... } }`.
- In a path, `[]` is an entry of a list, `{}` a value of a map, and `<bin>` the
  members taken where `type` is `bin`.
- `jexl` is a `jexl:` expression, `field` a feature field or a `jexl:`
  expression, and `file` a file location.
- Any other type name, such as `FieldPredicate`, has its own heading on this
  page.
- Display settings go in a track's `displayDefaults`, or beside `trackId` in a
  view's `tracks` entry. `(track entry only)` marks one that only the entry
  takes. An entry may also hold `trackSnapshot` and `displaySnapshot`, objects
  applied to the track and to the display.
- A `retired` key is an old spelling, and its line names the setting that
  replaced it. The value may be written differently: `(inverted)` means `true`
  became `false`. Old spellings inside a nested object, and those of a track
  entry, are left out.

An agent with a running JBrowse can ask it instead:
`jb.describeSlots(conf, 'rows.sort')` describes one setting of a live config.

<!-- BEGIN GENERATED CONFIG_ALL -->

## The config file

```text
$schema: string
configuration: configuration object
plugins: list of any
plugins[].storePlugin: string
plugins[].name: string
plugins[].url: string
plugins[].umdUrl: string
plugins[].esmUrl: string
plugins[].umdLoc.uri: string
plugins[].umdLoc.baseUri: string
plugins[].esmLoc.uri: string
plugins[].esmLoc.baseUri: string
plugins[].integrity: string
assemblies: list of Assembly
tracks: list of track
internetAccounts: list of internet account
aggregateTextSearchAdapters: list of text search adapter
connections: list of connection
defaultSession: session
preConfiguredSessions: list of session
```

## Assemblies

```text
name: string
aliases: list of string
sequence.type: ReferenceSequenceTrack
sequence.trackId: string
refNameColors: list of string
geneticCodes: any
circularRefNames: list of string
geneticCodesLocation: file
refNameAliases: string or object
refNameAliases.adapter: adapter
refNameAliases.uri: string
refNameAliases.baseUri: string
cytobands: string or object
cytobands.adapter: adapter
cytobands.uri: string
cytobands.baseUri: string
displayName: string
category: list of string or string
uri: string
baseUri: string
```

## Displays

Every one takes:

```text
displayId: string
```

### LinearBasicDisplay

[Details](/docs/config/linearbasicdisplay)

```text
fetchSizeLimit: number = 5000000
forceLoad: boolean = false
height: number = 100
heightMode: fixed|grow|fit = "fit"
growMaxHeight: number = 800
filter: list of FieldPredicate
tooltip: field or object
tooltip.show: boolean = true
tooltip.field: field = "jexl:get(feature,'_mouseOver')||get(feature,'name')||get(feature,'function')||get(feature,'id')"
maxFeatureScreenDensity: number = 10
legend: Legend
encoding.color: field or object
encoding.color.value: color|jexl
encoding.color.field: field
encoding.color.scale.type: ordinal|threshold|linear|log|symlog|identity
encoding.color.scale.domain: list of (string or number)
encoding.color.scale.range: list of color
encoding.color.scale.unknown: color
encoding.color.scale.invalid: color
encoding.color.scale.names: list of (string or number)
encoding.color.scale.scheme: viridis|magma|inferno|cividis|juicebox|fall|reds|blues|redblue|purpleorange|redgreyblue|redyellowblue|tableau10|tableau20|category10|set1|set2|dark2|okabeito|tolbright|tolmuted
encoding.color.scale.reverse: boolean
encoding.color.scale.domainMid: number
encoding.color.scale.domainMin: number
encoding.color.scale.domainMax: number
encoding.color.scale.domainQuantile: number = 1
encoding.color.legend.title: string
encoding.color.legend.descending: boolean
mark.height: number = 10
compactness: normal|compact|superCompact = "normal"
collapsed: boolean = false
facet: field or object
facet.field: field
facet.sort: list of (string or number) or string
facet.hidden: list of (string or number) or string
labels.name: FeatureNameLabel
labels.description: field or object
labels.description.show: boolean = true
labels.description.field: field = "jexl:get(feature,'note') || get(feature,'description') || get(feature,'function') || getUnbranched(feature,'product')"
labels.subfeatures.show: boolean = true
labels.subfeatures.placement: auto|below|overlay = "auto"
labels.subfeatures.field: field = "jexl:get(feature,'name') || get(feature,'id')"
utrs.encoding.color.value: color|jexl
arrows.show: boolean = true
chevrons.show: boolean = true
geneBars.show: boolean = false
transcripts.mode: auto|all|representative = "auto"
transcripts.types: list of string = ["mRNA","transcript","primary_transcript","V_gene_segment","C_gene_segment","D_gene_segment","J_gene_segment"]
transcripts.field: string = "tag"
transcripts.sort: list of (string or number) or string = ["MANE Select","MANE_Select","RefSeq Select","Ensembl_canonical","MANE Plus Clinical","MANE_Plus_Clinical"]
containers.types: list of string = ["proteoform_orf"]
panelHeight: number (track entry only)
parkedColors: any (track entry only)
pinnedFeatureIds: list of string (track entry only)
soloFeatureIds: list of string (track entry only)
soloApplied: boolean (track entry only)
hiddenFeatureIds: list of string (track entry only)
expandedGeneIds: list of string (track entry only)
featureHighlights: list of object (track entry only)
featureHighlights[].refName: string (track entry only)
featureHighlights[].start: number (track entry only)
featureHighlights[].end: number (track entry only)
featureHighlights[].name: string (track entry only)
featureHighlights[].featureId: string (track entry only)
retired mouseover: now tooltip.field
retired jexlFilters: now filter
retired color1: now encoding.color.value
retired color3: now utrs.encoding.color.value
retired featureHeight: now mark.height
retired displayMode: now collapsed, compactness
retired transcriptTypes: now transcripts.types
retired geneGlyphMode: now transcripts.mode
retired containerTypes: now containers.types
retired showLabels: now labels.name.show
retired showDescriptions: now labels.description.show
retired displayDirectionalChevrons: now chevrons.show
retired subfeatureLabels: now labels.subfeatures.placement, labels.subfeatures.show
retired renderer: now encoding.color.value, utrs.encoding.color.value
retired jexlFiltersSetting: now filter
retired trackDisplayMode: now collapsed, compactness
retired trackGeneGlyphMode: now transcripts.mode
retired trackShowLabels: now labels.name.show
retired trackShowDescriptions: now labels.description.show
retired trackSubfeatureLabels: now labels.subfeatures.placement, labels.subfeatures.show
retired trackDisplayDirectionalChevrons: now chevrons.show
retired and ignored: maxDisplayedBpPerPx, color2, outline, maxHeight, impliedUTRs, trackMaxHeight
```

### LinearAlignmentsDisplay

[Details](/docs/config/linearalignmentsdisplay)

```text
height: number
heightMode: fixed|grow|fit = "fixed"
growMaxHeight: number = 800
unit: read|chain = "read"
filter: list of FieldPredicate
facet: field or object
facet.field: field
facet.sort: list of (string or number) or string
facet.hidden: list of (string or number) or string
facet.coverageOnly: list of (string or number) or string
sort: position|length|spliced|split|svSignal|strand|firstOfPairStrand|base|mapq|pairOrientation|insertion|softclip|hardclip or SAM tag or object
sort.field: position|length|spliced|split|svSignal|strand|firstOfPairStrand|base|mapq|pairOrientation|insertion|softclip|hardclip or SAM tag = "position"
sort.pos: number
sort.refName: string
sort.within: number
encoding.color: string or object
encoding.color.value: color
encoding.color.field: string
encoding.color.scale.type: ordinal|linear|threshold
encoding.color.scale.domain: list of (string or number)
encoding.color.scale.range: list of color
encoding.color.scale.invalid: color
encoding.color.scale.unknown: color
encoding.color.scale.names: list of (string or number)
encoding.color.scale.scheme: viridis|magma|inferno|cividis|juicebox|fall|reds|blues|redblue|purpleorange|redgreyblue|redyellowblue|tableau10|tableau20|category10|set1|set2|dark2|okabeito|tolbright|tolmuted
encoding.color.scale.reverse: boolean
encoding.color.scale.domainMid: number
encoding.color.scale.domainMin: number
encoding.color.scale.domainMax: number
encoding.color.scale.domainQuantile: number = 1
encoding.color.legend.title: string
encoding.color.legend.descending: boolean
legend: HiddenLegend
coverage.show: boolean = true
coverage.height: number = 45
coverage.encoding.y.scale.type: linear|log|symlog = "linear"
coverage.encoding.y.scale.domainMin: number
coverage.encoding.y.scale.domainMax: number
coverage.encoding.y.scale.zero: boolean = true
coverage.encoding.y.scale.fenceQuantile: number = 1
coverage.encoding.y.scale.constant: number = 1
coverage.encoding.y.scale.share: string
coverage.encoding.y.axis: YAxis
coverage.encoding.y.rules: list of ValueScaleRule
coverage.interbase.show: boolean = true
coverage.interbase.filter: list of FieldPredicate
coverage.alleles.show: boolean = true
coverage.alleles.filter: list of FieldPredicate
pileup.show: boolean = true
pileup.collapsed: boolean = false
pileup.mark.height: number = 7
pileup.maxLayoutHeight: number = 6000
pileup.mismatches.show: boolean = true
pileup.mismatches.encoding.opacity: number or baseQuality or object
pileup.mismatches.encoding.opacity.value: number
pileup.mismatches.encoding.opacity.field: baseQuality
pileup.mismatches.encoding.opacity.scale.domainMin: number = 5
pileup.mismatches.encoding.opacity.scale.domainMax: number = 20
pileup.mismatches.encoding.opacity.scale.range: list of (string or number) = ["0.1","1"]
pileup.softclips.show: boolean = false
pileup.connectors.show: boolean = false
pileup.bases.show: boolean
pileup.bases.encoding.color: baseQuality|base|modifications|bisulfite or object
pileup.bases.encoding.color.field: baseQuality|base|modifications|bisulfite
pileup.bases.filter: list of FieldPredicate
pileup.bases.unmodified.show: boolean = false
readConnections.show: boolean = false
readConnections.mark: link|rule or object
readConnections.mark.type: link|rule = "link"
readConnections.height: number = 35
readConnections.placement: overlay|above|below = "below"
readConnections.encoding.strokeWidth: reads or number or object
readConnections.encoding.strokeWidth.value: number
readConnections.encoding.strokeWidth.field: reads
readConnections.encoding.strokeWidth.scale.type: log|linear = "log"
readConnections.encoding.strokeWidth.scale.range: list of (string or number)
readConnections.ordinaryPairs.show: boolean
tooltip: field or object
tooltip.field: field
fetchSizeLimit: number = 1000000
forceLoad: boolean = false
junctions.show: boolean = true
junctions.height: number = 60
junctions.placement: overlay|above|below|auto = "above"
junctions.labels.show: boolean = false
normalInsertSize.min: number
normalInsertSize.max: number
panelHeight: number (track entry only)
parkedColors: any (track entry only)
retired mouseover: now tooltip.field
retired colorBy: now encoding.color.field, pileup.bases.encoding.color.field, pileup.bases.show
retired pileupDisplay: now pileup.mark.height, pileup.maxLayoutHeight
retired snpCoverageDisplay: now coverage.encoding.y.scale.domainMin, coverage.height
retired scaleType: now coverage.encoding.y.scale.type
retired autoscale: now coverage.encoding.y.scale.fenceQuantile
retired minScore: now coverage.encoding.y.scale.domainMin
retired maxScore: now coverage.encoding.y.scale.domainMax
retired lineWidth: now readConnections.encoding.strokeWidth.value
retired featureHeight: now pileup.mark.height
retired maxHeight: now pileup.maxLayoutHeight
retired hideMismatches: now a current setting
retired mismatchAlpha: now pileup.mismatches.encoding.opacity.field, pileup.mismatches.encoding.opacity.value
retired renderers: now pileup.mark.height, pileup.maxLayoutHeight, pileup.mismatches.encoding.opacity.field, pileup.mismatches.encoding.opacity.value, pileup.mismatches.show
retired drawCloud: now pileup.show, readConnections.mark, readConnections.show, unit
retired showLegend: now legend.show
retired colorBySetting: now encoding.color.field, pileup.bases.encoding.color.field, pileup.bases.show
retired filterBy: now filter
retired filterBySetting: now filter
retired sortedBy: now sort.field, sort.pos, sort.refName
retired trackMaxHeight: now pileup.maxLayoutHeight
retired snpCovHeight: now coverage.height
retired hideMismatchesSetting: now pileup.mismatches.show (inverted)
retired showSoftClipping: now pileup.softclips.show
retired drawInter: now filter
retired drawLongRange: now filter
retired drawSingletons: now filter
retired drawProperPairs: now readConnections.ordinaryPairs.show
retired scale: now coverage.encoding.y.scale.type
retired constraints: now coverage.encoding.y.scale.domainMax, coverage.encoding.y.scale.domainMin
retired displayCrossHatches: now coverage.encoding.y.axis.grid
retired showArcs: now junctions.show
retired minArcScore: now filter
retired showInterbaseCounts: now coverage.interbase.show
retired showInterbaseIndicators: now coverage.interbase.show
retired PileupDisplay: now coverage.show, encoding.color.field, junctions.show, pileup.maxLayoutHeight, pileup.show, readConnections.show, unit
retired SNPCoverageDisplay: now coverage.encoding.y.axis.grid, coverage.encoding.y.scale.type, coverage.show, junctions.show, pileup.show, readConnections.show, unit
retired lowerPanelType: now pileup.show, readConnections.show, unit
retired and ignored: maxFeatureScreenDensity, maxDisplayedBpPerPx, jexlFilters, defaultRendering, colorScheme, numStdDev, inverted, multiTicks, jitter, hideSmallIndels, hideLargeIndels, minSubfeatureWidth
```

### ChordVariantDisplay

[Details](/docs/config/chordvariantdisplay)

```text
mark.depth: number = 0.9
onChordClick: string|jexl
encoding.color: field or object
encoding.color.value: color|jexl = "rgb(255,133,0)"
encoding.color.field: field
encoding.color.scale.type: ordinal|threshold
encoding.color.scale.domain: list of (string or number)
encoding.color.scale.range: list of color
encoding.color.scale.scheme: viridis|magma|inferno|cividis|juicebox|fall|reds|blues|redblue|purpleorange|redgreyblue|redyellowblue|tableau10|tableau20|category10|set1|set2|dark2|okabeito|tolbright|tolmuted
encoding.color.scale.reverse: boolean
encoding.color.scale.unknown: color
encoding.color.scale.invalid: color
encoding.color.scale.names: list of (string or number)
encoding.color.legend.title: string
encoding.color.legend.descending: boolean
encoding.opacity: number or object
encoding.opacity.value: number
fetchSizeLimit: number = 1000000
forceLoad: boolean = false
parkedColors: any (track entry only)
retired strokeColor: now encoding.color.value
retired renderer: now encoding.color.value
retired and ignored: strokeColorSelected, strokeColorHover
```

### ChordSyntenyDisplay

[Details](/docs/config/chordsyntenydisplay)

```text
mark.depth: number = 0.9
```

### DotplotDisplay

[Details](/docs/config/dotplotdisplay)

```text
retired and ignored: renderer
```

### LinearSyntenyDisplay

[Details](/docs/config/linearsyntenydisplay)

```text
hiddenFeatureKeys: list of any (track entry only)
retired and ignored: renderer, middle, trackIds
```

### LGVSyntenyDisplay

[Details](/docs/config/lgvsyntenydisplay)

```text
height: number
heightMode: fixed|grow|fit = "fixed"
growMaxHeight: number = 800
unit: read|chain = "read"
filter: list of FieldPredicate
facet: field or object
facet.field: field
facet.sort: list of (string or number) or string
facet.hidden: list of (string or number) or string
facet.coverageOnly: list of (string or number) or string
sort: position|length|spliced|split|svSignal|strand|firstOfPairStrand|base|mapq|pairOrientation|insertion|softclip|hardclip or SAM tag or object
sort.field: position|length|spliced|split|svSignal|strand|firstOfPairStrand|base|mapq|pairOrientation|insertion|softclip|hardclip or SAM tag = "length"
sort.pos: number
sort.refName: string
sort.within: number
encoding.color: string or object
encoding.color.value: color
encoding.color.field: string
encoding.color.scale.type: ordinal|linear|threshold
encoding.color.scale.domain: list of (string or number)
encoding.color.scale.range: list of color
encoding.color.scale.invalid: color
encoding.color.scale.unknown: color
encoding.color.scale.names: list of (string or number)
encoding.color.scale.scheme: viridis|magma|inferno|cividis|juicebox|fall|reds|blues|redblue|purpleorange|redgreyblue|redyellowblue|tableau10|tableau20|category10|set1|set2|dark2|okabeito|tolbright|tolmuted
encoding.color.scale.reverse: boolean
encoding.color.scale.domainMid: number
encoding.color.scale.domainMin: number
encoding.color.scale.domainMax: number
encoding.color.scale.domainQuantile: number = 1
encoding.color.legend.title: string
encoding.color.legend.descending: boolean
legend: HiddenLegend
coverage.show: boolean = false
coverage.height: number = 45
coverage.encoding.y.scale.type: linear|log|symlog = "linear"
coverage.encoding.y.scale.domainMin: number
coverage.encoding.y.scale.domainMax: number
coverage.encoding.y.scale.zero: boolean = true
coverage.encoding.y.scale.fenceQuantile: number = 1
coverage.encoding.y.scale.constant: number = 1
coverage.encoding.y.scale.share: string
coverage.encoding.y.axis: YAxis
coverage.encoding.y.rules: list of ValueScaleRule
coverage.interbase.show: boolean = true
coverage.interbase.filter: list of FieldPredicate
coverage.alleles.show: boolean = true
coverage.alleles.filter: list of FieldPredicate
pileup.show: boolean = true
pileup.collapsed: boolean = true
pileup.mark.height: number = 7
pileup.maxLayoutHeight: number = 6000
pileup.mismatches.show: boolean = true
pileup.mismatches.encoding.opacity: number or baseQuality or object
pileup.mismatches.encoding.opacity.value: number
pileup.mismatches.encoding.opacity.field: baseQuality
pileup.mismatches.encoding.opacity.scale.domainMin: number = 5
pileup.mismatches.encoding.opacity.scale.domainMax: number = 20
pileup.mismatches.encoding.opacity.scale.range: list of (string or number) = ["0.1","1"]
pileup.softclips.show: boolean = false
pileup.connectors.show: boolean = false
readConnections.show: boolean = false
readConnections.mark: link|rule or object
readConnections.mark.type: link|rule = "link"
readConnections.height: number = 35
readConnections.placement: overlay|above|below = "below"
readConnections.encoding.strokeWidth: reads or number or object
readConnections.encoding.strokeWidth.value: number
readConnections.encoding.strokeWidth.field: reads
readConnections.encoding.strokeWidth.scale.type: log|linear = "log"
readConnections.encoding.strokeWidth.scale.range: list of (string or number)
readConnections.ordinaryPairs.show: boolean
tooltip: field or object
tooltip.field: field
data: SyntenyData
panelHeight: number (track entry only)
parkedColors: any (track entry only)
retired mouseover: now tooltip.field
retired colorBy: now encoding.color.field
retired pileupDisplay: now pileup.mark.height, pileup.maxLayoutHeight
retired snpCoverageDisplay: now coverage.encoding.y.scale.domainMin, coverage.height
retired scaleType: now coverage.encoding.y.scale.type
retired autoscale: now coverage.encoding.y.scale.fenceQuantile
retired minScore: now coverage.encoding.y.scale.domainMin
retired maxScore: now coverage.encoding.y.scale.domainMax
retired lineWidth: now readConnections.encoding.strokeWidth.value
retired featureHeight: now pileup.mark.height
retired maxHeight: now pileup.maxLayoutHeight
retired hideMismatches: now a current setting
retired mismatchAlpha: now pileup.mismatches.encoding.opacity.field, pileup.mismatches.encoding.opacity.value
retired renderers: now pileup.mark.height, pileup.maxLayoutHeight, pileup.mismatches.encoding.opacity.field, pileup.mismatches.encoding.opacity.value, pileup.mismatches.show
retired showLegend: now legend.show
retired colorBySetting: now encoding.color.field
retired filterBy: now filter
retired filterBySetting: now filter
retired sortedBy: now sort.field, sort.pos, sort.refName
retired trackMaxHeight: now pileup.maxLayoutHeight
retired snpCovHeight: now coverage.height
retired hideMismatchesSetting: now pileup.mismatches.show (inverted)
retired showSoftClipping: now pileup.softclips.show
retired drawInter: now filter
retired drawLongRange: now filter
retired drawCloud: now pileup.show, readConnections.mark, readConnections.show, unit
retired drawSingletons: now filter
retired drawProperPairs: now readConnections.ordinaryPairs.show
retired scale: now coverage.encoding.y.scale.type
retired constraints: now coverage.encoding.y.scale.domainMax, coverage.encoding.y.scale.domainMin
retired displayCrossHatches: now coverage.encoding.y.axis.grid
retired minArcScore: now filter
retired showInterbaseCounts: now coverage.interbase.show
retired showInterbaseIndicators: now coverage.interbase.show
retired PileupDisplay: now coverage.show, encoding.color.field, pileup.maxLayoutHeight, pileup.show, readConnections.show, unit
retired SNPCoverageDisplay: now coverage.encoding.y.axis.grid, coverage.encoding.y.scale.type, coverage.show, pileup.show, readConnections.show, unit
retired lowerPanelType: now pileup.show, readConnections.show, unit
retired and ignored: maxFeatureScreenDensity, maxDisplayedBpPerPx, fetchSizeLimit, jexlFilters, defaultRendering, colorScheme, numStdDev, inverted, multiTicks, jitter, hideSmallIndels, hideLargeIndels, minSubfeatureWidth
```

### MultiWaySyntenyDisplay

[Details](/docs/config/multiwaysyntenydisplay)

```text
encoding.color: field or object
encoding.color.value: color|jexl
encoding.color.field: field
encoding.color.scale.type: ordinal|threshold|linear|log|symlog
encoding.color.scale.domain: list of (string or number)
encoding.color.scale.range: list of color
encoding.color.scale.unknown: color
encoding.color.scale.invalid: color
encoding.color.scale.names: list of (string or number)
encoding.color.scale.scheme: viridis|magma|inferno|cividis|juicebox|fall|reds|blues|redblue|purpleorange|redgreyblue|redyellowblue|tableau10|tableau20|category10|set1|set2|dark2|okabeito|tolbright|tolmuted
encoding.color.scale.reverse: boolean
encoding.color.scale.domainMid: number
encoding.color.scale.domainMin: number
encoding.color.scale.domainMax: number
encoding.color.scale.domainQuantile: number = 1
encoding.color.legend.title: string
encoding.color.legend.descending: boolean
utrs.encoding.color.value: color|jexl
data: SyntenyData
rows: auto|assembly|refName|piece or object
rows.field: auto|assembly|refName|piece = "auto"
rows.sort: list of (string or number) or string
rows.tree: RowTree
rows.axis.tree: boolean = true
rows.axis.branchLength: boolean = true
rows.axis.width: number = 80
rows.order: auto|listed|structure = "auto"
rows.labels: map of string
rows.colors: map of string
rows.spans: map of string
rows.kept: list of (string or number) or string
ribbons.encoding.color: string or object
ribbons.encoding.color.value: color
ribbons.encoding.color.field: string
ribbons.encoding.color.scale.type: linear|threshold|ordinal
ribbons.encoding.color.scale.domain: list of (string or number)
ribbons.encoding.color.scale.range: list of color
ribbons.encoding.color.scale.scheme: viridis|magma|inferno|cividis|juicebox|fall|reds|blues|redblue|purpleorange|redgreyblue|redyellowblue|tableau10|tableau20|category10|set1|set2|dark2|okabeito|tolbright|tolmuted
ribbons.encoding.color.scale.reverse: boolean
ribbons.encoding.color.scale.domainMid: number
ribbons.encoding.color.scale.domainMin: number
ribbons.encoding.color.scale.domainMax: number
ribbons.encoding.color.scale.names: list of (string or number)
ribbons.encoding.color.scale.unknown: color
ribbons.encoding.color.scale.invalid: color
ribbons.encoding.color.legend.title: string
ribbons.encoding.color.legend.descending: boolean
ribbons.encoding.opacity: number or string or object
ribbons.encoding.opacity.value: number
ribbons.encoding.opacity.field: string
ribbons.encoding.opacity.scale.type: threshold
ribbons.encoding.opacity.scale.domain: list of (string or number)
ribbons.encoding.opacity.scale.range: list of (string or number)
ribbons.encoding.opacity.scale.domainMin: number
ribbons.encoding.opacity.scale.domainMax: number
ribbons.mark.interpolate: linear|bump = "linear"
ribbons.indels: SyntenyIndels
ribbons.filter: list of FieldPredicate
laneGeneTracks: list of string
legend: Legend
axis.show: boolean = true
offscreen.show: boolean = true
labels.name: FeatureNameLabel
labels.lanes.placement: above|overlay = "above"
laneTracks: list of object
laneTracks[].name: string
laneTracks[].tracks: list of string
laneTracks[].fromSequence: adapter
laneTracks[].height: number = 24
laneTracks[].encoding.y.scale.type: linear|log|symlog = "linear"
laneTracks[].encoding.y.scale.domainMin: number
laneTracks[].encoding.y.scale.domainMax: number
laneTracks[].encoding.y.scale.zero: boolean = true
laneTracks[].encoding.y.scale.fenceQuantile: number = 0.99
laneTracks[].encoding.y.scale.constant: number = 0
laneTracks[].origin: number = 0
laneTracks[].marks: list of Mark
laneTracks[].fetchSizeLimit: number = 6000000
laneTracks[].forceLoad: boolean = false
height: number = 240
panelHeight: number (track entry only)
parkedColors: any (track entry only)
hiddenLaneNames: any (track entry only)
frozenLanes: any (track entry only)
lanePins: any (track entry only)
cladePick: any (track entry only)
namedPieces: any (track entry only)
```

### LinearReferenceSequenceDisplay

[Details](/docs/config/linearreferencesequencedisplay)

```text
height: number
forward.show: boolean = true
reverse.show: boolean = true
translation.show: boolean = true
fetchSizeLimit: number = 1000000
forceLoad: boolean = false
panelHeight: number (track entry only)
retired showForward: now forward.show
retired showReverse: now reverse.show
retired showTranslation: now translation.show
retired and ignored: renderer
```

### LinearVariantDisplay

[Details](/docs/config/linearvariantdisplay)

```text
fetchSizeLimit: number = 1000000
forceLoad: boolean = false
height: number
variantLayout: genomic|columns = "genomic"
connectors.show: boolean = true
connectors.height: number = 20
filter: list of FieldPredicate
rows: sample|haplotype or object
rows.sort: list of (string or number) or string
rows.labels: map of string
rows.tree: RowTree
rows.colors: map of string
rows.color: RowColor
rows.annotations: list of RowAnnotation
rows.subtitle: string = "relationship"
rows.axis: RowAxisWithGrid
rows.filter: list of RowPredicate
rows.kept: list of (string or number) or string
rows.hidden: list of (string or number) or string
rows.field: sample|haplotype = "sample"
rows.step: number or fit = "fit"
rows.sites: list of object
rows.sites[].field: string
rows.sites[].locus: string
rows.sites[].ref: string
rows.sites[].alt: string
tooltip.show: boolean = true
encoding.color: field or object
encoding.color.value: color|jexl
encoding.color.field: field
encoding.color.scale.type: ordinal|threshold|linear|log|symlog|identity
encoding.color.scale.domain: list of (string or number)
encoding.color.scale.range: list of color
encoding.color.scale.unknown: color
encoding.color.scale.invalid: color
encoding.color.scale.names: list of (string or number)
encoding.color.scale.scheme: viridis|magma|inferno|cividis|juicebox|fall|reds|blues|redblue|purpleorange|redgreyblue|redyellowblue|tableau10|tableau20|category10|set1|set2|dark2|okabeito|tolbright|tolmuted
encoding.color.scale.reverse: boolean
encoding.color.scale.domainMid: number
encoding.color.scale.domainMin: number
encoding.color.scale.domainMax: number
encoding.color.scale.domainQuantile: number = 1
encoding.color.legend.title: string
encoding.color.legend.descending: boolean
legend: Legend
facet: field or object
facet.field: field
facet.sort: list of (string or number) or string
records.show: boolean = true
records.height: number
records.maxFeatureScreenDensity: number = 1
records.compactness: normal|compact|superCompact
records.collapsed: boolean = false
records.mark.height: number = 10
records.facet: field or object
records.facet.field: field
records.facet.sort: list of (string or number) or string
records.facet.hidden: list of (string or number) or string
records.tooltip: field or object
records.tooltip.field: field = "jexl:get(feature,'_mouseOver')||get(feature,'name')||get(feature,'function')||get(feature,'id')"
records.labels.name: FeatureNameLabel
records.labels.description: field or object
records.labels.description.show: boolean = true
records.labels.description.field: field = "jexl:get(feature,'note') || get(feature,'description') || get(feature,'function') || getUnbranched(feature,'product')"
genotypes.show: boolean
genotypes.reference.show: boolean = false
heightMode: fixed|grow|fit = "fit"
growMaxHeight: number = 800
panelHeight: number (track entry only)
parkedColors: any (track entry only)
runClustering: boolean (track entry only)
clusterRegion: string (track entry only)
sortRowsBy: any (track entry only)
featureHighlights: list of object (track entry only)
featureHighlights[].refName: string (track entry only)
featureHighlights[].start: number (track entry only)
featureHighlights[].end: number (track entry only)
featureHighlights[].name: string (track entry only)
featureHighlights[].featureId: string (track entry only)
retired maxFeatureScreenDensity: now records.maxFeatureScreenDensity
retired mouseover: now records.tooltip.field
retired jexlFilters: now filter
retired renderer: now encoding.color.value
retired displayMode: now records.collapsed, records.compactness
retired featureHeight: now records.mark.height
retired showLabels: now records.labels.name.show
retired showDescriptions: now records.labels.description.show
retired color1: now encoding.color.value
retired renderingMode: now rows.field
retired showSidebarLabels: now rows.axis.labels
retired showTree: now rows.axis.tree
retired showReferenceAlleles: now genotypes.reference.show
retired colorBy: now rows.color
retired minorAlleleFrequencyFilter: now filter
retired layout: now rows.sort
retired clusterTree: now rows.tree
retired subtreeFilter: now rows.kept
retired treeAreaWidth: now rows.axis.width
retired showTreeSetting: now rows.axis.tree
retired showSidebarLabelsSetting: now rows.axis.labels
retired jexlFiltersSetting: now filter
retired renderingModeSetting: now rows.field
retired lineZoneHeight: now connectors.height
retired referenceDrawingModeSetting: now genotypes.reference.show
retired rowHeightMode: now rows.step
retired trackDisplayMode: now records.collapsed, records.compactness
retired trackShowLabels: now records.labels.name.show
retired trackShowDescriptions: now records.labels.description.show
retired and ignored: maxDisplayedBpPerPx, maxHeight, autoscale, minScore, maxScore, scaleType, inverted, numStdDev, minimalTicks, minorAlleleFrequencyFilterSetting
```

### LDTrackDisplay

[Details](/docs/config/ldtrackdisplay)

```text
height: number = 400
heightMode: fixed|fit = "fixed"
fetchSizeLimit: number = 20000000
forceLoad: boolean = false
connectors.show: boolean = true
connectors.height: number = 100
encoding.color: r2|dprime or object
encoding.color.field: r2|dprime = "r2"
encoding.color.scale.type: linear|threshold
encoding.color.scale.domain: list of (string or number)
encoding.color.scale.range: list of color
encoding.color.scale.scheme: viridis|magma|inferno|cividis|juicebox|fall|reds|blues|redblue|purpleorange|redgreyblue|redyellowblue
encoding.color.scale.reverse: boolean
encoding.color.scale.domainMin: number
encoding.color.scale.domainMax: number
encoding.color.scale.domainMid: number
encoding.color.legend.title: string
encoding.color.legend.descending: boolean
legend.show: boolean
labels.name.show: boolean = false
variantLayout: genomic|columns = "columns"
panelHeight: number (track entry only)
parkedColors: any (track entry only)
indexSnp: string (track entry only)
indexSnpId: string (track entry only)
retired ldMetric: now encoding.color.field
retired showLegend: now legend.show
retired lineZoneHeight: now connectors.height
retired fitToHeight: now heightMode
retired useGenomicPositions: now variantLayout
retired showLabels: now labels.name.show
retired and ignored: maxFeatureScreenDensity, maxDisplayedBpPerPx, mouseover, jexlFilters, showVerticalGuides, tickHeight, maxHeight, colorScheme, signedLD, showLDTriangle, showRecombination, recombinationZoneHeight, minorAlleleFrequencyFilter, lengthCutoffFilter, hweFilterThreshold, callRateFilter
```

### LinearWiggleDisplay

[Details](/docs/config/linearwiggledisplay)

```text
mark: bar|point|line|rect or object
mark.type: bar|point|line|rect = "bar"
mark.interpolate: step|linear = "step"
mark.extent: min-max|none = "min-max"
rows: string or object
rows.sort: list of (string or number) or string
rows.labels: map of string
rows.tree: RowTree
rows.colors: map of string
rows.color: RowColor
rows.annotations: list of RowAnnotation
rows.subtitle: string
rows.axis: RowAxisWithGrid
rows.filter: list of RowPredicate
rows.kept: list of (string or number) or string
rows.hidden: list of (string or number) or string
rows.field: string
height: number = 100
fetchSizeLimit: number = 5000000
forceLoad: boolean = false
encoding.color: ""|score|source or object
encoding.color.field: ""|score|source
encoding.color.value: color
encoding.color.scale.type: linear|threshold
encoding.color.scale.domain: list of (string or number)
encoding.color.scale.range: list of color
encoding.color.scale.scheme: viridis|magma|inferno|cividis|juicebox|fall|reds|blues|redblue|purpleorange|redgreyblue|redyellowblue|tableau10|tableau20|category10|set1|set2|dark2|okabeito|tolbright|tolmuted
encoding.color.scale.reverse: boolean
encoding.color.scale.domainMid: number
encoding.color.scale.names: list of (string or number)
encoding.color.legend.title: string
encoding.y: field or object
encoding.y.scale.type: linear|log|symlog = "linear"
encoding.y.scale.domainMin: number
encoding.y.scale.domainMax: number
encoding.y.scale.zero: boolean = true
encoding.y.scale.fenceQuantile: number = 0.99
encoding.y.scale.constant: number = 0
encoding.y.scale.share: string
encoding.y.axis: YAxis
encoding.y.rules: list of ValueScaleRule
encoding.y.field: field = "score"
encoding.size: number or object
encoding.size.value: number
encoding.strokeWidth: number or object
encoding.strokeWidth.value: number
data.resolution: number = 1
origin: number = 0
legend: Legend
panelHeight: number (track entry only)
parkedColors: any (track entry only)
runClustering: boolean (track entry only)
clusterRegion: string (track entry only)
sortRowsBy: any (track entry only)
retired displayCrossHatches: now encoding.y.axis.grid
retired scaleType: now encoding.y.scale.type
retired autoscale: now encoding.y.scale.fenceQuantile
retired minScore: now encoding.y.scale.domainMin
retired maxScore: now encoding.y.scale.domainMax
retired renderers: now encoding.color.value, encoding.y.field, mark.extent
retired defaultRendering: now mark.interpolate, mark.type, rows.field
retired rendererTypeNameState: now mark.type
retired scale: now encoding.y.scale.type
retired constraints: now encoding.y.scale.domainMax, encoding.y.scale.domainMin
retired color: now encoding.color.value
retired posColor: now encoding.color.scale.range
retired negColor: now encoding.color.scale.range
retired summaryScoreMode: now encoding.y.field, mark.extent
retired resolution: now data.resolution
retired showSidebar: now encoding.y.axis.show, legend.show
retired layout: now rows.colors, rows.sort
retired clusterTree: now rows.tree
retired subtreeFilter: now rows.kept
retired treeAreaWidth: now rows.axis.width
retired showTreeSetting: now rows.axis.tree
retired showSidebarLabelsSetting: now rows.axis.labels
retired and ignored: maxFeatureScreenDensity, maxDisplayedBpPerPx, mouseover, jexlFilters, minimalTicks, numStdDev, inverted
```

### LinearMafDisplay

[Details](/docs/config/linearmafdisplay)

```text
fetchSizeLimit: number = 5000000
forceLoad: boolean = false
height: number = 300
encoding.color: identity|refNameRank or object
encoding.color.value: color
encoding.color.field: identity|refNameRank
encoding.color.scale.domain: list of (string or number)
encoding.color.scale.range: list of color
encoding.color.scale.names: list of (string or number)
encoding.color.scale.scheme: viridis|magma|inferno|cividis|juicebox|fall|reds|blues|redblue|purpleorange|redgreyblue|redyellowblue
encoding.color.scale.reverse: boolean
encoding.color.scale.domainMin: number
encoding.color.scale.domainMax: number
encoding.color.scale.domainMid: number
encoding.color.legend.title: string
encoding.y: identity or object
encoding.y.field: identity
rows.sort: list of (string or number) or string
rows.labels: map of string
rows.tree: RowTree
rows.colors: map of string
rows.color: RowColor
rows.annotations: list of RowAnnotation
rows.subtitle: string
rows.axis.tree: boolean = true
rows.axis.branchLength: boolean = true
rows.axis.labels: boolean = true
rows.axis.width: number = 80
rows.filter: list of RowPredicate
rows.kept: list of (string or number) or string
rows.hidden: list of (string or number) or string
legend: Legend
coverage.show: boolean = true
coverage.height: number = 45
coverage.encoding.y.scale.type: linear|log|symlog = "linear"
coverage.encoding.y.scale.domainMin: number
coverage.encoding.y.scale.domainMax: number
coverage.encoding.y.scale.zero: boolean = true
coverage.encoding.y.scale.fenceQuantile: number = 1
coverage.encoding.y.scale.constant: number = 1
coverage.encoding.y.scale.share: string
coverage.encoding.y.axis: YAxis
coverage.encoding.y.rules: list of ValueScaleRule
coverage.interbase.show: boolean = true
coverage.interbase.filter: list of FieldPredicate
coverage.alleles.show: boolean = true
coverage.alleles.filter: list of FieldPredicate
alignments.show: boolean = true
alignments.mark.height.band: number = 0.8
alignments.mismatches.show: boolean = true
alignments.bases.show: boolean = false
alignments.bases.encoding.color: base|codon or object
alignments.bases.encoding.color.field: base|codon = "base"
alignments.inversions.show: boolean = false
alignments.frames.show: boolean = false
alignments.reference.show: boolean = true
conservation.show: boolean = false
conservation.height: number = 40
conservation.unit: base|codon = "base"
conservation.encoding.y.scale.domainMin: number
conservation.encoding.y.scale.domainMax: number
panelHeight: number (track entry only)
parkedColors: any (track entry only)
runClustering: boolean (track entry only)
clusterRegion: string (track entry only)
sortRowsBy: any (track entry only)
retired treeAreaWidth: now rows.axis.width
retired subtreeFilter: now rows.kept
retired and ignored: maxFeatureScreenDensity, maxDisplayedBpPerPx, mouseover, jexlFilters
```

### LinearHicDisplay

[Details](/docs/config/linearhicdisplay)

```text
height: number = 300
heightMode: fixed|fit = "fixed"
encoding.color: observed|observed/expected|observed/control or object
encoding.color.field: observed|observed/expected|observed/control = "observed"
encoding.color.scale.type: linear|symlog|log
encoding.color.scale.scheme: viridis|magma|inferno|cividis|juicebox|fall|reds|blues|redblue|purpleorange|redgreyblue|redyellowblue
encoding.color.scale.reverse: boolean
encoding.color.scale.domainMid: number
encoding.color.scale.domainMin: number
encoding.color.scale.domainMax: number
encoding.color.scale.domainQuantile: number = 0.95
encoding.color.legend.title: string
legend.show: boolean
data.resolution: number = 0
data.normalization: string = "KR"
filter: list of FieldPredicate
panelHeight: number (track entry only)
parkedColors: any (track entry only)
retired jexlFilters: now filter
retired resolution: now data.resolution
retired useLogScale: now encoding.color.scale.type
retired colorScheme: now encoding.color.scale.reverse, encoding.color.scale.scheme
retired activeNormalization: now data.normalization
retired showLegend: now legend.show
retired and ignored: maxFeatureScreenDensity, maxDisplayedBpPerPx, fetchSizeLimit, mouseover, renderer, mode
```

### LinearManhattanDisplay

[Details](/docs/config/linearmanhattandisplay)

```text
height: number = 100
fetchSizeLimit: number = 1000000
forceLoad: boolean = false
marks: list of Mark
transform: list of MarkTransform
facet: MarkFacet
rows: field or object
rows.sort: list of (string or number) or string
rows.labels: map of string
rows.tree: RowTree
rows.colors: map of string
rows.color: RowColor
rows.annotations: list of RowAnnotation
rows.subtitle: string
rows.axis: RowAxisWithGrid
rows.filter: list of RowPredicate
rows.kept: list of (string or number) or string
rows.hidden: list of (string or number) or string
rows.field: field
rows.step: number or fit = "fit"
rows.groups: list of object
rows.groups[].match: string
rows.groups[].group: string
encoding: MarkDisplayEncoding
origin: number = 0
legend: Legend
tooltip: field or object
tooltip.show: boolean = true
tooltip.field: field
filter: list of FieldPredicate
panelHeight: number (track entry only)
runClustering: boolean (track entry only)
clusterRegion: string (track entry only)
sortRowsBy: any (track entry only)
hiddenCategories: any (track entry only)
indexSnp: string (track entry only)
retired jexlFilters: now filter
retired and ignored: maxFeatureScreenDensity, maxDisplayedBpPerPx, mouseover
```

### LinearMarkDisplay

[Details](/docs/config/linearmarkdisplay)

```text
height: number = 150
fetchSizeLimit: number = 1000000
forceLoad: boolean = false
marks: list of Mark
transform: list of MarkTransform
facet: MarkFacet
rows: field or object
rows.sort: list of (string or number) or string
rows.labels: map of string
rows.tree: RowTree
rows.colors: map of string
rows.color: RowColor
rows.annotations: list of RowAnnotation
rows.subtitle: string
rows.axis: RowAxisWithGrid
rows.filter: list of RowPredicate
rows.kept: list of (string or number) or string
rows.hidden: list of (string or number) or string
rows.field: field
rows.step: number or fit = "fit"
rows.groups: list of object
rows.groups[].match: string
rows.groups[].group: string
encoding: MarkDisplayEncoding
origin: number = 0
legend: Legend
tooltip: field or object
tooltip.show: boolean = true
tooltip.field: field
filter: list of FieldPredicate
panelHeight: number (track entry only)
runClustering: boolean (track entry only)
clusterRegion: string (track entry only)
sortRowsBy: any (track entry only)
hiddenCategories: any (track entry only)
retired jexlFilters: now filter
retired and ignored: maxFeatureScreenDensity, maxDisplayedBpPerPx, mouseover, renderer, color
```

### LinearMultiRowFeatureDisplay

[Details](/docs/config/linearmultirowfeaturedisplay)

```text
height: number = 150
fetchSizeLimit: number = 5000000
forceLoad: boolean = false
marks: list of Mark
transform: list of MarkTransform
facet: MarkFacet
rows: field or object
rows.sort: list of (string or number) or string
rows.labels: map of string
rows.tree: RowTree
rows.colors: map of string
rows.color: RowColor
rows.annotations: list of RowAnnotation
rows.subtitle: string
rows.axis: RowAxisWithGrid
rows.filter: list of RowPredicate
rows.kept: list of (string or number) or string
rows.hidden: list of (string or number) or string
rows.field: field = "type"
rows.step: number or fit = "fit"
rows.groups: list of object
rows.groups[].match: string
rows.groups[].group: string
encoding: MarkDisplayEncoding
origin: number = 0
legend: Legend
tooltip: field or object
tooltip.show: boolean = true
tooltip.field: field = "name"
filter: list of FieldPredicate
panelHeight: number (track entry only)
runClustering: boolean (track entry only)
clusterRegion: string (track entry only)
sortRowsBy: any (track entry only)
hiddenCategories: any (track entry only)
parkedColors: any (track entry only)
retired jexlFilters: now filter
retired and ignored: maxFeatureScreenDensity, maxDisplayedBpPerPx, mouseover
```

## Views

What a view in `defaultSession.views` or a session spec takes, described in
[](/docs/urlparams). Synteny color, opacity and filter are set here, on the
view.

### LinearGenomeView

```text
id: string
displayName: string
minimized: boolean
windowStartBp: number
windowWidthBp: number
legacyBpPerPx: number
displayedRegions: any
tracks: list of trackId|track entry
header.show: boolean = true
header.overview: ViewPart
zoomOf: string
emptyMessage: ViewPart
centerLine.show: boolean
cytobands.show: boolean
trackLabels: ""|offset|overlapping|hidden
axis.grid: boolean = true
translation.frame: boolean
translation.aminoAcids: boolean
trackOutlines.show: boolean
scalebarOnly: boolean
launch: any
loc: string
grow: any
showHitTrack: any
assembly: string or list of string
regions: any
tracklist: any
nav: any
highlight: list of (string or object)
retired bpPerPx: converted on load
retired offsetPx: converted on load
retired highlightsVisible: converted on load
retired labelsVisible: converted on load
retired trackSelectorType: converted on load
retired hideHeader: now header.show (inverted)
retired hideHeaderOverview: now header.overview.show (inverted)
retired hideNoTracksActive: now emptyMessage.show (inverted)
retired showCenterLine: now centerLine.show
retired showCytobands: now cytobands.show
retired showCytobandsSetting: now cytobands.show
retired showTrackOutlines: now trackOutlines.show
retired showGridlines: now axis.grid
retired colorByCDS: now translation.frame
```

### CircularView

```text
id: string
displayName: string
minimized: boolean
filter: list of FieldPredicate
parkedColors: any
encoding: SyntenyEncoding
trackColors: map of string
render.antialias: boolean
render.declutter: boolean = true
offsetRadians: number
zoomedBpPerPx: number
panX: number
panY: number
tracks: list of trackId|track entry
resizeHandle: ViewPart
trackSelectorButton: ViewPart
importForm: ViewPart
legend: HiddenLegend
height: number
displayedRegions: any
regionsBeforeHiding: any
minimumRadiusPx: number
spacingPx: number
paddingPx: number
minVisibleWidth: number
launch: any
assembly: string or list of string
regions: any
autoDiagonalize: any
retired trackSelectorType: converted on load
retired bpPerPx: converted on load
retired autoFit: converted on load
retired hideVerticalResizeHandle: now resizeHandle.show (inverted)
retired hideTrackSelectorButton: now trackSelectorButton.show (inverted)
retired disableImportForm: now importForm.show (inverted)
```

### DotplotView

```text
id: string
displayName: string
minimized: boolean
filter: list of FieldPredicate
parkedColors: any
encoding: SyntenyEncoding
trackColors: map of string
data: SyntenyData
legend: Legend
height: number
assemblyNames: list of string
indels: SyntenyIndels
axis.grid: boolean = true
axis.labels: boolean = true
coord.ratio: 1
lineWidth: number
hview.id: string
hview.displayedRegions: any
hview.bpPerPx: number
hview.offsetPx: number
hview.minimumBlockWidth: number
vview.id: string
vview.displayedRegions: any
vview.bpPerPx: number
vview.offsetPx: number
vview.minimumBlockWidth: number
tracks: list of trackId|track entry
launch: any
views: list of view
highlight: list of (string or object)
autoDiagonalize: any
retired colorBy: converted on load
retired alpha: converted on load
retired drawCigar: converted on load
retired trackSelectorType: converted on load
retired viewTrackConfigs: converted on load
```

### LinearSyntenyView

```text
id: string
displayName: string
minimized: boolean
filter: list of FieldPredicate
parkedColors: any
encoding: SyntenyEncoding
trackColors: map of string
data: SyntenyData
legend: Legend
render.antialias: boolean
render.declutter: boolean = true
indels: SyntenyIndels
mark.interpolate: linear|bump = "linear"
axis.grid: boolean = false
offscreen.show: boolean = true
overdrawPx: number
launch: any
navigation.follow: boolean = false
navigation.anchor: number = 0
coord.ratio: 1
diagonalizeAnchorRow: number
levels: list of object
levels[].id: string
levels[].type: string
levels[].tracks: list of track
levels[].height: number
views: list of view
tracks: list of (trackId|track entry or list of trackId|track entry)
levelHeights: any
autoDiagonalize: any
collapseEmptyRows: any
retired colorBy: converted on load
retired alpha: converted on load
retired drawCigar: converted on load
retired trackSelectorType: converted on load
retired viewTrackConfigs: converted on load
retired drawCIGAR: converted on load
retired drawCIGARMatchesOnly: converted on load
retired drawCurves: converted on load
retired drawLocationMarkers: converted on load
```

### SpreadsheetView

```text
id: string
displayName: string
minimized: boolean
height: number
resizeHandle: ViewPart
drilldownTracks: list of string
importWizard.fileType: VCF|BED|BEDPE|STAR-Fusion
importWizard.selectedAssemblyName: string
importWizard.cachedFileLocation: any
spreadsheet.rowSet: any
spreadsheet.columns: any
spreadsheet.assemblyName: string
spreadsheet.visibleColumns: any
spreadsheet.svTypeFilter: list of string
spreadsheet.svEventFilter: string
spreadsheet.filterText: string
spreadsheet.sortField: string
spreadsheet.sortAscending: boolean
launch: any
assembly: string or list of string
uri: any
track: any
baseUri: any
fileType: any
filterText: any
svTypeFilter: any
svEventFilter: any
retired hideVerticalResizeHandle: now resizeHandle.show (inverted)
```

### SvInspectorView

```text
id: string
displayName: string
minimized: boolean
height: number
onlyDisplayRelevantRegionsInCircularView: boolean
spreadsheetWidthFraction: number
spreadsheetView: SpreadsheetView
circularView: CircularView
launch: any
assembly: string or list of string
uri: any
track: any
baseUri: any
fileType: any
filterText: any
svTypeFilter: any
svEventFilter: any
drilldownTracks: any
```

### BreakpointSplitView

```text
id: string
displayName: string
minimized: boolean
linkViews: boolean
header: ViewPart
views: list of view
launch: any
retired height: converted on load
retired showIntraviewLinks: converted on load
retired interactiveOverlay: converted on load
retired showHeader: now header.show
```

## Session

```text
id: string
name: string
focusedViewId: string
highlights: list of any
highlightBands.show: boolean = true
highlightBands.labels: ViewPart
heldForMissingPlugins: any
drawerPosition: left|right
drawerWidth: integer
widgets: map of object
activeWidgets: map of string
minimized: boolean
views: list of view
stickyViewHeaders: boolean
sessionTracks: list of track
trackConfigDeltas: any
sessionAssemblies: list of Assembly
temporaryAssemblies: list of Assembly
layout: SessionLayout or object
layout.id: string
layout.size: number
layout.direction: row|column
layout.children: list of object
layout.tabs: list of object
layout.activeTabId: string
activePanelId: string
maximizedPanelId: string
connectionInstances: list of object
connectionInstances[]<UCSCTrackHubConnection>.tracks: any
connectionInstances[]<UCSCTrackHubConnection>.configuration: string or UCSCTrackHubConnection
connectionInstances[]<UCSCTrackHubConnection>.silent: boolean
connectionInstances[]<UCSCTrackHubConnection>.type: UCSCTrackHubConnection
connectionInstances[]<JB2TrackHubConnection>.tracks: any
connectionInstances[]<JB2TrackHubConnection>.configuration: string or JB2TrackHubConnection
connectionInstances[]<JB2TrackHubConnection>.silent: boolean
connectionInstances[]<JB2TrackHubConnection>.type: JB2TrackHubConnection
connectionInstances[]<JBrowse1Connection>.tracks: any
connectionInstances[]<JBrowse1Connection>.configuration: string or JBrowse1Connection
connectionInstances[]<JBrowse1Connection>.silent: boolean
connectionInstances[]<JBrowse1Connection>.type: JBrowse1Connection
connectionTrackConfigs: any
connectionTextSearchAdapters: any
sessionConnections: list of connection
sessionPlugins: list of any
retired useWorkspaces: converted on load
retired and ignored: margin
```

## Tracks

Every one takes:

```text
trackId: string
uri: string
index: string
csi: boolean
displayDefaults: object
name: string
description: string
metadata: any
adapter: adapter
formatAbout: FormatAbout
```

Every one but `ReferenceSequenceTrack` takes:

```text
aliases: list of string
assemblyNames: list of string
category: list of string or string
textSearch: textSearch
formatDetails: FormatDetails
```

### FeatureTrack

[Details](/docs/config/featuretrack); displays: `LinearBasicDisplay`,
`LinearWiggleDisplay`, `LinearManhattanDisplay`, `LinearMarkDisplay`,
`LinearMultiRowFeatureDisplay`

```text
displays: list of display
retired textSearching: now textSearch
retired textSearchAdapter: now textSearch.adapter
retired textSearchIndexingAttributes: now textSearch.attributes
retired and ignored: rpcDriverName
```

### AlignmentsTrack

[Details](/docs/config/alignmentstrack); displays: `LinearAlignmentsDisplay`,
`LinearMarkDisplay`

```text
displays: list of display
retired textSearching: now textSearch
retired textSearchAdapter: now textSearch.adapter
retired textSearchIndexingAttributes: now textSearch.attributes
retired and ignored: rpcDriverName
```

### ReferenceSequenceTrack

[Details](/docs/config/referencesequencetrack); displays:
`LinearReferenceSequenceDisplay`

```text
displays: list of any
sequenceType: dna|pep = "dna"
retired and ignored: rpcDriverName, rendering
```

### VariantTrack

[Details](/docs/config/varianttrack); displays: `ChordVariantDisplay`,
`LinearVariantDisplay`, `LinearMarkDisplay`

```text
displays: list of any
retired textSearching: now textSearch
retired textSearchAdapter: now textSearch.adapter
retired textSearchIndexingAttributes: now textSearch.attributes
retired and ignored: rpcDriverName
```

### LDTrack

[Details](/docs/config/ldtrack); displays: `LDTrackDisplay`

```text
displays: list of display
retired textSearching: now textSearch
retired textSearchAdapter: now textSearch.adapter
retired textSearchIndexingAttributes: now textSearch.attributes
retired and ignored: rpcDriverName
```

### QuantitativeTrack

[Details](/docs/config/quantitativetrack); displays: `LinearWiggleDisplay`,
`LinearMarkDisplay`

```text
displays: list of display
retired textSearching: now textSearch
retired textSearchAdapter: now textSearch.adapter
retired textSearchIndexingAttributes: now textSearch.attributes
retired and ignored: rpcDriverName
```

### MultiQuantitativeTrack

[Details](/docs/config/multiquantitativetrack); displays: `LinearWiggleDisplay`,
`LinearMarkDisplay`

```text
displays: list of display
retired textSearching: now textSearch
retired textSearchAdapter: now textSearch.adapter
retired textSearchIndexingAttributes: now textSearch.attributes
retired and ignored: rpcDriverName
```

### GCContentTrack

[Details](/docs/config/gccontenttrack); displays: `LinearWiggleDisplay`

```text
displays: list of display
retired textSearching: now textSearch
retired textSearchAdapter: now textSearch.adapter
retired textSearchIndexingAttributes: now textSearch.attributes
retired and ignored: rpcDriverName
```

### MafTrack

[Details](/docs/config/maftrack); displays: `LinearMafDisplay`,
`LinearMarkDisplay`

```text
displays: list of display
retired textSearching: now textSearch
retired textSearchAdapter: now textSearch.adapter
retired textSearchIndexingAttributes: now textSearch.attributes
retired and ignored: rpcDriverName
```

### HicTrack

[Details](/docs/config/hictrack); displays: `LinearHicDisplay`

```text
displays: list of display
retired textSearching: now textSearch
retired textSearchAdapter: now textSearch.adapter
retired textSearchIndexingAttributes: now textSearch.attributes
retired and ignored: rpcDriverName
```

### SyntenyTrack

[Details](/docs/config/syntenytrack); displays: `ChordSyntenyDisplay`,
`DotplotDisplay`, `LinearSyntenyDisplay`, `LGVSyntenyDisplay`,
`MultiWaySyntenyDisplay`, `LinearMarkDisplay`

```text
displays: list of display
retired textSearching: now textSearch
retired textSearchAdapter: now textSearch.adapter
retired textSearchIndexingAttributes: now textSearch.attributes
retired and ignored: rpcDriverName, trackIds
```

### GWASTrack

[Details](/docs/config/gwastrack); displays: `LinearManhattanDisplay`

```text
displays: list of display
retired textSearching: now textSearch
retired textSearchAdapter: now textSearch.adapter
retired textSearchIndexingAttributes: now textSearch.attributes
retired and ignored: rpcDriverName
```

## Adapters

### CytobandAdapter

[Details](/docs/config/cytobandadapter)

```text
cytobandLocation: file
uri: string
baseUri: string
retired cytobandsLocation: now cytobandLocation
```

### CramAdapter

[Details](/docs/config/cramadapter)

```text
fetchSizeLimit: number = 5000000
useSliceWorkerPool: boolean = true
cramLocation: file
craiLocation: file
uri: string
baseUri: string
retired and ignored: sequenceAdapter
```

### BamAdapter

[Details](/docs/config/bamadapter)

```text
bamLocation: file
index.indexType: BAI|CSI = "BAI"
index.location: file
fetchSizeLimit: number = 5000000
uri: string
baseUri: string
csi: boolean
retired and ignored: sequenceAdapter, chunkSizeLimit
```

### SamAdapter

[Details](/docs/config/samadapter)

```text
samLocation: file
samText: string
uri: string
baseUri: string
```

### HtsgetBamAdapter

[Details](/docs/config/htsgetbamadapter)

```text
htsgetBase: file or string
htsgetTrackId: string
retired and ignored: sequenceAdapter
```

### BigBedAdapter

[Details](/docs/config/bigbedadapter)

```text
bigBedLocation: file
scoreColumn: string
aggregateField: string = "geneName2"
geneHeuristic: BedGeneHeuristic
uri: string
baseUri: string
retired disableGeneHeuristic: now a current setting
```

### BedAdapter

[Details](/docs/config/bedadapter)

```text
bedLocation: file
columnNames: list of string
scoreColumn: string
autoSql: string
refNameColumn: number = 0
startColumn: number = 1
endColumn: number = 2
geneHeuristic: BedGeneHeuristic
samplesTsvLocation: file
uri: string
baseUri: string
retired disableGeneHeuristic: now a current setting
retired colRef: now refNameColumn
retired colStart: now startColumn
retired colEnd: now endColumn
```

### BedpeAdapter

[Details](/docs/config/bedpeadapter)

```text
bedpeLocation: file
columnNames: list of string
uri: string
baseUri: string
```

### BedTabixAdapter

[Details](/docs/config/bedtabixadapter)

```text
bedGzLocation: file
index: TabixIndex
columnNames: list of string
scoreColumn: string
autoSql: string
geneHeuristic: BedGeneHeuristic
samplesTsvLocation: file
uri: string
baseUri: string
csi: boolean
retired disableGeneHeuristic: now a current setting
```

### BedGraphAdapter

[Details](/docs/config/bedgraphadapter)

```text
bedGraphLocation: file
columnNames: list of string
samplesTsvLocation: file
uri: string
baseUri: string
```

### BedGraphTabixAdapter

[Details](/docs/config/bedgraphtabixadapter)

```text
bedGraphGzLocation: file
index: TabixIndex
columnNames: list of string
samplesTsvLocation: file
uri: string
baseUri: string
csi: boolean
```

### FromConfigAdapter

[Details](/docs/config/fromconfigadapter)

```text
adapterId: string
features: any
retired and ignored: featureClass
```

### FromConfigRegionsAdapter

[Details](/docs/config/fromconfigregionsadapter)

```text
adapterId: string
features: any
retired and ignored: featureClass
```

### FromConfigSequenceAdapter

[Details](/docs/config/fromconfigsequenceadapter)

```text
adapterId: string
features: any
retired and ignored: featureClass
```

### RefNameAliasAdapter

[Details](/docs/config/refnamealiasadapter)

```text
location: file
refNameColumn: number = 0
refNameColumnHeaderName: string
uri: string
baseUri: string
```

### NcbiSequenceReportAliasAdapter

[Details](/docs/config/ncbisequencereportaliasadapter)

```text
location: file
useNameOverride: boolean = true
uri: string
baseUri: string
retired useUcscNameOverride: now useNameOverride
```

### GtfAdapter

[Details](/docs/config/gtfadapter)

```text
gtfLocation: file
aggregateField: string = "gene_name"
uri: string
baseUri: string
```

### GtfTabixAdapter

[Details](/docs/config/gtftabixadapter)

```text
gtfGzLocation: file
index: TabixIndex
dontRedispatch: list of string = ["chromosome","region","contig","supercontig","scaffold"]
aggregateField: string = "gene_name"
uri: string
baseUri: string
csi: boolean
```

### Gff3TabixAdapter

[Details](/docs/config/gff3tabixadapter)

```text
gffGzLocation: file
index: TabixIndex
dontRedispatch: list of string = ["chromosome","region","contig","supercontig","scaffold"]
uri: string
baseUri: string
csi: boolean
```

### Gff3Adapter

[Details](/docs/config/gff3adapter)

```text
gffLocation: file
uri: string
baseUri: string
```

### GenbankAdapter

[Details](/docs/config/genbankadapter)

```text
genbankLocation: file
uri: string
baseUri: string
```

### GenbankSequenceAdapter

[Details](/docs/config/genbanksequenceadapter)

```text
genbankLocation: file
uri: string
baseUri: string
```

### NCListAdapter

[Details](/docs/config/nclistadapter)

```text
rootUrlTemplate: file
refNames: list of string
```

### SPARQLAdapter

[Details](/docs/config/sparqladapter)

```text
endpoint: file
queryTemplate: string
refNamesQueryTemplate: string
refNames: list of string
additionalQueryParams: list of string
```

### TwoBitAdapter

[Details](/docs/config/twobitadapter)

```text
twoBitLocation: file
chromSizesLocation: file
uri: string
baseUri: string
chromSizes: any
```

### BgzipFastaAdapter

[Details](/docs/config/bgzipfastaadapter)

```text
fastaLocation: file
faiLocation: file
metadataLocation: file
gziLocation: file
uri: string
baseUri: string
```

### ChromSizesAdapter

[Details](/docs/config/chromsizesadapter)

```text
chromSizesLocation: file
uri: string
baseUri: string
```

### IndexedFastaAdapter

[Details](/docs/config/indexedfastaadapter)

```text
fastaLocation: file
faiLocation: file
metadataLocation: file
uri: string
baseUri: string
```

### UnindexedFastaAdapter

[Details](/docs/config/unindexedfastaadapter)

```text
rewriteRefNames: string|jexl
fastaLocation: file
metadataLocation: file
uri: string
baseUri: string
```

### SequenceSearchAdapter

[Details](/docs/config/sequencesearchadapter)

```text
search: string
sequenceAdapter: adapter
searchForward: boolean = true
searchReverse: boolean = true
caseInsensitive: boolean = true
```

### CrisprGuideAdapter

[Details](/docs/config/crisprguideadapter)

```text
sequenceAdapter: adapter
pam: string = "NGG"
guideLength: number = 20
pamSide: 3prime|5prime = "3prime"
cutOffset: number = 3
cutOffsetBottom: number = 3
minGcPercent: number = 0
maxGcPercent: number = 100
excludePolyT: boolean = false
searchForward: boolean = true
searchReverse: boolean = true
```

### MotifListAdapter

[Details](/docs/config/motiflistadapter)

```text
motifs: string
sequenceAdapter: adapter
searchForward: boolean = true
searchReverse: boolean = true
```

### VcfAdapter

[Details](/docs/config/vcfadapter)

```text
vcfLocation: file
samplesTsvLocation: file
pedigreeLocation: file
uri: string
baseUri: string
```

### VcfTabixAdapter

[Details](/docs/config/vcftabixadapter)

```text
vcfGzLocation: file
index: TabixIndex
samplesTsvLocation: file
pedigreeLocation: file
fetchSizeLimit: number = 5000000
uri: string
baseUri: string
csi: boolean
```

### BcfAdapter

[Details](/docs/config/bcfadapter)

```text
bcfLocation: file
csiLocation: file
samplesTsvLocation: file
pedigreeLocation: file
fetchSizeLimit: number = 5000000
uri: string
baseUri: string
```

### SplitVcfTabixAdapter

[Details](/docs/config/splitvcftabixadapter)

```text
vcfGzLocationMap: any
indexLocationMap: any
indexType: TBI|CSI = "TBI"
samplesTsvLocation: file
pedigreeLocation: file
fetchSizeLimit: number = 5000000
```

### PlinkLDAdapter

[Details](/docs/config/plinkldadapter)

```text
ldLocation: file
uri: string
baseUri: string
```

### PlinkLDTabixAdapter

[Details](/docs/config/plinkldtabixadapter)

```text
ldLocation: file
index: TabixIndex
uri: string
baseUri: string
csi: boolean
```

### StarFusionAdapter

[Details](/docs/config/starfusionadapter)

```text
starFusionLocation: file
uri: string
baseUri: string
```

### MultiWiggleAdapter

[Details](/docs/config/multiwiggleadapter)

```text
subadapters: any
bigWigs: list of string
baseUri: string
samplesTsvLocation: file
```

### BigWigAdapter

[Details](/docs/config/bigwigadapter)

```text
bigWigLocation: file
source: string
uri: string
baseUri: string
retired and ignored: resolutionMultiplier
```

### GCContentAdapter

[Details](/docs/config/gccontentadapter)

```text
sequenceAdapter: adapter
op: content|skew|cumulativeSkew = "content"
window: number = 100
step: number or auto = "auto"
retired windowSize: now window
retired windowDelta: now step
```

### BgzipMafAdapter

[Details](/docs/config/bgzipmafadapter)

```text
mafGzLocation: file
taiLocation: file
samples: any
treeLocation: file
summaryAdapter: adapter
samplesTsvLocation: file
framesAdapter: adapter
uri: string
baseUri: string
tree: any
```

### BgzipTaffyAdapter

[Details](/docs/config/bgziptaffyadapter)

```text
tafGzLocation: file
taiLocation: file
samples: any
treeLocation: file
summaryAdapter: adapter
samplesTsvLocation: file
framesAdapter: adapter
uri: string
baseUri: string
tree: any
retired nhLocation: now treeLocation
```

### BigMafAdapter

[Details](/docs/config/bigmafadapter)

```text
bigBedLocation: file
samples: any
treeLocation: file
summaryAdapter: adapter
samplesTsvLocation: file
framesAdapter: adapter
uri: string
baseUri: string
tree: any
retired nhLocation: now treeLocation
```

### MafTabixAdapter

[Details](/docs/config/maftabixadapter)

```text
bedGzLocation: file
refSample: string
index: TabixIndex
samples: any
treeLocation: file
summaryAdapter: adapter
samplesTsvLocation: file
framesAdapter: adapter
uri: string
baseUri: string
csi: boolean
tree: any
retired nhLocation: now treeLocation
retired refAssemblyName: now refSample
```

### HicAdapter

[Details](/docs/config/hicadapter)

```text
hicLocation: file
controlAdapter: adapter
uri: string
baseUri: string
retired and ignored: resolutionMultiplier
```

### HicViewpointAdapter

[Details](/docs/config/hicviewpointadapter)

```text
hicLocation: file
viewpoint: string
normalization: string = "KR"
binSize: number
unit: contacts|contactsPerBillion = "contacts"
uri: string
baseUri: string
```

### PAFAdapter

[Details](/docs/config/pafadapter)

```text
assemblyNames: list of string
targetAssembly: string
queryAssembly: string
assemblyNameToPanSN: any
attributeColumns: list of string
pafLocation: file
uri: string
baseUri: string
```

### PIFAdapter

[Details](/docs/config/pifadapter)

```text
assemblyNames: list of string
targetAssembly: string
queryAssembly: string
assemblyNameToPanSN: any
attributeColumns: list of string
pifGzLocation: file
coarseBpPerPxThreshold: number = 10000
index: TabixIndex
uri: string
baseUri: string
csi: boolean
```

### MultiPairwiseSyntenyAdapter

[Details](/docs/config/multipairwisesyntenyadapter)

```text
subadapters: list of adapter
coarseBpPerPxThreshold: number = 10000
lanes: any
```

### DeltaAdapter

[Details](/docs/config/deltaadapter)

```text
assemblyNames: list of string
targetAssembly: string
queryAssembly: string
assemblyNameToPanSN: any
deltaLocation: file
uri: string
baseUri: string
```

### ChainAdapter

[Details](/docs/config/chainadapter)

```text
assemblyNames: list of string
targetAssembly: string
queryAssembly: string
assemblyNameToPanSN: any
chainLocation: file
uri: string
baseUri: string
```

### MCScanAnchorsAdapter

[Details](/docs/config/mcscananchorsadapter)

```text
mcscanAnchorsLocation: file
bed1Location: file
bed2Location: file
assemblyNames: list of string
uri: string
baseUri: string
bed1: any
bed2: any
retired and ignored: subadapters
```

### MCScanBlocksAdapter

[Details](/docs/config/mcscanblocksadapter)

```text
mcscanBlocksLocation: file
genomeColumns: list of object
genomeColumns[].assemblyName: string
genomeColumns[].bedLocation: file or string
assemblyNames: list of string
attributeColumns: list of string
uri: string
baseUri: string
```

### MCScanSimpleAnchorsAdapter

[Details](/docs/config/mcscansimpleanchorsadapter)

```text
mcscanSimpleAnchorsLocation: file
bed1Location: file
bed2Location: file
assemblyNames: list of string
uri: string
baseUri: string
bed1: any
bed2: any
```

### MashMapAdapter

[Details](/docs/config/mashmapadapter)

```text
assemblyNames: list of string
targetAssembly: string
queryAssembly: string
assemblyNameToPanSN: any
outLocation: file
uri: string
baseUri: string
```

### BlastTabularAdapter

[Details](/docs/config/blasttabularadapter)

```text
assemblyNames: list of string
targetAssembly: string
queryAssembly: string
assemblyNameToPanSN: any
blastTableLocation: file
columns: string = "qseqid sseqid pident length mismatch gapopen qstart qend sstart send evalue bitscore"
uri: string
baseUri: string
```

### GWASAdapter

[Details](/docs/config/gwasadapter)

```text
bedGzLocation: file
index: TabixIndex
columnNames: list of string
scoreColumn: string = "neg_log_pvalue"
autoSql: string
geneHeuristic: BedGeneHeuristic
samplesTsvLocation: file
scoreTransform: string|jexl = "none"
ldAdapter: adapter
uri: string
baseUri: string
csi: boolean
retired disableGeneHeuristic: now a current setting
```

## Text search adapters

### BigBedTextSearchAdapter

[Details](/docs/config/bigbedtextsearchadapter)

```text
bigBedLocation: file
ixLocation: file
ixxLocation: file
assemblyNames: list of string
```

### JBrowse1TextSearchAdapter

[Details](/docs/config/jbrowse1textsearchadapter)

```text
namesIndexLocation: file
assemblyNames: list of string
retired and ignored: tracks, textSearchAdapterId
```

### TrixTextSearchAdapter

[Details](/docs/config/trixtextsearchadapter)

```text
ixLocation: file
ixxLocation: file
assemblyNames: list of string
uri: string
baseUri: string
retired ixFilePath: now ixLocation
retired ixxFilePath: now ixxLocation
retired and ignored: textSearchAdapterId, metaFilePath, tracks
```

## Connections

### UCSCTrackHubConnection

[Details](/docs/config/ucsctrackhubconnection)

```text
connectionId: string
name: string = "nameOfConnection"
assemblyNames: list of string
hubTxtLocation: file
uri: string
baseUri: string
```

### JB2TrackHubConnection

[Details](/docs/config/jb2trackhubconnection)

```text
connectionId: string
name: string = "nameOfConnection"
assemblyNames: list of string
configJsonLocation: file
uri: string
baseUri: string
```

### JBrowse1Connection

[Details](/docs/config/jbrowse1connection)

```text
connectionId: string
name: string = "nameOfConnection"
assemblyNames: list of string
dataDirLocation: file
uri: string
baseUri: string
```

## Internet accounts

### OAuthInternetAccount

[Details](/docs/config/oauthinternetaccount)

```text
internetAccountId: string
name: string
description: string
authHeader: string = "Authorization"
tokenType: string = "Bearer"
domains: list of string
authEndpoint: string
tokenEndpoint: string
clientId: string
scopes: string
responseType: string = "code"
retired and ignored: state, needsPKCE
```

### ExternalTokenInternetAccount

[Details](/docs/config/externaltokeninternetaccount)

```text
internetAccountId: string
name: string
description: string
authHeader: string = "Authorization"
tokenType: string
domains: list of string
retired and ignored: validateWithHEAD
```

### HTTPBasicInternetAccount

[Details](/docs/config/httpbasicinternetaccount)

```text
internetAccountId: string
name: string
description: string
authHeader: string = "Authorization"
tokenType: string = "Basic"
domains: list of string
retired and ignored: validateWithHEAD
```

## The `configuration` object

```text
rpc.defaultDriver: string
rpc.workerCount: number = 0
formatDetails: FormatDetails
formatAbout: FormatAbout
shareURL: string = "https://share.jbrowse.org/api/v1/"
logoLocation: file
analytics.enabled: boolean = true
hierarchical.sort.trackNames: boolean = false
hierarchical.sort.categories: boolean = false
hierarchical.defaultFolderCategories: list of string
hierarchical.table.columns: list of string
hierarchical.defaultCollapsed.categoryNames: list of string
hierarchical.defaultCollapsed.topLevelCategories: boolean = false
hierarchical.defaultCollapsed.subCategories: boolean = false
preferences.animationMode: system|enabled|disabled = "enabled"
preferences.scrollZoom: boolean = false
preferences.bandChips: boolean = true
preferences.numberGrouping: boolean = true
preferences.developerMode: boolean = false
theme: any
extraThemes: any
LinearGenomeViewPlugin.trackLabels: offset|overlapping|hidden = "offset"
retired disableAnalytics: converted on load
retired logoPath: converted on load
retired and ignored: highResolutionScaling
```

## Shared settings

Objects that several of the types above hold.

### file

```text
locationType: LocalPathLocation
localPath: string
locationType: UriLocation
uri: string
baseUri: string
internetAccountId: string
internetAccountPreAuthorization.internetAccountType: string
internetAccountPreAuthorization.authInfo: any
locationType: BlobLocation
name: string
blobId: string
locationType: FileHandleLocation
handleId: string
```

### BedGeneHeuristic

```text
enabled: boolean = true
```

### FeatureNameLabel

```text
field or object
show: boolean = true
field: field = "jexl:get(feature,'name') || get(feature,'id')"
```

### FieldPredicate

```text
field or object
field: field
equal: any
lt: number
lte: number
gt: number
gte: number
oneOf: any
noneOf: any
range: any
valid: boolean
```

### FormatAbout

```text
config: any
uris.show: boolean = true
```

### FormatDetails

```text
feature: any
subfeatures: any
show: boolean = true
maxDepth: number
```

### HiddenLegend

```text
show: boolean = false
```

### Legend

```text
show: boolean = true
```

### Mark

```text
mark: bar|point|rule|line|rect|text|link or object
mark.type: bar|point|rule|line|rect|text|link = "bar"
mark.interpolate: step|linear|dome|arc|nested
mark.height.band: number = 1
mark.gapBp: number
mark.bandPosition: number
encoding.x: field = "start"
encoding.x2: field or object
encoding.x2.pos: field = "end"
encoding.x2.refName: field
encoding.y: field
encoding.row: field
encoding.color: field or object
encoding.color.value: color|jexl
encoding.color.name: string
encoding.color.field: field
encoding.color.scale.type: ordinal|linear|log|symlog|threshold|identity
encoding.color.scale.domain: list of (string or number)
encoding.color.scale.domainMin: number
encoding.color.scale.domainMax: number
encoding.color.scale.domainQuantile: number = 1
encoding.color.scale.range: list of color
encoding.color.scale.unknown: color
encoding.color.scale.invalid: color
encoding.color.scale.names: list of (string or number)
encoding.color.scale.scheme: viridis|magma|inferno|cividis|juicebox|fall|reds|blues|redblue|purpleorange|redgreyblue|redyellowblue|tableau10|tableau20|category10|set1|set2|dark2|okabeito|tolbright|tolmuted
encoding.color.scale.reverse: boolean
encoding.color.scale.domainMid: number
encoding.color.legend.title: string
encoding.color.legend.descending: boolean
encoding.color.legend.values: list of (string or number)
encoding.color.legend.invalid: string
encoding.shape: field or object
encoding.shape.value: circle|triangle-down|diamond|square or jexl = "circle"
encoding.shape.field: field
encoding.shape.scale.type: ordinal
encoding.shape.scale.range: list of circle|triangle-down|diamond|square
encoding.shape.scale.domain: list of (string or number)
encoding.shape.scale.names: list of (string or number)
encoding.shape.legend.title: string
encoding.shape.legend.values: list of (string or number)
encoding.shape.legend.invalid: string
encoding.text: field or object
encoding.text.value: string
encoding.text.field: field
encoding.size: number or field or object
encoding.size.value: number
encoding.size.field: field
encoding.size.scale.type: linear|log = "linear"
encoding.size.scale.domainMin: number
encoding.size.scale.domainMax: number
encoding.size.scale.range: list of (string or number)
encoding.strokeWidth: number or field or object
encoding.strokeWidth.value: number
encoding.strokeWidth.field: field
encoding.strokeWidth.scale.type: linear|log = "linear"
encoding.strokeWidth.scale.domainMin: number
encoding.strokeWidth.scale.domainMax: number
encoding.strokeWidth.scale.range: list of (string or number)
transform: list of MarkTransform
filter: list of FieldPredicate
minBpPerPx: number = 0
maxBpPerPx: number = 0
```

### MarkDisplayEncoding

```text
y.scale.type: linear|log|symlog = "linear"
y.scale.domainMin: number
y.scale.domainMax: number
y.scale.zero: boolean = true
y.scale.fenceQuantile: number = 1
y.scale.constant: number = 0
y.scale.share: string
y.axis: YAxis
y.rules: list of ValueScaleRule
color: field or object
color.value: color|jexl
color.name: string
color.field: field
color.scale.type: ordinal|linear|log|symlog|threshold|identity
color.scale.domain: list of (string or number)
color.scale.domainMin: number
color.scale.domainMax: number
color.scale.domainQuantile: number = 1
color.scale.range: list of color
color.scale.unknown: color
color.scale.invalid: color
color.scale.names: list of (string or number)
color.scale.scheme: viridis|magma|inferno|cividis|juicebox|fall|reds|blues|redblue|purpleorange|redgreyblue|redyellowblue|tableau10|tableau20|category10|set1|set2|dark2|okabeito|tolbright|tolmuted
color.scale.reverse: boolean
color.scale.domainMid: number
color.legend.title: string
color.legend.descending: boolean
color.legend.values: list of (string or number)
color.legend.invalid: string
```

### MarkFacet

```text
field or object
field: field
sort: list of (string or number) or string
hidden: list of (string or number) or string
transform: list of MarkTransform
shade: boolean = false
```

### MarkTransform

```text
type: filter|formula|bin|aggregate|window|coverage|flatten|cells|pileup|mate
<filter>.type: filter
<filter>.expr: string|jexl
<formula>.type: formula
<formula>.expr: string|jexl
<formula>.as: string = "value"
<bin>.type: bin
<bin>.step: number or auto = 10000
<bin>.field: string = "start"
<bin>.fields: list of string
<bin>.as: list of string = ["start","end"]
<aggregate>.type: aggregate
<aggregate>.groupby: list of string
<aggregate>.ops: list of object
<aggregate>.ops[].op: count|sum|mean|min|max|distinct = "count"
<aggregate>.ops[].field: string
<aggregate>.ops[].weight: string
<aggregate>.ops[].as: string
<window>.type: window
<window>.groupby: list of string
<window>.frame: any = [-10,10]
<window>.ops: list of object
<window>.ops[].op: count|sum|mean|min|max|distinct = "count"
<window>.ops[].field: string
<window>.ops[].weight: string
<window>.ops[].as: string
<coverage>.type: coverage
<coverage>.as: string = "coverage"
<flatten>.type: flatten
<flatten>.field: string = "subfeatures"
<flatten>.index: string
<flatten>.key: string
<flatten>.keepEmpty: boolean = false
<cells>.type: cells
<cells>.field: string = "seq"
<pileup>.type: pileup
<pileup>.as: string = "row"
<pileup>.fields: list of string = ["start","end"]
<pileup>.padding: number = 0
<mate>.type: mate
```

### RowAnnotation

```text
string or object
field: string
scale.domain: list of (string or number)
scale.range: list of color
scale.unknown: color
legend.title: string
```

### RowAxisWithGrid

```text
tree: boolean = true
branchLength: boolean = true
labels: boolean = true
width: number = 80
grid: boolean = false
```

### RowColor

```text
string or object
field: string = "name"
scale.domain: list of (string or number)
scale.range: list of color
scale.unknown: color
colors: map of string
```

### RowPredicate

```text
field or object
field: field
equal: any
lt: number
lte: number
gt: number
gte: number
oneOf: any
noneOf: any
range: any
valid: boolean
```

### RowTree

```text
string or object
newick: string
provenance: any
```

### SessionLayout

```text
views: list of (integer or string)
direction: horizontal|vertical|tabs
children: list of SessionLayout
size: number
```

### SyntenyData

```text
resolution: auto|fine|coarse = "auto"
```

### SyntenyEncoding

```text
color: string or object
color.value: color
color.field: string
color.scale.type: linear|threshold|ordinal
color.scale.domain: list of (string or number)
color.scale.range: list of color
color.scale.scheme: viridis|magma|inferno|cividis|juicebox|fall|reds|blues|redblue|purpleorange|redgreyblue|redyellowblue|tableau10|tableau20|category10|set1|set2|dark2|okabeito|tolbright|tolmuted
color.scale.reverse: boolean
color.scale.domainMid: number
color.scale.domainMin: number
color.scale.domainMax: number
color.scale.names: list of (string or number)
color.scale.unknown: color
color.scale.invalid: color
color.legend.title: string
color.legend.descending: boolean
opacity: number or string or object
opacity.value: number
opacity.field: string
opacity.scale.type: threshold
opacity.scale.domain: list of (string or number)
opacity.scale.range: list of (string or number)
opacity.scale.domainMin: number
opacity.scale.domainMax: number
```

### SyntenyIndels

```text
show: boolean = true
encoding.opacity: number or object
encoding.opacity.value: number
```

### TabixIndex

```text
indexType: TBI|CSI = "TBI"
location: file
```

### textSearch

```text
attributes: list of string = ["Name","ID","symbol","gene","locus_tag"]
excludeTypes: list of string = ["CDS","exon"]
includeTypes: list of string
adapter: text search adapter
```

### ValueScaleRule

```text
number or object
value: number = 0
color: color
label: string
```

### ViewPart

```text
show: boolean = true
```

### YAxis

```text
show: boolean = true
title: string
grid: boolean = false
```

<!-- END GENERATED CONFIG_ALL -->
