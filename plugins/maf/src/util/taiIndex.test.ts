import {
  makeRefNameFilter,
  nextRefNameFirstEntry,
  parseTaiIndex,
  queryBlockSpan,
  selectIndexEntries,
} from './taiIndex.ts'

import type { ByteRange, IndexData } from './taiIndex.ts'

// Build records at fixed start positions; virtualOffset is irrelevant to
// selection so a simple ascending offset keeps the fixtures readable.
function records(...starts: number[]): ByteRange[] {
  return starts.map((start, i) => ({
    start,
    virtualOffset: {
      blockPosition: i,
      dataPosition: 0,
    },
  }))
}

describe('parseTaiIndex', () => {
  test('absolute rows: strips assembly prefix, splits virtual offset', () => {
    const index = parseTaiIndex(
      'hg38.chr1\t0\t65536\nhg38.chr1\t1000\t131072\n',
    )
    expect([...index.keys()]).toEqual(['chr1'])
    const chr1 = index.get('chr1')!
    expect(chr1).toHaveLength(2)
    expect(chr1[0]).toMatchObject({ start: 0 })
    // 65536 -> block 1, data 0
    expect(chr1[0]!.virtualOffset).toMatchObject({
      blockPosition: 1,
      dataPosition: 0,
    })
    expect(chr1[1]).toMatchObject({ start: 1000 })
    // 131072 -> block 2, data 0
    expect(chr1[1]!.virtualOffset).toMatchObject({
      blockPosition: 2,
      dataPosition: 0,
    })
  })

  test('relative `*` rows accumulate deltas onto the previous absolute values', () => {
    // first row absolute: start 100, voff 70000 (block 1, data 4464)
    // second row relative: +50 start, +1000 voff -> 150, 71000
    const index = parseTaiIndex('hg38.chrI\t100\t70000\n*\t50\t1000\n')
    const chrI = index.get('chrI')!
    expect(chrI).toHaveLength(2)
    expect(chrI[0]).toMatchObject({ start: 100 })
    expect(chrI[0]!.virtualOffset).toMatchObject({
      blockPosition: 1,
      dataPosition: 70000 - 65536,
    })
    expect(chrI[1]).toMatchObject({ start: 150 })
    // 71000 -> block 1, data 71000-65536=5464
    expect(chrI[1]!.virtualOffset).toMatchObject({
      blockPosition: 1,
      dataPosition: 71000 - 65536,
    })
  })

  test('chained relative rows keep accumulating from running totals', () => {
    const index = parseTaiIndex(
      'a.chr1\t0\t0\n*\t10\t100\n*\t10\t100\n*\t10\t100\n',
    )
    const chr1 = index.get('chr1')!
    expect(chr1.map(r => r.start)).toEqual([0, 10, 20, 30])
    expect(chr1.map(r => r.virtualOffset.dataPosition)).toEqual([
      0, 100, 200, 300,
    ])
  })

  // A raw virtual offset passes 2^53 once the compressed file passes 128 GiB.
  test('splits a virtual offset above 2^53 exactly', () => {
    const block = 2 ** 38 + 7
    const raw = BigInt(block) * 65536n + 1234n
    const delta = 3 * 65536 + 65000
    const index = parseTaiIndex(`a.chr1\t0\t${raw}\n*\t10\t${delta}\n`)
    expect(index.get('chr1')!.map(r => r.virtualOffset)).toEqual([
      { blockPosition: block, dataPosition: 1234 },
      { blockPosition: block + 4, dataPosition: 1234 + 65000 - 65536 },
    ])
  })

  test('names the line of a row missing a column', () => {
    expect(() => parseTaiIndex('a.chr1\t0\t0\n\na.chr2\t5\n')).toThrow(
      /\.tai line 3 is not chr<TAB>start<TAB>virtualOffset: "a\.chr2\t5"/,
    )
    expect(() => parseTaiIndex('a.chr1\t0\t0\n*\t10\n')).toThrow(/line 2/)
  })

  test('relative rows inherit the previous absolute chromosome', () => {
    const index = parseTaiIndex('a.chr1\t0\t0\n*\t10\t100\na.chr2\t0\t5000\n')
    expect([...index.keys()]).toEqual(['chr1', 'chr2'])
    expect(index.get('chr1')).toHaveLength(2)
    expect(index.get('chr2')).toHaveLength(1)
  })

  test('ignores blank and whitespace-only lines', () => {
    const index = parseTaiIndex('\n  \na.chr1\t0\t0\n\n')
    expect(index.get('chr1')).toHaveLength(1)
  })

  test('empty input yields empty index', () => {
    expect(parseTaiIndex('').size).toBe(0)
  })

  test('a numeric middle segment is a genome version, not the chromosome', () => {
    const index = parseTaiIndex('hg38.1.chrX\t0\t0\n')
    expect([...index.keys()]).toEqual(['chrX'])
  })

  test('keeps dots that belong to the chromosome name', () => {
    // Dotted accessions used to key as their last segment, so these two
    // scaffolds collapsed into one `2`/`1` bucket whose interleaved entries
    // broke the ascending-start search.
    const index = parseTaiIndex(
      'hg38.CM000663.2\t0\t0\nhg38.CM000664.2\t0\t5000\nmm10.chr1.random\t0\t9000\n',
    )
    expect([...index.keys()]).toEqual([
      'CM000663.2',
      'CM000664.2',
      'chr1.random',
    ])
  })

  test('a token with no assembly prefix is the chromosome itself', () => {
    expect([...parseTaiIndex('chrI\t0\t0\n').keys()]).toEqual(['chrI'])
  })

  // The `.tai` keys are what `getRefNames` advertises and what
  // `queryBlockSpan` looks a query's refName up under, so a PanSN source name
  // that keeps its whole token as the key advertises a name no region ever
  // queries — the track resolves no span and draws nothing. The JBrowse
  // assembly for this repo's E. coli pangenome calls the reference `chr`.
  test('PanSN source names key on the contig, not the whole token', () => {
    const index = parseTaiIndex('K12#1#chr\t0\t0\nK12#1#chr\t500\t9000\n')
    expect([...index.keys()]).toEqual(['chr'])
    expect(index.get('chr')).toHaveLength(2)
  })

  test('a PanSN contig keeps its own separators', () => {
    expect([...parseTaiIndex('HG002#1#ctg#7\t0\t0\n').keys()]).toEqual([
      'ctg#7',
    ])
  })

  // `nextRefNameFirstEntry` reads "the chromosome after this one" off the key
  // order, so integer-like names are the case a plain object silently got
  // wrong: `Object.keys` sorts `1`..`22` numerically whatever the insertion
  // order, which put `2` next to `1` in a lexicographically sorted file and
  // left chromosomes 10-19 inside the bound.
  test('integer-like chromosome names keep file order, not numeric order', () => {
    const index = parseTaiIndex(
      `${['1', '10', '11', '2', '20', 'X']
        .map((refName, i) => `hg38.${refName}\t0\t${i * 65536}`)
        .join('\n')}\n`,
    )
    expect([...index.keys()]).toEqual(['1', '10', '11', '2', '20', 'X'])
  })

  test('a bare versioned accession keys on the whole accession', () => {
    const index = parseTaiIndex('NC_000001.11\t0\t0\nNC_000011.10\t0\t5000\n')
    expect([...index.keys()]).toEqual(['NC_000001.11', 'NC_000011.10'])
    const genbank = parseTaiIndex('CM000663.2\t0\t0\nCM000664.2\t0\t5000\n')
    expect([...genbank.keys()]).toEqual(['CM000663.2', 'CM000664.2'])
  })

  test.each([
    ['a listed dotted assembly', 'Wm82.a4.v1.Gm01', ['Wm82.a4.v1'], 'Gm01'],
    ['an id shorter than the PanSN row', 'K12#1#chr', ['K12'], 'chr'],
    ['a reference left out of samples', 'hg38.chr1', ['mm10'], 'chr1'],
    ['a whole PanSN token listed', 'K12#1#chr', ['K12#1#chr'], 'chr'],
    ['a whole dotted token listed', 'hg38.chr1', ['hg38.chr1'], 'chr1'],
    ['a dotted one left out', 'Wm82.a4.v1.Gm01', ['Lj'], 'a4.v1.Gm01'],
  ])('keys %s', (_, source, ids, refName) => {
    const sampleIds = new Set(ids)
    const index = parseTaiIndex(`${source}\t0\t0\n`, sampleIds)
    expect([...index.keys()]).toEqual([refName])
    expect(makeRefNameFilter(refName, sampleIds)(source)).toBe(true)
  })
})

describe('makeRefNameFilter', () => {
  test('accepts a reference row on the queried chromosome, whatever its prefix', () => {
    const onChr1 = makeRefNameFilter('chr1')
    expect(onChr1('hg38.chr1')).toBe(true)
    expect(onChr1('chr1')).toBe(true)
    expect(onChr1('Species1.1.chr1')).toBe(true)
    expect(onChr1('K12#1#chr1')).toBe(true)
  })

  // The read deliberately runs past the chromosome's end, so blocks of the
  // next chromosome arrive and can overlap the query numerically.
  test('rejects a reference row on another chromosome', () => {
    const onChr1 = makeRefNameFilter('chr1')
    expect(onChr1('hg38.chr2')).toBe(false)
    expect(onChr1('hg38.chr10')).toBe(false)
  })

  test('agrees with the keys parseTaiIndex builds', () => {
    const source = 'hg38.CM000663.2'
    const [key] = parseTaiIndex(`${source}\t0\t0\n`).keys()
    expect(makeRefNameFilter(key!)(source)).toBe(true)
  })
})

describe('selectIndexEntries', () => {
  test('firstEntry is the index entry containing queryStart', () => {
    const recs = records(0, 1000, 2000, 3000)
    const { firstEntry } = selectIndexEntries(recs, 1100, 1200)
    // entry before the first start >= 1100 (which is 2000) -> start 1000
    expect(firstEntry).toMatchObject({ start: 1000 })
  })

  test('nextEntry is the first entry at or past queryEnd', () => {
    const recs = records(0, 100, 200, 300, 400, 500)
    const { nextEntry } = selectIndexEntries(recs, 110, 120)
    expect(nextEntry).toMatchObject({ start: 200 })
  })

  test('a queryEnd on an entry start bounds at that entry', () => {
    const recs = records(0, 100, 200, 300)
    expect(selectIndexEntries(recs, 110, 200).nextEntry).toMatchObject({
      start: 200,
    })
    expect(selectIndexEntries(recs, 110, 201).nextEntry).toMatchObject({
      start: 300,
    })
    expect(selectIndexEntries(recs, 110, 199).nextEntry).toMatchObject({
      start: 200,
    })
  })

  test('nextEntry is undefined only when no entry reaches queryEnd', () => {
    const recs = records(0, 100, 200, 300)
    expect(selectIndexEntries(recs, 50, 250).nextEntry).toMatchObject({
      start: 300,
    })
    expect(selectIndexEntries(recs, 50, 300).nextEntry).toMatchObject({
      start: 300,
    })
    expect(selectIndexEntries(recs, 50, 301).nextEntry).toBeUndefined()
    expect(selectIndexEntries(recs, 50, 9999).nextEntry).toBeUndefined()
  })

  test('query before all entries clamps firstEntry to the first record', () => {
    const recs = records(1000, 2000, 3000)
    const { firstEntry } = selectIndexEntries(recs, 0, 500)
    expect(firstEntry).toMatchObject({ start: 1000 })
  })

  test('query past the end starts at the last entry with nothing to bound at', () => {
    const recs = records(0, 100, 200)
    const { firstEntry, nextEntry } = selectIndexEntries(recs, 5000, 6000)
    expect(firstEntry).toMatchObject({ start: 200 })
    expect(nextEntry).toBeUndefined()
  })

  test('single-entry index starts there and bounds at nothing', () => {
    const { firstEntry, nextEntry } = selectIndexEntries(records(0), 10, 50)
    expect(firstEntry).toMatchObject({ start: 0 })
    expect(nextEntry).toBeUndefined()
  })
})

describe('nextRefNameFirstEntry', () => {
  // blockPosition = compressed byte offset; start is irrelevant here.
  const at = (blockPosition: number): ByteRange => ({
    start: 0,
    virtualOffset: { blockPosition, dataPosition: 0 },
  })
  const index: IndexData = new Map([
    ['chr1', [at(0), at(1000)]],
    ['chr2', [at(5000), at(6000)]],
    ['chr3', [at(9000)]],
  ])

  test('interior chromosome bounds at the next chromosome first block', () => {
    expect(nextRefNameFirstEntry(index, 'chr1')).toBe(index.get('chr2')![0])
    expect(nextRefNameFirstEntry(index, 'chr2')).toBe(index.get('chr3')![0])
  })

  test('last chromosome has no next block', () => {
    expect(nextRefNameFirstEntry(index, 'chr3')).toBeUndefined()
  })

  test('single-chromosome index has no next block', () => {
    expect(
      nextRefNameFirstEntry(new Map([['chr1', [at(0)]]]), 'chr1'),
    ).toBeUndefined()
  })

  // The `Map` is what makes this hold: as a plain object these keys enumerate
  // `1`, `2`, `10` whatever the insertion order, so chromosome `1` bounded at
  // `2`'s offset — past `10` — and reported a ~2x read.
  test('integer-like names bound at the next chromosome in FILE order', () => {
    const index: IndexData = new Map([
      ['1', [at(0)]],
      ['10', [at(1000)]],
      ['2', [at(9000)]],
    ])
    expect(nextRefNameFirstEntry(index, '1')).toBe(index.get('10')![0])
    expect(nextRefNameFirstEntry(index, '10')).toBe(index.get('2')![0])
    expect(nextRefNameFirstEntry(index, '2')).toBeUndefined()
  })
})

describe('queryBlockSpan', () => {
  const entry = (start: number, blockPosition: number): ByteRange => ({
    start,
    virtualOffset: { blockPosition, dataPosition: 0 },
  })

  test('interior query spans to the first entry at or past its end', () => {
    const index: IndexData = new Map([
      [
        'chr1',
        [entry(0, 0), entry(100, 1000), entry(200, 2000), entry(300, 3000)],
      ],
    ])
    const span = queryBlockSpan(index, 'chr1', 50, 120)!
    expect(span.boundEntry).toBe(index.get('chr1')![2])
    expect(span.startBlock).toBe(0)
    // first start >= 120 is index 2 -> block 2000
    expect(span.endBlock).toBe(2000)
  })

  test('past the last sparse entry it bounds at the next chromosome', () => {
    const index: IndexData = new Map([
      ['chr1', [entry(0, 0), entry(100, 1000)]],
      ['chr2', [entry(0, 90000)]],
    ])
    const span = queryBlockSpan(index, 'chr1', 50, 99999)!
    expect(span.boundEntry).toBe(index.get('chr2')![0])
    // the whole of chr1's data, not the distance to its last entry (1000)
    expect(span.endBlock - span.startBlock).toBe(90000)
  })

  // The estimate is what the fetch gate sees; measuring to the fallback entry
  // reported 0 bytes here while the read pulled the entire chromosome.
  test('a single-entry chromosome still measures its whole data span', () => {
    const index: IndexData = new Map([
      ['chr1', [entry(0, 0)]],
      ['chr2', [entry(0, 40000)]],
    ])
    const span = queryBlockSpan(index, 'chr1', 0, 99999)!
    expect(span.endBlock - span.startBlock).toBe(40000)
  })

  // A dense MAF puts ~190KB of compressed data between two sparse entries, so
  // bounding the last chromosome's tail at one block dropped its last several
  // kb with no error.
  test('the last chromosome reads its tail to the end of the file', () => {
    const index: IndexData = new Map([
      ['chr1', [entry(0, 0), entry(100, 1000)]],
    ])
    const span = queryBlockSpan(index, 'chr1', 50, 99999)!
    expect(span.boundEntry).toBeUndefined()
    expect(span.toEnd).toBe(true)
    expect(span.readLength).toBe(1000 + 65536)
  })

  test('an earlier chromosome bounds its tail at the next one', () => {
    const index: IndexData = new Map([
      ['chr1', [entry(0, 0), entry(100, 1000)]],
      ['chr2', [entry(0, 300_000)]],
    ])
    const span = queryBlockSpan(index, 'chr1', 50, 99999)!
    expect(span.toEnd).toBe(false)
    expect(span.readLength).toBe(300_000 + 65536)
  })

  // `readLength` is what both `getFeatures` and `getRegionByteSize` use. A
  // zero-width block span still costs one whole bgzf block to read, and
  // reporting the raw span told the fetch gate that read was free.
  test('readLength covers the one-block cushion the read adds', () => {
    const index: IndexData = new Map([
      [
        'chr1',
        [entry(0, 0), entry(100, 1000), entry(200, 2000), entry(300, 3000)],
      ],
    ])
    const wide = queryBlockSpan(index, 'chr1', 50, 120)!
    expect(wide.readLength).toBe(wide.endBlock - wide.startBlock + 65536)

    // A query resolving to a single block: zero span, one block of real read.
    const narrow = queryBlockSpan(
      new Map([['chr1', [entry(0, 0)]]]),
      'chr1',
      0,
      10,
    )!
    expect(narrow.endBlock).toBe(narrow.startBlock)
    expect(narrow.readLength).toBe(65536)
  })

  test('a chromosome absent from the index has no span', () => {
    expect(
      queryBlockSpan(new Map([['chr1', [entry(0, 0)]]]), 'chrZ', 0, 10),
    ).toBeUndefined()
    expect(
      queryBlockSpan(new Map([['chr1', []]]), 'chr1', 0, 10),
    ).toBeUndefined()
  })
})
