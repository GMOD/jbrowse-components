---
status: Accepted
summary: "A row display's row axis lives under `rows`: `rowHeight` becomes `rows.step`, beside `rows.axis`, `rows.colors`, `rows.groups`, `rows.filter`, `rows.tree` and `rows.field` (the variant `unit`); a write changing `field` unsets what names a row by value"
---

# ADR-257: The row axis owns its settings

## Status

Accepted (2026-11-02), Colin ruling the unit switch, the haplotype numbering and
the filter reset; amended by [ADR-305](adr-305-a-maf-species-carries-attributes-and-a-hidden-one-leaves-the-numbers.md).
The schemas are `rowsConfigSchema.ts` and `rowAxisConfigSchema.ts`.

## Context

A row display spelled its row axis across five top-level slots (`rows`,
`rowHeight`, `rowColor`, `rowGroups`, `axis`). What kept them apart was a write
rule: `rows` took a string shorthand and every settings bag replaced it whole,
so `rows: "source"` would have reset anything folded in.

## Decision

Everything about the rows is a member of `rows`: `field`, `sort`, `labels`,
`colors`, `color`, `kept`, `filter`, `groups`, `step`, `tree`, `axis`.

- **Names.** A plural map is keyed by row name (`labels`, `colors`), or by the
  channel's values inside one (`color.colors`), a plural
  list is ordered entries (`groups`, `annotations`, `kept`), a singular member
  is a channel or setting, and `axis.*` holds drawing toggles. Same-word pairs
  name each other, and a refused shape points at its sibling.
- **Members follow capability**: `step` where rows scroll, `groups` on the mark
  family, no `field` on MAF, whose rows are always its species. A multi-way
  lane's `rows` keeps `sort`, `labels`, `colors` and `kept`.
- **`rows.kept`** lists row names and has no carve-out: a list matching no row
  draws none, with a notice. Empty shows every row.
- **`rows.filter`** tests row attributes, ANDed, before `kept`, and refuses a
  row's identity (`name`, `sample`, `HP`, `label`, `color`) and a `jexl:`
  field. One narrowing (`rowNarrowing`) feeds every reader.
- **`rows.step`** is a pitch in px or `'fit'`, the default. At or below 0 loads
  as `'fit'` and is refused on a write.
- **`rows.colors`** pins a row; `rows.color` maps an attribute and refuses name
  pairs. A row takes its pin, else the mapping, else the file's color, else the
  palette. A pin never changes which Color by choice shows.
- **The variant display's `rows.field` is `sample | haplotype`**, a refinement
  (`refines`), so a sample-keyed arrangement applies across the switch.
  - A switch normalises no state; a read interprets it. A row ranks at the
    earlier of its own and its sample's `sort` entry.
  - A haplotype's own label or color wins; a sample's composes (`Mother HP1`).
  - Haplotypes number from 1 in names and the tables export; the row's `HP`
    stays the allele index from 0.
  - The fetch's samples read `entryAliasOf`, never the ploidy the drawn rows
    need.
- **A lane takes a color as a row does**: `rows.colors[lane]`, else its
  source's, drawn as a 4 px bar beside its label and nowhere else.

### The keyed write rule

`writes: { keyedBy: 'field', keyed: [...] }`, on `rows` and `facet`.

- What names a row by its value is keyed (`sort`, `labels`, `colors`, `tree`,
  `kept`; `facet` keys `sort` and `hidden`, and on the alignments displays
  `coverageOnly`). What names an attribute is not.
- A write that changes `field` unsets the keyed members it does not itself state,
  in the layer it writes, so the layer below shows through. A reset never writes
  the schema default over an admin's base.
- A write from or to an empty field resets nothing.
- Members outside `keyed` merge, `null` resetting one. Objects whose members are
  alternatives stay `writes: 'whole'`.
- The share-link delta emits `field` beside any keyed member it emits.
- `rows.tree` is keyed by its newick, so another newick drops a provenance it
  does not state. A `sort` written on the same field keeps the tree.
- The CLI's merged declaration keeps a refinement only where every display
  states it.
- One helper serves four consumers, and `KeyedWritesParity.test.ts` holds them
  equal.

## Rejected

| Proposal | Why not |
| --- | --- |
| `rows.height` for the pitch | `height` would mean the track one level up and a row one level down |
| `rows.pitch` or `rows.size` | No grammar's word, and a mark's channel; `step` is Vega-Lite's band-scale step |
| `height: number \| { step, max }` | It sizes the view from its row count, which no multi-row display does |
| `rows.domain` for the shown rows | A discrete domain also orders, and every other `domain` sits under a `scale` |
| Per-row colors as `rows.color.scale` pairs | An override is not a mapping: one channel made coloring by population and marking one sample exclusive |
| `rows.step` unset meaning fit | `'fit'` written is a value a plot read shows and a launch arg spells |
| `heightMode` on the row displays, `rows.step` the pitch `fixed` uses | On the variant display one slot would govern records and rows by turns |
| `rowGroups` as a `transform` step | `transform` runs on feature records |
| The keyed rule on every shorthand object | An object of alternatives would merge `value` over `field` |
| `facet.collapse` | `facet` is shared by displays it means nothing on |
| Resetting a keyed member to the schema default | It wrote over an admin's base arrangement |
| One predicate list for names and attributes | A clade pick copied an admin's attribute entries into the user's layer, and only literal names follow the haplotype alias |
| Resetting the whole `filter` and `groups` on a field change | An attribute predicate is valid on the new rows |
| Stamping the picked field beside a keyed member write | The display stores the field it picks, and it wiped a launch's sort |
| Lifts for the beta-only keys | Beta configs may break (Colin) |
| A "Lane colors" switch | The row displays' None keeps a file's own colors too |

## Parked

A "Keep rows where…" menu writing `rows.filter`; negation and a regex `match` in
the predicate grammar; `groups` on the variant display; `rows.sort` by an
attribute; a tree read from a file; labels from an attribute.
