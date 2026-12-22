/// <reference types="jest" />
// Same tsconfig situation as docFenceRegions.test.ts: without the reference
// above, every `test`/`expect` here reads as an undefined name under
// `astro check`.

/**
 * The shell-snippet parser behind `check-script-commands`, whose failure mode is
 * a guard that passes because it found nothing.
 *
 * The check asserts that every tool a tutorial shows still runs in the build
 * script the command was lifted from. If this parser returns an empty list, the
 * check reports "every marked command still runs" on a page full of commands
 * that no longer do, and nothing distinguishes that from the healthy case. The
 * awk-body and continuation cases below are the two that actually broke it.
 */
import {
  commands,
  fromMarker,
  invocations,
  toolsAndFlags,
  unshownFlags,
  unshownProblems,
} from './shellCommands.ts'

test('a plain invocation yields its tool and long/short flags', () => {
  expect(toolsAndFlags('bwameth.py --reference ref.fa -t 8 R1.fq.gz')).toEqual([
    { tool: 'bwameth.py', flags: ['--reference', '-t'] },
  ])
})

test('each pipeline stage is its own invocation', () => {
  expect(
    toolsAndFlags('bcftools mpileup -a AD in.bam | bcftools query -f fmt').map(
      t => t.tool,
    ),
  ).toEqual(['bcftools', 'bcftools'])
})

test('a backslash continuation stays one invocation', () => {
  // Regression: the second line parsed as a tool named `gt=chr1.gt.vcf.gz`.
  const found = toolsAndFlags(
    [
      'java -Xmx12g -jar flare.jar ref=a.vcf.gz \\',
      '  gt=b.vcf.gz seed=42',
    ].join('\n'),
  )
  expect(found).toHaveLength(1)
  expect(found[0]!.tool).toBe('java')
})

test('a multi-line quoted awk program is not a series of commands', () => {
  // Regression: `end=$2+2000;` and a bare `}'` each parsed as a tool, which is
  // the noise that gets a check switched off rather than fixed.
  const found = toolsAndFlags(
    [
      "awk -F'\\t' 'NR==FNR{len[$1]=$2; next}",
      '     FNR>1 {',
      '       end=$2+2000; if (end>len[$1]) end=len[$1]',
      '       print $1, end',
      "     }' sizes.txt data.txt",
    ].join('\n'),
  )
  expect(found).toHaveLength(1)
  expect(found[0]!.tool).toBe('awk')
})

test('a leading VAR=value assignment is not the command', () => {
  expect(toolsAndFlags('LC_COLLATE=C sort -k1,1 in.bed')[0]!.tool).toBe('sort')
})

test('a bare assignment line contributes no tool', () => {
  expect(toolsAndFlags('PANEL=https://example.org/panel.bcf')).toEqual([])
})

test('comments are dropped outside quotes and kept inside them', () => {
  expect(toolsAndFlags('# just a note')).toEqual([])
  expect(toolsAndFlags('samtools view in.bam  # trailing note')).toEqual([
    { tool: 'samtools', flags: ['view'] },
  ])
  // `#` inside a PanSN path is data, not a comment.
  const found = toolsAndFlags(`awk -v p="K12#1#chr" '{print $1}' in.tsv`)
  expect(found).toHaveLength(1)
  expect(found[0]!.flags).toEqual(['-v'])
})

test('a dispatching tool carries its subcommand', () => {
  // Without it a marked fence pins nothing: every one of these scripts runs
  // `jbrowse` and `bcftools` a dozen times, so the bare word always matches.
  expect(toolsAndFlags('jbrowse make-pif in.paf')[0]!.flags).toEqual([
    'make-pif',
  ])
  expect(
    toolsAndFlags('bcftools view -g het -Oz -o out.vcf.gz in.vcf.gz')[0]!.flags,
  ).toEqual(['view', '-g', '-Oz', '-o'])
  // A tool that takes no subcommand is unaffected, and so is a first positional
  // that is plainly a file rather than a verb.
  expect(toolsAndFlags('minimap2 -cx asm5 ref.fa q.fa')[0]!.flags).toEqual([
    '-cx',
  ])
  expect(toolsAndFlags('samtools faidx GRCh38.fa')[0]!.flags).toEqual(['faidx'])
  expect(toolsAndFlags('vg giraffe -p -Z g.gbz')[0]!.flags).toEqual([
    'giraffe',
    '-p',
    '-Z',
  ])
})

test('python is transparent, so the helper it runs is the tool', () => {
  // `python3` is in every build script, so a fence pinning it pinned nothing.
  // Twenty marked fences ran a `.py` helper this way.
  expect(toolsAndFlags('python3 hapibd_to_bed.py trio.ibd.gz out.bed')).toEqual(
    [{ tool: 'hapibd_to_bed.py', flags: [] }],
  )
  // `-m` names the module through a flag rather than as a positional, and
  // stepping over `python` alone would land on `-m` and drop the invocation.
  expect(
    toolsAndFlags(
      'python -m jcvi.formats.gff bed --primary_only in.gff3 -o out.bed',
    ),
  ).toEqual([{ tool: 'jcvi.formats.gff', flags: ['--primary_only', '-o'] }])
  // A heredoc or a `-c` program has no helper to name, and contributes nothing
  // rather than a tool called `-`.
  expect(toolsAndFlags("python3 - <<'PY'")).toEqual([])
  expect(toolsAndFlags('python3 -c "print(1)"')).toEqual([])
  expect(
    toolsAndFlags('node build_signal_zarr.ts --out a.zarr').map(t => t.tool),
  ).toEqual(['build_signal_zarr.ts'])
})

test('a brace group contributes no tool of its own', () => {
  // Regression: `}` parsed as a tool no script could contain, which is how the
  // header-commenting idiom two pages use came back unmarkable.
  const found = toolsAndFlags(
    [
      "{ head -1 in.ld | awk '{$1=\"#\"$1}1' OFS='\\t'",
      '  tail -n +2 in.ld | sort -k1,1 -k2,2n',
      '} | bgzip > out.ld.gz',
    ].join('\n'),
  )
  expect(found.map(t => t.tool)).toEqual([
    'head',
    'awk',
    'tail',
    'sort',
    'bgzip',
  ])
})

test('shell builtins and quickstart plumbing are skipped', () => {
  expect(toolsAndFlags('cd build; curl -fO https://example.org/x.sh')).toEqual(
    [],
  )
})

test('the null builtin that empties a file is skipped, spaced or not', () => {
  expect(toolsAndFlags(': > a.tsv\n: >"$PAIR.gff"')).toEqual([])
})

test('a brace group is its commands, not a tool called }', () => {
  // Regression: `}` parsed as a tool the build script "does not run", on a
  // fence whose commands all came straight out of it.
  const found = toolsAndFlags(
    [
      "{ head -1 x.ld | awk '{$1=\"#\"$1}1' OFS='\t'",
      '  tail -n +2 x.ld | sort -k1,1 -k2,2n',
      '} | bgzip > x.ld.gz',
    ].join('\n'),
  )
  expect(found.map(t => t.tool)).toEqual([
    'head',
    'awk',
    'tail',
    'sort',
    'bgzip',
  ])
})

test('a tool inside a substitution is the tool', () => {
  // `view`, not `samtools`, was what the assignment form used to yield, and
  // `sort)` what a process substitution's last stage did.
  expect(
    toolsAndFlags('reads=$(samtools view -c -q 1 x.cram chr1:100-200)').map(
      t => t.tool,
    ),
  ).toEqual(['samtools'])
  // the second stage of each substitution leads its own invocation; the `gzip`
  // that opens them does not, which is the limit of splitting on `|`
  expect(
    toolsAndFlags('diff <(gzip -dc a.gz | sort) <(gzip -dc b.gz | sort)').map(
      t => t.tool,
    ),
  ).toEqual(['diff', 'sort', 'sort'])
  // a function definition keeps its parens: it is a line the page shows
  expect(toolsAndFlags('in_cactus() { docker run x "$@"; }')[0]!.tool).toBe(
    'in_cactus()',
  )
})

test('invocations never silently swallows a snippet', () => {
  // The guard on the guard: whatever the parsing details, a snippet holding
  // commands must not come back empty.
  const snippet = [
    'vcftools --gzvcf in.vcf.gz --TajimaD 2000 --out d',
    "awk 'NR>1 {print}' d.Tajima.D | sort -k1,1 > d.bg",
    'bedGraphToBigWig d.bg chrom.sizes d.bw',
  ].join('\n')
  expect(invocations(snippet).length).toBeGreaterThanOrEqual(4)
  expect(toolsAndFlags(snippet).map(t => t.tool)).toEqual([
    'vcftools',
    'awk',
    'sort',
    'bedGraphToBigWig',
  ])
})

const unshown = (page: string, script: string) =>
  unshownFlags(commands(page)[0]!, commands(script))

test('a page leaving off a result-changing flag the script passes fails', () => {
  // Regression: without -a 0.9 -s 0.9 the page's Liftoff placed gaur's TAS2R46
  // on a paralog the script's run rejects.
  expect(
    unshown(
      'liftoff -g window.genes.gff -o stretch.liftoff.gff3 stretch.fa window.fa',
      'liftoff -g g.gff -o o.gff3 -a 0.9 -s 0.9 -u u.txt -dir d -p 8 s.fa w.fa',
    ),
  ).toEqual(['-a', '-s', '-u'])
})

test('a housekeeping flag the page leaves off passes', () => {
  expect(
    unshown('tabix -C -p gff g.gff3.gz', 'tabix -f -C -p gff "$gff"'),
  ).toEqual([])
  expect(
    unshown('liftoff -g g -o o s.fa r.fa', 'liftoff -g g -o o -dir d -p 8 s r'),
  ).toEqual([])
})

test('a letter exempt for one tool is not exempt for another', () => {
  // -p is liftoff's thread count but minimap2's secondary-to-primary ratio.
  expect(
    unshown('minimap2 -cx asm20 a.fa b.fa', 'minimap2 -cx asm20 -p 0.5 a b'),
  ).toEqual(['-p'])
})

test('a tool run several ways is read against its nearest invocation', () => {
  const script = [
    'minimap2 -c --eqx -x asm20 -z 200 --secondary=no a.fa b.fa',
    'minimap2 -c --eqx -x asm20 -N 50 -p 0.5 a.fa genes.fa',
  ].join('\n')
  expect(unshown('minimap2 -c -x asm20 -N 50 -p 0.5 a genes', script)).toEqual([
    '--eqx',
  ])
  expect(
    unshown('minimap2 -c --eqx -x asm20 -z 200 --secondary=no a b', script),
  ).toEqual([])
})

test("a dispatcher's subcommand picks the invocation it is read against", () => {
  const script = [
    'samtools sort -@ 8 -m 2G -o out.bam in.bam',
    'samtools index -c out.bam',
  ].join('\n')
  expect(unshown('samtools index out.bam', script)).toEqual(['-c'])
  expect(unshown('samtools view -b in.bam', script)).toBeUndefined()
})

test('a --key=value flag is the flag --key, and -@ is a flag', () => {
  expect(
    toolsAndFlags(
      'minimap2 -c --secondary=no a b | samtools sort -@ 8',
    ).flatMap(t => t.flags),
  ).toEqual(['-c', '--secondary', 'sort', '-@'])
  expect(
    unshown('minimap2 -c a b', 'minimap2 -c --secondary=no "$A" "$B"'),
  ).toEqual(['--secondary'])
})

test('a call whose literal values disagree is not the nearest', () => {
  const script = ['minimap2 -x asm5 a b', 'minimap2 -x asm20 --eqx a b'].join(
    '\n',
  )
  expect(unshown('minimap2 -x asm20 a b', script)).toEqual(['--eqx'])
  // a filename or a $VAR is not a literal, so a generalized page still matches
  expect(
    unshown(
      'minimap2 -x asm20 --eqx -o x.paf a b',
      'minimap2 -x asm20 --eqx -o "$OUT" a b',
    ),
  ).toEqual([])
})

test('a tie goes to the call sharing the most flags, whatever the order', () => {
  const calls = ['liftoff -g g -o o -u u s r', 'liftoff -g g -a 0.9 s r']
  for (const script of [calls, [...calls].reverse()]) {
    expect(unshown('liftoff -g g -o o s r', script.join('\n'))).toEqual(['-u'])
  }
})

test('omits: names a flag left off on purpose, and fails once stale', () => {
  expect(fromMarker('<!-- from: scripts/x.sh omits: -u --eqx -->')).toEqual({
    spec: 'scripts/x.sh',
    omits: ['-u', '--eqx'],
  })
  const script = 'liftoff -g g -o o -a 0.9 -u u s r'
  expect(
    unshownProblems('liftoff -g g -o o s r', script, ['-u', '-z']),
  ).toEqual({ unshown: [{ tool: 'liftoff', flag: '-a' }], stale: ['-z'] })
})

test('a line that opens like a marker and does not parse is malformed', () => {
  for (const line of [
    '<!-- from: scripts/x.sh omits:-u -->',
    '<!-- from: scripts/x.sh omit: -u -->',
    '<!-- from: scripts/x.sh omits: u -->',
  ]) {
    expect(fromMarker(line)).toEqual({ malformed: line })
  }
  expect(fromMarker('<!-- prettier-ignore -->')).toBeUndefined()
})
