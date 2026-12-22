// A footprint is the list of repo files one suite loaded or read on its last
// full run, plus each directory it listed as `dir/`, gzipped JSON under
// `<cacheDirectory>/footprints/<checkout>/`. Each checkout
// writes its own directory, so a worktree whose branch dropped an import never
// narrows what the primary checkout recorded; a reader takes the union of its
// own and the primary's.
//
// A partial run (`-t`, `it.only`, a skipped, red or crashed test) stops short of
// what the suite loads, so it adds to a record and never narrows one. A record
// no full run has written is `partial`: its files select the suite, and so does
// the static graph.
const { createHash } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')

const hash = s => createHash('sha1').update(s).digest('hex').slice(0, 16)

function footprintDir(cacheDirectory, checkoutRoot) {
  return path.join(cacheDirectory, 'footprints', hash(checkoutRoot))
}

function testsOf(block) {
  return block.children.flatMap(c => (c.type === 'test' ? [c] : testsOf(c)))
}

// Off jest-circus's own state, on the test environment's global. No state reads
// as partial, which costs selection its precision and misses nothing.
function ranInFull(global) {
  const symbol = Object.getOwnPropertySymbols(global).find(
    s => s.description === 'JEST_STATE_SYMBOL',
  )
  const state = symbol && global[symbol]
  if (!state || state.unhandledErrors.length > 0) {
    return false
  }
  // `-t` and `it.only` leave the tests they pass over with status `skip`
  const tests = testsOf(state.rootDescribeBlock)
  return (
    tests.length > 0 &&
    tests.every(t => t.status === 'done' && t.errors.length === 0)
  )
}

function readFootprint(file) {
  try {
    return JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString())
  } catch {
    // none yet, or a torn or foreign file
    return undefined
  }
}

function writeFootprint(config, testPath, seen, full) {
  const prefix = `${config.rootDir}/`
  const files = new Set()
  for (const f of seen) {
    if (f.startsWith(prefix) && !f.includes('/node_modules/')) {
      files.add(f.slice(prefix.length))
    }
  }
  const test = testPath.slice(prefix.length)
  const dir = footprintDir(config.cacheDirectory, config.rootDir)
  const file = path.join(dir, `${hash(test)}.json.gz`)
  const tmp = `${file}.${process.pid}`
  const previous = full ? undefined : readFootprint(file)
  for (const f of previous?.files ?? []) {
    files.add(f)
  }
  const partial = !full && (previous?.partial ?? !previous)
  try {
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(
      tmp,
      zlib.gzipSync(JSON.stringify({ test, files: [...files], partial }), {
        level: 1,
      }),
    )
    fs.renameSync(tmp, file)
  } catch {
    // selection falls back to the static graph for a suite with no footprint
  }
}

// Each suite's files across `checkoutRoots`, and whether the first of them that
// ran it, the reader's own checkout ahead of the primary, ran it only in part.
function readFootprints(cacheDirectory, checkoutRoots) {
  const byTest = new Map()
  for (const root of new Set(checkoutRoots)) {
    const dir = footprintDir(cacheDirectory, root)
    let names = []
    try {
      names = fs.readdirSync(dir)
    } catch {
      continue
    }
    for (const name of names) {
      const record = name.endsWith('.json.gz')
        ? readFootprint(path.join(dir, name))
        : undefined
      if (record) {
        const { test, files, partial = false } = record
        const known = byTest.get(test) ?? { files: new Set(), partial }
        for (const f of files) {
          known.files.add(f)
        }
        byTest.set(test, known)
      }
    }
  }
  return byTest
}

module.exports = { footprintDir, ranInFull, readFootprints, writeFootprint }
