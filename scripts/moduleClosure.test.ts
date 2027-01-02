import { join } from 'node:path'

import { closure } from './moduleClosure.ts'

// Ceilings, not measurements: the numbers beside each entry are what it costs
// today (`node scripts/moduleClosure.ts` prints
// them), and the ceiling is roughly half again as much. A file here failing
// means a new import edge pulled a graph in — usually one written through a
// barrel.
//
// The type ceilings on the three `util/` leaves are the load-bearing ones: each
// is a coordinate or file-location helper, and reaching a few hundred files
// means `Region` or `FileLocation` came from `util/types/index.ts` — the
// session family — rather than from `util/types/data.ts` beside it.
//
// The fetch harness now has type ceilings too. They were ~370 apiece until the
// session interface split (`agent-docs/ideas/ready/plugin-code-names-a-session-slice-not-the-application.md`): each
// of these files reaches its host for one service, and a `getSession` — whose
// return type is the whole application — is what would put the 370 back.
//
// The three `ui/` entries are the same failure one layer up, and they were
// unguarded until 2026-08-25: `legendSpec.ts` took `ColorLegendEntry` from the
// component that draws it, so a file describing plain data measured 375.
// `menuItems.ts` is the whole builder family in one closure, and its ceiling is
// what keeps a builder from taking a type off a module that renders.
//
// `markEncodingTypes.ts` gets no headroom at all, because it is the file whose
// own header promises this check: it exists so `RpcRegistry.ts` can name
// CoreGetEncodedLayers' wire shape without pulling render-core's graph through
// it, and every leaf that reaches the registry pays for an edge added here.
// Its eight are itself, `BaseAdapter/zoomRange.ts`, which is a module for one
// interface for this reason — `types.ts` beside it carries the status and
// abort graph through `BaseOptions` — `colorSchemes.ts` and `shapeNameList.ts`,
// modules for one list each for the same reason, the import-free
// `stepOutputs.ts`, which holds the aggregate op list, the import-free
// `fieldPredicateType.ts`, whose `FieldPredicate` a filter step's `predicates`
// takes, and the import-free `colorScale.ts`, whose `CategoricalSchemeName` an
// ordinal color's `scheme` takes, and the import-free `junctionTypes.ts`,
// whose `JunctionRecord` a junction-requesting fetch's payload carries. That
// list cannot move to `colorSchemes.ts`:
// `colorScale.ts` reads it, and `jbrowse validate` carries its copy only
// while it imports nothing.

const root = join(__dirname, '..')

const CEILINGS = [
  // 10 runtime / 58 type
  {
    entry: 'packages/display-kit/src/fetchEachRegion.ts',
    runtime: 20,
    types: 70,
  },
  // 18 runtime / 44 type
  {
    entry: 'packages/display-kit/src/FetchMixin.ts',
    runtime: 30,
    types: 70,
  },
  // 101 runtime, of which the track-config read is most. No type ceiling: it
  // reads a track's assembly names off a config, which is the configuration
  // schemas and therefore the whole graph.
  {
    entry: 'packages/display-kit/src/installPerRegionFetchAutoruns.ts',
    runtime: 105,
  },
  // 10 runtime / 37 type
  { entry: 'packages/core/src/util/fetchContext.ts', runtime: 15, types: 55 },
  // 14 runtime / 40 type
  { entry: 'packages/core/src/util/installFetch.ts', runtime: 30, types: 60 },
  // 4 runtime / 35 type
  {
    entry: 'packages/core/src/util/installInitAutorun.ts',
    runtime: 15,
    types: 55,
  },
  // 4 runtime / 8 type
  { entry: 'packages/core/src/util/locString.ts', runtime: 10, types: 20 },
  // 2 runtime / 6 type
  { entry: 'packages/core/src/util/bpUtils.ts', runtime: 10, types: 20 },
  // 3 runtime / 6 type
  {
    entry: 'packages/core/src/util/assemblyConfigUtils.ts',
    runtime: 10,
    types: 20,
  },
  // 1 runtime / 2 type
  { entry: 'packages/core/src/ui/MenuTypes.ts', runtime: 5, types: 10 },
  // 7 runtime / 8 type
  { entry: 'packages/core/src/ui/menuItems.ts', runtime: 12, types: 15 },
  // 1 runtime / 13 type
  { entry: 'packages/core/src/ui/legendSpec.ts', runtime: 5, types: 13 },
  // 1 runtime / 8 type
  {
    entry: 'packages/core/src/util/markEncodingTypes.ts',
    runtime: 5,
    types: 8,
  },
  // No headroom: `jbrowse validate` carries a copy of every file here
  // (scripts/generateMarkRules.ts), so an edge added to the rule list is a
  // file the CLI publishes. markSpecs.ts holds which channels a mark type
  // takes, the encoder's table, and stepChannels.ts which channels a step
  // fills, the model's reading (ADR-173). The import-free
  // fieldPredicateType.ts holds the equal-and-oneof rule, which the alignments
  // filter's field rules read too.
  {
    entry: 'plugins/marks/src/LinearMarkDisplay/markProblems.ts',
    runtime: 12,
    types: 12,
  },
  // No headroom, for the same reason: the alignments filter's field rules.
  {
    entry: 'plugins/alignments/src/shared/filterFields.ts',
    runtime: 6,
    types: 6,
  },
]

test.each(CEILINGS)('$entry stays a leaf', ({ entry, runtime, types }) => {
  const file = join(root, entry)
  expect(closure(file, false).files.size).toBeLessThanOrEqual(runtime)
  if (types !== undefined) {
    expect(closure(file, true).files.size).toBeLessThanOrEqual(types)
  }
})
