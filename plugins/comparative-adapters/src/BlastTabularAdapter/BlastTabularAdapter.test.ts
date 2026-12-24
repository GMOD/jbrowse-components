import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import { AssemblyNotInAdapterError } from '../PairwiseAdapterBase.ts'
import Adapter from './BlastTabularAdapter.ts'
import MyConfigSchema from './configSchema.ts'

function makeAdapter(assemblyNames = ['peach', 'grape']) {
  return new Adapter(
    MyConfigSchema.create({
      blastTableLocation: {
        localPath: require.resolve('./test_data/peach_vs_grape.tsv.gz'),
        locationType: 'LocalPathLocation',
      },
      assemblyNames,
    }),
  )
}

test('adapter can fetch features from peach_grape.paf', async () => {
  const adapter = makeAdapter()

  const features1 = adapter.getFeatures({
    refName: 'Pp05',
    start: 0,
    end: 200000,
    assemblyName: 'peach',
  })

  const features2 = adapter.getFeatures({
    refName: 'chr18',
    start: 0,
    end: 200000,
    assemblyName: 'grape',
  })

  const fa1 = await firstValueFrom(features1.pipe(toArray()))
  const fa2 = await firstValueFrom(features2.pipe(toArray()))
  expect(fa1.length).toBe(204)
  expect(fa2.length).toBe(263)
  expect(fa1[0]!.get('refName')).toBe('Pp05')
  expect(fa2[0]!.get('refName')).toBe('chr18')
})

// The perspective decides which of qseqid/sseqid is the feature and which is
// the mate, and the mate's assembly is the other side of the pair. Asserted
// from both ends because a rule that reads the side one way in getFeatures and
// another in getRefNames still passes a single-perspective test.
test('each perspective labels its mate with the other assembly', async () => {
  const adapter = makeAdapter()

  const fromPeach = await firstValueFrom(
    adapter
      .getFeatures({
        refName: 'Pp05',
        start: 0,
        end: 200000,
        assemblyName: 'peach',
      })
      .pipe(toArray()),
  )
  const fromGrape = await firstValueFrom(
    adapter
      .getFeatures({
        refName: 'chr18',
        start: 0,
        end: 200000,
        assemblyName: 'grape',
      })
      .pipe(toArray()),
  )

  const peachMate = fromPeach[0]!.get('mate') as { assemblyName: string }
  const grapeMate = fromGrape[0]!.get('mate') as { assemblyName: string }
  expect(peachMate.assemblyName).toBe('grape')
  expect(grapeMate.assemblyName).toBe('peach')
})

// -1 from the shared side rule, which every pairwise adapter turns into an
// empty answer rather than a throw or a download. getRefNames resolves it
// before the setup, so an unlisted assembly never fetches the table at all.
// `getRefNames` is asked about every assembly a session holds, so an assembly
// the file does not carry is an ordinary empty answer there. A feature query is
// not: the main thread respells a region's assembly into the adapter's own
// namespace before the RPC, so one arriving unrespelled is a defect to report
// rather than a band to leave quietly empty.
test('an assembly this adapter does not carry is no refNames and a refused query', async () => {
  const adapter = makeAdapter()

  expect(await adapter.getRefNames({ assemblyName: 'mouse' })).toEqual([])
  expect(await adapter.getRefNames({})).toEqual([])

  await expect(
    firstValueFrom(
      adapter
        .getFeatures({
          refName: 'Pp05',
          start: 0,
          end: 200000,
          assemblyName: 'mouse',
        })
        .pipe(toArray()),
    ),
  ).rejects.toThrow(AssemblyNotInAdapterError)
})

// A self-alignment names one assembly on both sides. Picking the side by first
// match answered the qseqid columns for every query, so a contig only the
// sseqid column names returned nothing at all.
test('a self-alignment serves both columns of the table', async () => {
  const adapter = makeAdapter(['self', 'self'])

  const fromQueryColumn = await firstValueFrom(
    adapter
      .getFeatures({
        refName: 'Pp05',
        start: 0,
        end: 200000,
        assemblyName: 'self',
      })
      .pipe(toArray()),
  )
  const fromSubjectColumn = await firstValueFrom(
    adapter
      .getFeatures({
        refName: 'chr18',
        start: 0,
        end: 200000,
        assemblyName: 'self',
      })
      .pipe(toArray()),
  )
  expect(fromQueryColumn.length).toBe(204)
  expect(fromSubjectColumn.length).toBe(263)
  expect(fromSubjectColumn[0]!.get('refName')).toBe('chr18')
})

test('a self-alignment reports the contigs of both columns as its refNames', async () => {
  const refNames = await makeAdapter(['self', 'self']).getRefNames({
    assemblyName: 'self',
  })
  expect(refNames).toContain('Pp05')
  expect(refNames).toContain('chr18')
  expect(new Set(refNames).size).toBe(refNames.length)
})

// A BLAST run of a genome against itself reports every hit twice, once from
// each end — the tandem duplication below is the point of such a run, and
// blastn writes it as ctgA:100-200/ctgA:500-600 AND ctgA:500-600/ctgA:100-200.
// Serving both columns reaches all four of those, and each locus drew twice.
function makeMirroredAdapter() {
  const path = join(mkdtempSync(join(tmpdir(), 'blast-self-')), 'hits.tsv')
  const row = (
    qseqid: string,
    sseqid: string,
    qstart: number,
    qend: number,
    sstart: number,
    send: number,
  ) =>
    `${qseqid}\t${sseqid}\t99.0\t100\t1\t0\t${qstart}\t${qend}\t${sstart}\t${send}\t1e-50\t200\n`
  writeFileSync(
    path,
    row('ctgA', 'ctgA', 100, 200, 500, 600) +
      row('ctgA', 'ctgA', 500, 600, 100, 200),
  )
  return new Adapter(
    MyConfigSchema.create({
      blastTableLocation: {
        localPath: path,
        locationType: 'LocalPathLocation',
      },
      assemblyNames: ['self', 'self'],
    }),
  )
}

test('a self-alignment whose hits are written from both ends draws each locus once', async () => {
  const features = await firstValueFrom(
    makeMirroredAdapter()
      .getFeatures({
        refName: 'ctgA',
        start: 0,
        end: 1000,
        assemblyName: 'self',
      })
      .pipe(toArray()),
  )
  // the duplication's two loci, and only those: not four. BLAST's 1-based
  // inclusive starts land one lower as half-open.
  expect(features.map(f => f.get('start')).sort((a, b) => a - b)).toEqual([
    99, 499,
  ])
  expect(features.map(f => f.get('mate'))).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ start: 99 }),
      expect.objectContaining({ start: 499 }),
    ]),
  )
})

test('a columns list may separate its names with any run of whitespace', async () => {
  const path = join(mkdtempSync(join(tmpdir(), 'blast-cols-')), 'hits.tsv')
  writeFileSync(path, 'q1\ts1\t11\t20\t101\t110\t97.5\n')
  const adapter = new Adapter(
    MyConfigSchema.create({
      blastTableLocation: {
        localPath: path,
        locationType: 'LocalPathLocation',
      },
      columns: 'qseqid  sseqid\tqstart qend  sstart send pident',
      assemblyNames: ['a', 'b'],
    }),
  )
  const [feature] = await firstValueFrom(
    adapter
      .getFeatures({ refName: 'q1', start: 0, end: 100, assemblyName: 'a' })
      .pipe(toArray()),
  )
  expect(feature?.get('start')).toBe(10)
  expect(feature?.get('end')).toBe(20)
  expect(feature?.get('identity')).toBe(0.975)
})

function makeTableAdapter(
  table: string,
  assemblyNames: string[],
  columns?: string,
  assemblyNameToPanSN?: Record<string, string>,
) {
  const path = join(mkdtempSync(join(tmpdir(), 'blast-table-')), 'hits.tsv')
  writeFileSync(path, table)
  return new Adapter(
    MyConfigSchema.create({
      blastTableLocation: {
        localPath: path,
        locationType: 'LocalPathLocation',
      },
      assemblyNames,
      ...(columns === undefined ? {} : { columns }),
      ...(assemblyNameToPanSN === undefined ? {} : { assemblyNameToPanSN }),
    }),
  )
}

const hit = (pident: string, length: number, sstart = 101, send = 200) =>
  `q1\ts1\t${pident}\t${length}\t0\t0\t1\t100\t${sstart}\t${send}\t1e-50\t200\n`

// tblastx reports a region's forward and reverse frames as two hits over one
// interval pair at different identities; serving both ends of a self-alignment
// must not fold them into one as it folds a hit with its mirror
test('a self-alignment keeps two hits over one geometry apart by identity', async () => {
  const row = (pident: string) =>
    `ctgA\tctgA\t${pident}\t100\t1\t0\t100\t200\t500\t600\t1e-50\t200\n`
  const features = await firstValueFrom(
    makeTableAdapter(row('99.0') + row('80.0'), ['self', 'self'])
      .getFeatures({
        refName: 'ctgA',
        start: 0,
        end: 1000,
        assemblyName: 'self',
      })
      .pipe(toArray()),
  )
  expect(
    features.map(f => `${f.get('start')} ${f.get('identity')}`).sort(),
  ).toEqual(['499 0.8', '499 0.99', '99 0.8', '99 0.99'])
})

// Read by PanSN name (two assemblies need a mapping for that), a hit and its
// mirror from the other genome are one homology stated twice, and the
// reciprocal dedupe drops one of them; tblastx's two frames are two hits, so
// identity keeps them apart there too
test('a PanSN-named table keeps two frames over one geometry apart by identity', async () => {
  const table =
    'grape#1#chr1\tpeach#1#G1\t99.0\t100\t1\t0\t101\t200\t501\t600\t1e-50\t200\n' +
    'peach#1#G1\tgrape#1#chr1\t80.0\t100\t1\t0\t501\t600\t101\t200\t1e-50\t200\n'
  const features = await firstValueFrom(
    makeTableAdapter(table, ['grape', 'peach'], undefined, {
      grape: 'grape',
      peach: 'peach',
    })
      .getFeatures({
        refName: 'chr1',
        start: 0,
        end: 1000,
        assemblyName: 'grape',
      })
      .pipe(toArray()),
  )
  expect(features.map(f => f.get('identity')).sort()).toEqual([0.8, 0.99])
})

test('a hit carries its pair mean identity, weighted by alignment length', async () => {
  const features = await firstValueFrom(
    makeTableAdapter(hit('90.0', 100) + hit('50.0', 300, 301, 600), ['a', 'b'])
      .getFeatures({ refName: 'q1', start: 0, end: 1000, assemblyName: 'a' })
      .pipe(toArray()),
  )
  expect(features.map(f => f.get('meanIdentity'))).toEqual([0.6, 0.6])
  expect(features.map(f => f.id())).toEqual(['0-q-a', '1-q-a'])
})

// a zero would paint the worst identity where the table states none
test('a hit from a run without pident or nident has no identity', async () => {
  const features = await firstValueFrom(
    makeTableAdapter(
      'q1\ts1\t1\t100\t101\t200\t1e-50\n',
      ['a', 'b'],
      'qseqid sseqid qstart qend sstart send evalue',
    )
      .getFeatures({ refName: 'q1', start: 0, end: 1000, assemblyName: 'a' })
      .pipe(toArray()),
  )
  expect(features.map(f => [f.get('identity'), f.get('meanIdentity')])).toEqual(
    [[undefined, undefined]],
  )
})

test('a hit with nident but no length has no identity', async () => {
  const features = await firstValueFrom(
    makeTableAdapter(
      'q1\ts1\t1\t100\t101\t200\t90\n',
      ['a', 'b'],
      'qseqid sseqid qstart qend sstart send nident',
    )
      .getFeatures({ refName: 'q1', start: 0, end: 1000, assemblyName: 'a' })
      .pipe(toArray()),
  )
  expect(features.map(f => f.get('identity'))).toEqual([undefined])
})

test('contig lengths are the qlen and slen columns when the run wrote them', async () => {
  const adapter = makeTableAdapter(
    'q1\ts1\t1\t100\t200\t101\t5000\t9000\n',
    ['a', 'b'],
    'qseqid sseqid qstart qend sstart send qlen slen',
  )
  expect(await adapter.getContigLengths(0)).toEqual(new Map([['q1', 5000]]))
  expect(await adapter.getContigLengths(1)).toEqual(new Map([['s1', 9000]]))
  const reached = makeTableAdapter(hit('90.0', 100), ['a', 'b'])
  expect(await reached.getContigLengths(1)).toEqual(new Map([['s1', 200]]))
})

test('lines missing a required column warn once per file', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const features = await firstValueFrom(
    makeTableAdapter(`q1\ts1\n${hit('90.0', 100)}q2\n`, ['a', 'b'])
      .getFeatures({ refName: 'q1', start: 0, end: 1000, assemblyName: 'a' })
      .pipe(toArray()),
  )
  expect(features).toHaveLength(1)
  expect(warn).toHaveBeenCalledTimes(1)
  warn.mockRestore()
})

test.each([
  ['std', 'std qlen'],
  [
    'its names spelled out',
    'qaccver saccver pident length mismatch gapopen qstart qend sstart send evalue bitscore qlen',
  ],
  ['a column std already lists', 'std pident qlen'],
])('a columns list reads %s as BLAST+ does', async (_label, columns) => {
  const [feature] = await firstValueFrom(
    makeTableAdapter(
      hit('97.5', 100).replace('\n', '\t5000\n'),
      ['a', 'b'],
      columns,
    )
      .getFeatures({ refName: 'q1', start: 0, end: 100, assemblyName: 'a' })
      .pipe(toArray()),
  )
  expect(feature?.get('identity')).toBe(0.975)
  expect(feature?.get('evalue')).toBe('1e-50')
  expect(feature?.get('qlen')).toBe('5000')
  expect(feature?.get('mate')).toMatchObject({ refName: 's1', start: 100 })
})

test('a columns list with both kinds of id is named by qseqid and sseqid', async () => {
  const [feature] = await firstValueFrom(
    makeTableAdapter(
      `acc.1\tacc.2\t${hit('97.5', 100)}`,
      ['a', 'b'],
      'qaccver saccver qseqid sseqid pident length mismatch gapopen qstart qend sstart send evalue bitscore',
    )
      .getFeatures({ refName: 'q1', start: 0, end: 100, assemblyName: 'a' })
      .pipe(toArray()),
  )
  expect(feature?.get('mate')).toMatchObject({ refName: 's1' })
  expect(feature?.get('qaccver')).toBe('acc.1')
})
