import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import Adapter from './MCScanBlocksAdapter.ts'
import configSchema from './configSchema.ts'

const bed = (f: string) => ({
  localPath: require.resolve(`./test_data/${f}`),
  locationType: 'LocalPathLocation' as const,
})

function makeAdapter(assemblyNames: string[]) {
  return new Adapter(
    configSchema.create({
      mcscanBlocksLocation: bed('grape.blocks'),
      genomeColumns: [
        { assemblyName: 'grape', bedLocation: bed('grape.bed') },
        { assemblyName: 'peach', bedLocation: bed('peach.bed') },
        { assemblyName: 'cacao', bedLocation: bed('cacao.bed') },
      ],
      assemblyNames,
    }),
  )
}

async function feats(
  assemblyNames: string[],
  region: Record<string, unknown>,
  opts: Record<string, unknown> = {},
) {
  const obs = makeAdapter(assemblyNames).getFeatures(region as never, opts)
  return firstValueFrom(obs.pipe(toArray()))
}

test('reference-to-genome pair (grape vs peach)', async () => {
  // g1/g2/g4 have a peach ortholog, g3 does not
  const fa = await feats(['grape', 'peach'], {
    refName: 'chr1',
    start: 0,
    end: 1000,
    assemblyName: 'grape',
  })
  expect(fa.length).toBe(3)
})

test('reference-to-genome pair (grape vs cacao)', async () => {
  // g1/g3/g4 have a cacao ortholog, g2 does not
  const fa = await feats(['grape', 'cacao'], {
    refName: 'chr1',
    start: 0,
    end: 1000,
    assemblyName: 'grape',
  })
  expect(fa.length).toBe(3)
})

test('transitive pair through the reference (peach vs cacao)', async () => {
  // only rows where BOTH peach and cacao are present: g1 and g4
  const fa = await feats(['peach', 'cacao'], {
    refName: 'Pp1',
    start: 0,
    end: 2000,
    assemblyName: 'peach',
  })
  expect(fa.length).toBe(2)
  expect(fa[0]!.get('mate')).toMatchObject({
    assemblyName: 'cacao',
    refName: 'Tc1',
  })
})

// One track lists all genomes; the view passes each band's target assembly, so
// the same track backs every band instead of needing one track per pair.
test('full-list track, target picks the band (grape query, peach target)', async () => {
  const fa = await feats(
    ['grape', 'peach', 'cacao'],
    { refName: 'chr1', start: 0, end: 1000, assemblyName: 'grape' },
    { targetAssemblyName: 'peach' },
  )
  expect(fa.length).toBe(3)
  expect(fa[0]!.get('mate')).toMatchObject({ assemblyName: 'peach' })
})

test('full-list track, switching target redraws a different band (grape/cacao)', async () => {
  const fa = await feats(
    ['grape', 'peach', 'cacao'],
    { refName: 'chr1', start: 0, end: 1000, assemblyName: 'grape' },
    { targetAssemblyName: 'cacao' },
  )
  expect(fa.length).toBe(3)
  expect(fa[0]!.get('mate')).toMatchObject({ assemblyName: 'cacao' })
})

test('full-list track, transitive band (peach query, cacao target)', async () => {
  const fa = await feats(
    ['grape', 'peach', 'cacao'],
    { refName: 'Pp1', start: 0, end: 2000, assemblyName: 'peach' },
    { targetAssemblyName: 'cacao' },
  )
  expect(fa.length).toBe(2)
  expect(fa[0]!.get('mate')).toMatchObject({
    assemblyName: 'cacao',
    refName: 'Tc1',
  })
})

// No target is "what aligns here at all" — what an LGVSyntenyDisplay and the
// region-launch mate discovery ask. Answering with one arbitrary column left a
// three-genome table drawing only grape/peach, with nothing saying cacao was in
// the file.
test('full-list track with no target draws every pair', async () => {
  const fa = await feats(['grape', 'peach', 'cacao'], {
    refName: 'chr1',
    start: 0,
    end: 1000,
    assemblyName: 'grape',
  })
  expect(
    [
      ...new Set(
        fa.map(f => (f.get('mate') as { assemblyName: string }).assemblyName),
      ),
    ].sort(),
  ).toEqual(['cacao', 'peach'])
  // 3 grape/peach links + 3 grape/cacao links, kept apart by id
  expect(fa.length).toBe(6)
  expect(new Set(fa.map(f => f.id())).size).toBe(6)
})

// Unset assemblyNames is every column the table has, which is what a config
// naming all of them was writing out by hand. It used to leave the track with
// no mate at all, so the omission failed rather than defaulting.
test('an unset assemblyNames draws every genome the table names', async () => {
  const fa = await feats([], {
    refName: 'chr1',
    start: 0,
    end: 1000,
    assemblyName: 'grape',
  })
  expect(
    [
      ...new Set(
        fa.map(f => (f.get('mate') as { assemblyName: string }).assemblyName),
      ),
    ].sort(),
  ).toEqual(['cacao', 'peach'])
  expect(fa.length).toBe(6)
})

test('an unset assemblyNames still lets the view pick a band', async () => {
  const fa = await feats(
    [],
    { refName: 'chr1', start: 0, end: 1000, assemblyName: 'grape' },
    { targetAssemblyName: 'cacao' },
  )
  expect(fa.length).toBe(3)
  expect(fa[0]!.get('mate')).toMatchObject({ assemblyName: 'cacao' })
})

test('a pair-pinned track is unaffected by the no-target fan-out', async () => {
  const fa = await feats(['grape', 'peach'], {
    refName: 'chr1',
    start: 0,
    end: 1000,
    assemblyName: 'grape',
  })
  expect(
    fa.map(f => (f.get('mate') as { assemblyName: string }).assemblyName),
  ).toEqual(['peach', 'peach', 'peach'])
})

test('getRefNames scopes to the target pair on a full-list track', async () => {
  const names = await makeAdapter(['grape', 'peach', 'cacao']).getRefNames({
    assemblyName: 'grape',
    targetAssemblyName: 'peach',
  })
  expect(names.length).toBeGreaterThan(0)
})

test('throws when genomeColumns is empty', async () => {
  const adapter = new Adapter(
    configSchema.create({
      mcscanBlocksLocation: bed('grape.blocks'),
      assemblyNames: ['grape', 'peach'],
    }),
  )
  const obs = adapter.getFeatures({
    refName: 'chr1',
    start: 0,
    end: 1000,
    assemblyName: 'grape',
  })
  await expect(firstValueFrom(obs.pipe(toArray()))).rejects.toThrow(
    /genomeColumns is empty/,
  )
})

test('throws a clear error when a column has no BED', async () => {
  const adapter = new Adapter(
    configSchema.create({
      mcscanBlocksLocation: bed('grape.blocks'),
      genomeColumns: [
        { assemblyName: 'grape', bedLocation: bed('grape.bed') },
        { assemblyName: 'peach' },
        { assemblyName: 'cacao', bedLocation: bed('cacao.bed') },
      ],
      assemblyNames: ['grape', 'peach', 'cacao'],
    }),
  )
  const obs = adapter.getFeatures({
    refName: 'chr1',
    start: 0,
    end: 1000,
    assemblyName: 'grape',
  })
  await expect(firstValueFrom(obs.pipe(toArray()))).rejects.toThrow(
    /missing bedLocation for genomeColumns peach \(column 1\)/,
  )
})

// The silent failure this adapter used to have: genomeColumns is positional
// against the file's columns, so permuting the BEDs looks every gene up in the
// wrong genome's BED. Nothing resolves, and an empty track reads as a
// region with no orthologs rather than as a broken config.
test('throws when the BEDs are permuted against the file columns', async () => {
  const permuted = new Adapter(
    configSchema.create({
      mcscanBlocksLocation: bed('grape.blocks'),
      genomeColumns: [
        { assemblyName: 'grape', bedLocation: bed('peach.bed') },
        { assemblyName: 'peach', bedLocation: bed('cacao.bed') },
        { assemblyName: 'cacao', bedLocation: bed('grape.bed') },
      ],
      assemblyNames: ['grape', 'peach', 'cacao'],
    }),
  )
  const obs = permuted.getFeatures({
    refName: 'chr1',
    start: 0,
    end: 1000,
    assemblyName: 'grape',
  })
  await expect(firstValueFrom(obs.pipe(toArray()))).rejects.toThrow(
    /has to be in the file's own column order/,
  )
  // and the reordering that fixes it, which the reader would otherwise have to
  // work out against a column order they may never have looked at
  await expect(firstValueFrom(obs.pipe(toArray()))).rejects.toThrow(
    /column 0 in genomeColumns\[2\]\.bedLocation, column 1 in genomeColumns\[0\]\.bedLocation, column 2 in genomeColumns\[1\]\.bedLocation/,
  )
})

// The quieter half of the same failure, and the one nothing downstream could
// report: only ONE column's BED is keyed on other ids (peach's slot points at
// cacao.bed here). Grape and cacao still resolve, so the track used to load and
// draw, with every band touching peach silently empty — which reads as a genome
// with no orthologs in view rather than as a broken config.
test('throws when one column resolves nothing while the others do', async () => {
  const oneDead = new Adapter(
    configSchema.create({
      mcscanBlocksLocation: bed('grape.blocks'),
      genomeColumns: [
        { assemblyName: 'grape', bedLocation: bed('grape.bed') },
        { assemblyName: 'peach', bedLocation: bed('cacao.bed') },
        { assemblyName: 'cacao', bedLocation: bed('cacao.bed') },
      ],
      assemblyNames: ['grape', 'peach', 'cacao'],
    }),
  )
  const obs = oneDead.getFeatures({
    refName: 'chr1',
    start: 0,
    end: 1000,
    assemblyName: 'grape',
  })
  // named, not just "something is wrong": the column is the whole fix
  await expect(firstValueFrom(obs.pipe(toArray()))).rejects.toThrow(
    /peach \(column 1, 3 gene ids\) names no gene present/,
  )
})

// The joined rows are built once per ordered pair and shared by every region
// and band that asks for that pair, so a consumer mutating or draining them
// would corrupt the next fetch rather than its own.
test('a pair joined once still answers a second, different region', async () => {
  const adapter = makeAdapter(['grape', 'peach'])
  const region = (start: number, end: number) => ({
    refName: 'chr1',
    start,
    end,
    assemblyName: 'grape',
  })
  const wide = await firstValueFrom(
    adapter.getFeatures(region(0, 1000) as never).pipe(toArray()),
  )
  const narrow = await firstValueFrom(
    adapter.getFeatures(region(0, 450) as never).pipe(toArray()),
  )
  const again = await firstValueFrom(
    adapter.getFeatures(region(0, 1000) as never).pipe(toArray()),
  )
  expect([wide.length, narrow.length, again.length]).toEqual([3, 2, 3])
})

// One genome pair sharing no row is not the same failure, and must not throw:
// only two of the four rows fill both peach and cacao, and a table where some
// pair happens to fill none is a legitimate table.
test('a single empty pair is not treated as a broken config', async () => {
  const fa = await feats(['grape', 'peach', 'cacao'], {
    refName: 'chr1',
    start: 0,
    end: 1000,
    assemblyName: 'grape',
  })
  expect(fa.length).toBe(6)
})

test('throws when the pair is not present in genomeColumns', async () => {
  const obs = makeAdapter(['grape', 'rice']).getFeatures({
    refName: 'chr1',
    start: 0,
    end: 1000,
    assemblyName: 'grape',
  })
  await expect(firstValueFrom(obs.pipe(toArray()))).rejects.toThrow(
    /must contain both/,
  )
})

// A real grape/peach/cacao blocks table (jcvi mcscan+join, Ensembl Plants
// release-58), subset to grape chromosome 1. Exercises the adapter on genuine
// multi-species ortholog data including the transitive (peach vs cacao) pair.
describe('real grape/peach/cacao blocks (chr1 subset)', () => {
  const realLoc = (f: string) => ({
    localPath: require.resolve(`./test_data/real/${f}`),
    locationType: 'LocalPathLocation' as const,
  })
  const realAdapter = (assemblyNames: string[]) =>
    new Adapter(
      configSchema.create({
        mcscanBlocksLocation: realLoc('grape.blocks.gz'),
        genomeColumns: [
          { assemblyName: 'grape', bedLocation: realLoc('grape.bed.gz') },
          { assemblyName: 'peach', bedLocation: realLoc('peach.bed.gz') },
          { assemblyName: 'cacao', bedLocation: realLoc('cacao.bed.gz') },
        ],
        assemblyNames,
      }),
    )
  const realFeats = (
    assemblyNames: string[],
    region: Record<string, unknown>,
  ) =>
    firstValueFrom(
      realAdapter(assemblyNames)
        .getFeatures(region as never)
        .pipe(toArray()),
    )

  test('grape vs peach (direct, reference on top)', async () => {
    const fa = await realFeats(['grape', 'peach'], {
      refName: '1',
      start: 0,
      end: 100_000_000,
      assemblyName: 'grape',
    })
    expect(fa.length).toBe(1183)
    expect(fa[0]!.get('mate')).toMatchObject({ assemblyName: 'peach' })
  })

  test('grape vs cacao (direct)', async () => {
    const fa = await realFeats(['grape', 'cacao'], {
      refName: '1',
      start: 0,
      end: 100_000_000,
      assemblyName: 'grape',
    })
    expect(fa.length).toBe(1045)
  })

  // The transitive pair is where a reference-anchored table repeats a link:
  // several grape genes anchoring the same peach gene to the same cacao gene
  // name that link once each. The two direct pairs have no duplicate at all.
  test('peach vs cacao (transitive through grape)', async () => {
    const fa = await realFeats(['peach', 'cacao'], {
      refName: 'G1',
      start: 0,
      end: 100_000_000,
      assemblyName: 'peach',
    })
    expect(fa.length).toBe(804)
    expect(
      new Set(
        fa.map(
          f => `${f.get('name')}\t${(f.get('mate') as { name: string }).name}`,
        ),
      ).size,
    ).toBe(804)
    expect(fa[0]!.get('mate')).toMatchObject({ assemblyName: 'cacao' })
  })
})

// A `.blocks` table is gene ids and nothing else, so a measurement that came
// with the orthology — Compara's per-pair identity, dN, dS, gene-order
// conservation — is discarded at the point the table is written. Named columns
// past the gene columns are where it rides in, and `identity` in particular
// lands on a colorBy mode the view already has.
describe('attributeColumns', () => {
  const attrAdapter = () =>
    new Adapter(
      configSchema.create({
        mcscanBlocksLocation: bed('grape_peach_attrs.blocks'),
        genomeColumns: [
          { assemblyName: 'grape', bedLocation: bed('grape.bed') },
          { assemblyName: 'peach', bedLocation: bed('peach.bed') },
        ],
        assemblyNames: ['grape', 'peach'],
        attributeColumns: ['identity', 'dn', 'ds', 'goc_score'],
      }),
    )
  const attrFeats = () =>
    firstValueFrom(
      attrAdapter()
        .getFeatures({
          refName: 'chr1',
          start: 0,
          end: 1000,
          assemblyName: 'grape',
        })
        .pipe(toArray()),
    )

  test('each named column lands on the feature as a number', async () => {
    const fa = await attrFeats()
    expect(fa.length).toBe(3)
    expect(fa[0]!.get('identity')).toBe(0.91)
    expect(fa[0]!.get('dn')).toBe(0.02)
    expect(fa[0]!.get('ds')).toBe(0.4)
    expect(fa[0]!.get('goc_score')).toBe(75)
  })

  // NULL is what Compara writes for a rate it could not estimate, and 0 there
  // is a dN/dS of zero — total purifying selection — rather than no answer.
  test('a NULL or . cell is absent rather than zero', async () => {
    const fa = await attrFeats()
    expect(fa[1]!.get('goc_score')).toBeUndefined()
    expect(fa[2]!.get('dn')).toBeUndefined()
    expect(fa[2]!.get('ds')).toBeUndefined()
    // the columns that did parse on those rows are unaffected
    expect(fa[1]!.get('dn')).toBe(0.3)
    expect(fa[2]!.get('identity')).toBe(0.8)
  })

  // The gene columns are read positionally, so an attribute column must not be
  // mistaken for one, and a table with no attributeColumns must be untouched.
  test('the gene join is unaffected, with or without the extra columns', async () => {
    const fa = await attrFeats()
    expect(fa.map(f => f.get('name'))).toEqual(['g1', 'g2', 'g4'])
    expect(fa[0]!.get('mate')).toMatchObject({ assemblyName: 'peach' })
    const plain = await feats(['grape', 'peach'], {
      refName: 'chr1',
      start: 0,
      end: 1000,
      assemblyName: 'grape',
    })
    expect(plain[0]!.get('identity')).toBeUndefined()
  })
})

// An orthogroup expanded a copy at a time repeats the un-duplicated columns on
// every row. orthogroups_expand.blocks is one such orthogroup (one grape gene,
// two peach copies, one cacao gene) plus an ordinary single-copy one.
describe('a duplicated gene expanded across rows', () => {
  const expandFeats = (
    assemblyNames: string[],
    region: Record<string, unknown>,
  ) =>
    firstValueFrom(
      new Adapter(
        configSchema.create({
          mcscanBlocksLocation: bed('orthogroups_expand.blocks'),
          genomeColumns: [
            { assemblyName: 'grape', bedLocation: bed('grape.bed') },
            { assemblyName: 'peach', bedLocation: bed('peach.bed') },
            { assemblyName: 'cacao', bedLocation: bed('cacao.bed') },
          ],
          assemblyNames,
        }),
      )
        .getFeatures(region as never)
        .pipe(toArray()),
    )
  const grapeRegion = {
    refName: 'chr1',
    start: 0,
    end: 1000,
    assemblyName: 'grape',
  }

  // the pair the expansion is about: two peach copies, two ribbons
  test('the duplicated pair draws a ribbon per copy', async () => {
    const fa = await expandFeats(['grape', 'peach'], grapeRegion)
    expect(
      fa.map(f => [f.get('name'), (f.get('mate') as { name: string }).name]),
    ).toEqual([
      ['g1', 'p1'],
      ['g1', 'p2'],
      ['g4', 'p4'],
    ])
  })

  // and the pair that is not: g1/c1 is on both rows, the same ribbon twice
  test('a pair repeated by another column draws once', async () => {
    const fa = await expandFeats(['grape', 'cacao'], grapeRegion)
    expect(
      fa.map(f => [f.get('name'), (f.get('mate') as { name: string }).name]),
    ).toEqual([
      ['g1', 'c1'],
      ['g4', 'c4'],
    ])
  })

  // the dedupe is per pair, not per row: the peach/cacao band still gets both
  // copies, since p1/c1 and p2/c1 are different links
  test('the dedupe is per column pair, not a dropped row', async () => {
    const fa = await expandFeats(['peach', 'cacao'], {
      refName: 'Pp1',
      start: 0,
      end: 2000,
      assemblyName: 'peach',
    })
    expect(
      fa.map(f => [f.get('name'), (f.get('mate') as { name: string }).name]),
    ).toEqual([
      ['p1', 'c1'],
      ['p2', 'c1'],
      ['p4', 'c4'],
    ])
  })
  test('syntenicDepth counts the genes sharing an ortholog', async () => {
    const pairs = async (assemblyNames: string[], region = grapeRegion) =>
      (await expandFeats(assemblyNames, region)).map(f => [
        f.get('name'),
        f.get('syntenicDepth'),
      ])
    expect(await pairs(['grape', 'peach'])).toEqual([
      ['g1', 2],
      ['g1', 2],
      ['g4', 1],
    ])
    expect(await pairs(['grape', 'cacao'])).toEqual([
      ['g1', 1],
      ['g4', 1],
    ])
    expect(
      await pairs(['peach', 'cacao'], {
        refName: 'Pp1',
        start: 0,
        end: 2000,
        assemblyName: 'peach',
      }),
    ).toEqual([
      ['p1', 2],
      ['p2', 2],
      ['p4', 1],
    ])
  })
})

// `jcvi mcscan` writes a column per chain of synteny blocks rather than per
// genome, so at --iter=2 a grape gene syntenic to two peach regions has a peach
// id in each of two columns. grape_peach_iter2.blocks is that shape: the first
// chain pairs g1/g2/g4, the second pairs g1 and g2 with the copy one over.
describe('a genome in several columns (mcscan --iter=2)', () => {
  const iterAdapter = (assemblyNames: string[]) =>
    new Adapter(
      configSchema.create({
        mcscanBlocksLocation: bed('grape_peach_iter2.blocks'),
        genomeColumns: [
          { assemblyName: 'grape', bedLocation: bed('grape.bed') },
          { assemblyName: 'peach', bedLocation: bed('peach.bed') },
          { assemblyName: 'peach', bedLocation: bed('peach.bed') },
        ],
        assemblyNames,
      }),
    )
  const iterFeats = (
    assemblyNames: string[],
    region: Record<string, unknown>,
  ) =>
    firstValueFrom(
      iterAdapter(assemblyNames)
        .getFeatures(region as never)
        .pipe(toArray()),
    )
  const grapeRegion = {
    refName: 'chr1',
    start: 0,
    end: 1000,
    assemblyName: 'grape',
  }

  test('every copy column is drawn, not just the first', async () => {
    const fa = await iterFeats(['grape', 'peach'], grapeRegion)
    // 3 links from column 1, 2 more from column 2
    expect(fa.length).toBe(5)
    expect(new Set(fa.map(f => f.id())).size).toBe(5)
    expect(
      new Set(
        fa.map(f => (f.get('mate') as { assemblyName: string }).assemblyName),
      ),
    ).toEqual(new Set(['peach']))
  })

  // What the extra column means: one grape gene, two peach copies, so the band
  // draws a ribbon to each rather than picking one
  test('a duplicated gene draws a ribbon to each copy', async () => {
    const fa = await iterFeats(['grape', 'peach'], grapeRegion)
    const g1 = fa.filter(f => f.get('name') === 'g1')
    expect(
      g1.map(f => (f.get('mate') as { name: string }).name).sort(),
    ).toEqual(['p1', 'p2'])
  })

  // The copy columns are on the mate side of a grape query and on the QUERY
  // side of a peach one, so resolving only the query's first column would make
  // the same band draw a different number of links from each row.
  test('the pair reads the same from the other side', async () => {
    const fa = await iterFeats(['grape', 'peach'], {
      refName: 'Pp1',
      start: 0,
      end: 2000,
      assemblyName: 'peach',
    })
    expect(fa.length).toBe(5)
    expect(new Set(fa.map(f => f.id())).size).toBe(5)
  })

  // assemblyNames is free to name the genome once per column it holds, and that
  // must not draw every link twice
  test('naming the mate once per column does not double the links', async () => {
    const fa = await iterFeats(['grape', 'peach', 'peach'], grapeRegion)
    expect(fa.length).toBe(5)
  })

  test('syntenicDepth counts every mate a gene has across copy columns', async () => {
    const fa = await iterFeats(['grape', 'peach'], grapeRegion)
    // g1's two peach copies sit in different columns, and p4 answers to g2 in
    // one and g4 in the other
    expect(
      fa
        .map(f => [
          f.get('name'),
          (f.get('mate') as { name: string }).name,
          f.get('syntenicDepth'),
        ])
        .sort(),
    ).toEqual([
      ['g1', 'p1', 2],
      ['g1', 'p2', 2],
      ['g2', 'p2', 2],
      ['g2', 'p4', 2],
      ['g4', 'p4', 2],
    ])
  })

  test('getRefNames covers the copy columns too', async () => {
    const names = await iterAdapter(['grape', 'peach']).getRefNames({
      assemblyName: 'peach',
      targetAssemblyName: 'grape',
    })
    expect(names).toEqual(['Pp1'])
  })
})

// One assembly in two columns: wheat's homoeologs against each other, or an
// MCScanX whole-genome-duplication run. `indexOf` answers the same column twice
// there, which paired every gene with itself and, with no "other" assembly to
// mate against, threw before drawing anything.
test('a self-comparison draws the two columns, not one against itself', async () => {
  const selfAdapter = new Adapter(
    configSchema.create({
      mcscanBlocksLocation: bed('grape_self.blocks'),
      genomeColumns: [
        { assemblyName: 'grape', bedLocation: bed('grape.bed') },
        { assemblyName: 'grape', bedLocation: bed('grape.bed') },
      ],
      assemblyNames: ['grape', 'grape'],
    }),
  )
  const region = {
    refName: 'chr1',
    start: 0,
    end: 1000,
    assemblyName: 'grape',
  }
  const targeted = await firstValueFrom(
    selfAdapter
      .getFeatures(region as never, { targetAssemblyName: 'grape' })
      .pipe(toArray()),
  )
  // column 1 of grape.blocks holds peach ids, which grape.bed does not have, so
  // the join is empty — but it is the (0,1) join, and it neither throws nor
  // pairs a gene with itself
  expect(
    targeted.every(
      f => f.get('name') !== (f.get('mate') as { name: string }).name,
    ),
  ).toBe(true)

  // and with no target at all, a self track still answers rather than finding
  // no mate assembly to draw against
  await expect(
    firstValueFrom(selfAdapter.getFeatures(region as never).pipe(toArray())),
  ).resolves.toBeDefined()
})

// A self-comparison draws from both columns, so a contig only the mate column
// names is still one the track has data on.
test('a self-comparison reports the contigs of both columns', async () => {
  const selfAdapter = new Adapter(
    configSchema.create({
      mcscanBlocksLocation: bed('wheat_homoeologs.blocks'),
      genomeColumns: [
        { assemblyName: 'wheat', bedLocation: bed('wheat_homoeologs.bed') },
        { assemblyName: 'wheat', bedLocation: bed('wheat_homoeologs.bed') },
      ],
    }),
  )
  const names = await selfAdapter.getRefNames({
    assemblyName: 'wheat',
    targetAssemblyName: 'wheat',
  })
  expect(names.sort()).toEqual(['chr1A', 'chr1B'])
  const onB = await firstValueFrom(
    selfAdapter
      .getFeatures(
        { refName: 'chr1B', start: 0, end: 100, assemblyName: 'wheat' },
        { targetAssemblyName: 'wheat' },
      )
      .pipe(toArray()),
  )
  expect(onB).toHaveLength(1)
})

// The homoeolog tutorial's track omits assemblyNames, so the fallback has to
// survive the case where "every other assembly" is empty: one genome in both
// columns still mates with itself rather than answering nothing.
test('a self-comparison with no assemblyNames still mates with itself', async () => {
  const selfAdapter = new Adapter(
    configSchema.create({
      mcscanBlocksLocation: bed('grape_self.blocks'),
      genomeColumns: [
        { assemblyName: 'grape', bedLocation: bed('grape.bed') },
        { assemblyName: 'grape', bedLocation: bed('grape.bed') },
      ],
    }),
  )
  await expect(
    firstValueFrom(
      selfAdapter
        .getFeatures({
          refName: 'chr1',
          start: 0,
          end: 1000,
          assemblyName: 'grape',
        })
        .pipe(toArray()),
    ),
  ).resolves.toBeDefined()
})

// An assembly in none of the file's columns has the same answer whatever the
// rows say, and the columns are config. This used to download and parse the
// blocks table and every BED to return []; locations that cannot be opened are
// how the test sees that no read happened.
test('an assembly in no column is answered without reading the files', async () => {
  const missing = {
    localPath: '/nonexistent/never-read',
    locationType: 'LocalPathLocation' as const,
  }
  const adapter = new Adapter(
    configSchema.create({
      mcscanBlocksLocation: missing,
      genomeColumns: [
        { assemblyName: 'grape', bedLocation: missing },
        { assemblyName: 'peach', bedLocation: missing },
        { assemblyName: 'cacao', bedLocation: missing },
      ],
      assemblyNames: ['grape', 'peach'],
    }),
  )
  await expect(adapter.getRefNames({})).resolves.toEqual([])
  await expect(adapter.getRefNames({ assemblyName: 'mouse' })).resolves.toEqual(
    [],
  )
})

// The grouped shape a multi-way display opts into: one feature per anchor gene
// carrying every mate, rather than one feature per (anchor gene, mate). Same
// join, same per-pair dedupe, so the mates it lists have to be exactly the
// union of what the pairwise fan-out says — checked as that equivalence, over
// every table shape the pairwise tests above exercise.
describe('mateShape: grouped', () => {
  interface MateRecord {
    assemblyName: string
    refName: string
    start: number
    end: number
    name: string
    strand: number
  }
  interface GroupedMateRecord extends MateRecord {
    orientation: number
    row: number
  }
  const link = (
    anchor: string | undefined,
    m: MateRecord,
    orientation: number,
  ) =>
    `${anchor}\t${m.assemblyName}\t${m.refName}:${m.start}-${m.end}\t${m.name}\t${m.strand}\t${orientation}`

  async function bothShapes(
    adapter: Adapter,
    region: Record<string, unknown>,
    ownCopies = false,
  ) {
    const fetch = (opts: Record<string, unknown>) =>
      firstValueFrom(adapter.getFeatures(region as never, opts).pipe(toArray()))
    const pairwise = [
      ...(await fetch({})),
      ...(ownCopies
        ? await fetch({ targetAssemblyName: region.assemblyName })
        : []),
    ]
    const grouped = await fetch({ mateShape: 'grouped' })
    const pairwiseLinks = pairwise
      .map(f =>
        link(f.get('name'), f.get('mate') as MateRecord, f.get('strand')!),
      )
      .sort()
    const groupedLinks = grouped
      .flatMap(f =>
        (f.get('mates') as GroupedMateRecord[]).map(m =>
          link(f.get('name'), m, m.orientation),
        ),
      )
      .sort()
    return { pairwise, grouped, pairwiseLinks, groupedLinks }
  }

  test('a grouped fetch joins the rows its region meets, and no whole pair', async () => {
    const adapter = makeAdapter(['grape', 'peach', 'cacao'])
    const grouped = await firstValueFrom(
      adapter
        .getFeatures(
          {
            refName: 'chr1',
            start: 0,
            end: 1000,
            assemblyName: 'grape',
          },
          { mateShape: 'grouped' },
        )
        .pipe(toArray()),
    )
    expect(grouped.length).toBeGreaterThan(0)
    expect((await adapter.setup({})).pairRows.size).toBe(0)
  })

  function expectEquivalent({
    pairwise,
    grouped,
    pairwiseLinks,
    groupedLinks,
  }: Awaited<ReturnType<typeof bothShapes>>) {
    expect(groupedLinks).toEqual(pairwiseLinks)
    expect(grouped.map(f => f.get('name')).sort()).toEqual(
      [...new Set(pairwise.map(f => f.get('name')))].sort(),
    )
    expect(new Set(grouped.map(f => f.id())).size).toBe(grouped.length)
    // each mate names the table row that states it, as its pairwise twin does
    const rowOfLink = new Map(
      pairwise.map(p => [
        link(p.get('name'), p.get('mate') as MateRecord, p.get('strand')!),
        p.get('syntenyId'),
      ]),
    )
    for (const f of grouped) {
      for (const m of f.get('mates') as GroupedMateRecord[]) {
        expect(m.row).toBe(rowOfLink.get(link(f.get('name'), m, m.orientation)))
      }
    }
    for (const f of grouped) {
      expect(f.get('mate')).toBeUndefined()
      expect(typeof f.get('syntenyId')).toBe('number')
      const twin = pairwise.find(p => p.get('name') === f.get('name'))!
      expect(f.get('assemblyName')).toBe(twin.get('assemblyName'))
      expect(f.get('refName')).toBe(twin.get('refName'))
      expect(f.get('start')).toBe(twin.get('start'))
      expect(f.get('end')).toBe(twin.get('end'))
    }
  }

  const grapeRegion = {
    refName: 'chr1',
    start: 0,
    end: 1000,
    assemblyName: 'grape',
  }

  test('a full-list track lists every pair of every anchor gene', async () => {
    const shapes = await bothShapes(
      makeAdapter(['grape', 'peach', 'cacao']),
      grapeRegion,
    )
    expectEquivalent(shapes)
    // g1 and g4 reach both genomes, g2 only peach, g3 only cacao
    expect(
      shapes.grouped.map(f => [
        f.get('name'),
        (f.get('mates') as MateRecord[]).map(m => m.assemblyName).sort(),
      ]),
    ).toEqual([
      ['g1', ['cacao', 'peach']],
      ['g2', ['peach']],
      ['g4', ['cacao', 'peach']],
      ['g3', ['cacao']],
    ])
  })

  test('a pair-pinned legacy track groups its one mate per gene', async () => {
    const shapes = await bothShapes(
      makeAdapter(['grape', 'peach']),
      grapeRegion,
    )
    expectEquivalent(shapes)
    expect(shapes.grouped.length).toBe(3)
    expect(
      shapes.grouped.every(f => (f.get('mates') as unknown[]).length === 1),
    ).toBe(true)
  })

  test('the transitive pair reads the same grouped', async () => {
    expectEquivalent(
      await bothShapes(makeAdapter(['peach', 'cacao']), {
        refName: 'Pp1',
        start: 0,
        end: 2000,
        assemblyName: 'peach',
      }),
    )
  })

  // the group's strand is the anchor gene's own; each mate carries the pair's
  test('strand is the anchor BED strand, orientation the pair product', async () => {
    const { grouped } = await bothShapes(
      makeAdapter(['grape', 'peach', 'cacao']),
      grapeRegion,
    )
    for (const f of grouped) {
      for (const m of f.get('mates') as GroupedMateRecord[]) {
        expect(m.orientation).toBe(f.get('strand')! * m.strand)
      }
    }
  })

  test('the id is the column and row that first named the gene', async () => {
    const { grouped } = await bothShapes(
      makeAdapter(['grape', 'peach', 'cacao']),
      grapeRegion,
    )
    expect(grouped.map(f => [f.id(), f.get('syntenyId')])).toEqual([
      ['0-0', 0],
      ['0-1', 1],
      ['0-3', 3],
      ['0-2', 2],
    ])
  })

  test('a target given alongside keeps the pairwise shape', async () => {
    const fa = await firstValueFrom(
      makeAdapter(['grape', 'peach', 'cacao'])
        .getFeatures(grapeRegion as never, {
          mateShape: 'grouped',
          targetAssemblyName: 'peach',
        })
        .pipe(toArray()),
    )
    expect(fa.length).toBe(3)
    expect(fa.every(f => f.get('mates') === undefined)).toBe(true)
  })

  test('a duplicated gene expanded across rows folds into one feature', async () => {
    const adapter = new Adapter(
      configSchema.create({
        mcscanBlocksLocation: bed('orthogroups_expand.blocks'),
        genomeColumns: [
          { assemblyName: 'grape', bedLocation: bed('grape.bed') },
          { assemblyName: 'peach', bedLocation: bed('peach.bed') },
          { assemblyName: 'cacao', bedLocation: bed('cacao.bed') },
        ],
        assemblyNames: ['grape', 'peach', 'cacao'],
      }),
    )
    const shapes = await bothShapes(adapter, grapeRegion)
    expectEquivalent(shapes)
    const g1 = shapes.grouped.find(f => f.get('name') === 'g1')!
    expect((g1.get('mates') as MateRecord[]).map(m => m.name).sort()).toEqual([
      'c1',
      'p1',
      'p2',
    ])
  })

  test("copy columns contribute a mate entry per column, the queried genome's own included", async () => {
    const adapter = new Adapter(
      configSchema.create({
        mcscanBlocksLocation: bed('grape_peach_iter2.blocks'),
        genomeColumns: [
          { assemblyName: 'grape', bedLocation: bed('grape.bed') },
          { assemblyName: 'peach', bedLocation: bed('peach.bed') },
          { assemblyName: 'peach', bedLocation: bed('peach.bed') },
        ],
        assemblyNames: ['grape', 'peach'],
      }),
    )
    expectEquivalent(await bothShapes(adapter, grapeRegion))
    const shapes = await bothShapes(
      adapter,
      { refName: 'Pp1', start: 0, end: 2000, assemblyName: 'peach' },
      true,
    )
    expectEquivalent(shapes)
    expect(
      shapes.grouped.map(f => [
        f.get('name'),
        (f.get('mates') as MateRecord[]).map(m => m.name),
      ]),
    ).toEqual([
      ['p1', ['g1', 'p2']],
      ['p2', ['g2', 'g1', 'p4', 'p1']],
      ['p4', ['g4', 'g2', 'p2']],
    ])
  })

  test('assemblyNames leaving the queried genome out keep its copies out', async () => {
    const adapter = new Adapter(
      configSchema.create({
        mcscanBlocksLocation: bed('grape_peach_iter2.blocks'),
        genomeColumns: [
          { assemblyName: 'grape', bedLocation: bed('grape.bed') },
          { assemblyName: 'peach', bedLocation: bed('peach.bed') },
          { assemblyName: 'peach', bedLocation: bed('peach.bed') },
        ],
        assemblyNames: ['grape'],
      }),
    )
    expectEquivalent(
      await bothShapes(adapter, {
        refName: 'Pp1',
        start: 0,
        end: 2000,
        assemblyName: 'peach',
      }),
    )
  })

  test('a self-comparison groups from both sides of its one pair', async () => {
    const adapter = new Adapter(
      configSchema.create({
        mcscanBlocksLocation: bed('grape_self.blocks'),
        genomeColumns: [
          { assemblyName: 'grape', bedLocation: bed('grape.bed') },
          { assemblyName: 'grape', bedLocation: bed('grape.bed') },
        ],
        assemblyNames: ['grape', 'grape'],
      }),
    )
    expectEquivalent(await bothShapes(adapter, grapeRegion))
  })

  test('the real grape/peach/cacao chr1 table agrees across shapes', async () => {
    const realLoc = (f: string) => ({
      localPath: require.resolve(`./test_data/real/${f}`),
      locationType: 'LocalPathLocation' as const,
    })
    const adapter = new Adapter(
      configSchema.create({
        mcscanBlocksLocation: realLoc('grape.blocks.gz'),
        genomeColumns: [
          { assemblyName: 'grape', bedLocation: realLoc('grape.bed.gz') },
          { assemblyName: 'peach', bedLocation: realLoc('peach.bed.gz') },
          { assemblyName: 'cacao', bedLocation: realLoc('cacao.bed.gz') },
        ],
        assemblyNames: ['grape', 'peach', 'cacao'],
      }),
    )
    const shapes = await bothShapes(adapter, {
      refName: '1',
      start: 0,
      end: 100_000_000,
      assemblyName: 'grape',
    })
    expectEquivalent(shapes)
    expect(shapes.pairwise.length).toBe(1183 + 1045)
    expect(shapes.grouped.length).toBeLessThan(shapes.pairwise.length)
  })
})

// A text column is a label per row, an ancestral linkage group say, and the
// file may put a color beside it. Both have to reach the feature as the strings
// they are; the numeric rule above must not swallow them.
describe('a text attribute column', () => {
  const labelFeats = () =>
    firstValueFrom(
      new Adapter(
        configSchema.create({
          mcscanBlocksLocation: bed('grape_peach_labels.blocks'),
          genomeColumns: [
            { assemblyName: 'grape', bedLocation: bed('grape.bed') },
            { assemblyName: 'peach', bedLocation: bed('peach.bed') },
          ],
          assemblyNames: ['grape', 'peach'],
          attributeColumns: ['group', 'color'],
        }),
      )
        .getFeatures({
          refName: 'chr1',
          start: 0,
          end: 1000,
          assemblyName: 'grape',
        })
        .pipe(toArray()),
    )

  test('lands on the feature as text, with the file color beside it', async () => {
    const fa = await labelFeats()
    expect(fa.map(f => f.get('group'))).toEqual(['A1a', 'B1', 'A1a'])
    expect(fa[0]!.get('color')).toBe('#4DB5E3')
    expect(fa[1]!.get('color')).toBeUndefined()
  })
})
