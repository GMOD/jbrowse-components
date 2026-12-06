// What a tables read spends joining its parts (`joinTables`) and writing the
// wire (`toWire`), on the jb2bench corpus.
//
//   node_modules/.bin/esbuild packages/tables/benches/joinWire.probe.ts \
//     --bundle --platform=node --format=esm --keep-names \
//     --main-fields=module,main --conditions=import,default \
//     --outfile=/tmp/joinWire.mjs
//   node /tmp/joinWire.mjs --only=long200 --span=50000
//
// Flags: --only=short1000|long200|vcf1000g, --span=<bp>, --rounds=<n>.
// One fixture per process; compare two builds by their `digest`, which must
// match, and their `read` min. Add `--cpu-prof` for a function's share.
//
// WHAT IT SAID (ada, 2026-12-06, min of 5 warm rounds in each of 3
// processes, a second build of `before` within 1% of the first):
//
//   fixture              rows                     read ms         wire ms
//                                                 before  after
//   short1000  5 kb      41k reads, 125k marks      270    235        40
//   short1000 50 kb      398k reads, 1.2M marks    3116   2829       430
//   long200   50 kb      496 reads, 648k marks     1651   1349       300
//   vcf1000g  50 kb      1,342 records x 2,504      177      -        36
//
// `before` is joinTables appending through a closure per value, 16 to 29% of
// the read under `--cpu-prof`; `after` is its loops written out, which is what
// ships, the wire byte for byte the same. A VCF read never joins. The same
// reads from R (`jbrowse_alignments`) took 0.45, 4.5 and 2.1 s before.
//
// DECLINED on these numbers: keeping numeric columns typed arrays from the
// worker to the wire. The wire's number encoding is under 1% of a read; its
// time is text (`strings`, `kindOf`, the JSON of read names). A typed column
// would also need a widening rule where joined parts disagree on a column's
// type, and R's integer-or-double choice is made per value in `numbers()`
// either way.
import { createHash } from 'node:crypto'
import { homedir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { createTablesEngine } from '../src/index.ts'
import { toWire } from '../src/wire.ts'

function arg(name: string, fallback: string) {
  const hit = process.argv.find(a => a.startsWith(`--${name}=`))
  return hit ? hit.slice(name.length + 3) : fallback
}

const DATA = path.join(homedir(), 'src/jb2bench/data')
const VCF = path.resolve(
  'test_data/1000g_snpeff_chr1/ALL.chr1.phase3.155M.snpeff.vcf.gz',
)
const uri = (file: string) => ({
  uri: pathToFileURL(file).href,
  locationType: 'UriLocation',
})
const bam = (name: string) => ({
  type: 'BamAdapter',
  bamLocation: uri(path.join(DATA, name)),
  index: { location: uri(path.join(DATA, `${name}.bai`)), indexType: 'BAI' },
})
const sequenceAdapter = {
  type: 'IndexedFastaAdapter',
  fastaLocation: uri(path.join(DATA, 'hg19mod.fa')),
  faiLocation: uri(path.join(DATA, 'hg19mod.fa.fai')),
}
const span = Number(arg('span', '5000'))
const region = { refName: 'chr22_mask', start: 100000, end: 100000 + span }

const engine = createTablesEngine()
const fixtures: Record<string, () => Promise<unknown>> = {
  short1000: () =>
    engine.alignments({
      adapterConfig: bam('1000x.shortread.bam'),
      sequenceAdapter,
      region,
    }),
  long200: () =>
    engine.alignments({
      adapterConfig: bam('200x.longread.bam'),
      sequenceAdapter,
      region,
    }),
  vcf1000g: () =>
    engine.variants({
      adapterConfig: {
        type: 'VcfTabixAdapter',
        vcfGzLocation: uri(VCF),
        index: { location: uri(`${VCF}.tbi`) },
      },
      region: { refName: '1', start: 155000000, end: 155050000 },
    }),
}

const only = arg('only', 'short1000')
const read = fixtures[only]
if (!read) {
  throw new Error(`--only is one of ${Object.keys(fixtures).join(', ')}`)
}
const rounds = Number(arg('rounds', '5'))
const readMs: number[] = []
const wireMs: number[] = []
let digest = ''
let megabytes = 0
for (let round = 0; round < rounds; round++) {
  const t0 = performance.now()
  const tables = await read()
  const t1 = performance.now()
  const wire = toWire(tables)
  const t2 = performance.now()
  readMs.push(t1 - t0)
  wireMs.push(t2 - t1)
  megabytes = (wire.bytes.length + wire.json.length) / 1e6
  digest = createHash('sha1')
    .update(wire.json)
    .update(wire.bytes)
    .digest('hex')
    .slice(0, 12)
}
const line = (label: string, ms: number[]) =>
  `${label} first ${ms[0]!.toFixed(0)} min ${Math.min(...ms).toFixed(0)}`
process.stdout.write(
  `${only} span=${span} digest ${digest} ${megabytes.toFixed(1)} MB  ${line('read', readMs)}  ${line('wire', wireMs)}\n`,
)
