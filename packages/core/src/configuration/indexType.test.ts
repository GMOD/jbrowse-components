import { guessTabixIndex } from '../util/tracks.ts'
import { bamIndexSchema } from './bamIndexFields.ts'
import { ConfigurationSchema } from './configurationSchema.ts'
import { applyConfSettings, setConf } from './getConf.ts'
import { readConfObject } from './readConfObject.ts'
import { tabixIndexSchema } from './tabixIndexFields.ts'
import { expandTabixShorthand, indexSnapshot } from './tabixShorthand.ts'
import { expandUriShorthand } from './uriShorthand.ts'

import type { FileLocation } from '../util/types/data.ts'

const indexTypeOf = (snap: Record<string, unknown>) =>
  readConfObject(tabixIndexSchema().create(snap), 'indexType')

describe('an index sub-schema infers its type from the file it names', () => {
  test.each([
    ['x.vcf.gz.tbi', 'TBI'],
    ['x.vcf.gz.csi', 'CSI'],
    ['x.vcf.gz.CSI', 'CSI'],
    // a presigned url carries a query string after the name
    ['https://h/x.vcf.gz.csi?X-Amz-Signature=ab', 'CSI'],
  ])('%s is a %s', (uri, indexType) => {
    expect(indexTypeOf({ location: { uri } })).toBe(indexType)
  })

  test('a local path is read the same way', () => {
    expect(indexTypeOf({ location: { localPath: '/d/x.vcf.gz.csi' } })).toBe(
      'CSI',
    )
  })

  test.each([
    { locationType: 'BlobLocation', blobId: 'b1' },
    { locationType: 'FileHandleLocation', handleId: 'h1' },
  ])('a picked file is read by its name, $locationType', picked => {
    const named = (name: string) => ({ ...picked, name }) as FileLocation
    for (const [name, indexType] of [
      ['x.vcf.gz.csi', 'CSI'],
      ['x.vcf.gz.tbi', 'TBI'],
    ] as const) {
      expect(indexTypeOf({ location: named(name) })).toBe(indexType)
      expect(guessTabixIndex(named('x.vcf.gz'), named(name)).indexType).toBe(
        indexType,
      )
    }
  })

  test('an indexType the config states wins over the file name', () => {
    expect(
      indexTypeOf({ location: { uri: 'x.vcf.gz.csi' }, indexType: 'TBI' }),
    ).toBe('TBI')
  })

  // the synteny add-track form offers a ".tbi or .csi" picker and writes only
  // the location, which the dotplot guide's `jbrowse make-pif --csi` reader hits
  test('a bare location is all an add-track form has to write', () => {
    expect(indexTypeOf({ location: { uri: 'aln.pif.gz.csi' } })).toBe('CSI')
  })

  test('naming nothing keeps the sibling format', () => {
    expect(indexTypeOf({})).toBe('TBI')
  })
})

describe('an index repointed at another file', () => {
  test.each([
    ['TBI', tabixIndexSchema(), 'x.vcf.gz'],
    ['BAI', bamIndexSchema(), 'x.bam'],
  ])('takes the type the new name says, %s', (sibling, schema, file) => {
    const index = schema.create({ location: { uri: `${file}.csi` } })
    const repoint = (uri: string) => {
      setConf(index, 'location', { uri, locationType: 'UriLocation' })
      return readConfObject(index, 'indexType')
    }
    expect(repoint(`${file}.${sibling.toLowerCase()}`)).toBe(sibling)
    expect(repoint(`${file}.csi`)).toBe('CSI')
  })

  test.each([
    ['says none', 'https://x.org/file?id=1', 'https://x.org/file?id=2'],
    ['says what the old one did', 'old/x.vcf.gz.tbi', 'new/x.vcf.gz.tbi'],
  ])('keeps a stated type under a name that %s', (_, from, to) => {
    const index = tabixIndexSchema().create({
      location: { uri: from },
      indexType: 'CSI',
    })
    setConf(index, 'location', { uri: to, locationType: 'UriLocation' })
    expect(readConfObject(index, 'indexType')).toBe('CSI')
  })

  test.each([
    ['CSI', 'x.vcf.gz.csi', 'y.vcf.gz.tbi'],
    ['TBI', 'x.vcf.gz.tbi', 'y.vcf.gz.csi'],
  ])(
    'takes the %s a settings bag states beside it, in either order',
    (indexType, from, to) => {
      const location = { uri: to, locationType: 'UriLocation' }
      for (const index of [
        { indexType, location },
        { location, indexType },
      ]) {
        const adapter = ConfigurationSchema('BagAdapter', {
          index: tabixIndexSchema(),
        }).create({ index: { location: { uri: from } } })
        applyConfSettings(adapter, { index })
        expect(readConfObject(adapter, ['index', 'indexType'])).toBe(indexType)
      }
    },
  )
})

test.each([null, undefined])(
  'a derived member written %p is unset, so the shorthand still fills it',
  unset => {
    expect(
      expandUriShorthand({ uri: 'x.bed', bedLocation: unset }, 'bedLocation'),
    ).toEqual({ bedLocation: { uri: 'x.bed' } })
    expect(
      indexSnapshot({ uri: 'x.bam', index: { location: unset } }, 'BAI'),
    ).toEqual({ indexType: 'BAI', location: { uri: 'x.bam.bai' } })
  },
)

test('an index that is no object is left to be refused', () => {
  expect(indexSnapshot({ uri: 'x.bam', index: 'y.bam.csi' }, 'BAI')).toBe(
    'y.bam.csi',
  )
})

test.each([tabixIndexSchema(), bamIndexSchema()])(
  'an index written as a bare string is refused in words that quote it',
  index => {
    const adapter = ConfigurationSchema('BareAdapter', { index })
    expect(() => adapter.create({ index: 'y.csi' })).toThrow(/Index.*"y\.csi"/)
  },
)

describe('the shorthand reads one index type out of three spellings', () => {
  const tabix = (snap: Record<string, unknown>) =>
    (
      expandTabixShorthand(
        { type: 'VcfTabixAdapter', uri: 'x.vcf.gz', ...snap },
        'vcfGzLocation',
      ) as { index: { indexType: string; location: { uri: string } } }
    ).index

  test('nothing said means the sibling .tbi', () => {
    expect(tabix({})).toMatchObject({
      indexType: 'TBI',
      location: { uri: 'x.vcf.gz.tbi' },
    })
  })

  test('csi: true names the .csi sibling', () => {
    expect(tabix({ csi: true })).toMatchObject({
      indexType: 'CSI',
      location: { uri: 'x.vcf.gz.csi' },
    })
  })

  // any `index` the config spelled out overwrote the derived one whole, so this
  // opened the .csi it names with the TBI parser
  test('an index named alongside csi: true keeps the CSI type', () => {
    expect(
      tabix({ csi: true, index: { location: { uri: 'else/x.vcf.gz.csi' } } }),
    ).toMatchObject({
      indexType: 'CSI',
      location: { uri: 'else/x.vcf.gz.csi' },
    })
  })

  // the mirror case, which lost the derived location to the slot's /path/to
  // placeholder
  test('index.indexType alone derives the matching sibling', () => {
    expect(tabix({ index: { indexType: 'CSI' } })).toMatchObject({
      indexType: 'CSI',
      location: { uri: 'x.vcf.gz.csi' },
    })
  })

  test('a .csi named without saying so is still a CSI', () => {
    expect(
      tabix({ index: { location: { uri: 'else/x.vcf.gz.csi' } } }),
    ).toMatchObject({
      indexType: 'CSI',
      location: { uri: 'else/x.vcf.gz.csi' },
    })
  })

  test('BAM spells its sibling format BAI', () => {
    expect(indexSnapshot({ uri: 'x.bam' }, 'BAI')).toMatchObject({
      indexType: 'BAI',
      location: { uri: 'x.bam.bai' },
    })
    expect(indexSnapshot({ uri: 'x.bam', csi: true }, 'BAI')).toMatchObject({
      indexType: 'CSI',
      location: { uri: 'x.bam.csi' },
    })
  })

  // the derived type is stated first and the written `index` spread over it, so a
  // value the enumeration does not have reaches MST rather than being read as the
  // sibling format
  test('an indexType the enumeration does not have is left to be refused', () => {
    expect(tabix({ index: { indexType: 'BOGUS' } })).toMatchObject({
      indexType: 'BOGUS',
    })
  })

  test('baseUri rides onto the derived index', () => {
    expect(tabix({ baseUri: 'file:///d/' })).toMatchObject({
      location: { uri: 'x.vcf.gz.tbi', baseUri: 'file:///d/' },
    })
  })
})
