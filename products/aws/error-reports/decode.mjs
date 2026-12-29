// Resolves a crash digest's stack to source lines, with the source maps that
// each release publishes: node decode.mjs 5.0.0 < stack.txt
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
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

async function download(url, file) {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} fetching ${url}`)
  }
  await fs.promises.writeFile(file, response.body)
}

// Desktop's maps ship inside the app. Its scripts are the same on every
// platform, and the Mac download is the one that is a plain zip.
async function fetchAsar() {
  const asar = path.join(os.tmpdir(), `jbrowse-desktop-${version}.asar`)
  if (!fs.existsSync(asar)) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jbrowse-decode-'))
    const zip = path.join(dir, 'mac.zip')
    const part = path.join(dir, 'app.asar')
    console.error(`Fetching the ${version} Desktop release...`)
    await download(
      `https://github.com/GMOD/jbrowse-components/releases/download/v${version}/jbrowse-desktop-v${version}-mac.zip`,
      zip,
    )
    const out = fs.openSync(part, 'w')
    execFileSync('unzip', ['-p', zip, '*/Contents/Resources/app.asar'], {
      stdio: ['ignore', out, 'inherit'],
    })
    fs.closeSync(out)
    fs.renameSync(part, asar)
    fs.rmSync(dir, { recursive: true })
  }
  return fs.readFileSync(asar)
}

// An asar is a JSON index of its files, then their contents. The index's
// padded size is at byte 4 and its own length at byte 12.
function readAsar(asar, name) {
  const index = JSON.parse(
    asar.toString('utf8', 16, 16 + asar.readUInt32LE(12)),
  )
  const entry = index.files[name]
  const start = 8 + asar.readUInt32LE(4) + Number(entry?.offset)
  return entry && asar.toString('utf8', start, start + entry.size)
}

let desktop
async function desktopMap(name) {
  desktop ??= fetchAsar()
  const map = readAsar(await desktop, name)
  if (!map) {
    console.error(`${name} is not in the ${version} Desktop release`)
  }
  return map ? new SourceMapConsumer(map) : undefined
}

const maps = new Map()
async function fetchMap(script) {
  if (script.startsWith('app.asar/')) {
    return desktopMap(`${script.slice('app.asar/'.length)}.map`)
  }
  // a commit on the version means a build of main, whose maps stay for 30 days
  const build = version.includes('+') ? 'main' : `v${version}`
  const url = `https://jbrowse.org/code/jb2/${build}/${script}.map`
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
    /^\s*((?:static\/js|app\.asar)\/[\w.-]+):(\d+):(\d+)$/.exec(line) ?? []
  const map = script ? await getMap(script) : undefined
  // stack traces count columns from 1, source maps from 0
  const found = map?.originalPositionFor({ line: +row, column: +column - 1 })
  return found?.source
    ? `${found.source}:${found.line}:${found.column + 1}${found.name ? ` (${found.name})` : ''}`
    : line
}

const lines = (await text(process.stdin)).trimEnd().split('\n')
console.log((await Promise.all(lines.map(decode))).join('\n'))
