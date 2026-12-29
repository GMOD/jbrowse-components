// Every tool a tutorial's `## Prerequisites` names has to be a tool the page
// shows you running.
//
// A multipart tutorial gives each part its own `### Prerequisites`, so the
// reader installs what a part needs when they reach it rather than paying for
// the whole page up front. Every such list on a page is read, and one list
// naming a tool no fence anywhere on the page runs is still the failure — which
// part shows it is not something this check judges.
//
// The rule was prose, and the corpus had drifted a long way from it: a page
// listed `plink` and showed no plink, listed vcftools and showed no vcftools,
// told a reader to install bedtools for lanes it then described in words. A
// reader who installs what a page asks for and finds no use for it on the page
// has been told to prepare for a tutorial that isn't there.
//
// So this asks the narrow, checkable version: does some fence on the page run
// it. Not which flags (that is check-script-commands, against the build script)
// and not where on the page. `bash`, `python` and `r` fences all count, since
// the analysis step of a page is in whichever language its tool speaks.
//
// Matching is on the fence TEXT, case-insensitively, rather than on the parsed
// command word. A tool is named in a prerequisite the way its docs name it and
// invoked the way the shell needs it — `DIAMOND` runs as `diamond`, `jcvi` as
// `python -m jcvi.compara.catalog`, `HiFiCNV` as `hificnv`, `flare.jar` as
// `java -jar flare.jar`, `liftOver` as `./liftOver` — and a check that insisted
// on the command word would report every one of those as missing.
//
// PLUMBING is the other half of staying quiet: a runtime, a fetcher, an
// installer or the bgzip/tabix prep is named because the reader needs it, not
// because the page is a tutorial about it.
//
// A tool's oldest working release is stated once, as `minVersion` in
// `api-docs/tutorialInstall.json`, which the generated install fence prints.
// A floor typed into a page's prose is refused: five pages once said
// gfa-to-tabix 5.0.0 while running a subcommand 5.2.0 added.
//
// Run: `pnpm check-prereq-tools`, or the root `pnpm check-docs`.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { escapeRegExp, reportProblems } from './check-utils.ts'
import { withoutMarkerBlocks } from './markerBlocks.ts'
import { docsDir } from './paths.ts'

// Runtimes, fetchers, installers, and the file-prep tools whose own tutorial is
// quickstart_web. Lowercase; names are compared case-insensitively.
const PLUMBING = new Set([
  'apptainer',
  'apt',
  'awk',
  'bash',
  'bgzip',
  'bioconda',
  'brew',
  'conda',
  'curl',
  'dataformat',
  'datasets',
  'docker',
  'git',
  'gzip',
  'htsfile',
  'htslib',
  'java',
  'jq',
  'make',
  'node',
  'node.js',
  'npm',
  'npx',
  'path',
  'pip',
  'python',
  'python3',
  'r',
  'samtools',
  'sh',
  'singularity',
  'sort',
  'tabix',
  'tar',
  'unzip',
  'wget',
  'zcat',
])

// Named in a prerequisite, absent from every fence, and right to be: keyed
// `<page>#<tool>` so an entry stops applying if either moves. Each says why the
// page cannot show it, and "we didn't get round to it" is not one of the
// reasons — that case is a fence to write.
const ALLOWED = new Map([
  [
    'pangenome_cattle.md#scipy',
    'build_bovine_polled_reads.sh, which the page runs, clusters the haplotype rows with it',
  ],
  [
    'sv_callset_review.md#rsvg-convert',
    'jb2export runs it to write each PNG, and fails on every image without it',
  ],
  [
    'pangenome_hprc.md#minimap2',
    'hprc_gene_rows.py, which the page runs, aligns each pair of rows and the genes with it',
  ],
  [
    'ld_human.md#bedGraphToBigWig',
    'build_lct_ld.sh packs an Fst track with it; the page runs that script',
  ],
  [
    'pangenome_arabidopsis.md#minimap2',
    'assembly_gene_rows.py aligns each pair of rows and the genes with it',
  ],
  [
    'pangenome_dog.md#minimap2',
    'assembly_gene_rows.py aligns each pair of rows and the genes with it',
  ],
  [
    'pangenome_fly.md#minimap2',
    'assembly_gene_rows.py aligns each pair of rows and the genes with it',
  ],
  [
    'pangenome_mouse.md#minimap2',
    'assembly_gene_rows.py aligns each pair of rows and the genes with it',
  ],
  [
    'pangenome_tomato.md#hisat2',
    'build_tomato_fw32_expression.sh aligns the apex RNA-seq with it; the page runs that script',
  ],
  [
    'pangenome_tomato.md#bedtools',
    "build_tomato_fw32_expression.sh turns each run's alignments into coverage with it; the page runs that script",
  ],
  [
    'pangenome_tomato.md#liftOver',
    "build_tomato_fw32_depth.sh lifts Lin 2014's SL2.40 genotypes to SL4.0 with it; the page runs that script",
  ],
  [
    'pangenome_tomato.md#vcftools',
    "build_tomato_fw32_depth.sh computes Lin 2014's per-group diversity with it; the page runs that script",
  ],
  [
    'chromhmm.md#bedToBigBed',
    'both build scripts convert their merge to a bigBed with it',
  ],
  [
    'new_genome.md#bedGraphToBigWig',
    'jbrowse make-density runs it internally; the page shows the make-density invocation',
  ],
  [
    'homoeolog_synteny.md#biopython',
    'a python library jcvi imports, not a command',
  ],
  [
    'mcscan_synteny_grape_peach.md#LAST',
    'the aligner jcvi drives through --align_soft; nothing calls it directly',
  ],
  [
    'pangenome_celegans.md#purge_dups',
    "build_celegans_pangenome.sh runs it on the two assemblies that hold regions twice, with the reads each was built from; a reader's assemblies need it only where a contig is duplicated",
  ],
  [
    'scrna_pseudobulk.md#ArchRProject',
    'an R object the reader already holds, not a command',
  ],
])

const tutorials = join(docsDir, 'tutorials')

const registry: Record<string, { minVersion?: string }> = JSON.parse(
  readFileSync(
    new URL('./api-docs/tutorialInstall.json', import.meta.url),
    'utf8',
  ),
)
const FLOORED = Object.entries(registry).flatMap(([tool, entry]) =>
  entry.minVersion ? [tool] : [],
)

// The floored tools a paragraph or list item names beside a typed floor:
// `5.2.0 or later`, `v5.2 or newer`, `5.2+`
function typedFloors(prose: string) {
  return prose
    .split(/\n\s*\n|\n(?=\s*- )/)
    .flatMap(block =>
      FLOORED.filter(
        tool =>
          block.includes(tool) &&
          /(?<![\w.])v?\d+\.\d+(\.\d+)?(\+|\s+or\s+(later|newer))/.test(block),
      ),
    )
}

function typedFloorProblems(dir: string) {
  return readdirSync(join(docsDir, dir))
    .filter(file => file.endsWith('.md') && file !== 'CLAUDE.md')
    .sort()
    .flatMap(file => {
      const prose = withoutMarkerBlocks(
        readFileSync(join(docsDir, dir, file), 'utf8'),
        file,
        'TUTORIAL_INSTALL',
      ).replaceAll(/```[\s\S]*?```/g, '')
      return [...new Set(typedFloors(prose))].flatMap(tool => [
        `  ${dir}/${file}`,
        `    → a version floor for \`${tool}\` is typed into the prose.`,
        `      Drop it: the install fence prints the floor from minVersion in`,
        `      scripts/api-docs/tutorialInstall.json.\n`,
      ])
    })
}

// The `code` spans and link texts of a Prerequisites section, which is where a
// tool gets named either way.
// A section's own ```bash block comes out first. It contributes no code span,
// and its delimiters otherwise pair with the real spans around it and swallow
// them: two tools were going unchecked corpus-wide that way, on the pages whose
// Prerequisites ends in a fence. Stripping per section, before the join, keeps
// one part's fence from pairing with the next part's.
function namesIn(sections: string[]) {
  const prose = sections
    .map(s => s.replaceAll(/```[\s\S]*?```/g, ''))
    .join('\n')
  return new Set([
    ...[...prose.matchAll(/`([^`]+)`/g)].map(m => m[1]!),
    ...[...prose.matchAll(/\[([^\]]+)\]\(http/g)].map(m => m[1]!),
  ])
}

// A name that is not a tool: a data file, a hostname, a format tag, an assembly
// the page's own configs name, or a config type its JSON blocks declare.
function isTool(
  name: string,
  assemblies: Set<string>,
  configTypes: string,
): boolean {
  return (
    /^[A-Za-z][\w.+-]*$/.test(name) &&
    !/\.(bam|cram|json|tsv|txt|fa|gz|bed|vcf|map|bw|bb|fai|sizes|out|md|org|com|io|net)$/i.test(
      name,
    ) &&
    !/^[A-Z]{1,3}$/.test(name) &&
    !PLUMBING.has(name.toLowerCase()) &&
    !assemblies.has(name) &&
    !new RegExp(`\\b${escapeRegExp(name)}\\b`).test(configTypes)
  )
}

const problems = ['tutorials', 'user_guides'].flatMap(typedFloorProblems)
let checked = 0
let pages = 0
const unusedExemptions = new Set(ALLOWED.keys())

for (const file of readdirSync(tutorials).sort()) {
  if (!file.endsWith('.md') || file === 'CLAUDE.md') {
    continue
  }
  const src = readFileSync(join(tutorials, file), 'utf8')
  const sections = [
    ...src.matchAll(/\n(#{2,3}) Prerequisites\n([\s\S]*?)(?=\n#{1,3} |$)/g),
  ]
  if (!sections.length) {
    continue
  }
  pages++
  // The generated install fence shows no tool running, so the fences come from
  // the page without it
  const shown = withoutMarkerBlocks(src, file, 'TUTORIAL_INSTALL')
  const fences = [...shown.matchAll(/```(\w+)[^\n]*\n([\s\S]*?)```/g)]
  const runnable = fences
    .filter(f => /^(bash|python|r)$/i.test(f[1]!))
    .map(f => f[2]!)
    .join('\n')
    .toLowerCase()
  const configTypes = fences
    .filter(f => f[1] === 'json')
    .map(f => f[2]!)
    .join('\n')
  const assemblies = new Set(
    [...src.matchAll(/"assemblyNames": \[([^\]]*)\]/g)].flatMap(m =>
      m[1]!.split(',').map(n => n.trim().replaceAll('"', '')),
    ),
  )
  for (const name of namesIn(sections.map(m => m[2]!))) {
    if (!isTool(name, assemblies, configTypes)) {
      continue
    }
    checked++
    if (new RegExp(`\\b${escapeRegExp(name.toLowerCase())}`).test(runnable)) {
      continue
    }
    const key = `${file}#${name}`
    if (ALLOWED.has(key)) {
      unusedExemptions.delete(key)
      continue
    }
    problems.push(
      `  tutorials/${file}`,
      `    → \`${name}\` is a prerequisite no fence on the page runs.`,
      `      Show the command it contributes, in the general form a reader would`,
      `      run on their own data, or add ${key} to ALLOWED in`,
      `      scripts/check-prereq-tools.ts with the reason.\n`,
    )
  }
}

// An exemption covering nothing has stopped being a record of anything: the
// page was renamed, or the fence it was standing in for finally got written.
for (const key of unusedExemptions) {
  problems.push(
    `  ALLOWED entry ${key}`,
    `    → matches no prerequisite now. Drop it.\n`,
  )
}

if (problems.length) {
  problems.unshift('Prerequisite problems:\n')
}
reportProblems(
  problems,
  `${checked} prerequisite tool(s) across ${pages} tutorial(s) are each invoked by a fence on their own page (${ALLOWED.size} recorded exceptions).`,
)
