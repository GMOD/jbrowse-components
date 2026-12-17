// Names the graph figures and tours drawn by a plugin release older than the
// one jbrowse.org's `latest/` serves now, and prints the jb-shoot lines that
// reshoot them. Run it after the plugin store step moves `latest/`: nothing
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
  tourKey,
} from './graph-figure-versions.ts'
import { repoRoot } from './paths.ts'
import { specs } from './screenshot-specs.ts'
import { videoSpecs } from './video-specs.ts'

import type { GraphFigureVersion } from './graph-figure-versions.ts'

const locked = new Set(
  [
    ...parseManifest(
      readFileSync(join(repoRoot, 'figures.lock'), 'utf8'),
    ).keys(),
  ].map(figureName),
)
const recorded = readGraphFigureVersions()
const latest = await hostedLatestVersion()

// A pinned release is what its config asks for, so only `latest`, a store ref
// (the store step moves its build with latest/) and a local build can fall
// behind.
function behind({ loaded, version }: GraphFigureVersion) {
  return (
    loaded === 'local' ||
    ((loaded === 'latest' || loaded === 'store') && version !== latest)
  )
}
function drawnBy({ loaded, version }: GraphFigureVersion) {
  return loaded === 'local'
    ? 'a local graph plugin build'
    : `graph plugin ${version}`
}

const stale = new Set(
  Object.entries(recorded)
    .filter(([name, record]) => locked.has(name) && behind(record))
    .map(([name]) => name),
)

// A tour records its release when filmed, so one that never recorded draws
// nothing from the plugin; only a release behind latest/ needs refilming.
const staleTours = videoSpecs
  .map(spec => spec.name)
  .filter(name => {
    const record = recorded[tourKey(name)]
    return record !== undefined && behind(record)
  })
  .sort()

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
  [
    ...[...stale].map(
      name =>
        `${name} was drawn by ${drawnBy(recorded[name]!)}; latest/ is ${latest}`,
    ),
    ...unrecorded.map(
      name => `${name} draws with the graph plugin but records no release`,
    ),
    ...composites.map(name => `${name} restacks one of the parts above`),
    ...staleTours.map(
      name =>
        `tour ${name} was filmed with ${drawnBy(recorded[tourKey(name)]!)}; latest/ is ${latest}`,
    ),
    ...(reshoot.length > 0 || staleTours.length > 0 ? [''] : []),
    ...(reshoot.length > 0
      ? [`Reshoot with: jb-shoot --publish ${reshoot.join(' ')}`]
      : []),
    ...(staleTours.length > 0
      ? [`Refilm with: jb-shoot --video --publish ${staleTours.join(' ')}`]
      : []),
  ],
  `✓ every graph figure and tour was drawn by graph plugin ${latest} or by its config's pinned release`,
)
