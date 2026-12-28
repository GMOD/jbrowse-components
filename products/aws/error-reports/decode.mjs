// Resolves a crash digest's stack to source lines, with the source maps that
// each release publishes: node decode.mjs 5.0.0 < stack.txt
import { createRequire } from 'node:module'
import { text } from 'node:stream/consumers'

const require = createRequire(
  new URL('../../../packages/core/package.json', import.meta.url),
)
const { SourceMapConsumer } = require('source-map-js')

const version = process.argv[2]
if (!version) {
  console.error('usage: node decode.mjs <version> < stack.txt')
  process.exit(1)
}

const maps = new Map()
async function fetchMap(script) {
  const url = `https://jbrowse.org/code/jb2/v${version}/${script}.map`
  const response = await fetch(url)
  if (!response.ok) {
    console.error(`HTTP ${response.status} fetching ${url}`)
    return undefined
  }
  return new SourceMapConsumer(await response.text())
}
function getMap(script) {
  if (!maps.has(script)) {
    maps.set(script, fetchMap(script))
  }
  return maps.get(script)
}

async function decode(line) {
  const [, script, row, column] =
    /^\s*(static\/js\/[\w.-]+):(\d+):(\d+)$/.exec(line) ?? []
  const map = script ? await getMap(script) : undefined
  // stack traces count columns from 1, source maps from 0
  const found = map?.originalPositionFor({ line: +row, column: +column - 1 })
  return found?.source
    ? `${found.source}:${found.line}:${found.column + 1}${found.name ? ` (${found.name})` : ''}`
    : line
}

const lines = (await text(process.stdin)).trimEnd().split('\n')
console.log((await Promise.all(lines.map(decode))).join('\n'))
