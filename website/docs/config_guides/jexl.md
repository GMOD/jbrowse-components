---
title: Using jexl callbacks
description: Dynamic configuration using jexl callback expressions
guide_category: Callbacks
---

A config callback is a [jexl](https://github.com/GMOD/jexl#language-reference)
expression, written as a string that starts with `jexl:`. It computes a setting
for each feature, such as an `encoding.color` of
`"value": "jexl:feature.strand==-1?'red':'blue'"`. Two kinds of slot take one:

- **A slot whose [config page](/docs/config_guide) lists _callback args_.**
- **A [`featureField`](/docs/config_guides/slot_types#featurefield) slot**, such
  as a color's or a facet's `field`, as a field derived from each feature.

A config with a callback anywhere else fails to load, naming the slot.

Any feature attribute is a plain property, nested attributes work
(`feature.INFO.SVTYPE`), `feature.parent` is the parent feature, and
`feature.subfeatures` is the list of child features:

```jexl
jexl: feature.start // start coordinate, 0-based half open
jexl: feature.end // end coordinate, 0-based half open
jexl: feature.refName // chromosome or reference sequence name
jexl: feature.CIGAR // BAM or CRAM feature CIGAR string
jexl: feature.seq // BAM or CRAM feature sequence
jexl: feature.type // feature type e.g. mRNA or gene
jexl: feature.id // the feature's id attribute, e.g. a GFF3 ID=
jexl: feature.parent // parent feature, e.g. the gene of an mRNA (undefined if none)
jexl: any(feature.subfeatures, c => c.type == 'CDS') // whether a child is a CDS, e.g. a coding mRNA
```

The [cookbook](/docs/cookbook#colors) has the common expressions: a lookup table
by type, a threshold, a gradient, a label with a fallback. The
["Jexl callback examples" track](https://jbrowse.org/code/jb2/main/?config=test_data/config_demo.json&assembly=hg19&tracks=jexl_callbacks_demo_hg19)
on the hosted demo combines a lookup-table color with a template-string tooltip.

`formatDetails` and `formatAbout` callbacks return an object, one key per row
([customizing feature details](/docs/config_guides/customizing_feature_details)).

### Property access vs `get()` {#property-access-vs-get}

`feature.start` and `get(feature,'start')` are equivalent; `get()` also works on
older JBrowse releases. What `feature` is depends on the callback:

| Callback                                                                            | `feature` is                    | Property form | `get()` form |
| ----------------------------------------------------------------------------------- | ------------------------------- | ------------- | ------------ |
| Color, label, tooltip, filter (`encoding.color.value`, `name`, `tooltip`, `filter`) | a `SimpleFeature`               | yes           | yes          |
| [`formatDetails`](/docs/config_guides/customizing_feature_details)                  | a plain object from the session | yes           | **no**       |

In JavaScript plugin code a `SimpleFeature` handed to your own function is the
real object, read with `feature.get('start')`. The children in
`feature.subfeatures` arrive wrapped: `child.get('start')` reads one, and
`unwrapFeature(child)` from `@jbrowse/core/util/simpleFeature` gives the object,
with its `id()`.

## The language

An expression reads as JavaScript reads it: `+`, `-`, `*`, `/`, `%`, `==`, `!=`,
`<`, `&&`, `||`, `!`, `? :`, `.` and `[]` group the same way, and `` `${…}` ``
template strings work. Beyond JavaScript:

```jexl
jexl: feature.type in ['gene', 'mRNA'] // a member of a list, a substring of a string, or a key of an object
jexl: feature.type !in ['gene', 'mRNA'] // the negation of in
jexl: feature.name ~ '^BRCA' // a regular expression match; a leading (?i) ignores case, and !~ negates
jexl: feature.score ?? 0 // 0 only where score is missing, keeping a real 0
jexl: between(feature.score, 10, 20) // a range, both ends included
jexl: feature.INFO.AF > 0.05 // a list field holds when any value does, as in bcftools
jexl: count(feature.samples, s => s.GQ > 90) // lambdas, with any, all, map, filter, find, sort, sum, mean, median
jexl: len = feature.end - feature.start; len > 1000 ? 'long' : 'short' // a variable, then the result
```

- **A missing value stays missing.** `feature.DV / feature.DP` is undefined
  where `DV` is missing, and any comparison with it is false, rather than
  JavaScript's reading of `null` as 0.
- **`^` is a power**, as `**` is in JavaScript, and `&` binds tighter than `==`,
  so `feature.flags & 16 == 0` tests the bit.
- **jexl rejects chained comparisons and an ambiguous unary minus with `^`.**
  `0.1 < x < 0.5` and `-x ^ 2` are syntax errors naming the fix:
  `between(x, 0.1, 0.5)`, and `-(x ^ 2)` or `(-x) ^ 2`.

On a list field, `between(feature.INFO.AF, 0.1, 0.5)` holds when one frequency
lies in the range, where `feature.INFO.AF >= 0.1 && feature.INFO.AF <= 0.5` also
holds when one frequency is above 0.1 and a different one below 0.5. The
[jexl reference](https://github.com/GMOD/jexl#language-reference) has the rest.

## Functions

Beyond the feature's own properties, jexl has these functions. `getTag` reads
tags from both BAM and CRAM features.

<!-- BEGIN GENERATED JEXL_CATALOG -->

**Feature operations - getInherited**

```jexl
jexl: getInherited(feature, 'gene_biotype') // the attribute from the feature, or from its nearest ancestor that has it, so a CDS reads its gene's value
```

**Feature operations - getUnbranched**

```jexl
jexl: getUnbranched(feature, 'product') // the attribute from the feature, else from its only child, and on down while each level has one child, so a bacterial gene reads its one CDS's value
```

**Math functions**

```jexl
jexl: max(0, 2)
jexl: min(feature.INFO.AF)
jexl: sqrt(4)
jexl: ceil(0.5)
jexl: floor(0.5)
jexl: round(0.5)
jexl: abs(-0.5)
jexl: log10(50000)
jexl: parseInt('2')
jexl: parseFloat('2.054')
```

**Binary operators**

```jexl
jexl: feature.flags & 2 // bitwise and to check if BAM or CRAM feature flags has 2 set
jexl: (feature.flags & 16) == 0 // true on the forward strand
```

**String functions**

```jexl
jexl: charAt('abc', 2) // c
jexl: charCodeAt(' ', 0) // 32
jexl: codePointAt(' ', 0) // 32
jexl: startsWith('kittycat', 'kit') // true
jexl: endsWith('kittycat', 'cat') // true
jexl: padStart('cat', 8, 'kitty') // kittycat
jexl: padEnd('kitty', 8, 'cat') // kittycat
jexl: replace('kittycat', 'cat', '') // kitty
jexl: replaceAll('kittycatcat', 'cat', '') // kitty
jexl: slice('kittycat', 5) // cat
jexl: substring('kittycat', 0, 5) // kitty
jexl: trim('  kitty ') // kitty, whitespace trimmed
jexl: trimStart('  kitty ') // kitty, starting whitespace trimmed
jexl: trimEnd('  kitty ') // kitty, ending whitespace trimmed
jexl: toUpperCase('kitty') // KITTY
jexl: toLowerCase('KITTY') // kitty
jexl: split('KITTY KITTY', ' ') // ['KITTY', 'KITTY']
jexl: split(feature.notThere, ' ') // [''], an absent value is read as the empty string rather than throwing
jexl: join(' - ', feature.notThere, 'a', '', 0) // a - 0, joins the args with the separator, skipping absent and empty ones; a list arg joins its items, so join(', ', feature.INFO.ALEN) is 504, 1715
jexl: includes('kittycat', 'cat') // true
jexl: repeat('ab', 3) // ababab
jexl: jsonParse('{"a":1}') // parses a JSON string
```

**Feature operations - getTag**

```jexl
jexl: getTag(feature, 'MD') // fetches MD string from BAM or CRAM feature
jexl: getTag(feature, 'HP') // fetches haplotype tag from BAM or CRAM feature
```

**Color functions**

```jexl
jexl: randomColor(feature.type) // deterministic color from a string (e.g. a feature type)
jexl: categoricalColor(getInherited(feature, 'biotype'), ['protein_coding']) // a palette color per value: the values listed take the palette (an optional third argument) in order, any other value a stable color no listed value paints, a missing one grey
jexl: alpha('green', 0.5) // a color at 50% opacity
jexl: hsl('#ff0000') // converts a color to its HSL form
jexl: colorString('green') // normalizes a color name or value to a hex string
```

**Console logging**

```jexl
jexl: log(feature) // console.logs output and returns value
```

**Slot defaults from plugins**

```jexl
jexl: defaultOnChordClick(feature, track) // opens a breakpoint split view on the clicked chord
```

**Variant functions**

```jexl
jexl: maf(feature) // minor allele frequency over the called alleles
jexl: missingness(feature) // fraction of alleles with no call, so ./1 counts half
jexl: impact(feature) // HIGH, MODERATE, LOW or MODIFIER, from SnpEff ANN / VEP CSQ
jexl: consequence(feature) // e.g. missense_variant, from the same annotation — the MOST SEVERE one alone
jexl: 'missense_variant' in consequences(feature) // every consequence term on the record, across all transcripts (bcftools INFO/CSQ ~ "missense_variant")
jexl: impactColor(feature) // the color `encoding: { color: 'impact' }` paints the variant's most severe tier
jexl: alleleLength(feature) >= 50 // longest allele in bp, so an insertion is not measured by its reference span
jexl: svType(feature) == 'DEL' // SV class, read off a symbolic ALT before falling back to INFO/SVTYPE (bcftools INFO/SVTYPE)
jexl: nAlt(feature) == 1 // ALT alleles the record declares, i.e. biallelic-only (bcftools N_ALT)
jexl: genotypeCount(feature, 'het') > 0 // samples in a genotype class — ref, alt, hom, het or mis (bcftools N_PASS(GT="het"))
```

<!-- END GENERATED JEXL_CATALOG -->

The catalog is generated from the registrations themselves, core's in
[`packages/core/src/util/jexl.ts`](https://github.com/GMOD/jbrowse-components/blob/main/packages/core/src/util/jexl.ts)
and each plugin's beside the display it serves. The last two groups come from
plugins that ship with JBrowse:

- **the variant functions** are the expressions the variant track's filter and
  color menus write, so a menu choice can be copied into a config and edited
  ([variant tracks](/docs/config_guides/variant_track))
- **the slot defaults** are what those slots evaluate to unconfigured, listed so
  you can compose with one

**Template strings.** The jexl fork supports backtick template literals with
`${...}` interpolation, so a color derived from a value is
``"color": { "value": "jexl:`hsl(${feature.start/100000},50%,50%)`" }``, inside
`encoding`.

## Adding your own jexl function

For an expression too long to read, a small plugin file with no build step adds
a function to the language, called like any built-in:
`"color": { "value": "jexl:customColor(feature)" }`.

- The [no-build plugin tutorial](/docs/developer_guides/no_build_plugin) writes
  the plugin.
- [](/docs/config_guides/customizing_feature_colors) and
  [](/docs/config_guides/customizing_feature_details) call it from a color slot
  and a details slot.

## See also

- [](/docs/config_guides/customizing_feature_colors)
- [](/docs/config_guides/customizing_feature_details)
- [](/docs/user_guides/variant_track)
- [](/docs/user_guides/alignments_track)
