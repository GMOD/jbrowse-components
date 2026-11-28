---
status: Accepted
summary: "ADR-238's end state for `LinearAlignmentsDisplay` and `LGVSyntenyDisplay`: one `filter` predicate list, `encoding.color` with a `scale` object, a `show` on every band and layer, and `readConnections.mark` as `link` or `rule`"
---

# ADR-240: The alignments display speaks Vega-Lite

## Status

Accepted (2026-10-22). The alignments stage of
[ADR-238](adr-238-every-display-speaks-vega-lite.md), whose order of work this
follows. Amended the same day: a ramp's quantile is `scale.domainQuantile`,
not `{ quantile }`, which no slot type holds and which reads as d3's
`type: 'quantile'`. Amended again when the channel object landed on every
display: the categorical `scale.type` is Vega-Lite's `ordinal`, and a missing
value's color is `scale.invalid`, Vega-Lite's member for null and NaN inputs.
Amended 2026-10-23: open calls 2 and 3 closed as written, their proposals
moved to Rejected after five Opus reviews (two cold reads, one adversarial).
Amended again the same day: open call 1, legend precedence, closed with the
display-wide `legend.show` as the only switch. Amended 2026-10-31: the plain
`insertSize` and `pairOrientation` color fields retire, `insertSizeAndOrientation`
being the one paired-end coloring, so `readConnections.encoding.color` has no
field to choose and retires with them; the connections paint that field's
levels in the colors the reads' `encoding.color` declares for them. Amended
2026-11-04 and reverted the same day: a settings bag or a plot draft writing a
`filter` list merged with the written list by field, so the SV channels
preset kept a reader's MAPQ and tag entries. It also kept every field a draft
left out, so an agent's clone-edit-apply of `plot` could not remove one,
`filter: []` cleared nothing, and the CLI's `mergeBySlots` folded a different
list from the app. A list stays whole; a menu row writing one field does it
with `withFields` (`setFilterFields`).
Amended 2026-11-01: `collapseSections` is `pileup.collapsed`, on the band it
reshapes, where LGVSyntenyDisplay's own `pileup` object defaults it on. The
pileup takes no shorthand, so a share link writing `facet: 'HP'` or
`pileup: {...}` leaves it, the reset ADR-231 declined `facet.collapse` for.
`collapsed` is the word LinearBasicDisplay's `displayMode` uses for the same
picture. Three reviews ruled on the other row and section respells that
pass weighed (a row's settings into `rows`, one `height` object); ADR-238's
Rejected table has them.
`pairOrientation` stays a facet dimension. Amended 2026-11-01:
`insertSizeAndOrientation` is ordinal over its levels, and the band between
`short` and `long` is the display's `normalInsertSize: { min, max }`
([ADR-153](adr-153-every-display-resolves-its-color-through-one-function.md)).
Amended 2026-11-04 (#5641): the display takes `tooltip`, a field-only
object, `field` being the read hover's first line, read per drawn read in the
worker. Unset, the hover is unchanged and nothing ships; a value that reads
nothing or throws falls back to the read's name, as the feature displays'
`tooltip.field` does. v4's `mouseover`, top level or under `pileupDisplay`,
lifts into it permanently, since hosts still write it (AGR's ortholog name on
LGVSyntenyDisplay); the coverage display's `mouseover`, a bin's hover, drops.
No `show`: no request turns the alignments hover off, and the closed object
reports one written. A read carrying a `mate`, a synteny block, shows synteny-core's
block description in place of a read's lines (each side's assembly and span,
the other side's name, `Inverted`, the block's identity, mapping quality and
syntenic depth), rather than LGVSyntenyDisplay defaulting `tooltip.field` to
`mate.name`; its color line stays only in chain mode.
Amended 2026-11-07: call 5's `scale.group` is `scale.share`. `group` already
names the row-group attribute (`rows.groups[].group`, which `facet: "group"`
and `rows.color` read, and the multi-wiggle subadapter's v4 `group`), and both
sit on one mark-display plot. Vega-Lite's word is `resolve.scale: 'shared'`,
and the axis panel says "Share axis with". The key was beta-only, so it goes
with no lift. The model's `autoscaleGroup` getters keep their names.

Amended 2026-11-11: the mismatch fade's `scale.clamp` went. Off, its line
ran on to 0 or 1 past the range, which `domainMin: 5, domainMax: 30, range:
[0, 1]` draws for `domainMin: 10, domainMax: 30, range: [0.2, 1]` unclamped.
The key was beta-only (betas 18 to 21) and nothing wrote it off.

Amended 2026-11-20: `pileup.softClips` is `pileup.softclips`, one word as
the `softclip` sort field on the same display spells it. The key was
beta-only, so it goes with no lift.

Amended 2026-11-28 with ADR-238: under a `linear` scale, `scale.names` names
the ramp's low end and high end, which the read fill's color bar prints in
place of the numbers. Amended again the same day: `scale.invalid` is no
longer an ordinal member. The `noTagValue` fill already took it under a
linear or threshold scale, and the notice no longer calls that unread.

Five reviews shaped it: an Opus design pass from ADR-238 and the schemas, two
Opus arbiters on its calls (one on Vega-Lite fidelity, one on authors, writers
and speed), a Fable cold read of the resulting surface with no rationale in
hand, and Colin's rulings on the calls they split.

## Decision

### Surface

```jsonc
{
  "height": 250,
  "heightMode": "fixed",                // fixed | grow | fit; house words (see Rejected)
  "growMaxHeight": 1200,
  "unit": "read",                       // read | chain

  // AND of every entry. A written list merges with the defaults by field.
  "filter": [
    { "field": "flags.UNMAP", "equal": false },      // defaults: 1540 as three
    { "field": "flags.QCFAIL", "equal": false },     //   bits, fused to one mask
    { "field": "flags.DUP", "equal": false },
    { "field": "junction.reads", "gte": 2 },
    { "field": "breakpoint.reads", "gte": 2 },
    { "field": "mapq", "gte": 20 },                  // examples
    { "field": "tags.HP", "equal": "1" },
    { "field": "spliced", "equal": false }
  ],

  "facet": { "field": "tags.HP", "sort": ["2", "1"], "hidden": [] },
  "sort": "position",                   // or { field, pos, refName, within }

  "encoding": {
    "color": {
      "value": "steelblue",             // the constant, and nothing else
      "field": "tags.HP",
      "scale": {
        "type": "ordinal",
        "domain": ["1", "2"], "range": ["#d95f02", "#1b9e77"],
        "names": ["Maternal", "Paternal"],
        "scheme": "viridis", "reverse": false,
        "domainMin": 0, "domainMax": 60, "domainMid": 30
      },
      "legend": { "title": "Haplotype", "descending": false }
    }
  },
  "legend": { "show": false },          // the whole key

  "coverage": {
    "show": true, "height": 45,
    "encoding": { "y": {
      "scale": { "type": "linear", "zero": true, "domainMin": null, "domainMax": null,
                 "constant": 1, "share": "tumor-normal" },
      "axis": { "grid": false, "title": "Depth" } } },
    "interbase": { "show": true },
    "alleles": { "show": true, "filter": [{ "field": "fraction", "gte": 0.2 }] }
  },

  "pileup": {
    "show": true,
    "collapsed": false,
    "mark": { "height": 7 },
    "maxLayoutHeight": 6000,
    "fadeLowFrequency": true,
    "mismatches": { "show": true, "encoding": { "opacity": {
      "field": "baseQuality", "scale": { "domainMin": 0, "domainMax": 50, "range": [0, 1] } } } },
    "softclips": { "show": false },
    "connectors": { "show": false },
    "bases": {
      "show": false,
      "encoding": { "color": { "field": "modifications" } },
      "filter": [ { "field": "probability", "gte": 0.1 },
                  { "field": "context", "oneOf": ["CG"] },
                  { "field": "code", "oneOf": ["m", "h"] } ],
      "unmodified": { "show": false }
    }
  },

  "sashimi": { "show": true, "height": 40, "placement": "overlay", "labels": { "show": false } },

  "readConnections": {
    "show": false, "height": 35, "placement": "below",
    "mark": { "type": "link" },     // a dome; or { "type": "rule" }: the read cloud
    "encoding": {
      "strokeWidth": { "field": "reads", "scale": { "type": "log", "range": [1, 4] } }
    },
    "ordinaryPairs": { "show": null }   // unset follows the mark
  }
}
```

- **Every band and layer has the same three members:** `show` turns it on, its
  look is its `encoding`, and which of its items draw is its `filter`.
  `pileup.bases` no longer turns off by an empty field.
- **The derived rows keep one display-level filter** (ADR-232): sashimi, its
  counts and the tables engine read `junction.*`; the arcs, the cloud, the
  connectors and the tables read `connection.*` and `breakpoint.*`.
  - `breakpoint.reads` counts the reads in an inter-chromosomal mate-pair
    cluster. A split read is no cluster, so the exemption today's
    `minInterchromReads` spells out holds by what a row is, and the compiler
    stays AND-only.
  - Every count field is `reads`, the strokeWidth's included.
- **`value` is the constant only.** Today alignments also paints it on a read
  with no value under a tag; that fill moves to `scale.invalid`, while
  `scale.unknown` keeps d3's "not in the domain".
- **`scale.names`** names each domain value, by position, in the key, the hovers
  and the arc key. `labels` keeps Vega-Lite's boolean on `axis` and the text
  layer on `sashimi`. The rows objects keep their `labels` map (amended
  2026-10-24): it pairs with `axis.labels` as `rows.tree` does with
  `axis.tree` (ADR-238), it is ggplot2's discrete `labels`, a value-to-text
  map, and `names` there would read as the row names every other `rows`
  member lists.
- **`scale.group`** (`scale.share` from 2026-11-07) shares one autoscaled
  domain across tracks, as `autoscaleGroup` does. ggplot2's scale `name` is
  the axis title, and a ggplot reader writing `name: "Depth"` would join a
  share group.
- **`legend.show` is display-wide and the only legend switch.** `false` hides
  the whole key and skips its scans. A channel's `legend` holds `title` and
  `descending`, which label and order its rows.
- **`pileup.showOutline` is cut.** `read.slang` repaints a fixed 1 px edge that
  no width could set, and no config, menu or figure writes the slot. The
  outline follows `unit`, as unset does today.

### Amendments to ADR-238

The six amendments below change the shared vocabulary, so every display takes
them in its own stage:

1. **A written `filter` list merges with the defaults by field.** An entry
   replaces the defaults on its own field, entries an author writes on one
   field all apply (`gte` and `lte` on `mapq`), and an entry naming a
   field with no test removes that field's defaults. The slot declares its
   defaults (`fieldPredicateList({ defaults })`), and Edit plot lists them
   beside the written list, which `plot` keeps as written (amended
   2026-10-24: showing the merged list in `plot` gave `filter` a second
   meaning there, and an `applyPlot` of one test then dropped the defaults).
   ADR-238's whole-list replacement silently dropped the 1540
   flags and both floors on any hand-written filter, and broke the launch-arg
   modifiers, which compose onto what the config says
   (`readFilterModifiers.test.ts`). The merge runs once at config resolve.
2. **A link's width is `strokeWidth`**, as Vega-Lite spells a line's width;
   `size` is a point's diameter in px, not Vega-Lite's area.
3. **`autosize` is not borrowed.** Vega-Lite's `autosize` fits guides and
   padding inside a size; `pad` and `none` would claim the grow and fixed
   modes. `heightMode: fixed | grow | fit` stays, in every display's height
   step.
4. **`scale: 'none'` goes with no value-beats-field rule.** A written `field`
   always paints. A display whose color maps a field by default declares it as
   `impliedField` (wiggle, the multi-way ribbons), which LGVSyntenyDisplay's
   `field: 'strand'` default and its `shorthandWith: { scale: 'none' }` move
   onto. The field Color by → Default leaves becomes display state; the
   variant cells read it from there.
5. **`scale.name` is `scale.group`**, and **per-value names are `scale.names`**.
6. **`legend.descending` stays a legend member.** A channel `sort` reorders the
   domain and so reassigns colors, and a threshold domain must ascend.

### Every current slot

| Today | End state |
|---|---|
| `height`, `heightMode`, `growMaxHeight`, `unit`, `sort`, `collapseSections` | unchanged |
| `filter.flagInclude`, `flagExclude` | `flags.<samFlagName>` entries; names from launch-args' `flags:` list |
| `filter.minMapq`, `readName` | `mapq gte`, `name equal` |
| `filter.tags[{ tag, value }]` | `tags.XX equal`, or `valid: true` with no value |
| `filter.spliced`, `svSignal`, `alone`, `split` | `<field> equal true \| false` |
| `filter.junctions.minReads`, `nonCanonical` | `junction.reads gte`, `junction.canonical equal` |
| `filter.connections.interchrom`, `offscreenMates`, `minInterchromReads` | `connection.interchrom`, `connection.offscreen`, `breakpoint.reads gte` |
| `facet.domain` | `facet.sort`; every `domain` that only orders moves in the same sweep |
| `color.*` | `encoding.color`: `scale.{type, domain, range, names, unknown, invalid, scheme, reverse, domainMin, domainMax, domainMid, domainQuantile}`, `legend.{title, descending}` |
| `showLegend` | `legend.show` |
| `scales.y.*` | `coverage.encoding.y.scale` and `.axis`, with wiggle's y step (`ScoreScaleMixin` hard-codes the path); `rules` follows wiggle's spelling |
| `coverage.showInterbaseIndicators`, `minAlleleFraction` | `coverage.interbase.show`, `coverage.alleles.filter` |
| `pileup.readHeight` | `pileup.mark.height` |
| `pileup.showMismatches`, `showSoftClipping`, `showConnectors` | `pileup.mismatches.show`, `softclips.show`, `connectors.show` |
| `pileup.showOutline` | cut |
| `pileup.fadeLowBaseQuality` | `pileup.mismatches.encoding.opacity` over `baseQuality` |
| `pileup.fadeLowFrequency`, `maxLayoutHeight` | unchanged |
| `baseColor` | `pileup.bases.show` and `.encoding.color` |
| `modifications.threshold` (percent), `cytosineContext`, `shownModifications` | `pileup.bases.filter` on `probability` (0–1), `context`, `code`; the threshold applies in the by-type view only, as today |
| `modifications.unmodified` | `pileup.bases.unmodified.show`; the data picks implicit or called sites, as the menu does (`modificationsMenu.ts`) |
| `sashimi.showCounts` | `sashimi.labels.show` |
| `readConnections.mark: arc \| cloud` | `{ type: 'link' } \| { type: 'rule' }`, a bare name lifting to the type. A link draws a dome (`arcMarks.ts`); `interpolate` joins the object when a second shape does, since one legal value would be a setting that sets nothing |
| `readConnections.lineWidth` | `encoding.strokeWidth`, field-mapped over `reads` as it draws today |
| `readConnections.color.field` | `encoding.color.field` |
| `readConnections.showOrdinaryPairs` | `ordinaryPairs.show` |
| `mouseover` | `tooltip.field` (the read hover's first line) |

## Rejected

| Proposal | Why not |
|---|---|
| `pileup.collapsed` as `pileup.stack: false` or `pileup.position` | Vega-Lite's `stack` sums values sharing a position, and ADR-118 rejected `dodge` for the pileup; the facet field on `encoding.y` misses that a collapsed section keeps its own coverage band |
| `heightMode` as `autosize` | Amendment 3 |
| A field-keyed filter map (`{ mapq: { gte: 20 } }`) | ADR-238's own rejection, and the same shape declined for `filter.tags` |
| Junction and connection predicates in each band's own `filter` | ADR-232: several parts and the tables engine read one filter |
| `or` / `not` / `range` in the compiler for `minInterchromReads` | Nothing else in the display needs them; `breakpoint.reads` says the same with AND alone. `range` landed 2026-10-24 as a load-time lift to `gte`/`lte` (ADR-238), which leaves the compiler as this row keeps it |
| `ordinaryPairs` as a filter predicate | "Ordinary" is modal insert size for the cloud and a concordant, baseline-colored pair for arcs, and in `filter.connections` it would drop the pileup connectors too |
| `facet.hidden` as a predicate | A hidden section is main-thread, and coverage still counts its reads |
| `hideSelfAlignments` as a view-assembly token in `facet.hidden` | A token in a value list is templating; `facetForField` wipes it on a field change. LGVSyntenyDisplay's own stage decides |
| `unmodified` as a code (`code: oneOf ['m', 'h', 'unmodified']`) | `code: ['unmodified']` alone draws nothing on a 5mC-only read (`extract.test.ts`), the type checkboxes never offer it since no read declares it, and an empty `code` list, meaning every type, would turn the two-color view on. `?`-mode data needs no switch: `getMethBins` fills no site a `?` group leaves out |
| Renaming `pileup.connectors` or `readConnections` | Both draw one molecule's connections, read one `connection.*` filter and one palette, and the path says where. `links` is a mark type, `mates` and `pairs` miss split segments, `curves` misses straight pairs, and nesting the connectors under `readConnections` breaks ADR-238's layer-under-its-part rule. The confusion a cold reader found came from the slot descriptions, which now name each other |
| `coverage.modifications.show` beside `coverage.alleles.show` | The bars stack the calls `pileup.bases` paints after its filter (`extract.ts`, `modCoverage/compute.ts`), where the alleles count every mismatch, so ADR-232 keeps one switch with the layer. A default-on band switch would keep the bars drawing after "Per-base coloring → None" or unticking the last code, which write `show: false` and keep the field. Nothing asks for cells without bars; a narrowing switch can come after 5.0.0 |
| A top-level `bases` both bands read | `baseQuality` and `base` draw only in the pileup, and the common config, both bands, would write the layer in two places |
| `bases.impute` for `unmodified: 'all'` | `'all'` runs another extraction path, and a probability default would break the two-color view, where no threshold applies |
| A per-channel `legend.show` | The key merges sections across channels: the reads and the arcs share one when their colors match, and sashimi's split rows fold into the arcs' (`legendUtils.ts`), so a channel's switch cannot say which rows it hides. The section ✕ (`dismissLegendSection`) already hides a drawn section for the sitting |
| `legend.labels` | `labels` already means a boolean on `axis` and a text layer on `sashimi` |
| `legend.descending` as the channel's `sort` | Amendment 6 |
| `size` for a link's width | Amendment 2 |
| Cutting `fadeLowFrequency` | ADR-238's amendment keeps it: it fades by a fact about the data |
| `maxLayoutHeight` as an engine constant | The chip's expand and deep-coverage users write it |
| `mark: 'arc' \| 'rule'` | ADR-238 settled `link` with `interpolate`; `arc` is Vega-Lite's pie wedge |

## Order of work

Each step moves one concept everywhere at once, with its in-repo writers in the
same commit: the menus, `launch-args/src/displaySettings.ts`, `TrackModifiers`,
jbrowse-img's `applyTrackOpts.ts` key list, `retired.ts`, `plotExamples`, the
`test_data` and figure-spec configs, and the docs. ggjbrowse follows each step.

| Step | Moves work? | Gate |
|---|---|---|
| 1. Layer `show`s, MAF's coverage band with them through the shared schema | rename | `pnpm verify --full`, plotExamples round-trip, launch-args tests |
| 2. The channel object, from display-kit's color factory out: `encoding.color`, `scale.names`, `scale.group`, the missing-value member, `readConnections.encoding`, `pileup.bases`, legends; coverage y with wiggle's y step | rename | `--all`; agree the order with the color-object thread |
| 2b. The quality fade as opacity | four uniforms (`zero`, `slope`, `min`, `max`): a written `range` needs the two bounds | one run of the mismatch bench |
| 3a. The read filter on the predicate compiler, with the merge rule | worker | whole-fetch A/B on `1000x.shortread.bam` on ada; on a loss the flag and MAPQ entries lower to today's hand test behind the same config |
| 3b. `junction.*`, `connection.*`, `breakpoint.*` | main thread, same compares | arcs and sashimi suites; no refetch on an edit |
| 3c. The layer filters: `alleles`, `interbase`, `bases` (percent to fraction) | same compares | coverage and modification suites |
| 4. `pileup.mark.height`, `facet.sort` | rename | fit and grow tests |
| 5. `readConnections.mark` | rename | menus, launch-args |

The internal `ColorBy` scheme object and the `filterBy` / `colorBy` RPC
arguments converge on the config's own words in whichever step shrinks by it.
ADR-120 freezes only config paths, so these can follow later.

## Consequences

- An author who writes `filter: [{ field: 'mapq', gte: 20 }]` keeps the duplicate
  exclusion and both floors.
- `breakpoint` is a new row namespace beside `junction` and `connection`.
