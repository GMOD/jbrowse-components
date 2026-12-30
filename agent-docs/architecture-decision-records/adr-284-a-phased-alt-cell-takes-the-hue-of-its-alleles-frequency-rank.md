---
status: Accepted
summary: "In phased mode an alt cell is blue for its site's most frequent alt and red for any other; only where one record paints every non-blue cell on screen does each allele take a hue by frequency rank, named in the key"
---

# ADR-284: A phased alt cell takes the hue of its allele's frequency rank

## Status

Accepted (2026-11-23). Refines `cellFill.ts`'s per-haplotype allele hue; leaves
ADR-161 and ADR-203 as they are.

## Context

- A haplotype row painted reference grey, the site's most frequent alt the alt
  blue and every other alt one red (`SECONDARY_ALT_COLOR`). The allele scale
  had three levels whatever the site held.
- `minigraph --call` writes one record per bubble with a symbolic allele per
  path. At rice Pup1 (chr12:15,866,609, nine alleles) seven insertions of 46
  to 89 kb drew as one red block, and at fly Cyp28d1 five alleles did. The
  two tutorials told them apart with callouts.
- Nothing in the file is lost by the display otherwise: the hover's "Alleles"
  row names the allele, and "Sort rows by genotype here" already groups rows
  by it.

## Decision

- **Three colors unless the key can name every allele** (revised
  2026-12-02). Reference, the site's most frequent alt in blue and every
  other alt in the old red; the hues below paint only where one record
  painted every non-blue cell on screen, the case in which the key names the
  allele each stands for. The worker still paints by rank; the main thread
  folds ranks 2 to 7 into rank 1's red (`shareOtherAltHue`) off
  `otherAltsShareHue`, a boolean of its own so panning repaints only as it
  flips. With several multiallelic records on screen a hue was a rank, a
  different allele at each site, which no key row could say: on HPRC small
  variants the hues were unreadable specks, and Colin, seeing the captures:
  "i am not sure i even like this rainbow scheme at all ... three colors ...
  it is too chaotic beyond that".
- **Where it paints, the hue is the allele's frequency rank among the site's
  alts** (`shared/alleleHues.ts`). Rank 0 is `ALT_HUE` and rank 1 the old red, so a
  biallelic or triallelic site paints exactly as before. Ranks 2 to 7 are dark
  green, lavender, salmon, mint, maroon and navy; an alt ranked past the
  palette shares the last.
- **Ranks 2 to 7 take no color of the SV type preset.** The records band paints
  SV classes one band above the rows, so a shared color would read as an SV
  class. `alleleHues.test.ts` holds each of them 20 CIEDE2000 or more from
  every preset color, from each other and from the reference, no-call and
  unphased fills. The first draft (green, purple, orange, cyan, pink, brown)
  failed it: its orange, cyan and brown equalled the inversion, breakend and
  CNV colors, and its purple sat near the insertion purple.
- **The order is `AlleleSummary.altOrder`**, which replaces
  `mostFrequentAlt`: carried alts by count over every sample in the file,
  ties in file order, `*` last. It does not follow the rows shown, so hiding
  or filtering rows recolors nothing.
- **The key names every allele past blue, or none of them**, read off
  `featureCategories` (now 16 bits: a bit per allele slot past the first).
  - Where one record painted every non-blue hue on screen, as at rice Pup1, each
    hue gets a row naming its allele. Blue is named too where that record is
    also the only one painting it.
  - Otherwise the key reads "Reference", "Most common alt allele", "Other alt
    alleles", the last in the red those cells share. So does a record whose
    rarest alleles share the last hue.
  - Biallelic neighbours painting blue beside one multiallelic record (rice
    qSW5) keep "Most common alt allele" for blue and name the record's other
    alleles where they paint two or more hues, which only the names tell apart.
    Where red is the only one it reads "Other alt alleles" (revised
    2026-12-30), so the key's two alt rows are both names or both general.
  - A sequence allele reads by its ALT index and exact length against the
    reference's ("ALT 17, 2,391 bp (-28 bp)"), a short substitution by its
    bases ("ALT 2, C"), so no two rows read alike. A symbolic allele keeps its
    name with its `INFO/ALEN` length against the reference's ("<X:5>, 66,988
    bp longer than reference", "same length as reference"): the file's two
    numbers subtracted, naming no event. The first version read "67,027 bp
    path", which Colin found hard to interpret (2026-12-02).
  - A biallelic view's key is still "Reference, Alt allele".
- **A spanning deletion `*` takes no allele hue** (revised 2026-12-30). It
  reads as a missing allele on haplotype rows as on sample rows, in cells,
  sorts, groups and clustering: as an alt, one deletion painted red at every
  multiallelic site inside it.
  - At genomic positions its no-call paints beneath the alts. Over them, a
    deletion was mostly painted out by the sites inside it, on sample rows
    already.
  - An ordinary `./.` still paints over an alt (`recordsByBlock`): nothing on
    screen explains that one.
  - The cost is that a `*` cell under a deletion cannot be hovered there; the
    columns layout has no overlap.
- **Sample rows are unchanged.** There lightness is the dosage of one alt hue,
  and `1/2` has two alleles for one cell; the per-alt matrix columns carry
  which.
- **Under phase-set coloring** an alt with no phase set takes its allele hue,
  as it took blue or red, under the same rule: "Other alt alleles, no phase
  set" in red unless one record names them.
- **No setting.** A plain `encoding.color` value still paints every alt one
  color.

The allele hue is per cell, so it stays the worker's, as a phase-set hue does;
[ADR-161](adr-161-a-variant-color-preset-is-a-field-and-cells-take-any-record-field.md)'s
`encoding.color` and
[ADR-203](adr-203-the-variant-cells-hue-resolves-on-the-main-thread.md)'s split
are untouched.

## Consequences

- `SECONDARY_ALT_COLOR` and `KeyedVariants.hasSecondaryAlt` are gone;
  `FilteredVariant` and `VariantFeatureInfo` carry `altOrder`, and the info
  `alleleBp` for a multiallelic record stating `INFO/ALEN`.
- A site with nine or more carried alts still shares one hue among its
  rarest; the hover names those.
- The tutorial figures' callouts for allele lengths can go once reshot.
- A hue is comparable only within a site and a file: red is the second most
  common alt of whichever site it sits in, and another file's counts deal the
  same alleles differently.
- The named hues give way to red, cells and key together, as a second
  multiallelic record pans into view, and come back when it leaves. A
  tutorial figure holding two such records now draws blue and red.
- The second hue stays the SV preset's deletion red, so the SV key's
  "Deletion" red and a rank-1 cell below it can share a panel, as the single
  other-alt red always could. That is not a regression; the key heads each
  section.

## Alternatives

| Alternative | Why not |
| --- | --- |
| Hue by ALT index (file order) | the commonest alt of a site is often not allele 1, so the bulk of a column would leave the alt blue and a biallelic-looking site would change color; the shared last hue would fall on whichever alleles the file lists last, not the rarest |
| A `colorBy: allele` setting or menu radio | the old picture is the new one wherever a site has two alts or fewer, so the choice would only reproduce a collision |
| Color by the allele's stated length (`ALEN`) on a ramp | one producer's INFO field; two alleles of one length (Pup1's two 39 bp paths) would merge, and a ramp reads as order where the alleles are a nominal |
| Hash the allele to a hue, as the phase-set wheel does | unbounded hues land on the no-call and reference fills and on each other; rank keeps the commonest on blue |
| Re-lit laps of the palette past eight | lightness is the dosage channel in sample rows, and sixteen cell fills are not told apart at row height |
| A dedicated grey for the alts past the palette | grey is the reference and near-black the unphased fill |
| A hue per rank with several multiallelic records on screen, keyed as one strip "Other alt alleles, by frequency" (the first version) | the strip could not say what any hue was; see the revised decision |
| That strip named by rank ("2nd to 4th most common alt alleles") over a line of allele kinds ("In view: SNVs, indels up to 14 bp") | built and captured 2026-12-02: accurate, and still a caption for colors nobody could decode |
| "Other alt alleles (SNVs, indels up to 14 bp)" on the red row | wrapped in the key on human data; Colin: "avoid word wrap just say 'other alt alleles'" |
| One legend row with a strip of swatches, always | says nothing about which allele is which where the view could name them; taken only where it cannot |
| A row per rank past blue ("2nd most common", ...), named where one record painted that hue | on a human multiallelic VCF (HPRC) the rows churned as the view panned, keys ran to ten rows, and one key mixed allele names with rank labels |
| Name the allele on every row always | with several multiallelic records on screen a hue stands for a different allele at each |
| Name the one red allele beside "Most common alt allele" (until 2026-12-30) | Colin found one general row beside one specific row odd; the name decoded nothing, did not say which record it meant, and came and went as the view panned |
| Name an allele as the hover spells it (`2.42Kbp -> 2.39Kbp`) | two alleles of one record rounded to the same label |
