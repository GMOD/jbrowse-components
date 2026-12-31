// Builds the docs of past majors (src/lib/doc-versions.ts) for
// https://jbrowse.org/archive/jb2/<major>/, and with --deploy uploads them.
//
//   node scripts/build-docs-archive.ts             build and check every version
//   node scripts/build-docs-archive.ts v3          one version
//   node scripts/build-docs-archive.ts --deploy    build, check, upload
//
// Every tag holds its docs as markdown, but v4.2 and older rendered them with
// Docusaurus. v4.3.1's Astro site reads the same markdown, so it renders all of
// them and no older toolchain has to install.
import { execFile, execFileSync } from 'node:child_process'
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, posix } from 'node:path'
import { parseArgs, promisify } from 'node:util'

import { archivePath, archivedDocs } from '../src/lib/doc-versions.ts'
import { walkFiles } from './check-utils.ts'
import { repoRoot, websiteDir } from './paths.ts'

const run = promisify(execFile)
const RENDERER_TAG = 'v4.3.1'
// Packages install here once, and each version builds in a folder below it. That
// way every build has its own content and Vite caches; a shared node_modules let
// one version's build serve another version's pages.
const workDir = join(websiteDir, 'node_modules', '.cache', 'docs-archive')
const rendererDir = join(workDir, 'renderer', 'website')
// Pages of the live site that old docs link to and an archive does not carry
const LIVE_PAGES =
  'blog|cancer|contact|demos|download|features|gallery|plugin_store'

const isMarkdown = (name: string) => name.endsWith('.md')

function gitArchive(tag: string, dir: string, paths: string[]) {
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  const tar = execFileSync('git', ['archive', tag, ...paths], {
    cwd: repoRoot,
    maxBuffer: 2 ** 30,
  })
  execFileSync('tar', ['-x', '-C', dir], { input: tar })
}

function edit(file: string, edits: [string | RegExp, string][]) {
  let text = readFileSync(file, 'utf8')
  for (const [from, to] of edits) {
    const next = text.replaceAll(from, to)
    if (next === text) {
      throw new Error(`${file}: nothing matches ${from}`)
    }
    text = next
  }
  writeFileSync(file, text)
}

function installRenderer() {
  gitArchive(RENDERER_TAG, dirname(rendererDir), ['website'])
  // v4.3.1's site drew no tables, and kept one figure of several in a row
  edit(join(rendererDir, 'package.json'), [
    ['"rehype-raw"', '"remark-gfm": "^4.0.1",\n    "rehype-raw"'],
  ])
  edit(join(rendererDir, 'src/lib/markdown.ts'), [
    [
      "import remarkParse from 'remark-parse'",
      "import remarkGfm from 'remark-gfm'\nimport remarkParse from 'remark-parse'",
    ],
    ['.use(remarkParse)', '.use(remarkParse)\n  .use(remarkGfm)'],
  ])
  edit(join(rendererDir, 'src/lib/remark-figure.ts'), [
    ['\\s*\\/>/', '\\s*\\/>/g'],
    [
      /const match = figureRe[\s\S]*?parseAttrs\(match\[1\]\)/g,
      'node.value = node.value.replace(figureRe, (_, text) => {\n      const attrs = parseAttrs(text)',
    ],
    [/node\.value = `(<figure>.*)`/g, 'return `$1`\n      })'],
  ])
  copyFileSync(join(rendererDir, 'package.json'), join(workDir, 'package.json'))
  writeFileSync(
    join(workDir, 'pnpm-workspace.yaml'),
    'packages: []\nallowBuilds:\n  esbuild: true\n  sharp: true\n',
  )
  execFileSync('pnpm', ['install', '--prefer-offline'], {
    cwd: workDir,
    stdio: 'inherit',
  })
}

function rewriteDoc(text: string, base: string, tag: string) {
  const major = tag.slice(1).split('.')[0]
  return text
    .replaceAll(
      /https?:\/\/jbrowse\.org\/code\/jb2\/(latest|main)\//g,
      `https://jbrowse.org/code/jb2/${tag}/`,
    )
    .replaceAll(
      /(?:https?:\/\/jbrowse\.org)?\/jb2\/(docs|img)\//g,
      `${base}/$1/`,
    )
    .replaceAll(
      new RegExp(`\\]\\(/(${LIVE_PAGES})\\b`, 'g'),
      '](https://jbrowse.org/jb2/$1',
    )
    .replaceAll(/href=\{(winDL|macDL|linDL)\}/g, 'href="/jb2/download/"')
    .replaceAll('](localhost:', '](http://localhost:')
    // unpinned, an old page's install command installs today's JBrowse
    .replaceAll(
      /((?:npm install|yarn global add|npx) (?:-g )?@jbrowse\/cli)(?![\w@/-])/g,
      `$1@${major}`,
    )
    .replaceAll(/(unpkg\.com\/@jbrowse\/[\w-]+)\//g, `$1@${major}/`)
    .replaceAll(
      /^((?:sudo )?(?:npx @jbrowse\/cli\S*|jbrowse) create \S+)$/gm,
      `$1 --tag ${tag}`,
    )
}

function prepare(major: string, tag: string) {
  const base = archivePath(major)
  const site = join(workDir, major, 'website')
  gitArchive(tag, dirname(site), [
    'website/docs',
    'website/static',
    'website/sidebars.json',
    'products/jbrowse-cli/README.md',
  ])
  for (const name of [
    'src',
    'astro.config.mjs',
    'package.json',
    'plugins.json',
    'tsconfig.json',
  ]) {
    cpSync(join(rendererDir, name), join(site, name), { recursive: true })
  }
  mkdirSync(join(site, 'blog'))
  for (const name of ['logo.svg', 'favicon.ico']) {
    copyFileSync(
      join(rendererDir, 'static/img', name),
      join(site, 'static/img', name),
    )
  }
  for (const name of readdirSync(join(site, 'src/pages'))) {
    if (name !== 'docs' && name !== 'search.astro') {
      rmSync(join(site, 'src/pages', name), { recursive: true })
    }
  }

  edit(join(site, 'astro.config.mjs'), [
    ["const BASE = '/jb2'", `const BASE = '${base}'`],
    ["base: '/jb2'", `base: '${base}'`],
    // it prefixes every other absolute link with the base
    ['(?!jb2\\/|', '(?!jb2\\/|archive\\/|'],
  ])
  edit(join(site, 'src/layouts/BaseLayout.astro'), [
    [new RegExp(`\\$\\{baseUrl\\}/(${LIVE_PAGES})/`, 'g'), '/jb2/$1/'],
    ['href={`${baseUrl}/`}', 'href="/jb2/"'],
    [
      '<link rel="icon"',
      '<meta name="robots" content="noindex,follow" />\n    <link rel="icon"',
    ],
    [
      /(<body>[\s\S]*?<\/nav>)/g,
      `$1<div style="background:#fff3cd;color:#533f03;padding:10px 20px;text-align:center">These docs are for JBrowse ${major} (${tag}). <a href="/jb2/docs/">Current docs</a></div>`,
    ],
  ])

  // before v4 the website build copied the CLI's readme in as its page
  const cliDoc = join(site, 'docs/cli.md')
  if (!existsSync(cliDoc)) {
    const readme = readFileSync(
      join(dirname(site), 'products/jbrowse-cli/README.md'),
      'utf8',
    )
    writeFileSync(
      cliDoc,
      readme.startsWith('---')
        ? readme
        : `---\ntitle: JBrowse CLI\n---\n\n${readme}`,
    )
  }
  for (const file of walkFiles(join(site, 'docs'), isMarkdown)) {
    writeFileSync(file, rewriteDoc(readFileSync(file, 'utf8'), base, tag))
  }
  return { site, base }
}

function check(site: string, base: string) {
  const dist = join(site, 'dist')
  const pages = walkFiles(join(dist, 'docs'), name => name.endsWith('.html'))
  const sources = walkFiles(join(site, 'docs'), isMarkdown)
  const problems = new Set<string>()
  const files = new Set(walkFiles(dist, () => true))
  if (pages.length !== sources.length) {
    problems.add(`${sources.length} markdown files, ${pages.length} pages`)
  }
  const figures = sources
    .map(file => readFileSync(file, 'utf8').replaceAll(/```[\s\S]*?```/g, ''))
    .join('\n')
    .split('<Figure').length
  const drawn = pages
    .map(file => readFileSync(file, 'utf8'))
    .join('\n')
    .split('<figure').length
  if (drawn !== figures) {
    problems.add(`${figures - 1} figures in the markdown, ${drawn - 1} drawn`)
  }
  for (const page of pages) {
    const html = readFileSync(page, 'utf8')
    const here = `${base}${dirname(page).slice(dist.length)}/`
    if (/\| ?:?---/.test(html.replaceAll(/<pre[\s\S]*?<\/pre>/g, ''))) {
      problems.add(`${here} has a table drawn as text`)
    }
    if (!html.includes('name="robots" content="noindex')) {
      problems.add(`${here} has no noindex tag`)
    }
    for (const [, target] of html.matchAll(
      /<(?:a|img)\s[^>]*?(?:href|src)="([^"#?]+)/g,
    )) {
      const path = posix.resolve(here, target!)
      if (
        !/^[a-z]+:/i.test(target!) &&
        path.startsWith(`${base}/`) &&
        ![path, `${path}/index.html`].some(p =>
          files.has(join(dist, p.slice(base.length))),
        )
      ) {
        problems.add(`${here} links to missing ${path}`)
      }
    }
  }
  return { pages: pages.length, problems: [...problems] }
}

async function build(major: string, tag: string) {
  const { site, base } = prepare(major, tag)
  const bin = (name: string) => join(workDir, 'node_modules/.bin', name)
  const options = {
    cwd: site,
    maxBuffer: 2 ** 28,
    env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' },
  }
  await run(bin('astro'), ['build'], options)
  await run(bin('pagefind'), ['--site', 'dist'], options)
  const { pages, problems } = check(site, base)
  console.log(`${major} (${tag}): ${pages} pages in ${join(site, 'dist')}`)
  for (const problem of problems) {
    console.error(`  ${problem}`)
  }
  return { site, base, problems }
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { deploy: { type: 'boolean', default: false } },
})
const known = archivedDocs.map(({ major }) => major)
const unknown = positionals.filter(name => !known.includes(name))
if (unknown.length > 0) {
  throw new Error(`no version ${unknown}; have ${known}`)
}
const wanted = archivedDocs.filter(
  ({ major }) => positionals.length === 0 || positionals.includes(major),
)
installRenderer()
const built = await Promise.all(
  wanted.map(({ major, tag }) => build(major, tag)),
)
if (built.some(({ problems }) => problems.length > 0)) {
  process.exit(1)
}
if (values.deploy) {
  for (const { site, base } of built) {
    // Scoped to one version: /archive also holds retired demo data
    execFileSync(
      'aws',
      ['s3', 'sync', 'dist', `s3://jbrowse.org${base}`, '--delete'],
      { cwd: site, stdio: ['ignore', 'ignore', 'inherit'] },
    )
    execFileSync(
      'aws',
      [
        'cloudfront',
        'create-invalidation',
        '--distribution-id',
        'E13LGELJOT4GQO',
        '--paths',
        `${base}/*`,
      ],
      { stdio: ['ignore', 'ignore', 'inherit'] },
    )
    console.log(`https://jbrowse.org${base}/docs/`)
  }
}
