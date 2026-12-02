#!/usr/bin/env node
// Builds volvox-split-joins.bam: split reads joining ctgA to ctgB in the
// strand pairs volvox-translocation.bam lacks, for the junctions band's joins
// between chromosomes. Every coordinate is fixed so a test can assert exact
// counts; the map is in test_data/volvox/README.md.
//
// Usage: node generate_split_joins_bam.mjs   (requires samtools on PATH)
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const dir = path.dirname(fileURLToPath(import.meta.url))
const OUT = 'volvox-split-joins.bam'
const MAPQ = 60
const records = []

function refLength(cigar) {
  let n = 0
  for (const [, len, op] of cigar.matchAll(/(\d+)([MIDNSHP=X])/g)) {
    if ('MDN=X'.includes(op)) {
      n += Number(len)
    }
  }
  return n
}

// One read's pieces in read order, each [refName, 0-based start, strand,
// CIGAR]: the first is the primary, the rest supplementary, and each names
// the others in its SA tag. SEQ is '*', so the MD tag says every base matches.
function splitRead(name, pieces) {
  pieces.forEach(([refName, start, strand, cigar], i) => {
    const sa = pieces
      .filter((_, j) => j !== i)
      .map(([r, s, st, c]) => `${r},${s + 1},${st},${c},${MAPQ},0;`)
      .join('')
    records.push(
      [
        name,
        (strand === '-' ? 16 : 0) | (i === 0 ? 0 : 2048),
        refName,
        start + 1,
        MAPQ,
        cigar,
        '*',
        0,
        0,
        '*',
        '*',
        `SA:Z:${sa}`,
        `MD:Z:${refLength(cigar)}`,
      ].join('\t'),
    )
  })
}

// A `+-` join: each read leaves ctgA:20,100 forward and enters ctgB:2,100
// reverse, so a strand facet puts its two pieces in two lanes.
const PLUS_MINUS = 3
for (let i = 0; i < PLUS_MINUS; i++) {
  splitRead(`pm${i}`, [
    ['ctgA', 20_000, '+', '100M100S'],
    ['ctgB', 2000, '-', '100M100S'],
  ])
}

// A `--` join, ctgA:40,000 to ctgB:4,100, under 1% of the depth at its ctgB
// foot, where 600 unsplit reads pile up.
const MINUS_MINUS = 5
const DEEP = 600
for (let i = 0; i < MINUS_MINUS; i++) {
  splitRead(`mm${i}`, [
    ['ctgA', 40_000, '-', '100S100M'],
    ['ctgB', 4000, '-', '100M100S'],
  ])
}
for (let i = 0; i < DEEP; i++) {
  records.push(
    [
      `deep${i}`,
      0,
      'ctgB',
      4051,
      MAPQ,
      '100M',
      '*',
      0,
      0,
      '*',
      '*',
      'MD:Z:100',
    ].join('\t'),
  )
}

const sam = [
  '@HD\tVN:1.6\tSO:unsorted',
  '@SQ\tSN:ctgA\tLN:50001',
  '@SQ\tSN:ctgB\tLN:6079',
  ...records,
  '',
].join('\n')

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'volvox-split-joins-'))
const samPath = path.join(tmp, 'in.sam')
fs.writeFileSync(samPath, sam)
execFileSync('samtools', ['sort', '-o', OUT, samPath], { cwd: dir })
execFileSync('samtools', ['index', OUT], { cwd: dir })
fs.rmSync(tmp, { recursive: true, force: true })
console.log(
  `wrote ${OUT} (+ .bai): ${records.length} records — ` +
    `${PLUS_MINUS} +- and ${MINUS_MINUS} -- split reads, ${DEEP} unsplit`,
)
