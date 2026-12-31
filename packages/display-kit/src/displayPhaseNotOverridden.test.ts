// No display outside the foundations overrides `displayPhase` or `svgReady`
// over the LGV mapping.
//
// `computeDisplayPhase` single-sources the precedence and `computeActivityPhase`
// the activity expression, and `foundationDisplayPhase` is the one place the
// foundations' field names are mapped onto both. A plugin getter that
// post-processes has restated the foundation's arguments to append one term —
// which is the shape DISPLAYCHROME.md forbids, because the copy silently misses
// the next term added to the mapping. Multi-way synteny shipped in that shape to
// say "my lane fetches have not first landed"; that is
// `FetchMixin.awaitingDependentData` now, the way "I never fetch here" is
// `fetchInert`. A coarse tier's swap did too, once per display, and one copy
// dropped `staleSettingsDrawn`; it is `CoarseTierMixin`'s getter now. A display
// with a new term adds a hook beside those, or a mixin in display-kit.
//
// The legitimate declarations are the displays that compose no LGV foundation,
// and they are told apart by the entry they map through: chord
// writes `computeDisplayStatusPhase` / `computeSvgReady` itself, and the
// comparative family declares its own over `comparativeDisplayPhase` /
// `comparativeSurfacePhase`. A body calling anything else — a wrapper included —
// is an override, wherever the wrapper lives.

import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve(__dirname, '../../..')

function pluginSources() {
  return execFileSync(
    'git',
    ['ls-files', 'plugins/**/*.ts', 'plugins/**/*.tsx'],
    {
      cwd: root,
      encoding: 'utf8',
    },
  )
    .split('\n')
    .filter(file => file && !file.includes('.test.'))
}

function bodyFrom(source: string, open: number) {
  let depth = 0
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') {
      depth++
    } else if (source[i] === '}') {
      depth--
      if (depth === 0) {
        return source.slice(open, i + 1)
      }
    }
  }
  throw new Error('unbalanced braces')
}

function withoutComments(body: string) {
  return body.replaceAll(/\/\/[^\n]*/g, '').replaceAll(/\/\*[\s\S]*?\*\//g, '')
}

const GETTERS = {
  displayPhase: [
    'computeDisplayStatusPhase',
    'comparativeDisplayPhase',
    'comparativeSurfacePhase',
  ],
  svgReady: ['computeSvgReady'],
}

// And no display's clustering gate — `autoClusterReady` or the
// `clusterInputsReady` hook under it — reads `svgReady`, which waits on it.
//
// `TreeSidebarMixin.awaitingDependentData` is `runClustering && autoClusterReady`
// and the foundations' `svgReady` waits on `awaitingDependentData`, so a gate
// reading `svgReady` is a gate waiting for its own answer: MobX refuses the
// cycle with a throw out of every reader of either getter, and only while a
// declared run is due, which is the one state no test of such a gate had. It is
// `dataSettled` — the same policy without that one term — that a dependent load
// reads. `svgReady` behind a wrapper is caught too, since the body is scanned
// for the name.
test('no clustering gate reads the export gate that waits for it', () => {
  const offenders: string[] = []
  for (const file of pluginSources()) {
    const source = readFileSync(path.join(root, file), 'utf8')
    const declared =
      /^\s*get (?:autoClusterReady|clusterInputsReady)\(\)[^{]*\{/gm
    for (const match of source.matchAll(declared)) {
      const body = withoutComments(
        bodyFrom(source, match.index + match[0].length - 1),
      )
      if (body.includes('svgReady')) {
        const line = source.slice(0, match.index).split('\n').length
        offenders.push(`${file}:${line} ${match[1]} reads svgReady`)
      }
    }
  }
  expect(offenders).toEqual([])
})

test('no plugin declares displayPhase or svgReady over an LGV foundation', () => {
  const offenders: string[] = []
  for (const file of pluginSources()) {
    const source = readFileSync(path.join(root, file), 'utf8')
    for (const [name, entries] of Object.entries(GETTERS)) {
      const declared = new RegExp(`^\\s*get ${name}\\(\\)[^{]*\\{`, 'gm')
      for (const match of source.matchAll(declared)) {
        const body = withoutComments(
          bodyFrom(source, match.index + match[0].length - 1),
        )
        if (!entries.some(entry => body.includes(`${entry}(`))) {
          const line = source.slice(0, match.index).split('\n').length
          offenders.push(`${file}:${line} ${name}`)
        }
      }
    }
  }
  expect(offenders).toEqual([])
})
