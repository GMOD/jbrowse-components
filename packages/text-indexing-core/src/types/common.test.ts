/**
 * @jest-environment node
 */

import { Buffer } from 'node:buffer'
import fs from 'node:fs'
import path from 'node:path'
import { Readable } from 'node:stream'
import { gunzipSync } from 'node:zlib'

import { indexableAdapters, isSupportedIndexingAdapter } from '../util.ts'
import {
  guessAdapterFromFileName,
  isURL,
  makeLocation,
  parseAttributes,
  readLines,
} from './common.ts'

const testDataDir = path.join(
  __dirname,
  '..',
  '..',
  '..',
  '..',
  'products',
  'jbrowse-cli',
  'test',
  'data',
)

describe('utils for text indexing', () => {
  const local = './volvox.sort.gff3.gz'
  const gff =
    'https://jbrowse.org/genomes/CHM13/genes/chm13.draft_v1.1.gene_annotation.v4.sorted.gff.gz'
  const gff3 =
    'https://s3.amazonaws.com/jbrowse.org/genomes/GRCh38/gencode/gencode.v36.annotation.sort.gff3.gz'
  const vcf =
    'https://ftp.ncbi.nlm.nih.gov/pub/clinvar/vcf_GRCh37/clinvar.vcf.gz'
  const unsupported =
    'https://s3.amazonaws.com/jbrowse.org/genomes/hg19/amplicon_deep_seq/out.marked.bam'
  it('test isURL', () => {
    const test1_result = isURL(local)
    const test2_result = isURL(gff3)
    expect(test1_result).toBe(false)
    expect(test2_result).toBeTruthy()
  })
  it('test makeLocation', () => {
    const location1 = makeLocation(local, 'localPath')
    const location2 = makeLocation(gff3, 'uri')
    expect(location1.locationType).toBe('LocalPathLocation')
    expect(location2.locationType).toBe('UriLocation')
  })
  it('test guess adapter from file name', () => {
    const conf1 = guessAdapterFromFileName(gff3)
    expect(conf1.adapter?.type).toBe('Gff3TabixAdapter')
    expect(isSupportedIndexingAdapter(conf1.adapter?.type)).toBe(true)
    const conf2 = guessAdapterFromFileName(gff)
    expect(conf2.adapter?.type).toBe('Gff3TabixAdapter')
    const conf3 = guessAdapterFromFileName(vcf)
    expect(conf3.adapter?.type).toBe('VcfTabixAdapter')
    expect(() => {
      guessAdapterFromFileName(unsupported)
    }).toThrow(`Unsupported file type ${unsupported}`)
  })
  it('guesses a gtf the way add-track does', () => {
    expect(guessAdapterFromFileName('genes.gtf').adapter).toMatchObject({
      type: 'GtfAdapter',
      gtfLocation: { locationType: 'LocalPathLocation' },
    })
    expect(guessAdapterFromFileName('genes.gtf.gz').adapter).toMatchObject({
      type: 'GtfTabixAdapter',
      gtfGzLocation: { locationType: 'LocalPathLocation' },
    })
    expect(guessAdapterFromFileName('genes.gff3.bgz').adapter?.type).toBe(
      'Gff3TabixAdapter',
    )
    expect(() => {
      guessAdapterFromFileName('peaks.bed.gz')
    }).toThrow('Unsupported file type')
    // regression: the guess regex was /\.gtf?$/i, which matched `.gt`
    expect(() => {
      guessAdapterFromFileName('genes.gt')
    }).toThrow('Unsupported file type')
  })
  it('reads the suffix of a signed URL off its path', () => {
    const conf = guessAdapterFromFileName(`${gff3}?X-Amz-Signature=abc`)
    expect(conf.adapter?.type).toBe('Gff3TabixAdapter')
    expect(conf.name).toBe('gencode.v36.annotation.sort.gff3.gz')
  })
})

describe('parseAttributes', () => {
  it('splits multiple values before decoding, keeping an escaped comma', () => {
    expect(
      parseAttributes('Name=foo%2Cbar;Alias=a,b', decodeURIComponent),
    ).toEqual({ Name: 'foo,bar', Alias: 'a b' })
  })
})

// `jbrowse add-track` writes a tabix adapter for every bgzipped indexable
// format, and the table is what decides whether `jbrowse text-index` then sees
// that track. GtfTabixAdapter was missing from it, so a bgzipped GTF — which is
// what `jbrowse sort-gff genes.gtf | bgzip` and add-track produce together — was
// skipped in silence while the identical .gff.gz path indexed. Assert the pair
// rather than the list, since the failure was an asymmetry between them.
describe('indexableAdapters', () => {
  it.each([
    ['Gff3Adapter', 'Gff3TabixAdapter'],
    ['GtfAdapter', 'GtfTabixAdapter'],
    ['VcfAdapter', 'VcfTabixAdapter'],
  ])('covers %s and its tabix sibling %s', (plain, tabix) => {
    expect(indexableAdapters[plain]).toBeDefined()
    expect(indexableAdapters[tabix]).toBeDefined()
    expect(indexableAdapters[tabix]!.format).toBe(
      indexableAdapters[plain]!.format,
    )
  })
})

describe('readLines', () => {
  function linesOf(body: unknown) {
    return readLines({
      file: 'https://example.com/data.tsv',
      fetcher: () =>
        Promise.resolve({
          ok: true,
          headers: new Headers(),
          body,
        } as unknown as Response),
    })
  }

  it('counts the bytes a gzipped file holds, not what they unzip to', async () => {
    const file = path.join(testDataDir, 'volvox.sort.gff3.gz')
    const { size } = fs.statSync(file)
    const onStart = jest.fn()
    const onUpdate = jest.fn()
    const lines = await Array.fromAsync(readLines({ file, onStart, onUpdate }))
    expect(lines).toEqual(
      gunzipSync(fs.readFileSync(file)).toString().trimEnd().split('\n'),
    )
    expect(onStart).toHaveBeenCalledWith(size)
    expect(onUpdate).toHaveBeenLastCalledWith(size)
  })

  it('joins lines and characters split across chunks, and drops carriage returns', async () => {
    const bytes = Buffer.from('gène\r\n\nsecond\u2028half\nlast')
    const single = Array.from(bytes, byte => Buffer.from([byte]))
    expect(await Array.fromAsync(linesOf(Readable.from(single)))).toEqual([
      'gène',
      '',
      'second\u2028half',
      'last',
    ])
  })

  // A body that quacks like a WHATWG ReadableStream (has getReader) but is
  // not an instance of node:stream/web's ReadableStream, as Chromium's is in
  // the Electron indexing worker: Readable.fromWeb threw "must be an instance
  // of ReadableStream. Received an instance of ReadableStream".
  it('reads a web ReadableStream from a foreign realm, and cancels it on stopping early', async () => {
    const cancel = jest.fn(() => Promise.resolve())
    const lines = linesOf({
      getReader: () => ({
        read: () =>
          Promise.resolve({ done: false, value: new Uint8Array([97, 10]) }),
        cancel,
      }),
    })
    expect(await lines.next()).toEqual({ done: false, value: 'a' })
    expect(cancel).not.toHaveBeenCalled()
    await lines.return(undefined)
    expect(cancel).toHaveBeenCalled()
  })
})
