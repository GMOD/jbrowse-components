import { existsSync, promises as fsPromises, readFileSync } from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import zlib from 'node:zlib'

import { writeFileAtomic } from '@jbrowse/text-indexing-core'

import fetch from './cliFetch.ts'
import { version } from './version.ts'

interface GithubRelease {
  tag_name: string
  prerelease: boolean
  draft?: boolean
  assets?: {
    browser_download_url: string
    name: string
  }[]
}

export function parseCommaSeparatedString(value?: string): string[] {
  return (
    value
      ?.split(',')
      .map(s => s.trim())
      .filter(Boolean) ?? []
  )
}

// throws a uniform "missing argument" error (with the same usage string passed
// to printHelp) when a required positional is absent, and narrows the value to
// string for the caller
export function requirePositional(
  value: string | undefined,
  name: string,
  usage: string,
): asserts value is string {
  if (!value) {
    throw new Error(`Missing required argument: ${name}\nUsage: ${usage}`)
  }
}

export function ignoreNotFound<T>(promise: Promise<T>) {
  return promise.catch((err: unknown) => {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw err
    }
    return null
  })
}

export function debug(message: string) {
  if (process.env.DEBUG) {
    console.log(`DEBUG: ${message}`)
  }
}

export async function resolveConfigPath(target?: string, out?: string) {
  const output = target || out || '.'
  // stat (not lstat) so a symlinked install directory resolves to its
  // config.json rather than being treated as the config file itself. A path
  // that isn't there at all is resolved from its name instead of rejected here,
  // so the caller's readConfigFile reports which config was missing and how to
  // make one rather than this leaking a bare stat ENOENT
  const stat = await ignoreNotFound(fsPromises.stat(output))
  const isDir = stat ? stat.isDirectory() : !output.endsWith('.json')
  return isDir ? path.join(output, 'config.json') : output
}

// `-` as a file argument means stdin, so a JSON hunk can be piped in rather than
// staged as a file: `jq … | jbrowse add-track-json -`
export const STDIN_ARG = '-'

let stdinConsumed = false

function readStdin() {
  // reading fd 0 twice yields nothing the second time, which would surface as a
  // baffling JSON parse error rather than the mistake it is
  if (stdinConsumed) {
    throw new Error('stdin ("-") can only be read once per command')
  }
  stdinConsumed = true
  return readFileSync(0, 'utf8')
}

export async function readJsonFile<T>(location: string): Promise<T> {
  const contents =
    location === STDIN_ARG
      ? readStdin()
      : await fsPromises.readFile(location, { encoding: 'utf8' })
  try {
    return JSON.parse(contents.replace(/^\uFEFF/, ''))
  } catch (error) {
    throw new Error(
      `${location === STDIN_ARG ? 'stdin' : location} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    )
  }
}

// reads the config of an existing install. Running a command from the wrong
// directory is the most common mistake, and a bare ENOENT does not say which
// directory was searched or what to do about it
export async function readConfigFile<T>(location: string): Promise<T> {
  // catching the code rather than testing the parsed value keeps a config that
  // legitimately parses to something falsy from reporting itself as missing
  return readJsonFile<T>(location).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error(
        `No JBrowse config found at ${path.resolve(location)}\n` +
          'Run "jbrowse create <dir>" to make a new installation, or point at an existing one with --out <dir>',
      )
    }
    throw error
  })
}

export async function writeJsonFile(location: string, contents: unknown) {
  debug(`Writing JSON file to ${process.cwd()} ${location}`)
  return writeFileAtomic(location, JSON.stringify(contents, null, 2))
}

export async function readInlineOrFileJson<T>(inlineOrFileName: string) {
  // checked before the inline attempt rather than falling through it, so the
  // intent is explicit (JSON.parse('-') happens to throw, but not by design)
  if (inlineOrFileName === STDIN_ARG) {
    return readJsonFile<T>(STDIN_ARG)
  }
  let result: T
  // see if it's inline JSON
  try {
    result = JSON.parse(inlineOrFileName)
  } catch (error) {
    // an argument that opens like an object or array and names no file was
    // meant as inline JSON, so its parse error beats an ENOENT for '{...'
    if (/^\s*[{[]/.test(inlineOrFileName) && !existsSync(inlineOrFileName)) {
      throw error
    }
    debug(
      `Not valid inline JSON, attempting to parse as filename: '${inlineOrFileName}'`,
    )
    // not inline JSON, must be location of a JSON file
    result = await readJsonFile<T>(inlineOrFileName)
  }
  return result
}

async function fetchGithubVersions() {
  const versions: GithubRelease[] = []
  for await (const iter of fetchVersions()) {
    versions.push(...iter)
  }

  return versions
}

// Authenticated when the environment offers a token, because GitHub's anonymous
// API allows 60 requests an hour PER IP and CI runners share addresses: a
// `jbrowse create --tag v4.3.0` step fails partway through an otherwise green
// run, on nobody's diff, at whatever hour someone else's job exhausted the
// budget. jbrowse-plugin-protein3d and -msaview both lost a pinned-host e2e leg
// to it within a minute of each other on 2026-08-17. GITHUB_TOKEN is already in
// the environment of every Actions job, and raises the ceiling to 5000.
function githubToken() {
  return process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN
}

// fetch + parse JSON from the GitHub API, throwing on a non-ok response. The
// lone cast localizes the unavoidable response.json(): Promise<unknown>
async function fetchJson<T>(url: string, notFound?: string): Promise<T> {
  const token = githubToken()
  const response = await fetch(
    url,
    token ? { headers: { authorization: `Bearer ${token}` } } : {},
  )
  if (!response.ok) {
    // 403 unauthenticated is nearly always the rate limit rather than anything
    // about this url, which a "could not find version" would hide from a reader
    // looking for a version that is right there. Say which it is.
    throw new Error(
      response.status === 404 && notFound
        ? notFound
        : response.status === 403 && !token
          ? `HTTP 403 fetching ${url} -- probably GitHub's 60/hour anonymous rate limit. Set GITHUB_TOKEN to raise it.`
          : `HTTP ${response.status} fetching ${url}`,
    )
  }
  return response.json() as Promise<T>
}

// the jbrowse-web build is the asset we unpack; a release can have no matching
// asset if it was just uploaded or its build failed
function findWebAssetUrl(release: GithubRelease) {
  return release.assets?.find(f => f.name.includes('jbrowse-web'))
    ?.browser_download_url
}

// The app a CLI installs shares its major version, since a CLI writes that
// major's config spellings: a v4 patch published after the v5 betas is newer
// on GitHub's list and still wrong for a v5 CLI. A prerelease CLI takes
// prereleases of its major too, as there may be no release of it yet.
const cliMajor = version.split('.')[0]
const takesPrereleases = version.includes('-')

function isInstallable(release: GithubRelease) {
  return (
    !release.draft &&
    (takesPrereleases || !release.prerelease) &&
    release.tag_name.startsWith(`v${cliMajor}.`) &&
    !!findWebAssetUrl(release)
  )
}

async function getLatest() {
  for await (const versions of fetchVersions()) {
    const release = versions.find(r => isInstallable(r))
    const file = release && findWebAssetUrl(release)
    if (file) {
      return file
    }
  }

  throw new Error('no version tags found')
}

async function* fetchVersions() {
  let page = 1
  let done = false

  while (!done) {
    const result = await fetchJson<GithubRelease[]>(
      `https://api.github.com/repos/GMOD/jbrowse-components/releases?page=${page}`,
    )
    if (result.length === 0) {
      done = true
    } else {
      yield result.filter(release => release.tag_name.startsWith('v'))
      page++
    }
  }
}

async function getTag(tag: string) {
  const notFound =
    'Could not find version specified. Use --listVersions to see all available versions'
  const release = await fetchJson<GithubRelease>(
    `https://api.github.com/repos/GMOD/jbrowse-components/releases/tags/${tag}`,
    notFound,
  )
  const file = findWebAssetUrl(release)
  if (file) {
    return file
  } else {
    throw new Error(notFound)
  }
}

// The prefix a branch build is deployed under is slash-free. push.yml collapses
// `/` to `-` before it syncs (`SAFE_REF="${REF_NAME//\//-}"`) and then asserts
// the result is [A-Za-z0-9_.-], because the prefix is an S3 path and a nested
// branch name would otherwise open a directory in it. The zip inside is named
// from the same collapsed ref.
//
// So the collapse has to happen on this side too, or `--branch port/foo` asks
// for code/jb2/port/foo/jbrowse-web-port/foo.zip and 404s — for a build that
// was deployed, and is sitting at code/jb2/port-foo/. Slashes are the normal
// case for a branch name here (port/*, dependabot/*, anyone's feature/*).
function getBranch(branch: string) {
  const safeBranch = branch.replaceAll('/', '-')
  return `https://s3.amazonaws.com/jbrowse.org/code/jb2/${safeBranch}/jbrowse-web-${safeBranch}.zip`
}

export const releaseOptions = {
  listVersions: {
    type: 'boolean',
    short: 'l',
    description: 'Lists out all versions of JBrowse 2',
  },
  tag: {
    type: 'string',
    short: 't',
    description:
      'Version of JBrowse 2 to install. Format is v1.0.0. Defaults to the newest release, or the newest prerelease when this CLI is one',
  },
  branch: {
    type: 'string',
    description: 'Download a development build from a named git branch',
  },
  nightly: {
    type: 'boolean',
    description: 'Download the latest development build from the main branch',
  },
  url: {
    type: 'string',
    short: 'u',
    description: 'A direct URL to a JBrowse 2 release',
  },
} as const

interface ReleaseFlags {
  url?: string
  nightly?: boolean
  branch?: string
  tag?: string
}

// resolves the JBrowse release download URL from the create/upgrade flags,
// preferring an explicit --url, then --nightly, --branch, and finally --tag
// (or the latest release)
async function resolveReleaseUrl({ url, nightly, branch, tag }: ReleaseFlags) {
  return url
    ? url
    : nightly
      ? getBranch('main')
      : branch
        ? getBranch(branch)
        : tag
          ? getTag(tag)
          : getLatest()
}

// shared by create/upgrade: download and parse the release before anything is
// written, so `beforeWrite` (upgrade --clean) only runs once the archive is
// known good
export async function installRelease(
  flags: ReleaseFlags,
  destPath: string,
  beforeWrite?: () => void,
) {
  const locationUrl = await resolveReleaseUrl(flags)
  const files = readZipFiles(await fetchReleaseArchive(locationUrl))
  beforeWrite?.()
  await writeZipFiles(files, destPath)
  console.log(`Unpacked ${locationUrl} at ${destPath}`)
}

export async function printVersions() {
  const versions = (await fetchGithubVersions()).map(v => v.tag_name)
  console.log(`All JBrowse versions:\n${versions.join('\n')}`)
}

async function fetchReleaseArchive(locationUrl: string) {
  console.log(`Fetching ${locationUrl}...`)
  const response = await fetch(locationUrl)
  if (!response.ok) {
    throw new Error(
      `HTTP ${response.status} fetching ${locationUrl}: ${response.statusText}`,
    )
  }

  const archive = Buffer.from(await response.arrayBuffer())
  if (!archive.subarray(0, 4).equals(LOCAL_HEADER_SIG)) {
    throw new Error(
      'The URL provided does not seem to be a JBrowse installation URL',
    )
  }

  return archive
}

// ZIP record signatures (little-endian)
const LOCAL_HEADER_SIG = Buffer.from('PK\x03\x04')
const EOCD_SIG = 0x06054b50 // end of central directory
const CDH_SIG = 0x02014b50 // central directory header

interface ZipEntry {
  name: string
  method: number
  compressedSize: number
  localOffset: number
}

// Walks the central directory rather than the local headers, because its
// offsets/sizes stay accurate even when a local header defers them to a data
// descriptor. Yielding entries keeps the pointer arithmetic in one place, so
// everything downstream works in terms of entries.
function* centralDirectoryEntries(archive: Buffer): Generator<ZipEntry> {
  const eocd = findEndOfCentralDirectory(archive)
  const entryCount = archive.readUInt16LE(eocd + 10)
  let ptr = archive.readUInt32LE(eocd + 16)

  for (let i = 0; i < entryCount; i++) {
    if (archive.readUInt32LE(ptr) !== CDH_SIG) {
      throw new Error('Corrupt ZIP: bad central directory header')
    }
    const nameLen = archive.readUInt16LE(ptr + 28)
    const extraLen = archive.readUInt16LE(ptr + 30)
    const commentLen = archive.readUInt16LE(ptr + 32)
    yield {
      name: archive.toString('utf8', ptr + 46, ptr + 46 + nameLen),
      method: archive.readUInt16LE(ptr + 10),
      compressedSize: archive.readUInt32LE(ptr + 20),
      localOffset: archive.readUInt32LE(ptr + 42),
    }
    ptr += 46 + nameLen + extraLen + commentLen
  }
}

function inflateEntry(
  archive: Buffer,
  { localOffset, compressedSize, method }: ZipEntry,
) {
  // the local header's name/extra lengths can differ from the central one, so
  // the data offset has to be computed from the local header
  const nameLen = archive.readUInt16LE(localOffset + 26)
  const extraLen = archive.readUInt16LE(localOffset + 28)
  const dataStart = localOffset + 30 + nameLen + extraLen
  const raw = archive.subarray(dataStart, dataStart + compressedSize)
  return method === 0 ? raw : zlib.inflateRawSync(raw)
}

interface ZipFile {
  name: string
  data: Buffer
}

// Parses and inflates every file in a ZIP archive before anything is written,
// so a corrupt or hostile archive fails while the destination is still intact.
export function readZipFiles(archive: Buffer): ZipFile[] {
  return [...centralDirectoryEntries(archive)]
    // directory entries (trailing slash) carry no file data; the files below
    // create their own parent dirs
    .filter(entry => !entry.name.endsWith('/'))
    .map(entry => {
      zipEntryPath('.', entry.name)
      return { name: entry.name, data: inflateEntry(archive, entry) }
    })
}

export async function writeZipFiles(files: ZipFile[], destPath: string) {
  await Promise.all(
    files.map(async ({ name, data }) => {
      const outPath = zipEntryPath(destPath, name)
      await fsPromises.mkdir(path.dirname(outPath), { recursive: true })
      // a file the admin linked in is theirs, so the link goes, not its target
      const existing = await ignoreNotFound(fsPromises.lstat(outPath))
      if (existing?.isSymbolicLink()) {
        await fsPromises.unlink(outPath)
      }
      await fsPromises.writeFile(outPath, data)
    }),
  )
}

function zipEntryPath(destPath: string, name: string) {
  const outPath = path.join(destPath, name)
  // guard against zip-slip: a crafted entry name (e.g. ../../etc/foo) must not
  // let path.join escape destPath, since --url accepts arbitrary archives
  const rel = path.relative(destPath, outPath)
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Corrupt ZIP: entry escapes destination directory: ${name}`)
  }
  return outPath
}

function findEndOfCentralDirectory(archive: Buffer) {
  // the EOCD sits at the end, after an optional comment of up to 64KB, so scan
  // backwards for its signature
  for (let i = archive.length - 22; i >= 0; i--) {
    if (archive.readUInt32LE(i) === EOCD_SIG) {
      return i
    }
  }
  throw new Error('Corrupt ZIP: no end-of-central-directory record')
}

// help text is authored as one long string where \n\n is a paragraph break and a
// bare \n is insignificant whitespace, so unfold it back into paragraphs
function paragraphs(text: string) {
  return text.split('\n\n').map(p => p.replaceAll('\n', ' '))
}

// greedily pack words into lines no wider than `width`. A word longer than the
// width gets a line to itself rather than being broken.
function wrapParagraph(paragraph: string, width: number): string[] {
  if (paragraph.length <= width) {
    return [paragraph]
  }
  const lines: string[] = []
  for (const word of paragraph.split(' ')) {
    const last = lines.at(-1)
    if (last !== undefined && last.length + 1 + word.length <= width) {
      lines[lines.length - 1] = `${last} ${word}`
    } else {
      lines.push(word)
    }
  }
  return lines
}

function wrapText(text: string, width: number, indent: string) {
  return paragraphs(text)
    // a blank line separates paragraphs
    .flatMap((p, i) => (i === 0 ? [] : ['']).concat(wrapParagraph(p, width)))
    // indent continuation lines, but leave the blank separators empty rather
    // than filling them with trailing indent whitespace
    .map((line, i) => (i === 0 || !line ? line : indent + line))
    .join('\n')
}

// the subset of a parseArgs option definition that printHelp renders (the
// definitions also carry `type`/`multiple`, which are ignored here)
interface HelpOption {
  short?: string
  description?: string
  choices?: readonly string[]
  default?: string | boolean
}

// one rendered `-x, --name  description [choices: ...] [default: ...]` line, with
// the description wrapped under the name column
function formatOption(
  name: string,
  opt: HelpOption,
  termWidth: number,
): string {
  const prefix = opt.short ? `  -${opt.short}, ` : ' '.repeat(6)
  const namePadded = `--${name}`.padEnd(22, ' ')
  const indent = ' '.repeat(prefix.length + namePadded.length + 1)

  const desc = [
    opt.description,
    opt.choices && ` [choices: ${opt.choices.join(', ')}]`,
    opt.default !== undefined && ` [default: ${opt.default}]`,
  ]
    .filter(Boolean)
    .join('')

  const wrapped = desc ? wrapText(desc, termWidth - indent.length, indent) : ''
  return `${prefix}${namePadded} ${wrapped}`.trimEnd()
}

function printHelp({
  description,
  options,
  examples,
  notes,
  usage,
}: {
  description: string
  options: Record<string, HelpOption>
  examples: string[]
  notes?: string
  usage?: string
}) {
  const termWidth = process.stdout.columns || 80
  console.log(
    [
      wrapText(description, termWidth, ''),
      `\nUsage: ${usage || 'jbrowse <command> [options]'}`,
      '\nOptions:',
      // a blank line after each option, so long wrapped descriptions stay
      // visually separated
      ...Object.entries(options).map(
        ([name, opt]) => `${formatOption(name, opt, termWidth)}\n`,
      ),
      ...(notes ? [`Notes:\n\n${wrapText(notes, termWidth, '')}\n`] : []),
      ...(examples.length ? ['Examples:\n', examples.join('\n')] : []),
    ].join('\n'),
  )
}

const helpOption = {
  help: { type: 'boolean', short: 'h', description: 'Show help' },
} as const

export const configTargetOptions = {
  target: {
    type: 'string',
    description:
      'Path to config file in JB2 installation directory to write out to',
  },
  out: { type: 'string', description: 'Synonym for target' },
} as const

type CommandOptions = Record<
  string,
  HelpOption & { type: 'string' | 'boolean'; multiple?: boolean }
>

type ParsedValues<O extends CommandOptions> = ReturnType<
  typeof parseArgs<{ options: typeof helpOption & O; allowPositionals: true }>
>['values']

// a flag whose option lists `choices` is typed as one of them
type CommandFlags<O extends CommandOptions, V = ParsedValues<O>> = {
  [K in keyof V]: K extends keyof O
    ? O[K] extends { choices: readonly (infer C)[] }
      ? C | Extract<V[K], undefined>
      : V[K]
    : V[K]
}

// parseArgs knows nothing of `choices`, and takes a typo as a value
function checkChoices(
  flags: Record<string, unknown>,
  options: Record<string, HelpOption>,
) {
  for (const [name, { choices }] of Object.entries(options)) {
    const value = flags[name]
    if (choices && typeof value === 'string' && !choices.includes(value)) {
      throw new Error(`--${name} must be one of: ${choices.join(', ')}`)
    }
  }
}

// parses `args` against `options` plus a `--help` flag, prints the help page
// and stops when it was asked for, and otherwise hands `run` the typed flags
// and the positional. No command takes two, so a second is an error rather than
// the files of `add-track *.bam` past the first going unread; `noPositionals`
// refuses the first too, so `jbrowse text-index /dir` is not read as a bare
// `jbrowse text-index`
export async function parseCommand<const O extends CommandOptions>(
  args: string[] | undefined,
  {
    options,
    noPositionals,
    run,
    ...help
  }: {
    description: string
    usage: string
    examples: string[]
    notes?: string
    options: O
    noPositionals?: boolean
    run: (parsed: {
      flags: CommandFlags<O>
      positional: string | undefined
    }) => Promise<void>
  },
) {
  const allOptions = { ...helpOption, ...options }
  const { values: flags, positionals } = parseArgs({
    args,
    options: allOptions,
    allowPositionals: !noPositionals,
  })
  if ('help' in flags && flags.help) {
    printHelp({ ...help, options: allOptions })
  } else {
    checkChoices(flags, allOptions)
    const [positional, ...extra] = positionals
    if (extra.length > 0) {
      throw new Error(
        `Unexpected extra argument(s): ${extra.join(' ')}\nUsage: ${help.usage}`,
      )
    }
    await run({ flags: flags as CommandFlags<O>, positional })
  }
}
