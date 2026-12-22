#!/usr/bin/env node
// Rank the chromosome pairs of a Hi-C map by their hottest bin pair, beside a
// normal-karyotype control's count for the same bins. Two chromosomes joined by
// a translocation touch along the join, so their hottest bin is far above
// background in the case and cold in the control; a bin hot in both is a
// mapping artifact. Callers such as EagleC, hic_breakfinder and HiNT do this
// with a trained model.
//
// Counts are raw by default, since balancing divides out per-bin coverage and
// an amplified fusion is such a difference: under INTER_SCALE at 250 kb, K562's
// ABL1 x BCR bin drops from first to fifteenth of its pair. The control must be
// at least as deep as the case, or a bin empty for want of reads passes for a
// gain.
//
// Data in the defaults: ENCODE ENCSR545YBD (K562) and ENCSR410MDC (GM12878),
// in situ Hi-C from the Aiden lab, hg38. The tutorial and the figures in
// website/scripts/specs/hic.ts read the same two files.
//
// Requires: node 20 or later, and `npm install @gmod/hic generic-filehandle2`
// Usage:    node rank_hic_translocations.mjs [case.hic control.hic] [options]
//             --res 1000000      binsize, one both files hold
//             --norm NONE        normalization
//             --top 15           rows to print
//             --pair chr9,chr22  rank the bin pairs of one chromosome pair
//           A file is a path or a URL that answers range requests.
import { parseArgs } from 'node:util'

import { HicFile } from '@gmod/hic'
import { RemoteFile } from 'generic-filehandle2'

const ENCODE = 'https://encode-public.s3.amazonaws.com/2021/10/28'
const CONCURRENCY = 12

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    res: { type: 'string', default: '1000000' },
    norm: { type: 'string', default: 'NONE' },
    top: { type: 'string', default: '15' },
    pair: { type: 'string' },
  },
})
if (positionals.length !== 0 && positionals.length !== 2) {
  throw new Error('give both files, case.hic control.hic, or neither')
}
const [
  casePath = `${ENCODE}/4d332729-3463-4782-b33c-76e4fa8ff72a/ENCFF080DPJ.hic`,
  controlPath = `${ENCODE}/6f0cc163-86c7-4a68-baac-65af90f5a90d/ENCFF053VBX.hic`,
] = positionals
const res = Number(values.res)
const top = Number(values.top)

async function open(path) {
  const hic = /^https?:/.test(path)
    ? new HicFile({ filehandle: new RemoteFile(path) })
    : new HicFile({ path })
  const { chromosomes, resolutions } = await hic.getMetaData()
  if (!resolutions.includes(res)) {
    throw new Error(`${path} has no ${res} bp bins, only ${resolutions}`)
  }
  return { hic, chromosomes, total: await hic.getTotalContacts() }
}

const [mine, control] = await Promise.all([open(casePath), open(controlPath)])
// A chromosome under another name or length has no control to read, and would
// rank as if the control were empty there.
const shared = mine.chromosomes.filter(c =>
  control.chromosomes.some(d => d.name === c.name && d.size === c.size),
)
if (shared.filter(c => c.name.toUpperCase() !== 'ALL').length < 2) {
  const names = file =>
    file.chromosomes
      .slice(1, 4)
      .map(c => `${c.name} (${c.size} bp)`)
      .join(', ')
  throw new Error(
    `the files share no chromosomes: ${casePath} has ${names(mine)}, ...; ${controlPath} has ${names(control)}, ...`,
  )
}

const sum = counts => counts.reduce((p, q) => p + q, 0)

const whole = ({ name, size }) => ({ chr: name, start: 0, end: size })

/** Every bin pair the case holds for two chromosomes, with the control's count. */
async function binPairs(chr1, chr2) {
  const [a, b] = await Promise.all(
    [mine, control].map(({ hic }) =>
      hic.getContactRecords(values.norm, whole(chr1), whole(chr2), res),
    ),
  )
  for (const { appliedNormalization } of [a, b]) {
    if (appliedNormalization !== values.norm) {
      throw new Error(
        `no ${values.norm} vector for ${chr1.name} x ${chr2.name} at ${res} bp`,
      )
    }
  }
  // contacts in the control for each one in the case, from the library totals,
  // or from this pair's where a file has none: hictk writes 1
  const depth =
    mine.total > 1 && control.total > 1
      ? control.total / mine.total
      : sum(b.records.counts) / sum(a.records.counts)
  const inControl = new Map()
  const { bin1, bin2, counts } = b.records
  for (let i = 0; i < counts.length; i++) {
    inControl.set(`${bin1[i]},${bin2[i]}`, counts[i])
  }
  return Array.from(a.records.counts, (count, i) => {
    const x = a.records.bin1[i]
    const y = a.records.bin2[i]
    const controlCount = inControl.get(`${x},${y}`) ?? 0
    return {
      locus1: `${chr1.name}:${x * res}`,
      locus2: `${chr2.name}:${y * res}`,
      count,
      controlCount,
      // the control's count at the case's depth, plus one contact so an empty
      // bin divides
      fold: count / (controlCount / depth + 1),
    }
  })
}

// S3 closes a connection now and then over a few hundred reads. A failed read
// leaves the file's caches, so asking again reads it again.
async function withRetry(read, tries = 4) {
  try {
    return await read()
  } catch (e) {
    if (tries === 1) {
      throw e
    }
    return withRetry(read, tries - 1)
  }
}

async function hottestPerChromosomePair() {
  // a chromosome shorter than one bin, as chrM is, has no position to rank
  const chromosomes = shared.filter(
    c => c.size >= res && c.name.toUpperCase() !== 'ALL',
  )
  const pairs = chromosomes.flatMap((c, i) =>
    chromosomes.slice(i + 1).map(d => [c, d]),
  )
  const hottest = []
  let next = 0
  const worker = async () => {
    while (next < pairs.length) {
      const [chr1, chr2] = pairs[next++]
      const bins = await withRetry(() => binPairs(chr1, chr2))
      if (bins.length > 0) {
        hottest.push(bins.reduce((p, q) => (q.count > p.count ? q : p)))
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker))
  return hottest
}

function binPairsOf(pair) {
  const names = pair.split(',')
  if (names.length !== 2) {
    throw new Error('--pair takes two chromosomes, as --pair chr9,chr22')
  }
  const [chr1, chr2] = names.map(name => {
    const chr = shared.find(c => c.name === name)
    if (!chr) {
      throw new Error(`the two files share no chromosome ${name}`)
    }
    return chr
  })
  return binPairs(chr1, chr2)
}

const rows = values.pair
  ? await withRetry(() => binPairsOf(values.pair))
  : await hottestPerChromosomePair()

const format = (l1, l2, n, c, f) =>
  `${l1.padEnd(18)}${l2.padEnd(18)}${n.padStart(9)}${c.padStart(9)}${f.padStart(9)}`

console.log(
  values.pair
    ? `${rows.length} bin pairs of ${values.pair}, ${res} bp bins, ${values.norm}`
    : `hottest bin pair of ${rows.length} chromosome pairs, ${res} bp bins, ${values.norm}`,
)
console.log(format('bin 1', 'bin 2', 'case', 'control', 'fold'))
for (const r of rows.sort((p, q) => q.count - p.count).slice(0, top)) {
  console.log(
    format(
      r.locus1,
      r.locus2,
      r.count.toFixed(0),
      r.controlCount.toFixed(0),
      r.fold.toFixed(1),
    ),
  )
}
