All documentation is in the website folder `website`, which powers
https://jbrowse.org/jb2/docs/

## For devs

This folder contains scripts to auto-generate some docs

In the root dir run

```
pnpm autogen
```

This updates website/docs/models, website/docs/config, and website/docs/api
(state models, config, and exported functions), then runs the formatter. The
generators share a single TypeScript program load (the dominant cost — see
`generate.ts`), so they always run together.

This is not part of the build. The pre-push hook runs the generators that need
no whole-repo program; CI checks the rest and offers the regenerated pages as an
`autogen-patch` artifact.

**A `#config` block goes directly above the schema it documents**, not above a
neighbouring `normalizeSnapshot`. The block is extracted with the declaration it
precedes, and anything read off that declaration's source — spread-in slot
tables — is empty otherwise, while the page still renders because slots come
from their own `#slot` tags. The generator throws on a misplaced block.

It looks for comments named

```js
/**
 * #stateModel ModelName
 */
```

and

```js
/**
 * #config ConfigName
 */
```

and

```js
/**
 * #api groupName
 * description of the function...
 */
```

The comment can sit directly above a `const`, `function`, or `export default`
declaration. TypeScript's parser attaches a JSDoc to the next declaration, blank
lines or not, so a comment with another declaration between it and the one it
means documents that other one.

Only one `#config`/`#stateModel` per file is supported. The generator runs the
TypeScript compiler (which spiders across many files to resolve a single one),
and keying each documented entity by its filename is what keeps track of which
config/model is being processed — so a second one in the same file would
silently overwrite the first (`assertSingleHeader` in `util.ts` turns that into
a hard error instead).

## Hiding a model with `#internal`

A `#stateModel` block that also carries `#internal` keeps all its in-source
docstrings but gets no website page and no sidebar entry — for app-shell wiring
(`SessionLoader`), desktop job-queue internals, and thin product wrappers whose
documented surface lives on the model they compose.

Do **not** put it on a mixin. A composed page only lists inherited members from
ancestors that resolve to a documented `#stateModel`, so hiding a mixin also
deletes its members from every display/session page that composes it.

Unlike config/statemodel, **many `#api` exports per file** are allowed. Each
`#api` tag documents one exported function or const. The text after the tag is
an optional group/page name; with no name the export's package is used (e.g.
anything in `packages/cigar-utils` → `cigar-utils`). Pass a name
(`#api core/util`) to split a large package across finer-grained pages. The
description on the following lines becomes the doc body; the type signature is
read from the TypeScript checker, so `@param`/`@returns` tags aren't needed.
Output goes to `website/docs/api/<group>.md`, and the same exports are mirrored
into each package's `README.md` between `<!-- API_DOCS_START -->` /
`<!-- API_DOCS_END -->` markers (idempotent; hand-written README prose is left
untouched).

```js
/**
 * #api
 * Returns the JBrowse session model for any node in the state tree.
 */
export function getSession(node) {
  /* ... */
}
```

Then, in statemodels

```
#stateModel
#getter
#property - model property
#volatile - volatile (runtime-only) property
#action
#method - a view that takes function params or is called as a function
```

Each `#stateModel` page is five sections — Properties, Volatiles, Getters,
Methods, Actions. A section is a table of the model's own members, then a fold
holding one line per composed model, naming the members it contributes, each
linked to its row on the page that documents it. A member several composed
models declare appears once, under the model whose definition wins: the later
argument to `types.compose`, as in MST.

A row is name-over-type in one cell and the full documentation in the next, so
the prose gets the width. Long types and authored `#example` blocks open in a
modal `<dialog>` from inside their cell (`codeCell`/`exampleCell`/`dialogCell`)
rather than holding the row open — expanding in place reflows the whole table
around a `<pre>` that then has a quarter-width column to live in, where the
dialog gets the width of the window. Each name, own or inherited, carries a
`<span id="<tag>-<name>">`, so a deep link into a page lands whichever model
declares the member. Inherited names are `data-pagefind-ignore`d, so a search
lands on the model that defines a member instead of on every page that composes
it.

Type signatures come from the TypeScript checker, which truncates past ~340
characters by cutting mid-token and by emptying nested groups. `typeSignature`
in `typeSignatures.ts` re-renders a truncated type whole, and `elideSignature`
shortens an over-long one structurally instead, collapsing generic arguments
from the inside out (`IConfigurationReference<ConfigurationSchemaType<…>>`) so
what survives is the outer constructor and the function's own parameter/return
shape. An overloaded function prints one arrow per overload.

The composition graph is **derived from code**, not authored — the generator
resolves the models passed to the factory's `types.compose(...)` call, and the
base of a `return BaseFactory(args).views(...)` extension chain, through the
TypeScript checker (alias-followed, and following `const X = factory()`
exports), so no `extends`/`composed of` comment needs to be written or kept in
sync. The only requirement is that the `#stateModel` JSDoc sit on the model's
factory (or its `types.compose`), not an unrelated preceding declaration.

This mirrors how `#baseConfiguration` derives config inheritance (below).

and in config models

```
#identifier - explicitIdentifier
#baseConfiguration - baseConfiguration
#slot - a config slot
```

The `#baseConfiguration` slot links a config to the one it derives from. The
generator resolves the base config automatically through the TypeScript checker
(following the right-hand-side expression and import aliases), so no name needs
to be written — `createBaseTrackConfig(pluginManager)`,
`baseLinearDisplayConfigSchema`, an aliased default import, and even
`pluginManager.getDisplayType('LinearWiggleDisplay')!.configSchema` (resolved by
the quoted name) all link. The slot table then reproduces every base slot in
full under an "Inherited from <base>" group row, so the page is self-contained;
an unresolved base is listed in `coverage-gaps.txt`.

## Slots a spread brings in

A schema can compose shared slots by spreading a slot table or a slot-table
factory call (`...colorDomainSlot({ domain: '…' })`). Undocumented, those slots
render after the schema's literal ones, with the table's `description` string as
their prose. A JSDoc above the spread can document them in place instead, one
`#slot <name>` section per slot, each rendering at the spread's position with
its own prose and `#example`s:

```js
/**
 * #slot field
 * What fades an alignment.
 *
 * #slot scale
 * How `field` becomes an opacity.
 */
...colorChannelSlots({ … }),
```

A slot no section names follows the literal slots as before. A dotted section
name is the row's whole name, as on a literal slot, and its last segment the
slot it documents: the root config's `#slot configuration.shareURL` documents
the `shareURL` that `...appRootConfigSchemaFields` brings in. Naming a slot the
spread does not bring in, or writing prose above the first `#slot`, fails the
run with the file named.

## Adding examples with `#example`

Any `#config`, `#stateModel`, `#slot`, `#getter`, `#action`, `#method`, or
`#api` block can carry one or more `#example` sections. A page's examples render
under its opening description and above its slot or member tables.

Write an `#example` block **after** the rest of the doc text:

````js
/**
 * #config BamAdapter
 * used to configure BAM adapter
 *
 * #example
 * The `uri` shorthand auto-resolves the `.bai` index:
 * ```js
 * {
 *   type: 'BamAdapter',
 *   uri: 'https://example.com/sample.bam',
 * }
 * ```
 */
````

The content between `#example` and the end of the JSDoc (or the next `#example`
marker) is rendered verbatim — prose lines explain the snippet, fenced code
blocks are copy-pasteable. Every `js`/`json` fence in a `#config` example is
validated against the config schema, keys and values, and a failure stops the
run with the file named.

### Multiple labeled examples

Add a label after `#example` to get named subsections. Useful when showing a
minimal form alongside a fully-expanded one:

````js
/**
 * #config CramAdapter
 *
 * #example minimal
 * Minimal — `uri` auto-resolves the `.crai` index:
 * ```js
 * { type: 'CramAdapter', uri: 'https://example.com/sample.cram' }
 * ```
 *
 * #example with-explicit-index
 * Explicit index path for non-standard naming:
 * ```js
 * {
 *   type: 'CramAdapter',
 *   cramLocation: { uri: 'https://example.com/sample.cram' },
 *   craiLocation: { uri: 'https://example.com/sample.crai' },
 * }
 * ```
 */
````

Labeled examples render as `### Example: minimal` /
`### Example: with-explicit-index` subsections nested under `## Example usage`.
A slot- or member-level label titles its example inside the dialog.

### Where `#example` can appear

| Tag                         | Renders at                                        |
| --------------------------- | ------------------------------------------------- |
| `#config`                   | Under the page's description (`## Example usage`) |
| `#stateModel`               | Under the page's description (`## Example usage`) |
| `#slot`                     | In the slot's Description cell, behind a dialog   |
| a member tag (`#getter`, …) | In the member's Description cell, same dialog     |
| `#api`                      | After the type signature (`#### Example usage`)   |

### Coverage is tracked in `coverage-gaps.txt`

A type with no `#example` gets a page that lists its slots and never shows one
being used, which is the whole point of the page for anyone arriving from a
`#slot-` deep link. A slot with neither a JSDoc body nor an in-object
`description` renders a name and a type over an empty cell. `generate.ts` writes
every such gap to **`coverage-gaps.txt`**, which is committed, so adding one is
a `+ Name` line in the PR diff attributable to the change that caused it, and
filling one in is a `-` line. `pnpm autogen --check` diffs it alongside the
generated pages, so the list can't go stale.

The file carries one section per gap kind, each naming the tag that clears it:
missing `#example` (configs, models), pages with no opening description, model
members with no description, `General`-category fallbacks, members the
structural pass can't see, unresolved `baseConfiguration` references, and
adapters whose example defaulted to `FeatureTrack`. A section stays in the file
at `(0)` so a regression is a `+` line under a heading that was already there.

Staleness alone refuses nothing, since the fix for a stale list is to regenerate
it. **`pnpm check-doc-coverage` is the ratchet**: it fails when a section counts
more names than `scripts/docCoverageBaseline.json` allows, and asks for
`--write` when one counts fewer. It reads the committed list, so it costs
nothing, and it is not an autogen generator, which would write the new count
into the baseline.

**Two gaps are fatal instead of tracked**, because each removes text from a page
outright and the fix is local:

- A slot a `#config` schema declares but never tags with `#slot` is absent from
  its page entirely rather than rendered thinly — the failure mode that hid
  `configuration.shareURL` when its comment used `/*` instead of `/**`.
- A `#stateModel` JSDoc on a declaration that builds no model renders a page
  whose inherited member rows are all missing, as happened when an `export type`
  slid between `HierarchicalTrackSelectorWidget`'s JSDoc and its factory.

Base/shared schemas (`BaseLinearDisplay`, `SharedVariantDisplay`, ...) are
excluded by design — they are never named in a config, so an example on one
would teach a type nobody can write. They route to their concrete types through
the **Extended by** links instead. See `isBaseSchema` in `generateConfigDocs.ts`
for how one is detected.

## Marker-block generators

Further generators inject tables/catalogs into the **hand-written** guides
(rather than writing whole pages like config/model/api). Each reads a JSDoc tag
at the definition site so the docs can't drift from the code, and rewrites only
the region between a `<!-- BEGIN GENERATED MARKER -->` /
`<!-- END GENERATED MARKER -->` pair — a guide opts in by dropping that pair,
and editing between the markers is pointless since regen overwrites it. A
grouped marker names its table after the name
(`<!-- BEGIN GENERATED COLOR_TABLE alignments-indicators -->`). The spelling,
the scan (which skips code fences) and the splice are
`website/scripts/markerBlocks.ts`; a generator registers in
`markerGenerators.ts` and writes through `rewriteMarkerBlock` or
`rewriteGroupedMarkerBlocks`, which is what lets `assertMarkersAndDocsAgree`
fail a block nobody writes and a table no doc renders. A block that may
legitimately render empty passes `allowEmpty`.

Grep a marker's name under `website/scripts` and `scripts` to find its
generator; `PLOT_SETTINGS` and `V4_CONFIG_MIGRATION` come from
`scripts/generateConfigManifest.ts`.

**A measurement is a record**, `agent-docs/measurements/<id>.json`, and every
table showing it is generated, so edit the record. A column that is arithmetic
over others is `derived`. Quote a cell instead of retyping it
(`1.55-2.02x<!--m:bgzf-pool-tabix.speedup.range-->`, keyed `<id>.<row>.<column>`
or `<id>.<column>.<min|max|span|range|first|last>`), with no space before the
marker, since a line that begins `<!--` ends the paragraph.

A few, as examples of the shapes:

| Tag                                        | Source scanned                                             | Marker                   | Renders                                              |
| ------------------------------------------ | ---------------------------------------------------------- | ------------------------ | ---------------------------------------------------- |
| `#color`                                   | `packages/core/src/ui/palette.ts`                          | `COLOR_TABLE <group>`    | A color-swatch table per group                       |
| `#jexlFunction`                            | every source carrying the tag, core's `util/jexl.ts` first | `JEXL_CATALOG`           | The jexl function catalog, grouped by category       |
| `#extensionPoint`                          | all `plugins`/`packages`/`products`                        | `EXTENSION_POINTS_INDEX` | A completeness index of every extension point        |
| `#displayFoundation` / `…Def`              | `packages`/`plugins`                                       | `DISPLAY_FOUNDATIONS`    | The foundation mixins table, with a "used by" column |
| `#fileFormat`                              | adapter `#config` blocks                                   | `FILE_TYPES <group>`     | Format → adapter → track type routing, per group     |
| `#gotcha`                                  | any `#config` block                                        | `GOTCHA <ConfigName>`    | The type's caution callouts, verbatim                |
| _(none — `new DisplayType` registrations)_ | whole repo                                                 | `DISPLAY_TYPES`          | Track type → display types                           |

**Where a new generator goes decides what gates it.** One that needs nothing
from the TypeScript program joins `MARKER_GENERATORS` in `markerGenerators.ts`
and is verified by `markers.ts --check` (one process for all of them, through
`pnpm autogen`); `generate.ts` calls the same list, so the two cannot disagree
about the set. The four that need the whole-repo program — `DISPLAY_TYPES`,
`DISPLAY_VIEW_TYPES`, `GOTCHA`, `SPEC_KEYS` — are called from `generate.ts`
directly and gated by its own `--check` instead.

Either way `assertMarkersAndDocsAgree` holds the two ends together: a marker no
doc renders, and a doc block no generator writes, are both errors. Unchecked,
both would be silent — the second keeps whatever was committed, and the first
reports itself up to date forever. A block that renders empty is an error too.

Tag forms (pipe-delimited where a tag has several fields):

```js
/** #color alignments-indicators | Insertion | Reads with an insertion */
/** #jexlFunction String functions | charAt('abc', 2) | c */
/** #extensionPoint Core-extendSession | sync | Extend the session model */
```

Every marker generator reads its tag through `tagValues`/`tagFields` in
`jsDocTags.ts`: a tag counts only when it heads its line, its value runs to the
end of that line (`*` included), and the fields split on `|`. That holds for a
parsed JSDoc body and for a raw source line alike, so a generator scanning text
(`#extensionPoint`, `#adapterBase`, `#menuBuilder`) and one walking a file's
JSDoc (`#displayFoundation`, `#crossCuttingMixin`, `#fileFormat`) agree on what
a tag is.

`#color` supports multiple groups per color (one tag each) so a color documents
itself in every legend it appears in. `#extensionPoint` is scanned across the
whole corpus (not the TS program), and a point tagged inconsistently in two
places fails the run.

## The remaining tags

These sit in a `#config`/`#stateModel` JSDoc alongside the tags above and change
what the generated page says, so they are listed here rather than left to be
discovered in `parseTaggedComment`. Every one of them is stripped from the
rendered prose, and every one is recognized only when it **heads** its comment
line (`startsWithTag`) — a mention inside a sentence is prose, not a tag.

| Tag                         | On                                 | Effect                                                                                                                                                                                                                                                                                                              |
| --------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `#category <word>`          | `#config` / `#stateModel`          | Overrides the name-suffix heuristic that buckets the page in the sidebar (`Adapter`, `Display`, `View`, …). A camelCase word becomes a title-cased label. `*Mixin` model names always bucket under `Mixin` regardless.                                                                                              |
| `#trackType <Type>`         | an adapter's `#config`             | The track type the adapter's `#example` is wrapped in, so the page shows the full config a reader pastes rather than a bare adapter snapshot. Also links the adapter to its track and that track's displays under **Related links**. Defaults to `FeatureTrack`, and is listed in `coverage-gaps.txt` when it does. |
| `#gotcha <text>`            | `#config`                          | A footgun a reader configuring this type has to know but would not infer from the slot list. Renders as a `:::caution` callout directly under the example, and can be pulled into a guide with a `GOTCHA` marker. Runs to the next tag or the next blank line, so it may wrap across lines.                         |
| `#fileFormat`               | an adapter's `#config`             | Opts the adapter into a `FILE_TYPES` table (above).                                                                                                                                                                                                                                                                 |
| `#displayFoundation`        | a display's `#stateModel`          | Opts the display into the `DISPLAY_FOUNDATIONS` table (above) as a user of the named foundation.                                                                                                                                                                                                                    |
| `#crossCuttingMixin <text>` | a mixin's `#stateModel`            | The mixin's one-line summary: a row of the `CROSS_CUTTING_MIXINS` table, and the opening sentence of its own page.                                                                                                                                                                                                  |
| `#internal`                 | `#stateModel`                      | Keeps the docstrings in the source and publishes no page (above).                                                                                                                                                                                                                                                   |
| `#preProcessSnapshot`       | a schema's `preProcessSnapshot`    | A note for the reader of the source, never rendered. The page states the shorthand from the manifest and shows it in the `#example`.                                                                                                                                                                                |
| `#displayFoundationDef`     | a foundation mixin's `#stateModel` | Declares the foundation and what it brings.                                                                                                                                                                                                                                                                         |
