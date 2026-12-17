// Names the graph figures drawn by a plugin release older than the one
// jbrowse.org's `latest/` serves now, and prints the jb-shoot line that
// reshoots them. Run it after the plugin store step moves `latest/`: nothing
// in this repo changes when that happens (graph-figure-versions.ts says how the
// releases are recorded). It fetches the hosted package.json, so it has no
// place in the push gate.
//
//   node website/scripts/check-graph-figures.ts

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { reportProblems } from './check-utils.ts'
import { figureName, parseManifest } from './figure-store.ts'
import {
  figureDrawsGraphPlugin,
  hostedLatestVersion,
  readGraphFigureVersions,
} from './graph-figure-versions.ts'
import { repoRoot } from './paths.ts'
import { specs } from './screenshot-specs.ts'

const locked = new Set(
  [
    ...parseManifest(
      readFileSync(join(repoRoot, 'figures.lock'), 'utf8'),
    ).keys(),
  ].map(figureName),
)
const recorded = readGraphFigureVersions()
const latest = await hostedLatestVersion()

// A pinned release is what its config asks for, so only `latest` and a local
// build can fall behind.
const stale = new Set(
  Object.entries(recorded)
    .filter(
      ([name, { loaded, version }]) =>
        locked.has(name) &&
        (loaded === 'local' || (loaded === 'latest' && version !== latest)),
    )
    .map(([name]) => name),
)

// A figure shot before graph-figures.json existed, or never shot since: it
// draws with the plugin, but nothing says which release.
const unrecorded = specs
  .filter(
    spec =>
      spec.mode === 'url' &&
      locked.has(spec.name) &&
      !(spec.name in recorded) &&
      figureDrawsGraphPlugin(spec.url),
  )
  .map(spec => spec.name)

// A composite restacks its parts, so it is stale with any of them, and
// jb-shoot wants both named.
const composites = specs
  .filter(
    spec =>
      spec.mode === 'compose' &&
      spec.parts.some(part => stale.has(part) || unrecorded.includes(part)),
  )
  .map(spec => spec.name)

const reshoot = [...stale, ...unrecorded, ...composites].sort()
reportProblems(
  reshoot.length > 0
    ? [
        ...[...stale].map(
          name =>
            `${name} was drawn by ${recorded[name]!.loaded === 'local' ? 'a local graph plugin build' : `graph plugin ${recorded[name]!.version}`}; latest/ is ${latest}`,
        ),
        ...unrecorded.map(
          name => `${name} draws with the graph plugin but records no release`,
        ),
        ...composites.map(name => `${name} restacks one of the parts above`),
        '',
        `Reshoot with: jb-shoot --publish ${reshoot.join(' ')}`,
      ]
    : [],
  `✓ every graph figure was drawn by graph plugin ${latest} or by its config's pinned release`,
)
