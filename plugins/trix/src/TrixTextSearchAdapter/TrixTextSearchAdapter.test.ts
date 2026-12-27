import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import BaseResult from '@jbrowse/core/TextSearch/BaseResults'
import { isAbortException } from '@jbrowse/core/util/aborting'

import Adapter, { snippetAround } from './TrixTextSearchAdapter.ts'
import configSchema, { normalizeSnapshot } from './configSchema.ts'

describe('normalizeSnapshot uri shorthand', () => {
  it('derives the ixx sibling from the .ix uri', () => {
    const snap = normalizeSnapshot({
      type: 'TrixTextSearchAdapter',
      uri: 'x.ix',
    })
    expect(snap).toMatchObject({
      ixLocation: { uri: 'x.ix' },
      ixxLocation: { uri: 'x.ixx' },
    })
    // the indexer still writes `_meta.json` beside the index; nothing in
    // JBrowse reads it, so no slot points at it
    expect(snap).not.toHaveProperty('metaFilePath')
  })

  it('derives the ixx sibling before the query of a signed URL', () => {
    expect(
      normalizeSnapshot({ uri: 'https://x.test/hg38.ix?sig=a' }),
    ).toMatchObject({
      ixxLocation: { uri: 'https://x.test/hg38.ixx?sig=a' },
    })
  })

  it('leaves explicit file paths as written', () => {
    const snap = {
      type: 'TrixTextSearchAdapter',
      ixLocation: { uri: 'a.ix' },
      ixxLocation: { uri: 'b.ixx' },
    }
    expect(normalizeSnapshot(snap)).toEqual(snap)
  })
})

describe('a v4 config', () => {
  it('loads ixFilePath and ixxFilePath as ixLocation and ixxLocation', async () => {
    const conf = configSchema.create({
      type: 'TrixTextSearchAdapter',
      ixFilePath: {
        localPath: path.resolve(__dirname, 'test_data/volvox.ix'),
        locationType: 'LocalPathLocation',
      },
      ixxFilePath: {
        localPath: path.resolve(__dirname, 'test_data/volvox.ixx'),
        locationType: 'LocalPathLocation',
      },
      metaFilePath: { uri: 'volvox_meta.json' },
    })
    expect(conf.ixLocation).toMatchObject({
      localPath: path.resolve(__dirname, 'test_data/volvox.ix'),
    })
    expect(conf.ixxLocation).toMatchObject({
      localPath: path.resolve(__dirname, 'test_data/volvox.ixx'),
    })
    const results = await new Adapter(conf).searchIndex({
      queryString: 'apple',
    })
    expect(results[0]!.getLabel()).toEqual('Apple2')
  })
})

describe('snippetAround', () => {
  it('returns string as-is when shorter than 40 chars', () => {
    expect(snippetAround('short text', 'text')).toBe('short text')
  })

  it('truncates from start when term not found', () => {
    expect(snippetAround('a'.repeat(50), 'xyz')).toBe(`${'a'.repeat(40)}...`)
  })

  it('shows context window around term in the middle', () => {
    expect(
      snippetAround('the quick brown fox jumped over the lazy dog', 'fox'),
    ).toBe('...he quick brown fox jumped over th...')
  })

  it('no leading ellipsis when term is near the start', () => {
    expect(
      snippetAround('foobar jumps over the quick brown lazy dog12', 'foobar'),
    ).toBe('foobar jumps over the...')
  })

  it('no trailing ellipsis when term is near the end', () => {
    expect(
      snippetAround('the quick brown lazy dog jumps over foobar', 'foobar'),
    ).toBe('...dog jumps over foobar')
  })
})

describe('TrixTextSearchAdapter', () => {
  const adapter = new Adapter(
    configSchema.create({
      type: 'TrixTextSearchAdapter',
      ixLocation: {
        localPath: path.resolve(__dirname, 'test_data/volvox.ix'),
        locationType: 'LocalPathLocation',
      },
      ixxLocation: {
        localPath: path.resolve(__dirname, 'test_data/volvox.ixx'),
        locationType: 'LocalPathLocation',
      },
    }),
  )

  it('prefix search returns BaseResult instances with correct labels', async () => {
    const results = await adapter.searchIndex({ queryString: 'apple' })
    expect(results[0] instanceof BaseResult).toBeTruthy()
    expect(results[0]!.getLabel()).toEqual('Apple2')
    expect(results[1]!.getLabel()).toEqual('Apple3')
  })

  it('prefix search result has correct location and displayString', async () => {
    const results = await adapter.searchIndex({ queryString: 'apple3' })
    expect(results[0]!.getLocation()).toEqual('ctgA:17400..23000')
    expect(results[0]!.getDisplayString()).toEqual('Apple3')
    expect(results[0]!.names).toEqual([
      'Apple3',
      'rna-Apple3',
      'mRNA with both CDSs and UTRs',
    ])
  })

  it('multi-word search keeps only entries containing every word', async () => {
    // "eden" alone matches EDEN (protein kinase) + EDEN.1/.2/.3 (splice forms);
    // adding "splice" drops the bare EDEN entry
    const results = await adapter.searchIndex({ queryString: 'eden splice' })
    expect(results.map(r => r.getLabel()).sort()).toEqual([
      'EDEN.1',
      'EDEN.2',
      'EDEN.3',
    ])
  })

  it('multi-word search matches attributes, not the internal trackId', async () => {
    // trackId is "gff3tabix_genes"; "genes" must not satisfy a search word
    const results = await adapter.searchIndex({ queryString: 'eden genes' })
    expect(results).toEqual([])
  })

  it('exact search filters to only exact label matches', async () => {
    const results = await adapter.searchIndex({
      queryString: 'apple3',
      searchType: 'exact',
    })
    expect(results.length).toEqual(1)
    expect(results[0]!.getLabel()).toEqual('Apple3')
    expect(results[0]!.getLocation()).toEqual('ctgA:17400..23000')
  })

  it('exact search matches a non-label attribute such as the ID', async () => {
    // "rna-Apple3" is the ID, not the displayed label ("Apple3")
    const results = await adapter.searchIndex({
      queryString: 'rna-Apple3',
      searchType: 'exact',
    })
    expect(results.length).toEqual(1)
    expect(results[0]!.getLabel()).toEqual('Apple3')
    expect(results[0]!.getLocation()).toEqual('ctgA:17400..23000')
  })

  it('tags exactness on an unrestricted search, so one read answers both', async () => {
    // the caller asks once and reads the flag rather than asking for exact
    // hits and then, on a miss, for all of them — two reads of one index
    const results = await adapter.searchIndex({ queryString: 'rna-Apple3' })
    expect(results.filter(r => r.isExact()).map(r => r.getLabel())).toEqual([
      'Apple3',
    ])

    // "apple" prefixes Apple2/Apple3 and equals no indexed attribute
    const prefixOnly = await adapter.searchIndex({ queryString: 'apple' })
    expect(prefixOnly.length).toBeGreaterThan(1)
    expect(prefixOnly.some(r => r.isExact())).toBe(false)

    // "eden" is a feature in its own right as well as a prefix of EDEN.1/.2/.3
    const eden = await adapter.searchIndex({ queryString: 'eden' })
    expect(eden.filter(r => r.isExact()).map(r => r.getLabel())).toEqual([
      'EDEN',
    ])
  })

  it('drops a superseded query rather than formatting its hits', async () => {
    const signalController = new AbortController()
    const signal = signalController.signal
    signalController.abort()
    const thrown = await adapter
      .searchIndex({ queryString: 'apple', signal })
      .catch((e: unknown) => e)
    expect(isAbortException(thrown)).toBe(true)
  })
})

describe('an unreadable record', () => {
  it('is skipped while the rest of the query still answers', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trix-'))
    const ix = path.join(dir, 'x.ix')
    const ixx = path.join(dir, 'x.ixx')
    fs.writeFileSync(
      ix,
      'apple ["ctgA%3A1..10"|"t"|"Apple"],1 not-a-record,1\n',
    )
    fs.writeFileSync(ixx, '')
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const adapter = new Adapter(
        configSchema.create({
          type: 'TrixTextSearchAdapter',
          ixLocation: { localPath: ix, locationType: 'LocalPathLocation' },
          ixxLocation: { localPath: ixx, locationType: 'LocalPathLocation' },
        }),
      )
      const results = await adapter.searchIndex({ queryString: 'apple' })
      expect(results.map(r => r.getLocation())).toEqual(['ctgA:1..10'])
      expect(warn).toHaveBeenCalledTimes(1)
    } finally {
      warn.mockRestore()
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('a query whose first word is on more records than one scan reads', () => {
  const names = Array.from(
    { length: 1600 },
    (_, i) => `name${String(i).padStart(4, '0')}`,
  )
  const record = (name: string) => `["ctgA%3A1..10"|"t"|"common%20${name}"],1`
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trix-'))
  const ix = path.join(dir, 'x.ix')
  const ixx = path.join(dir, 'x.ixx')
  fs.writeFileSync(
    ix,
    [
      `common ${names.map(record).join(' ')}`,
      ...names.map(name => `${name} ${record(name)}`),
      '',
    ].join('\n'),
  )
  fs.writeFileSync(ixx, '')
  const adapter = new Adapter(
    configSchema.create({
      type: 'TrixTextSearchAdapter',
      ixLocation: { localPath: ix, locationType: 'LocalPathLocation' },
      ixxLocation: { localPath: ixx, locationType: 'LocalPathLocation' },
    }),
  )
  afterAll(() => {
    fs.rmSync(dir, { recursive: true, force: true })
  })
  const labels = async (queryString: string) =>
    (await adapter.searchIndex({ queryString })).map(r => r.getLabel())

  it('still finds the record its second word names', async () => {
    expect(await labels('common name1599')).toEqual(['common name1599'])
  })

  it('answers the same with the words the other way round', async () => {
    expect(await labels('name1599 common')).toEqual(['common name1599'])
  })
})

test('a name holding a comma is found by typing it, whole or in part', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trix-'))
  try {
    const ix = path.join(dir, 'x.ix')
    const ixx = path.join(dir, 'x.ixx')
    // the lines trixLine and ixIxx make of the name
    const record = '["ctgA%3A1..10"|"t"|"1%2C4-glucanase"],1'
    fs.writeFileSync(ix, `1 ${record}\n4-glucanase ${record}\n`)
    fs.writeFileSync(ixx, '')
    const adapter = new Adapter(
      configSchema.create({
        type: 'TrixTextSearchAdapter',
        ixLocation: { localPath: ix, locationType: 'LocalPathLocation' },
        ixxLocation: { localPath: ixx, locationType: 'LocalPathLocation' },
      }),
    )
    for (const queryString of ['1,', '1,4-gluc', '1,4-glucanase']) {
      const [hit] = await adapter.searchIndex({ queryString })
      expect(hit?.getLabel()).toBe('1,4-glucanase')
    }
    expect(
      await adapter.searchIndex({
        queryString: '1,4-glucanase',
        searchType: 'exact',
      }),
    ).toHaveLength(1)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
