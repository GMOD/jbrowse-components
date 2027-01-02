/**
 * @jest-environment node
 */

import fs from 'node:fs'
import path from 'node:path'
import { Writable } from 'node:stream'
import { gunzipSync, gzipSync } from 'node:zlib'

import { runCommand, runInTmpDir } from '../../testUtils.ts'
import {
  PIF_FORMAT_VERSION,
  appendMeanIdentity,
  createPIF,
  getOutputFilename,
  newPifStats,
  pifHeader,
} from './pif-generator.ts'

const base = path.join(__dirname, '..', '..', '..', 'test', 'data')
const simplePaf = path.join(base, 'volvox_inv_indels.paf')

const HEADER = `#pif\tversion:i:${PIF_FORMAT_VERSION}`

const exists = (p: string) => fs.existsSync(p)

// discards the PIF output; the tests using it only care about the returned
// PanSN detection
const sink = () =>
  new Writable({
    write(_chunk, _enc, cb) {
      cb()
    },
  })

test('make-pif', async () => {
  await runInTmpDir(async () => {
    const fn = `${path.basename(simplePaf, '.paf')}.pif.gz`
    await runCommand(['make-pif', simplePaf, '--out', fn])
    expect(exists(fn)).toBeTruthy()
    expect(gunzipSync(fs.readFileSync(fn)).toString()).toMatchSnapshot()
  })
})

test.each(['in.paf', 'in.paf.gz', 'in.paf.bgz'])(
  'getOutputFilename names the output of %s in.pif.gz',
  file => {
    expect(getOutputFilename(file)).toBe('in.pif.gz')
  },
)

test('--format-version prints the generation the header states and reads no input', async () => {
  const { stdout, error } = await runCommand(['make-pif', '--format-version'])
  expect(error).toBeUndefined()
  expect(stdout).toBe(`${PIF_FORMAT_VERSION}\n`)
})

test('the four rows of one alignment share a pi:i: row index', async () => {
  await runInTmpDir(async () => {
    const lines = await pifLines(
      pafRow(['cg:Z:100M', 'pi:f:0.99']) + pafRow(['cg:Z:100M'], { 0: 'q2' }),
    )
    const byRow = (i: number) =>
      lines.filter(l => tagValue(l, 'pi:i:') === String(i))
    expect(
      byRow(0)
        .map(l => l[0])
        .sort(),
    ).toEqual(['Q', 'T', 'q', 't'])
    expect(
      byRow(1)
        .map(l => l[0])
        .sort(),
    ).toEqual(['Q', 'T', 'q', 't'])
    expect(byRow(99)).toHaveLength(0)
  })
})

test('make-pif with --coarse emits one T/Q coarse row per alignment, CIGAR stripped', async () => {
  await runInTmpDir(async () => {
    const fn = `${path.basename(simplePaf, '.paf')}.pif.gz`
    await runCommand(['make-pif', simplePaf, '--out', fn, '--coarse', '50000'])
    const content = gunzipSync(fs.readFileSync(fn)).toString()
    const lines = content.split('\n').filter(Boolean)
    const fineT = lines.filter(l => l.startsWith('t'))
    const fineQ = lines.filter(l => l.startsWith('q'))
    const coarseT = lines.filter(l => l.startsWith('T'))
    const coarseQ = lines.filter(l => l.startsWith('Q'))
    expect(coarseT.length).toBeGreaterThan(0)
    expect(coarseT.length).toBe(fineT.length)
    expect(coarseQ.length).toBe(fineQ.length)
    for (const l of coarseT) {
      expect(l).not.toMatch(/cg:Z:/)
      // no row has an indel over 25kb or leans by that much, so every fold is
      // one run and there is no coarse CIGAR to write
      expect(l).not.toMatch(/cr:Z:/)
      expect(l).toMatch(/de:f:/)
    }
  })
})

test('make-pif emits T/Q coarse tier by default', async () => {
  await runInTmpDir(async () => {
    const fn = `${path.basename(simplePaf, '.paf')}.pif.gz`
    await runCommand(['make-pif', simplePaf, '--out', fn])
    const content = gunzipSync(fs.readFileSync(fn)).toString()
    const lines = content.split('\n').filter(Boolean)
    const coarseT = lines.filter(l => l.startsWith('T'))
    const coarseQ = lines.filter(l => l.startsWith('Q'))
    expect(coarseT.length).toBeGreaterThan(0)
    expect(coarseQ.length).toBeGreaterThan(0)
    for (const l of coarseT) {
      expect(l).not.toMatch(/cg:Z:/)
      expect(l).toMatch(/de:f:/)
    }
  })
})

test('make-pif --no-coarse omits T/Q coarse tier', async () => {
  await runInTmpDir(async () => {
    const fn = `${path.basename(simplePaf, '.paf')}.pif.gz`
    await runCommand(['make-pif', simplePaf, '--out', fn, '--no-coarse'])
    const content = gunzipSync(fs.readFileSync(fn)).toString()
    const lines = content.split('\n').filter(Boolean)
    expect(lines.some(l => l.startsWith('T'))).toBe(false)
    expect(lines.some(l => l.startsWith('Q'))).toBe(false)
  })
})

test('make-pif converts a cs difference string to a cg CIGAR', async () => {
  await runInTmpDir(async ({ dir }) => {
    const pafPath = path.join(dir, 'cs.paf')
    // one PAF row on + strand carrying only a cs:Z: tag (no cg:Z:)
    fs.writeFileSync(
      pafPath,
      `${[
        'q1',
        '100',
        '0',
        '10',
        '+',
        't1',
        '100',
        '0',
        '10',
        '9',
        '10',
        '60',
        'cs:Z::6*ct+gt:1',
      ].join('\t')}\n`,
    )
    const fn = 'cs.pif.gz'
    await runCommand(['make-pif', pafPath, '--out', fn, '--no-coarse'])
    const lines = gunzipSync(fs.readFileSync(fn))
      .toString()
      .split('\n')
      .filter(Boolean)
    const tRow = lines.find(l => l.startsWith('t'))!
    const qRow = lines.find(l => l.startsWith('q'))!
    // cs :6*ct+gt:1 -> 6=1X2I1=; q-row swaps I<->D on + strand
    expect(tRow).toContain('cg:Z:6=1X2I1=')
    expect(qRow).toContain('cg:Z:6=1X2D1=')
    expect(tRow).not.toContain('cs:Z:')
  })
})

test('coarse-tier identity matches the fine tier (no LOD-threshold jump)', async () => {
  await runInTmpDir(async () => {
    const fn = `${path.basename(simplePaf, '.paf')}.pif.gz`
    await runCommand(['make-pif', simplePaf, '--out', fn])
    const lines = gunzipSync(fs.readFileSync(fn))
      .toString()
      .split('\n')
      .filter(Boolean)
    const de = (l: string) =>
      l
        .split('\t')
        .find(f => f.startsWith('de:f:'))
        ?.slice(5)
    // Every fine `t` row carries the aligner's de:f: tag; a coarse `T` row must
    // reuse that exact value rather than recomputing a divergent one, so
    // identity coloring is continuous across the coarse/fine LOD switch.
    const fineDe = new Set(lines.filter(l => l.startsWith('t')).map(de))
    const coarseDe = lines.filter(l => l.startsWith('T')).map(de)
    expect(coarseDe.length).toBeGreaterThan(0)
    for (const d of coarseDe) {
      expect(fineDe.has(d)).toBe(true)
    }
  })
})

test('coarse tier keeps the aligner de:f: tag for a plain M CIGAR', async () => {
  await runInTmpDir(async ({ dir }) => {
    const pafPath = path.join(dir, 'mcigar.paf')
    // A plain `cg:Z:100M` CIGAR folds substitutions into M, so a CIGAR
    // recompute would report 0 divergence. minimap2's de:f: tag carries the
    // real 10% divergence and must survive into the (unsplit) coarse row.
    fs.writeFileSync(
      pafPath,
      `${[
        'q1',
        '100',
        '0',
        '100',
        '+',
        't1',
        '100',
        '0',
        '100',
        '90',
        '100',
        '60',
        'cg:Z:100M',
        'de:f:0.100000',
      ].join('\t')}\n`,
    )
    const fn = 'mcigar.pif.gz'
    await runCommand(['make-pif', pafPath, '--out', fn])
    const lines = gunzipSync(fs.readFileSync(fn))
      .toString()
      .split('\n')
      .filter(Boolean)
    const coarseT = lines.find(l => l.startsWith('T'))!
    const coarseQ = lines.find(l => l.startsWith('Q'))!
    expect(coarseT).toContain('de:f:0.100000')
    expect(coarseQ).toContain('de:f:0.100000')
  })
})

// A PAF row helper: 12 mandatory columns plus whatever tags the test needs
function pafRow(
  tags: string[],
  overrides: Partial<Record<number, string>> = {},
) {
  const cols = [
    'q1',
    '100',
    '0',
    '100',
    '+',
    't1',
    '100',
    '0',
    '100',
    '90',
    '100',
    '60',
  ]
  for (const [i, v] of Object.entries(overrides)) {
    cols[+i] = v!
  }
  return `${[...cols, ...tags].join('\t')}\n`
}

async function pifLines(paf: string, args: string[] = []) {
  const pafPath = path.join(process.cwd(), 'in.paf')
  fs.writeFileSync(pafPath, paf)
  await runCommand(['make-pif', pafPath, '--out', 'out.pif.gz', ...args])
  return gunzipSync(fs.readFileSync('out.pif.gz'))
    .toString()
    .split('\n')
    .filter(Boolean)
}

const tagValue = (line: string, prefix: string) =>
  line
    .split('\t')
    .find(f => f.startsWith(prefix))
    ?.slice(prefix.length)

// `minimap2 -c --cs` emits BOTH cg:Z: and cs:Z:. The two disagree about
// orientation once a row is re-anchored on its query: make-pif flips the cg,
// and a cs left beside it still describes the target perspective. That is not
// merely stale — SyntenyFeature.forEachMismatch prefers cs over the CIGAR, so
// the q row drew every indel with reversed sense. A PIF row carries one
// alignment string; cs is folded into the cg (and wins, since it spells out
// =/X where minimap2's own cg says M).
test('a row carrying both cg and cs emits one cg, folded from the cs', async () => {
  await runInTmpDir(async () => {
    const lines = await pifLines(
      pafRow(['cg:Z:10M4D30M', 'cs:Z::10-acgt:30'], { 3: '40', 8: '44' }),
      ['--no-coarse'],
    )
    const tRow = lines.find(l => l.startsWith('t'))!
    const qRow = lines.find(l => l.startsWith('q'))!
    // the cs spells the run out as =/X where the cg said M, so it is what
    // survives; the deletion flips to an insertion on the query perspective
    expect(tagValue(tRow, 'cg:Z:')).toBe('10=4D30=')
    expect(tagValue(qRow, 'cg:Z:')).toBe('10=4I30=')
    // neither perspective carries a cs that could contradict its CIGAR
    expect(tRow).not.toContain('cs:Z:')
    expect(qRow).not.toContain('cs:Z:')
    // exactly one alignment string per row
    expect(tRow.split('\t').filter(f => f.startsWith('cg:Z:'))).toHaveLength(1)
    expect(qRow.split('\t').filter(f => f.startsWith('cg:Z:'))).toHaveLength(1)
  })
})

// The renderer reads identity off the row's own tags (de:f:, then id:f:, then
// num_matches/block_len) on both tiers, so carrying them verbatim is what keeps
// the coloring continuous across the switch. make-pif used to restate a de:f:
// on the coarse row from that chain, and a restatement rounded through
// toFixed(6) is a drift on exactly the rows (id:f: only, or no tag at all)
// where the fine tier reads the value unrounded.
test("a coarse row carries the fine row's columns and tags verbatim minus the alignment string", async () => {
  await runInTmpDir(async () => {
    const lines = await pifLines(
      pafRow(['tp:A:P', 'id:f:0.99', 'cg:Z:100M', 'NM:i:3'], {
        9: '0',
        10: '0',
      }),
    )
    const fineT = lines.find(l => l.startsWith('t'))!.split('\t')
    const coarseT = lines.find(l => l.startsWith('T'))!.split('\t')
    expect(coarseT.slice(1)).toEqual(
      fineT.slice(1).filter(f => !f.startsWith('cg:Z:')),
    )
    expect(coarseT).not.toContain(expect.stringMatching(/^de:f:/))
  })
})

test('coarse rows carry the non-alignment tags through', async () => {
  await runInTmpDir(async () => {
    const lines = await pifLines(
      pafRow(['tp:A:P', 'cm:i:87', 'cg:Z:100M', 'cs:Z::100', 'de:f:0.0908']),
    )
    for (const l of lines.filter(l => /^[TQ]/.test(l))) {
      expect(l).toContain('tp:A:P')
      expect(l).toContain('cm:i:87')
      // the alignment strings are the whole point of the tier being coarse
      expect(l).not.toContain('cg:Z:')
      expect(l).not.toContain('cs:Z:')
      // and a 100M row has no gap for a coarse CIGAR to keep
      expect(l).not.toContain('cr:Z:')
      // the aligner's own de string, not a toFixed restatement of it
      expect(tagValue(l, 'de:f:')).toBe('0.0908')
      expect(l.split('\t').filter(f => f.startsWith('de:f:'))).toHaveLength(1)
    }
  })
})

test('a coarse row keeps its columns and carries the CIGAR fold as cr:Z:', async () => {
  await runInTmpDir(async () => {
    // 40M + a 1kb deletion + 40M. The row stays one row with the PAF columns
    // verbatim; the deletion, at or above --coarse, survives into the coarse
    // CIGAR, which the Q row carries from the query's side (D<->I on +).
    const lines = await pifLines(
      pafRow(['cg:Z:40M1000D40M'], { 3: '80', 8: '1080', 9: '40', 10: '80' }),
      ['--coarse', '500'],
    )
    const coarseT = lines.filter(l => l.startsWith('T'))
    const coarseQ = lines.filter(l => l.startsWith('Q'))
    expect(coarseT).toHaveLength(1)
    expect(coarseQ).toHaveLength(1)
    const [, , tstart, tend, , , , qstart, qend, numMatches, blockLen] =
      coarseT[0]!.split('\t')
    expect([tstart, tend, qstart, qend]).toEqual(['0', '1080', '0', '80'])
    expect([numMatches, blockLen]).toEqual(['40', '80'])
    expect(tagValue(coarseT[0]!, 'cr:Z:')).toBe('40M1000D40M')
    expect(tagValue(coarseQ[0]!, 'cr:Z:')).toBe('40M1000I40M')
  })
})

test('a minus-strand coarse row flips the fold for the Q row', async () => {
  await runInTmpDir(async () => {
    // small indels fold into an unequal run; on '-' the Q row reverses the op
    // order as well as trading axes, the way flipCigar does for the fine tier
    const lines = await pifLines(
      pafRow(['cg:Z:40M5I35M1000D40M'], {
        3: '120',
        4: '-',
        8: '1115',
        9: '40',
        10: '80',
      }),
      ['--coarse', '500'],
    )
    expect(
      tagValue(
        lines.find(l => l.startsWith('T'))!,
        'cr:Z:',
      ),
    ).toBe('75:80M1000D40M')
    expect(
      tagValue(
        lines.find(l => l.startsWith('Q'))!,
        'cr:Z:',
      ),
    ).toBe('40M1000I80:75M')
  })
})

// The fine tier walks a CIGAR from the start corner without checking that it
// reaches the columns' far corner, so a coarse row drawn from the columns alone
// would disagree with it. The fold goes out, single run or not, and the two
// tiers walk the same path.
test('a coarse row keeps the PAF coordinate columns verbatim and carries the fold when the CIGAR does not close on them', async () => {
  await runInTmpDir(async () => {
    const lines = await pifLines(pafRow(['cg:Z:50M1000D40M']), [
      '--coarse',
      '500',
    ])
    const coarseT = lines.find(l => l.startsWith('T'))!
    const [, , start, end] = coarseT.split('\t')
    expect([start, end]).toEqual(['0', '100'])
    expect(tagValue(coarseT, 'cr:Z:')).toBe('50M1000D40M')
    expect(
      tagValue(
        lines.find(l => l.startsWith('Q'))!,
        'cr:Z:',
      ),
    ).toBe('50M1000I40M')
  })
})

test('a single run that misses its own corner is still written', async () => {
  await runInTmpDir(async () => {
    // 50M40D40M under --coarse 500 folds to one run of 90:130 that the columns
    // (100 by 100) do not describe, so leaving the tag off would let the
    // header's `cigars:Z:all` imply a 100:100 run the fine tier never draws
    const lines = await pifLines(pafRow(['cg:Z:50M40I40M']), [
      '--coarse',
      '500',
    ])
    expect(
      tagValue(
        lines.find(l => l.startsWith('T'))!,
        'cr:Z:',
      ),
    ).toBe('90:130M')
  })
})

test('a lopsided cluster of small indels is written as several runs', async () => {
  await runInTmpDir(async () => {
    // three 300bp deletions under --coarse 1000: none is kept on its own, but
    // together they bend the path by 900bp, and a straight ribbon across the
    // row would be off by that much. The fold's runs each lean at most 500.
    const lines = await pifLines(
      pafRow(['cg:Z:1000M300D1000M300D1000M300D1000M'], {
        3: '4000',
        8: '4900',
      }),
      ['--coarse', '1000'],
    )
    expect(
      tagValue(
        lines.find(l => l.startsWith('T'))!,
        'cr:Z:',
      ),
    ).toBe('2300:2000M1300:1000M1300:1000M')
  })
})

test.each(['0', '-500', '2500.5', 'wide'])(
  '--coarse %s is rejected: the bound is a positive whole number of bp',
  async coarse => {
    await runInTmpDir(async () => {
      const { error } = await runCommand([
        'make-pif',
        simplePaf,
        '--out',
        'o.pif.gz',
        `--coarse=${coarse}`,
      ])
      expect(error?.message).toMatch('Invalid --coarse')
    })
  },
)

test('a CRLF PAF writes the same PIF as an LF one', async () => {
  await runInTmpDir(async () => {
    const paf = pafRow(['cg:Z:40M5I35M1000D40M', 'de:f:0.01'], {
      3: '120',
      4: '-',
      8: '1115',
    })
    const lf = await pifLines(paf, ['--coarse', '500'])
    const crlf = await pifLines(paf.replace('\n', '\r\n'), ['--coarse', '500'])
    expect(crlf).toEqual(lf)
    expect(lf.join('\n')).not.toContain('\r')
  })
})

test('the header line sorts first and states the tiers, the bound and the CIGAR census', async () => {
  await runInTmpDir(async () => {
    const lines = await pifLines(pafRow(['cg:Z:100M']), ['--coarse', '500'])
    expect(lines[0]).toBe(
      `${HEADER}\ttiers:Z:fine,coarse\tcoarse:i:500\tcigars:Z:all`,
    )
    expect(lines.filter(l => l.startsWith('#'))).toHaveLength(1)
  })
})

test('a fine-only file says so in its header, and a CIGAR-less one too', async () => {
  await runInTmpDir(async () => {
    const fineOnly = await pifLines(pafRow(['cg:Z:100M']), ['--no-coarse'])
    expect(fineOnly[0]).toBe(`${HEADER}\ttiers:Z:fine\tcigars:Z:all`)
    const noCigar = await pifLines(pafRow(['tp:A:P']))
    expect(noCigar[0]).toBe(
      `${HEADER}\ttiers:Z:fine,coarse\tcoarse:i:10000\tcigars:Z:none`,
    )
  })
})

// `cigars:Z:all` is the reader's licence to take a coarse row with no `cr:Z:`
// as one run within the bound (`coarseRowsAreBounded`). A fold that misses its
// own far corner carries its tag, so the licence stays whole-file and a stray
// clipped row no longer costs every other row its implied run.
test('a CIGAR that does not close keeps the census at all and carries its fold', async () => {
  await runInTmpDir(async () => {
    const lines = await pifLines(
      // 40M1000D40M walks 1080 of the target, but the row's columns claim 500
      pafRow(['cg:Z:40M1000D40M'], {
        1: '1000',
        3: '450',
        6: '1000',
        8: '500',
      }),
      ['--coarse', '500'],
    )
    expect(lines[0]).toBe(
      `${HEADER}\ttiers:Z:fine,coarse\tcoarse:i:500\tcigars:Z:all`,
    )
    expect(
      tagValue(
        lines.find(l => l.startsWith('T'))!,
        'cr:Z:',
      ),
    ).toBe('40M1000D40M')
  })
})

test('warns when no row has a CIGAR, since the coarse tier then adds nothing', async () => {
  await runInTmpDir(async () => {
    fs.writeFileSync('bare.paf', pafRow([]))
    const { warnings } = await runCommand([
      'make-pif',
      'bare.paf',
      '--out',
      'bare.pif.gz',
    ])
    expect(warnings).toMatch(/no row carried a CIGAR/)
    const { warnings: quiet } = await runCommand([
      'make-pif',
      'bare.paf',
      '--out',
      'bare2.pif.gz',
      '--no-coarse',
    ])
    expect(quiet).not.toMatch(/CIGAR/)
  })
})

// the command refuses to write a file with no rows, so the header for one is
// only ever seen through its builder
test('a pass that saw no rows at all carries no CIGAR census either', () => {
  expect(pifHeader(10000, { ...newPifStats(), skipped: 1 })).toBe(
    `${HEADER}\ttiers:Z:fine,coarse\tcoarse:i:10000\tcigars:Z:none\n`,
  )
})

// the in-memory PAF adapter's per-pair mean identity, weighted by block length
// over every alignment of the pair, on every row of the pair in both tiers
test("every row carries its contig pair's mean identity as mi:f:", async () => {
  await runInTmpDir(async () => {
    const lines = await pifLines(
      pafRow(['de:f:0.1']) +
        pafRow(['de:f:0.2', 'mi:f:0.5'], { 9: '300', 10: '300' }) +
        pafRow([], { 5: 't2' }),
    )
    const pair = (line: string) =>
      /^[tT]/.test(line)
        ? `${line.split('\t')[5]}/${line.split('\t')[0]!.slice(1)}`
        : `${line.split('\t')[0]!.slice(1)}/${line.split('\t')[5]}`
    const means = lines
      .filter(line => !line.startsWith('#'))
      .map(line => [pair(line), tagValue(line, 'mi:f:')])
    expect(means).toHaveLength(12)
    expect(new Set(means.map(m => m.join(' ')))).toEqual(
      new Set(['q1/t1 0.825', 'q1/t2 0.9']),
    )
    expect(lines.filter(line => line.includes('mi:f:0.5'))).toEqual([])
  })
})

test('an incoming cr:Z: is dropped from both tiers', async () => {
  await runInTmpDir(async () => {
    const lines = await pifLines(
      pafRow(['cr:Z:40M1000I40M', 'cg:Z:40M1000D40M'], { 3: '80', 8: '1080' }),
      ['--coarse', '500'],
    )
    for (const l of lines.filter(l => /^[tq]/.test(l))) {
      expect(l).not.toContain('cr:Z:')
    }
    const coarseT = lines.find(l => l.startsWith('T'))!
    expect(coarseT.split('\t').filter(f => f.startsWith('cr:Z:'))).toEqual([
      'cr:Z:40M1000D40M',
    ])
  })
})

test('--coarse and --no-coarse together is an error', async () => {
  await runInTmpDir(async () => {
    const { error } = await runCommand([
      'make-pif',
      simplePaf,
      '--out',
      'o.pif.gz',
      '--no-coarse',
      '--coarse',
      '500',
    ])
    expect(error?.message).toMatch('mutually exclusive')
  })
})

test.each(['0', '-1', '2.5', 'many', '4; rm -rf /'])(
  '--threads %s is rejected rather than reaching the bgzip command line',
  async threads => {
    await runInTmpDir(async () => {
      const { error } = await runCommand([
        'make-pif',
        simplePaf,
        '--out',
        'o.pif.gz',
        `--threads=${threads}`,
      ])
      expect(error?.message).toMatch('Invalid --threads')
    })
  },
)

test('--threads writes the same PIF the default does', async () => {
  await runInTmpDir(async ({ dir }) => {
    await runCommand(['make-pif', simplePaf, '--out', 'one.pif.gz'])
    await runCommand([
      'make-pif',
      simplePaf,
      '--out',
      'eight.pif.gz',
      '--threads',
      '8',
    ])
    expect(
      gunzipSync(fs.readFileSync(path.join(dir, 'eight.pif.gz'))).toString(),
    ).toBe(gunzipSync(fs.readFileSync(path.join(dir, 'one.pif.gz'))).toString())
  })
})

test('a file with no valid PAF rows fails instead of writing an empty PIF', async () => {
  await runInTmpDir(async ({ dir }) => {
    const notPaf = path.join(dir, 'notpaf.txt')
    fs.writeFileSync(notPaf, 'chr1\t100\t200\nchr1\t300\t400\n')
    const { error } = await runCommand([
      'make-pif',
      notPaf,
      '--out',
      'o.pif.gz',
    ])
    expect(error?.message).toMatch('Is this a PAF file?')
    // the census used to run after the pipeline had already written the file
    expect(fs.readdirSync(dir).filter(f => f.startsWith('o.pif'))).toEqual([])
  })
})

// A truncated download is the common corruption, and gunzip reports it only
// at the end of the stream: everything before it had already gone through
// sort, bgzip and tabix, so the command failed and left a valid, indexed PIF
// of the first part of the file beside its error
test('a truncated gzip input fails and leaves no output behind', async () => {
  await runInTmpDir(async ({ dir }) => {
    const whole = gzipSync(pafRow(['cg:Z:100M']).repeat(3000))
    fs.writeFileSync('trunc.paf.gz', whole.subarray(0, whole.length / 2))
    const { error } = await runCommand([
      'make-pif',
      'trunc.paf.gz',
      '--out',
      'o.pif.gz',
    ])
    expect(error?.message).toMatch('unexpected end of file')
    expect(fs.readdirSync(dir).filter(f => f.startsWith('o.pif'))).toEqual([])
  })
})

// `sort | bgzip && tabix` in one shell reports only bgzip's status, so a sort
// that died (ENOSPC in TMPDIR) left a short, valid, indexed PIF and a "Created"
test('a failing sort fails the command and leaves no output behind', async () => {
  await runInTmpDir(async ({ dir }) => {
    const shims = path.join(dir, 'shims')
    fs.mkdirSync(shims)
    fs.writeFileSync(
      path.join(shims, 'sort'),
      '#!/bin/sh\necho "sort: write failed: No space left on device" >&2\nexit 2\n',
      { mode: 0o755 },
    )
    const originalPath = process.env.PATH
    process.env.PATH = `${shims}${path.delimiter}${originalPath}`
    try {
      const { error } = await runCommand([
        'make-pif',
        simplePaf,
        '--out',
        'o.pif.gz',
      ])
      expect(error?.message).toMatch('sort exited with code 2')
    } finally {
      process.env.PATH = originalPath
    }
    expect(fs.readdirSync(dir).filter(f => f.startsWith('o.pif'))).toEqual([])
  })
})

// sort hands the stage chunks cut at any byte, so a contig name's multi-byte
// character can straddle two
test('the mean-identity stage reads a multi-byte contig name split across chunks', async () => {
  const stats = newPifStats()
  stats.identity.set('chré', new Map([['t1', { idSum: 90, weightSum: 100 }]]))
  const line = Buffer.from('qchré\t100\t0\t10\t+\tt1\t100\t0\t10\n')
  const cut = line.indexOf(0xa9)
  const stage = appendMeanIdentity(stats)
  const out: Buffer[] = []
  stage.on('data', (chunk: Buffer) => out.push(chunk))
  const finished = new Promise(resolve => stage.on('end', resolve))
  stage.write(line.subarray(0, cut))
  stage.end(line.subarray(cut))
  await finished
  expect(Buffer.concat(out).toString()).toBe(
    'qchré\t100\t0\t10\t+\tt1\t100\t0\t10\tmi:f:0.9\n',
  )
})

test('detects a plain-named PAF as pairwise (no PanSN samples)', async () => {
  const { samples } = await createPIF(simplePaf, sink())
  expect(samples.size).toBe(0)
})

test('collects the PanSN sample names from an all-vs-all PAF', async () => {
  await runInTmpDir(async ({ dir }) => {
    const pafPath = path.join(dir, 'ava.paf')
    const rows = fs
      .readFileSync(simplePaf, 'utf8')
      .trim()
      .split('\n')
      .map(l => {
        const p = l.split('\t')
        p[0] = `K12#1#${p[0]}`
        p[5] = `Sakai#1#${p[5]}`
        return p.join('\t')
      })
    fs.writeFileSync(pafPath, `${rows.join('\n')}\n`)
    const { samples } = await createPIF(pafPath, sink())
    expect([...samples].sort()).toEqual(['K12', 'Sakai'])
  })
})

test('make pif with CSI', async () => {
  await runInTmpDir(async () => {
    const fn = `${path.basename(simplePaf, '.paf')}.pif.gz`
    await runCommand(['make-pif', simplePaf, '--out', fn, '--csi'])
    expect(exists(fn)).toBeTruthy()
    expect(exists(`${fn}.csi`)).toBeTruthy()
  })
})

test("a rebuild removes the earlier run's index of the other kind", async () => {
  await runInTmpDir(async () => {
    const make = (...args: string[]) =>
      runCommand(['make-pif', simplePaf, '--out', 'x.pif.gz', ...args])
    await make()
    await make('--csi')
    expect(exists('x.pif.gz.tbi')).toBeFalsy()
    await make()
    expect(exists('x.pif.gz.csi')).toBeFalsy()
    expect(exists('x.pif.gz.tbi')).toBeTruthy()
  })
})

// A PAF whose sequence names are PanSN but which does not state every sample
// pair indexes perfectly well and then draws an empty synteny band for each pair
// the aligner never emitted. Building the file is the one moment anyone is
// looking at it, and the census the warning needs was already being taken.
const avaFixture = path.join(
  __dirname,
  '..',
  '..',
  '..',
  '..',
  '..',
  'test_data',
  'volvox',
  'volvox_all_vs_all.paf',
)

const dropPair = (from: string, pair: string) =>
  fs
    .readFileSync(from, 'utf8')
    .split('\n')
    .filter(Boolean)
    .filter(l => {
      const p = l.split('\t')
      return (
        [p[0]!.split('#')[0], p[5]!.split('#')[0]].sort().join('-') !== pair
      )
    })
    .join('\n')

test('warns when an all-vs-all PAF does not state every sample pair', async () => {
  await runInTmpDir(async () => {
    fs.writeFileSync(
      'star.paf',
      `${dropPair(avaFixture, 'volvox_del-volvox_ins')}\n`,
    )
    const { warnings } = await runCommand([
      'make-pif',
      'star.paf',
      '--out',
      'star.pif.gz',
    ])
    expect(warnings).toMatch(/states only 2 of their 3 pairs/)
    expect(warnings).toMatch(/volvox_del<->volvox_ins/)
    // and says what shape the file actually is, rather than leaving it a puzzle
    expect(warnings).toMatch(/reference-anchored/)
  })
})

// .pif.gz guesses PIFAdapter, so the command names no adapter; two samples
// read by column unless a mapping says otherwise, so they get the pair's form
test('the next command for three PanSN samples lists them and names no adapter', async () => {
  await runInTmpDir(async () => {
    const { stdout } = await runCommand([
      'make-pif',
      avaFixture,
      '--out',
      'full.pif.gz',
    ])
    expect(stdout).toContain(
      'jbrowse add-track full.pif.gz -a volvox,volvox_del,volvox_ins --load copy',
    )
    expect(stdout).not.toContain('--adapterType')
  })
})

test('the next command for two PanSN samples is the pair, with the mapping that reads them by name', async () => {
  await runInTmpDir(async () => {
    fs.writeFileSync(
      'pair.paf',
      `${fs
        .readFileSync(avaFixture, 'utf8')
        .split('\n')
        .filter(l => !l.includes('volvox_del'))
        .join('\n')}\n`,
    )
    const { stdout } = await runCommand([
      'make-pif',
      'pair.paf',
      '--out',
      'pair.pif.gz',
    ])
    expect(stdout).toContain('-a query,target')
    expect(stdout).toContain('assemblyNameToPanSN')
  })
})

test('a complete all-vs-all draws no such warning', async () => {
  await runInTmpDir(async () => {
    const { warnings } = await runCommand([
      'make-pif',
      avaFixture,
      '--out',
      'full.pif.gz',
    ])
    expect(warnings).not.toMatch(/pairs/)
  })
})

// a pairwise PAF has no PanSN names, so there are no sample pairs to be missing
test('a pairwise PAF draws no such warning', async () => {
  await runInTmpDir(async () => {
    const { warnings } = await runCommand([
      'make-pif',
      simplePaf,
      '--out',
      'pairwise.pif.gz',
    ])
    expect(warnings).not.toMatch(/pairs/)
  })
})

test('a query minimap2 --paf-no-hit wrote as unmapped is left out', async () => {
  await runInTmpDir(async () => {
    const mapped = 'q1\t1000\t100\t200\t+\tt1\t2000\t300\t400\t95\t100\t60\n'
    const unmapped = 'q2\t500\t0\t0\t*\t*\t0\t0\t0\t0\t0\t0\trl:i:0\n'
    expect(await pifLines(unmapped + mapped)).toEqual(await pifLines(mapped))
  })
})

test('an empty tag counts as absent', async () => {
  await runInTmpDir(async () => {
    const row = 'q1\t1000\t100\t200\t+\tt1\t2000\t300\t400\t90\t100\t60'
    const lines = await pifLines(
      `${row}\tid:Z:\tde:f:\tcs:Z:\tcg:Z:100M\n${row}\tcg:Z:\n`,
    )
    expect(lines[0]).toMatch('cigars:Z:some')
    expect(lines.filter(l => l.includes('\tcg:Z:100M\t'))).toHaveLength(2)
    expect(lines.filter(l => l.endsWith('\tmi:f:0.9'))).toHaveLength(8)
    expect(lines.join('\n')).not.toMatch(/\t[^\t:]+:[^\t:]+:(\t|\n|$)/)
  })
})

test('a row with no strand or a coordinate not in plain digits is skipped', async () => {
  await runInTmpDir(async ({ dir }) => {
    const good =
      'q1\t9000000\t100\t200\t+\tt1\t9000000\t300\t400\t95\t100\t60\n'
    const paf = path.join(dir, 'in.paf')
    fs.writeFileSync(
      paf,
      `${good.replace('\t300\t', '\t2e+06\t')}${good.replace('+', '12')}${good}`,
    )
    const { warnings, error } = await runCommand([
      'make-pif',
      paf,
      '--out',
      'out.pif.gz',
    ])
    expect(error).toBeUndefined()
    expect(warnings).toMatch(/skipped 2 of 3 line\(s\)[^]*2e\+06/)
    expect(gunzipSync(fs.readFileSync('out.pif.gz')).toString()).toBe(
      (await pifLines(good)).map(l => `${l}\n`).join(''),
    )
  })
})

test('a missing output directory is named', async () => {
  await runInTmpDir(async () => {
    const { error } = await runCommand([
      'make-pif',
      simplePaf,
      '--out',
      'nope/x.pif.gz',
    ])
    expect(error?.message).toMatch('Output directory does not exist: nope')
  })
})
