import { getFeatureAdapterOrThrow } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import { AuthNeededError } from '@jbrowse/core/util'
import { makeAbortError } from '@jbrowse/core/util/aborting'

import { mockDisplayConfig } from '../testUtils.ts'
import { createPeptideCache } from './peptideCache.ts'
import { fetchPeptideData, processTranscriptFromSeq } from './peptideUtils.ts'

import type { PeptideCache } from './peptideCache.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { BaseOptions } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { Feature, Region } from '@jbrowse/core/util'

jest.mock('@jbrowse/core/data_adapters/getFeatureAdapter', () => ({
  getFeatureAdapterOrThrow: jest.fn(),
}))

function createCoordFeature(opts: {
  type?: string
  start: number
  end: number
  phase?: number
  strand?: number
  transl_except?: string
  exception?: string
  tag?: string
  subfeatures?: Feature[]
}): Feature {
  const data: Record<string, unknown> = { ...opts }
  return {
    get: (key: string) => data[key],
    id: () => 'transcript-1',
  } as unknown as Feature
}

describe('processTranscriptFromSeq', () => {
  const seq = 'ATGAAA'

  it('translates a forward-strand CDS', () => {
    const transcript = createCoordFeature({
      type: 'mRNA',
      start: 0,
      end: 6,
      strand: 1,
      subfeatures: [createCoordFeature({ type: 'CDS', start: 0, end: 6 })],
    })
    expect(processTranscriptFromSeq(seq, transcript)?.protein).toBe('MK')
  })

  it('translates a standalone polyprotein CDS from its own span', () => {
    // The CDS owns mature_protein_region children rather than CDS segments, so
    // the coding sequence is its own extent.
    const cds = createCoordFeature({
      type: 'CDS',
      start: 0,
      end: 6,
      strand: 1,
      subfeatures: [
        createCoordFeature({
          type: 'mature_protein_region_of_CDS',
          start: 0,
          end: 3,
        }),
        createCoordFeature({
          type: 'mature_protein_region_of_CDS',
          start: 3,
          end: 6,
        }),
      ],
    })
    expect(processTranscriptFromSeq(seq, cds)?.protein).toBe('MK')
  })

  it('dedupes duplicate CDS rows so the protein is not frameshifted', () => {
    const transcript = createCoordFeature({
      type: 'mRNA',
      start: 0,
      end: 6,
      strand: 1,
      subfeatures: [
        createCoordFeature({ type: 'CDS', start: 0, end: 6 }),
        createCoordFeature({ type: 'CDS', start: 0, end: 6 }),
      ],
    })
    // Without the dedup the duplicate row stitches to ATGAAAATGAAA -> MKMK.
    expect(processTranscriptFromSeq(seq, transcript)?.protein).toBe('MK')
  })

  // TGA codes Trp rather than stop under the vertebrate mitochondrial code.
  it('honors an alternative genetic code (vertebrate mitochondrial)', () => {
    const mitoSeq = 'ATGTGAAAA'
    const transcript = createCoordFeature({
      type: 'mRNA',
      start: 0,
      end: 9,
      strand: 1,
      subfeatures: [createCoordFeature({ type: 'CDS', start: 0, end: 9 })],
    })
    expect(processTranscriptFromSeq(mitoSeq, transcript)?.protein).toBe('M*K')
    expect(processTranscriptFromSeq(mitoSeq, transcript, 2)?.protein).toBe(
      'MWK',
    )
  })

  it('applies transl_except from the CDS (selenocysteine readthrough)', () => {
    // ATG TGA AAA is M * K under the standard code; the transl_except rewrites
    // the TGA codon at genomic 3..6 as selenocysteine.
    const seleno = 'ATGTGAAAA'
    const transcript = createCoordFeature({
      type: 'mRNA',
      start: 0,
      end: 9,
      strand: 1,
      subfeatures: [
        createCoordFeature({
          type: 'CDS',
          start: 0,
          end: 9,
          transl_except: '(pos:4..6,aa:Sec)',
        }),
      ],
    })
    const result = processTranscriptFromSeq(seleno, transcript)
    expect(result?.protein).toBe('MUK')
    expect([...(result?.translExceptIndices ?? [])]).toEqual([1])
  })
})

describe('fetchPeptideData', () => {
  const CONTIG_LENGTH = 250_000

  // Real bases only at the coding positions; everywhere else is one that would
  // frameshift the protein if it ever leaked into a codon.
  function makeGenome(codingBases: Map<number, string>) {
    const genome = new Array<string>(CONTIG_LENGTH).fill('C')
    for (const [start, bases] of codingBases) {
      for (let i = 0; i < bases.length; i++) {
        genome[start + i] = bases.charAt(i)
      }
    }
    return genome.join('')
  }

  // Records what the sequence adapter was actually asked for. Ranges are fetched
  // concurrently, so callers compare against this sorted.
  function installSequenceAdapter(genome: string, { fail = false } = {}) {
    const requested: { start: number; end: number }[] = []
    jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
      getSequence: (region: Region) => {
        requested.push({ start: region.start, end: region.end })
        return Promise.resolve(
          fail ? undefined : genome.slice(region.start, region.end),
        )
      },
    } as unknown as Awaited<ReturnType<typeof getFeatureAdapterOrThrow>>)
    return {
      get sorted() {
        return [...requested].sort((a, b) => a.start - b.start)
      },
    }
  }

  function transcriptWithCDS(exons: { start: number; end: number }[]) {
    const starts = exons.map(e => e.start)
    const ends = exons.map(e => e.end)
    return createCoordFeature({
      type: 'mRNA',
      start: Math.min(...starts),
      end: Math.max(...ends),
      strand: 1,
      subfeatures: exons.map(e =>
        createCoordFeature({ type: 'CDS', start: e.start, end: e.end }),
      ),
    })
  }

  async function translate(
    transcript: Feature,
    cache: PeptideCache = createPeptideCache(),
    opts: BaseOptions = {},
  ) {
    const map = await fetchPeptideData(
      {} as PluginManager,
      {
        sessionId: 'test',
        sequenceAdapter: { type: 'IndexedFastaAdapter' },
        regions: [
          {
            refName: 'chr1',
            start: 0,
            end: CONTIG_LENGTH,
            assemblyName: 'volvox',
          },
        ],
        ...opts,
      },
      new Map([['t1', transcript]]),
      mockDisplayConfig(),
      cache,
    )
    return map.get(transcript.id())?.protein
  }

  beforeEach(() => {
    jest.mocked(getFeatureAdapterOrThrow).mockReset()
  })

  it('fetches the coding stretches rather than the whole transcript span', async () => {
    // ATGAAA + TTTGGG -> MKFG, split across an 8.9kb intron.
    const genome = makeGenome(
      new Map([
        [100, 'ATGAAA'],
        [9000, 'TTTGGG'],
      ]),
    )
    const requested = installSequenceAdapter(genome)
    const protein = await translate(
      transcriptWithCDS([
        { start: 100, end: 106 },
        { start: 9000, end: 9006 },
      ]),
    )

    expect(protein).toBe('MKFG')
    expect(requested.sorted).toEqual([
      { start: 100, end: 106 },
      { start: 9000, end: 9006 },
    ])
  })

  it('reads through an intron too small to be worth a second request', async () => {
    const genome = makeGenome(
      new Map([
        [100, 'ATGAAA'],
        [1000, 'TTTGGG'],
      ]),
    )
    const requested = installSequenceAdapter(genome)
    const protein = await translate(
      transcriptWithCDS([
        { start: 100, end: 106 },
        { start: 1000, end: 1006 },
      ]),
    )

    expect(protein).toBe('MKFG')
    expect(requested.sorted).toEqual([{ start: 100, end: 1006 }])
  })

  it('caps the request count on a many-exon gene without changing the protein', async () => {
    // 20 single-codon exons, each separated by an intron far wider than the
    // merge threshold, so the cap has to close some of those gaps anyway.
    const exons = Array.from({ length: 20 }, (_, i) => ({
      start: 1000 + i * 10_000,
      end: 1000 + i * 10_000 + 3,
    }))
    const genome = makeGenome(new Map(exons.map(e => [e.start, 'ATG'])))
    const requested = installSequenceAdapter(genome)
    const protein = await translate(transcriptWithCDS(exons))

    expect(protein).toBe('M'.repeat(20))
    expect(requested.sorted.length).toBeLessThanOrEqual(12)
    expect(requested.sorted.length).toBeGreaterThan(1)
  })

  it('yields no peptides when a range fails, rather than translating a hole', async () => {
    const genome = makeGenome(new Map([[100, 'ATGAAA']]))
    installSequenceAdapter(genome, { fail: true })
    expect(await translate(transcriptWithCDS([{ start: 100, end: 106 }]))).toBe(
      undefined,
    )
  })

  it('passes on a refused login, so the call can renew it and run again', async () => {
    const refused = new AuthNeededError('refused', 'https://x.org/a.2bit')
    jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
      getSequence: () => Promise.reject(refused),
    } as unknown as Awaited<ReturnType<typeof getFeatureAdapterOrThrow>>)
    await expect(
      translate(transcriptWithCDS([{ start: 100, end: 106 }])),
    ).rejects.toBe(refused)
  })

  it('reuses a translation on the next fetch without reading sequence', async () => {
    const genome = makeGenome(new Map([[100, 'ATGAAA']]))
    const cache = createPeptideCache()
    const exons = [{ start: 100, end: 106 }]
    installSequenceAdapter(genome)
    await translate(transcriptWithCDS(exons), cache)

    const requested = installSequenceAdapter(genome)
    expect(await translate(transcriptWithCDS(exons), cache)).toBe('MK')
    expect(requested.sorted).toEqual([])
  })

  it('translates afresh when the same id comes back with other coordinates', async () => {
    const genome = makeGenome(
      new Map([
        [100, 'ATGAAA'],
        [200, 'TTTGGG'],
      ]),
    )
    // the transcript keeps its bounds, so only the CDS can tell the two apart
    const withCDS = (start: number) =>
      createCoordFeature({
        type: 'mRNA',
        start: 100,
        end: 206,
        strand: 1,
        subfeatures: [
          createCoordFeature({ type: 'CDS', start, end: start + 6 }),
        ],
      })
    const cache = createPeptideCache()
    installSequenceAdapter(genome)
    await translate(withCDS(100), cache)
    expect(await translate(withCDS(200), cache)).toBe('FG')
  })

  it('retries a translation whose sequence read failed', async () => {
    const genome = makeGenome(new Map([[100, 'ATGAAA']]))
    const cache = createPeptideCache()
    const exons = [{ start: 100, end: 106 }]
    installSequenceAdapter(genome, { fail: true })
    await translate(transcriptWithCDS(exons), cache)

    installSequenceAdapter(genome)
    expect(await translate(transcriptWithCDS(exons), cache)).toBe('MK')
  })

  it('reads no sequence for a trans-spliced transcript, nor its unmarked twin’s protein', async () => {
    const genome = makeGenome(
      new Map([
        [100, 'ATG'],
        [203, 'AAA'],
      ]),
    )
    const cache = createPeptideCache()
    const marked = (exception?: string) =>
      createCoordFeature({
        type: 'mRNA',
        start: 100,
        end: 206,
        strand: 1,
        exception,
        subfeatures: [
          createCoordFeature({ type: 'CDS', start: 100, end: 103 }),
          createCoordFeature({ type: 'CDS', start: 203, end: 206 }),
        ],
      })
    installSequenceAdapter(genome)
    expect(await translate(marked(), cache)).toBe('MK')

    const requested = installSequenceAdapter(genome)
    expect(await translate(marked('trans-splicing'), cache)).toBeUndefined()
    expect(requested.sorted).toEqual([])
  })

  it('keeps an isoform missing its start codon apart from one that has it', async () => {
    const genome = makeGenome(new Map([[100, 'CTGAAA']]))
    const cache = createPeptideCache()
    const tagged = (tag?: string) =>
      createCoordFeature({
        type: 'mRNA',
        start: 100,
        end: 106,
        strand: 1,
        tag,
        subfeatures: [
          createCoordFeature({ type: 'CDS', start: 100, end: 106 }),
        ],
      })
    installSequenceAdapter(genome)
    expect(await translate(tagged(), cache)).toBe('MK')
    expect(await translate(tagged('cds_start_NF'), cache)).toBe('LK')
  })

  it('stops its sequence reads when the request is aborted, warning of nothing and caching nothing', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    const genome = makeGenome(
      new Map([
        [100, 'ATGAAA'],
        [9000, 'TTTGGG'],
      ]),
    )
    const exons = [
      { start: 100, end: 106 },
      { start: 9000, end: 9006 },
    ]
    const cache = createPeptideCache()
    const controller = new AbortController()
    let stopped = 0
    jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
      getSequence: (_region: Region, { signal }: BaseOptions = {}) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => {
            stopped++
            reject(makeAbortError())
          })
        }),
    } as unknown as Awaited<ReturnType<typeof getFeatureAdapterOrThrow>>)
    const pending = translate(transcriptWithCDS(exons), cache, {
      signal: controller.signal,
    })
    setTimeout(() => {
      controller.abort()
    }, 0)
    await expect(pending).rejects.toThrow('aborted')
    expect(stopped).toBe(2)
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()

    installSequenceAdapter(genome)
    expect(await translate(transcriptWithCDS(exons), cache)).toBe('MKFG')
  })

  it('reports the progress of its sequence reads', async () => {
    const seen: unknown[] = []
    jest.mocked(getFeatureAdapterOrThrow).mockResolvedValue({
      getSequence: (_region: Region, opts: BaseOptions = {}) => {
        opts.statusCallback?.('Downloading sequence')
        return Promise.resolve(undefined)
      },
    } as unknown as Awaited<ReturnType<typeof getFeatureAdapterOrThrow>>)
    await translate(
      transcriptWithCDS([{ start: 100, end: 106 }]),
      createPeptideCache(),
      { statusCallback: status => seen.push(status) },
    )
    expect(seen).toContain('Downloading sequence')
  })
})
