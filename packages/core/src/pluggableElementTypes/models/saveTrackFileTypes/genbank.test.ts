import { fetchSeq } from '../../../util/fetchSeq.ts'
import SimpleFeature from '../../../util/simpleFeature.ts'
import {
  formatFeatWithSubfeatures,
  insdcFeatureKey,
  stringifyGBK,
} from './genbank.ts'

import type { AbstractSessionModel, Feature } from '../../../util/index.ts'

jest.mock('../../../util/fetchSeq.ts', () => ({
  fetchSeq: jest.fn(async ({ start, end }: { start: number; end: number }) =>
    'A'.repeat(end - start),
  ),
}))

// Helper function to create a feature, ensuring a unique ID is set
// for the SimpleFeature instance while using data.id for GenBank attributes.
function createFeature(data: Record<string, any>): SimpleFeature {
  if (!data.id) {
    throw new Error('Test feature data must have an id')
  }
  return new SimpleFeature({ id: `${data.id}-unique`, data })
}

function sessionWithAliases(aliases: Record<string, string>) {
  return {
    assemblyManager: {
      get: () => ({
        getCanonicalRefName2: (refName: string) => aliases[refName] ?? refName,
        getGeneticCodeId: () => 1,
      }),
    },
  } as unknown as AbstractSessionModel
}

const mockSession = sessionWithAliases({})

const noSources = new Map<string, Feature>()

const noCircular = {
  regions: [],
  circularLengths: new Map<string, number>(),
  sourceRecords: noSources,
}

describe('GenBank export', () => {
  beforeEach(() => {
    jest.mocked(fetchSeq).mockClear()
  })

  it('can export a simple feature', async () => {
    const f = createFeature({
      id: 'gene1',
      refName: 'chr1',
      start: 100,
      end: 200,
      type: 'gene',
      name: 'gene_name',
      source: 'test_source',
      note: 'some note',
    })
    const result = await stringifyGBK({
      features: [f],
      assemblyName: 'testAssembly',
      session: mockSession,
      ...noCircular,
    })
    expect(result).toMatchSnapshot()
    expect(fetchSeq).toHaveBeenCalledTimes(1)
  })

  it('can export a feature with subfeatures (mRNA, CDS, exon)', async () => {
    const f = createFeature({
      id: 'gene2',
      refName: 'chr1',
      start: 1000,
      end: 2000,
      type: 'gene',
      subfeatures: [
        {
          id: 'mrna1',
          type: 'mRNA',
          start: 1000,
          end: 2000,
          subfeatures: [
            {
              id: 'exon1',
              type: 'exon',
              start: 1000,
              end: 1200,
            },
            {
              id: 'cds1',
              type: 'CDS',
              start: 1050,
              end: 1150,
            },
            {
              id: 'exon2',
              type: 'exon',
              start: 1800,
              end: 2000,
            },
            {
              id: 'cds2',
              type: 'CDS',
              start: 1850,
              end: 1950,
            },
          ],
        },
      ],
    })
    const result = await stringifyGBK({
      features: [f],
      assemblyName: 'testAssembly',
      session: mockSession,
      ...noCircular,
    })
    expect(result).toMatchSnapshot()
    expect(fetchSeq).toHaveBeenCalledTimes(1)
  })

  it('handles multiple top-level features', async () => {
    const f1 = createFeature({
      id: 'gene3',
      refName: 'chr1',
      start: 100,
      end: 200,
      type: 'gene',
    })
    const f2 = createFeature({
      id: 'gene4',
      refName: 'chr1',
      start: 300,
      end: 400,
      type: 'gene',
    })
    const result = await stringifyGBK({
      features: [f1, f2],
      assemblyName: 'testAssembly',
      session: mockSession,
      ...noCircular,
    })
    expect(result).toMatchSnapshot()
    expect(fetchSeq).toHaveBeenCalledTimes(1)
  })

  it('returns empty string for no features', async () => {
    const result = await stringifyGBK({
      features: [],
      assemblyName: 'testAssembly',
      session: mockSession,
      ...noCircular,
    })
    expect(result).toBe('')
    expect(fetchSeq).not.toHaveBeenCalled()
  })

  it('handles features on negative strand', async () => {
    const f = createFeature({
      id: 'gene5',
      refName: 'chr1',
      start: 500,
      end: 600,
      type: 'gene',
      strand: -1,
      subfeatures: [
        {
          id: 'mrna2',
          type: 'mRNA',
          start: 500,
          end: 600,
          strand: -1,
          subfeatures: [
            {
              id: 'cds3',
              type: 'CDS',
              start: 520,
              end: 580,
              strand: -1,
            },
          ],
        },
      ],
    })
    const result = await stringifyGBK({
      features: [f],
      assemblyName: 'testAssembly',
      session: mockSession,
      ...noCircular,
    })
    expect(result).toMatchSnapshot()
    expect(fetchSeq).toHaveBeenCalledTimes(1)
  })

  it('handles custom attributes', async () => {
    const f = createFeature({
      id: 'gene6',
      refName: 'chr1',
      start: 700,
      end: 800,
      type: 'gene',
      custom_tag: 'custom_value',
      another_tag: ['val1', 'val2'],
      empty_array: [],
      null_val: null,
      undef_val: undefined,
      complex_obj: { key: 'value' },
    })
    const result = await stringifyGBK({
      features: [f],
      assemblyName: 'testAssembly',
      session: mockSession,
      ...noCircular,
    })
    expect(result).toMatchSnapshot()
    expect(fetchSeq).toHaveBeenCalledTimes(1)
  })

  it('formats ORIGIN section with proper line breaks for long sequences', async () => {
    jest
      .mocked(fetchSeq)
      .mockImplementationOnce(
        async ({ start, end }: { start: number; end: number }) => {
          const bases = 'ACGT'
          let seq = ''
          for (let i = 0; i < end - start; i++) {
            seq += bases[i % 4]!
          }
          return seq
        },
      )

    const f = createFeature({
      id: 'gene7',
      refName: 'chr1',
      start: 0,
      end: 150,
      type: 'gene',
    })
    const result = await stringifyGBK({
      features: [f],
      assemblyName: 'testAssembly',
      session: mockSession,
      ...noCircular,
    })
    expect(result).toMatchSnapshot()
    // Verify ORIGIN section has multiple lines
    expect(result).toContain('ORIGIN')
    expect(result).toContain('        1 ')
    expect(result).toContain('       61 ')
    expect(result).toContain('      121 ')
  })

  it('handles single CDS without join() wrapper', async () => {
    const f = createFeature({
      id: 'gene8',
      refName: 'chr1',
      start: 100,
      end: 300,
      type: 'gene',
      subfeatures: [
        {
          id: 'mrna3',
          type: 'mRNA',
          start: 100,
          end: 300,
          subfeatures: [
            {
              id: 'cds_single',
              type: 'CDS',
              start: 120,
              end: 280,
            },
          ],
        },
      ],
    })
    const result = await stringifyGBK({
      features: [f],
      assemblyName: 'testAssembly',
      session: mockSession,
      ...noCircular,
    })
    expect(result).toMatchSnapshot()
    // Single CDS should not have join()
    expect(result).toContain('CDS             21..180')
    expect(result).not.toContain('join(21..180)')
  })

  it('gives a type with no feature key misc_feature, keeping the term', async () => {
    const f = createFeature({
      id: 'gene9',
      refName: 'chr1',
      start: 0,
      end: 100,
      type: 'very_long_feature_type_name',
    })
    const result = await stringifyGBK({
      features: [f],
      assemblyName: 'testAssembly',
      session: mockSession,
      ...noCircular,
    })
    expect(result).toMatchSnapshot()
    expect(result).toContain('     misc_feature    1..100')
    expect(result).toContain('/note="very_long_feature_type_name"')
  })

  it('handles features without explicit strand (defaults to positive)', async () => {
    const f = createFeature({
      id: 'gene10',
      refName: 'chr1',
      start: 0,
      end: 100,
      type: 'gene',
    })
    const result = await stringifyGBK({
      features: [f],
      assemblyName: 'testAssembly',
      session: mockSession,
      ...noCircular,
    })
    // Should not have complement() wrapper
    expect(result).toContain('gene            1..100')
    expect(result).not.toContain('complement')
  })

  it('handles mRNA with only exons (no CDS)', async () => {
    const f = createFeature({
      id: 'gene11',
      refName: 'chr1',
      start: 0,
      end: 500,
      type: 'gene',
      subfeatures: [
        {
          id: 'mrna4',
          type: 'mRNA',
          start: 0,
          end: 500,
          subfeatures: [
            {
              id: 'exon3',
              type: 'exon',
              start: 0,
              end: 100,
            },
            {
              id: 'exon4',
              type: 'exon',
              start: 400,
              end: 500,
            },
          ],
        },
      ],
    })
    const result = await stringifyGBK({
      features: [f],
      assemblyName: 'testAssembly',
      session: mockSession,
      ...noCircular,
    })
    expect(result).toMatchSnapshot()
    // Gene spans the whole locus; the mRNA is a spliced join of its exons
    expect(result).toContain('gene            1..500')
    expect(result).toContain('mRNA            join(1..100,401..500)')
    expect(result).not.toContain('CDS')
  })

  it('filters out null and undefined attribute values', async () => {
    const f = createFeature({
      id: 'gene12',
      refName: 'chr1',
      start: 0,
      end: 100,
      type: 'gene',
      valid_attr: 'valid_value',
      null_attr: null,
      undefined_attr: undefined,
    })
    const result = await stringifyGBK({
      features: [f],
      assemblyName: 'testAssembly',
      session: mockSession,
      ...noCircular,
    })
    expect(result).toContain('/valid_attr="valid_value"')
    expect(result).not.toContain('null_attr')
    expect(result).not.toContain('undefined_attr')
    expect(result).not.toContain('"null"')
    expect(result).not.toContain('"undefined"')
  })

  // GenBank cannot express a span crossing a reference sequence. Taking
  // min(start)/max(end) over every feature and labelling it with the first
  // one's refName described a stretch of sequence that does not exist, and
  // fetched an ORIGIN over it.
  it('writes one record per reference sequence', async () => {
    const result = await stringifyGBK({
      features: [
        createFeature({
          id: 'geneA',
          refName: 'ctgA',
          start: 100,
          end: 200,
          type: 'gene',
        }),
        createFeature({
          id: 'geneB',
          refName: 'ctgB',
          start: 500,
          end: 600,
          type: 'gene',
        }),
      ],
      assemblyName: 'volvox',
      session: mockSession,
      ...noCircular,
    })

    expect(result.split('\n').filter(l => l.startsWith('LOCUS'))).toHaveLength(
      2,
    )
    expect(result).toContain('ACCESSION   ctgA')
    expect(result).toContain('ACCESSION   ctgB')
    expect(
      jest
        .mocked(fetchSeq)
        .mock.calls.map(([{ refName, start, end }]) => [refName, start, end]),
    ).toEqual([
      ['ctgA', 100, 200],
      ['ctgB', 500, 600],
    ])
  })

  it('exports nothing for no features', async () => {
    expect(
      await stringifyGBK({
        features: [],
        assemblyName: 'volvox',
        session: mockSession,
        ...noCircular,
      }),
    ).toBe('')
  })

  // A positional parser reads the length out of columns 30-40, so nothing
  // before it may overflow its own field. The region string did: naming this
  // one after its refName is what keeps it inside 16 columns.
  it('keeps the LOCUS fields in their columns on a long refName', async () => {
    const result = await stringifyGBK({
      features: [
        createFeature({
          id: 'geneA',
          refName: 'NC_000017.11',
          start: 7668402,
          end: 7687550,
          type: 'gene',
        }),
      ],
      assemblyName: 'hg38',
      session: mockSession,
      ...noCircular,
    })

    const locus = result.split('\n')[0]!
    expect(locus.slice(0, 12)).toBe('LOCUS       ')
    expect(locus.slice(12, 28)).toBe('NC_000017.11    ')
    expect(locus.slice(29, 40)).toBe('      19148')
    expect(result).toContain(
      'DEFINITION  NC_000017.11:7668403..7687550 from hg38.',
    )
  })

  // The only writer that fetches anything. Dropping the pair left closing the
  // dialog with a whole-gene sequence read still running, and its download
  // unnamed while it ran.
  it('carries the signal and a status slot into the ORIGIN fetch', async () => {
    const { signal } = new AbortController()
    const statusCallback = jest.fn()
    await stringifyGBK({
      features: [
        createFeature({
          id: 'geneA',
          refName: 'ctgA',
          start: 100,
          end: 200,
          type: 'gene',
        }),
      ],
      assemblyName: 'volvox',
      session: mockSession,
      ...noCircular,
      signal,
      statusCallback,
    })

    const [arg] = jest.mocked(fetchSeq).mock.calls[0]!
    expect(arg.signal).toBe(signal)
    arg.statusCallback?.('Downloading sequence')
    expect(statusCallback).toHaveBeenCalledWith('Downloading sequence')
  })
})

describe('formatFeatWithSubfeatures', () => {
  it('formats a simple feature correctly', () => {
    const f = new SimpleFeature({
      id: 'test-unique',
      data: {
        id: 'test_feat',
        type: 'gene',
        start: 100,
        end: 200,
        strand: 1,
      },
    })
    const result = formatFeatWithSubfeatures({ feature: f, minPos: 100 })
    expect(result).toContain('gene            1..100')
    expect(result).toContain('/label="test_feat"')
  })

  it('formats negative strand feature with complement', () => {
    const f = new SimpleFeature({
      id: 'test-unique',
      data: {
        id: 'test_feat',
        type: 'gene',
        start: 100,
        end: 200,
        strand: -1,
      },
    })
    const result = formatFeatWithSubfeatures({ feature: f, minPos: 100 })
    expect(result).toContain('complement(1..100)')
  })

  it('sorts CDS segments by position', () => {
    const f = new SimpleFeature({
      id: 'test-unique',
      data: {
        id: 'gene_unsorted',
        type: 'gene',
        start: 0,
        end: 1000,
        subfeatures: [
          {
            id: 'mrna_unsorted',
            type: 'mRNA',
            start: 0,
            end: 1000,
            subfeatures: [
              // CDS segments intentionally out of order
              {
                id: 'cds_c',
                type: 'CDS',
                start: 700,
                end: 900,
              },
              {
                id: 'cds_a',
                type: 'CDS',
                start: 100,
                end: 200,
              },
              {
                id: 'cds_b',
                type: 'CDS',
                start: 400,
                end: 500,
              },
            ],
          },
        ],
      },
    })
    const result = formatFeatWithSubfeatures({ feature: f, minPos: 0 })
    // CDS should be sorted: 101..200, 401..500, 701..900
    expect(result).toContain('join(101..200,401..500,701..900)')
  })

  it('handles nested subfeatures recursively', () => {
    const f = new SimpleFeature({
      id: 'test-unique',
      data: {
        id: 'gene_nested',
        type: 'gene',
        start: 0,
        end: 1000,
        subfeatures: [
          {
            id: 'mrna_nested',
            type: 'mRNA',
            start: 0,
            end: 1000,
            subfeatures: [
              {
                id: 'utr5',
                type: 'five_prime_UTR',
                start: 0,
                end: 100,
              },
              {
                id: 'cds_a',
                type: 'CDS',
                start: 100,
                end: 400,
              },
              {
                id: 'cds_b',
                type: 'CDS',
                start: 600,
                end: 900,
              },
              {
                id: 'utr3',
                type: 'three_prime_UTR',
                start: 900,
                end: 1000,
              },
            ],
          },
        ],
      },
    })
    const result = formatFeatWithSubfeatures({ feature: f, minPos: 0 })
    expect(result).toContain('gene            1..1000')
    expect(result).toContain('mRNA            join(1..400,601..1000)')
    expect(result).toContain('CDS             join(101..400,601..900)')
    expect(result).toContain("5'UTR           1..100")
    expect(result).toContain("3'UTR           901..1000")
  })
})

// The key column holds one of a closed list, so a SO term is not a key by being
// a type. Everything below went out under a key no reader recognizes, and the
// snapshots could not see it because an unknown key parses fine and just draws
// as nothing in particular.
describe('INSDC feature keys', () => {
  it.each([
    ['gene', 'gene'],
    ['mRNA', 'mRNA'],
    ['CDS', 'CDS'],
    ['exon', 'exon'],
    ['five_prime_UTR', "5'UTR"],
    ['three_prime_UTR', "3'UTR"],
    // what SnapGene draws a primer for; in-silico PCR footprints come in as
    // `primer` and drew as nothing
    ['primer', 'primer_bind'],
    ['transcript', 'mRNA'],
    ['promoter', 'regulatory'],
    ['guide_rna', 'misc_feature'],
    ['PAM', 'misc_feature'],
    ['motif', 'misc_feature'],
    ['PCR_product', 'misc_feature'],
    ['match', 'misc_feature'],
    ['match_part', 'misc_feature'],
  ])('%s is written as %s', (type, key) => {
    expect(insdcFeatureKey(type)).toBe(key)
  })

  it('never writes a key wider than the column', () => {
    for (const type of ['gene', 'misc_difference', 'transit_peptide', 'zzz']) {
      expect(insdcFeatureKey(type).length).toBeLessThanOrEqual(15)
    }
  })

  // /gene is the gene symbol. Threading it off any parent that happened to have
  // children labelled an hgPcr product `/gene="100 bp"` and a BLAT hit
  // `/gene="YourSeq 99.1%"`, which reads downstream as a gene of that name.
  it('does not give a non-gene parent a /gene symbol', () => {
    const product = createFeature({
      id: 'p1',
      refName: 'chr1',
      start: 800,
      end: 900,
      type: 'PCR_product',
      name: '100 bp',
      subfeatures: [
        {
          id: 'fwd',
          type: 'primer',
          start: 800,
          end: 820,
          name: 'forward primer',
        },
      ],
    })
    const result = formatFeatWithSubfeatures({ feature: product, minPos: 800 })
    expect(result).not.toContain('/gene=')
    expect(result).toContain('primer_bind')
    expect(result).toContain('/label="forward primer"')
  })

  it('still threads the symbol through a real gene group', () => {
    const gene = createFeature({
      id: 'g1',
      refName: 'chr1',
      start: 0,
      end: 100,
      type: 'gene',
      name: 'TP53',
      subfeatures: [{ id: 'm1', type: 'mRNA', start: 0, end: 100 }],
    })
    const result = formatFeatWithSubfeatures({ feature: gene, minPos: 0 })
    expect(result.match(/\/gene="TP53"/g)).toHaveLength(2)
  })

  // NCBI's GFF3 of a gene with no symbol: its Name repeats the locus_tag, and
  // its mRNA and CDS are named by accession
  it('writes no /gene for a gene named by its /locus_tag, and tags its parts', () => {
    const gene = createFeature({
      id: 'gene-XY_1',
      refName: 'chr1',
      start: 0,
      end: 100,
      type: 'gene',
      name: 'XY_1',
      locus_tag: 'XY_1',
      subfeatures: [
        {
          id: 'rna-XM_1.1',
          type: 'mRNA',
          name: 'XM_1.1',
          start: 0,
          end: 100,
          subfeatures: [
            {
              id: 'cds-XP_1.1',
              type: 'CDS',
              name: 'XP_1.1',
              start: 0,
              end: 99,
            },
          ],
        },
      ],
    })
    const result = formatFeatWithSubfeatures({ feature: gene, minPos: 0 })
    expect(result).not.toContain('/gene=')
    expect(result.match(/\/locus_tag="XY_1"/g)).toHaveLength(3)
  })

  it('spells ncRNA_class as INSDC does', () => {
    const result = formatFeatWithSubfeatures({
      feature: createFeature({
        id: 'n1',
        refName: 'chr1',
        start: 0,
        end: 100,
        type: 'ncRNA',
        ncrna_class: 'antisense_RNA',
      }),
      minPos: 0,
    })
    expect(result).toContain('/ncRNA_class="antisense_RNA"')
  })

  it.each([
    ['lnc_RNA', 'ncRNA', 'lncRNA'],
    ['lncRNA', 'ncRNA', 'lncRNA'],
    ['snoRNA', 'ncRNA', 'snoRNA'],
    ['primary_transcript', 'precursor_RNA', undefined],
  ])('writes a GFF3 %s as %s, of class %s', (type, key, ncrnaClass) => {
    const result = formatFeatWithSubfeatures({
      feature: createFeature({
        id: 'n1',
        refName: 'chr1',
        start: 0,
        end: 100,
        type,
      }),
      minPos: 0,
    })
    expect(result).toMatch(new RegExp(`^ {5}${key} `))
    expect(/\/ncRNA_class="(.*)"/.exec(result)?.[1]).toBe(ncrnaClass)
  })

  it('takes the symbol from /gene over a /label that names the feature', () => {
    const gene = createFeature({
      id: 'g1',
      refName: 'chr1',
      start: 0,
      end: 100,
      type: 'gene',
      name: 'AmpR',
      gene: 'bla',
      label: 'AmpR',
      subfeatures: [{ id: 'm1', type: 'mRNA', start: 0, end: 100 }],
    })
    const result = formatFeatWithSubfeatures({ feature: gene, minPos: 0 })
    expect(result.match(/\/gene="bla"/g)).toHaveLength(2)
    expect(result).not.toContain('/gene="AmpR"')
    expect(result).toContain('/label="AmpR"')
  })
})

// The LOCUS line is read positionally, so a field that moves one column makes a
// record no parser accepts — and the snapshots above cannot see it, because
// they pin the bytes we emit rather than the format they have to be in.
// Biopython refused all nine of them over a topology field written from 55
// instead of 56. These are the fixed slots the GenBank flat-file spec states,
// 1-based and inclusive, as every real NCBI record spells them.
const locusColumns = [
  [1, 5, 'LOCUS'],
  [6, 12, '       '],
  [29, 29, ' '],
  [41, 44, ' bp '],
  [45, 47, '   '],
  [55, 55, ' '],
  [64, 64, ' '],
  [68, 68, ' '],
] as const

describe('GenBank LOCUS line', () => {
  it('puts every fixed field in the column the spec names', async () => {
    const locus = (
      await stringifyGBK({
        features: [
          createFeature({
            id: 'gene1',
            refName: 'chr1',
            start: 100,
            end: 200,
            type: 'gene',
          }),
        ],
        assemblyName: 'testAssembly',
        session: mockSession,
        ...noCircular,
      })
    ).split('\n')[0]!

    expect(locus).toHaveLength(79)
    // paired with the column so a failure names which slot moved
    for (const [from, to, expected] of locusColumns) {
      expect([from, locus.slice(from - 1, to)]).toEqual([from, expected])
    }
    expect(locus.slice(12, 28).trimEnd()).toBe('chr1')
    expect(locus.slice(29, 40).trim()).toBe('100')
    expect(locus.slice(47, 54).trimEnd()).toBe('DNA')
    expect(locus.slice(55, 63).trimEnd()).toBe('linear')
    expect(locus.slice(68, 79)).toMatch(/^\d{2}-[A-Z]{3}-\d{4}$/)
  })
})

describe('GenBank export across a circular origin', () => {
  beforeEach(() => {
    jest.mocked(fetchSeq).mockClear()
  })

  const chrMGene = () =>
    createFeature({
      id: 'gene1',
      refName: 'chrM',
      start: 16000,
      end: 17169,
      strand: 1,
      type: 'gene',
      subfeatures: [
        {
          id: 'cds1',
          type: 'CDS',
          start: 16050,
          end: 16400,
          strand: 1,
          phase: 0,
        },
        {
          id: 'cds2',
          type: 'CDS',
          start: 16450,
          end: 17100,
          strand: 1,
          phase: 2,
        },
      ],
    })

  const wholeChrM = {
    regions: [{ assemblyName: 'hg38', refName: 'chrM', start: 0, end: 16569 }],
    circularLengths: new Map([['chrM', 16569]]),
    sourceRecords: noSources,
  }

  it('writes a whole circular sequence as one circular record, joining each span across the origin', async () => {
    const result = await stringifyGBK({
      ...wholeChrM,
      features: [chrMGene()],
      assemblyName: 'hg38',
      session: mockSession,
    })
    const locus = result.split('\n')[0]!
    expect(locus.slice(29, 40).trim()).toBe('16569')
    expect(locus.slice(55, 63).trimEnd()).toBe('circular')
    expect(result).toContain('source          1..16569')
    expect(result).toContain('gene            join(16001..16569,1..600)')
    expect(result).toContain(
      'CDS             join(16051..16400,16451..16569,1..531)',
    )
    expect(result.match(/^ {5}gene /gm)).toHaveLength(1)
    expect(
      jest.mocked(fetchSeq).mock.calls.map(([a]) => [a.start, a.end]),
    ).toEqual([[0, 16569]])
  })

  it.each([
    ['its source feature', [{ start: 0, end: 92721 }], []],
    [
      'the exported region alone',
      [],
      [{ assemblyName: 'b', refName: 'pO157', start: 0, end: 92721 }],
    ],
  ])(
    'writes a whole circular plasmid no feature crosses the origin of as circular, spanned by %s',
    async (_, wholeFeatures, regions) => {
      const result = await stringifyGBK({
        regions,
        circularLengths: new Map([['pO157', 92721]]),
        sourceRecords: noSources,
        features: [
          ...wholeFeatures.map(({ start, end }) =>
            createFeature({
              id: 'src',
              refName: 'pO157',
              start,
              end,
              type: 'region',
            }),
          ),
          createFeature({
            id: 'hlyA',
            refName: 'pO157',
            start: 20000,
            end: 22997,
            strand: 1,
            type: 'gene',
          }),
        ],
        assemblyName: 'b',
        session: mockSession,
      })
      const locus = result.split('\n')[0]!
      expect(locus.slice(29, 40).trim()).toBe('92721')
      expect(locus.slice(55, 63).trimEnd()).toBe('circular')
      expect(result).toContain('gene            20001..22997')
    },
  )

  it('writes a small window across the origin as a linear record over just that window', async () => {
    const length = 5_000_000
    const result = await stringifyGBK({
      regions: [
        {
          assemblyName: 'b',
          refName: 'chr',
          start: length - 1000,
          end: length,
        },
        { assemblyName: 'b', refName: 'chr', start: 0, end: 1000 },
      ],
      circularLengths: new Map([['chr', length]]),
      sourceRecords: noSources,
      features: [
        createFeature({
          id: 'head',
          refName: 'chr',
          start: 100,
          end: 300,
          type: 'gene',
        }),
        createFeature({
          id: 'crossing',
          refName: 'chr',
          start: length - 500,
          end: length + 400,
          type: 'gene',
        }),
      ],
      assemblyName: 'b',
      session: mockSession,
    })
    const locus = result.split('\n')[0]!
    expect(locus.slice(29, 40).trim()).toBe('2000')
    expect(locus.slice(55, 63).trimEnd()).toBe('linear')
    expect(result).toContain('DEFINITION  chr:4999001..5000000,1..1000 from b.')
    expect(result).toContain('gene            501..1400')
    expect(result).toContain('gene            1101..1300')
    expect(
      jest.mocked(fetchSeq).mock.calls.map(([a]) => [a.start, a.end]),
    ).toEqual([
      [length - 1000, length],
      [0, 1000],
    ])
  })

  it('finds the exported window when the file names the sequence by an alias', async () => {
    const length = 5_000_000
    const result = await stringifyGBK({
      regions: [
        {
          assemblyName: 'b',
          refName: 'chr',
          start: length - 1000,
          end: length,
        },
        { assemblyName: 'b', refName: 'chr', start: 0, end: 1000 },
      ],
      circularLengths: new Map([['NC_000001.1', length]]),
      sourceRecords: noSources,
      features: [
        createFeature({
          id: 'head',
          refName: 'NC_000001.1',
          start: 100,
          end: 300,
          type: 'gene',
        }),
        createFeature({
          id: 'crossing',
          refName: 'NC_000001.1',
          start: length - 500,
          end: length + 400,
          type: 'gene',
        }),
      ],
      assemblyName: 'b',
      session: sessionWithAliases({ 'NC_000001.1': 'chr' }),
    })
    expect(result.split('\n')[0]!.slice(29, 40).trim()).toBe('2000')
  })

  it('reads a feature past the end of a sequence the data does not declare circular as linear', async () => {
    const result = await stringifyGBK({
      ...noCircular,
      features: [chrMGene()],
      assemblyName: 'hg38',
      session: mockSession,
    })
    expect(result.split('\n')[0]!.slice(55, 63).trimEnd()).toBe('linear')
    expect(result).toContain('gene            1..1169')
    expect(
      jest.mocked(fetchSeq).mock.calls.map(([a]) => [a.start, a.end]),
    ).toEqual([[16000, 17169]])
  })

  it('writes a minus-strand transcript across the origin as the complement of the join', () => {
    const f = createFeature({
      id: 'mrnaB',
      refName: 'pTest',
      start: 949,
      end: 1150,
      strand: -1,
      type: 'mRNA',
      subfeatures: [
        { id: 'exB1', type: 'exon', start: 949, end: 980, strand: -1 },
        { id: 'exB2', type: 'exon', start: 990, end: 1150, strand: -1 },
      ],
    })
    expect(
      formatFeatWithSubfeatures({
        feature: f,
        minPos: 0,
        circularLength: 1000,
      }),
    ).toContain('mRNA            complement(join(950..980,991..1000,1..150))')
  })

  it('writes a span wholly past the origin from position 1', () => {
    const f = createFeature({
      id: 'mrnaC',
      refName: 'pTest',
      start: 949,
      end: 1150,
      strand: 1,
      type: 'mRNA',
      subfeatures: [
        { id: 'e1', type: 'exon', start: 949, end: 980 },
        { id: 'e2', type: 'exon', start: 1019, end: 1150 },
      ],
    })
    expect(
      formatFeatWithSubfeatures({
        feature: f,
        minPos: 0,
        circularLength: 1000,
      }),
    ).toContain('mRNA            join(950..980,20..150)')
  })

  it('keeps a record no feature crosses the origin of numbered from its first feature', async () => {
    const result = await stringifyGBK({
      ...wholeChrM,
      features: [
        chrMGene(),
        createFeature({
          id: 'gene2',
          refName: 'chr1',
          start: 100,
          end: 200,
          type: 'gene',
        }),
      ],
      assemblyName: 'hg38',
      session: mockSession,
    })
    const chr1Record = result
      .split(/^\/\/$/m)
      .find(record => record.includes('LOCUS       chr1'))
    expect(chr1Record).toContain('linear')
    expect(chr1Record).toContain('gene            1..100')
  })
})

describe('GenBank CDS reading frame', () => {
  const mrna = (strand: number) =>
    createFeature({
      id: 'mrna1',
      refName: 'chr1',
      start: 0,
      end: 1000,
      strand,
      type: 'mRNA',
      subfeatures: [
        { id: 'cds1', type: 'CDS', start: 100, end: 200, phase: 1 },
        { id: 'cds2', type: 'CDS', start: 700, end: 900, phase: 2 },
      ],
    })

  it('starts the codon count at the phase of the 5′-most CDS segment', () => {
    expect(
      formatFeatWithSubfeatures({ feature: mrna(1), minPos: 0 }),
    ).toContain('/codon_start=2')
    expect(
      formatFeatWithSubfeatures({ feature: mrna(-1), minPos: 0 }),
    ).toContain('/codon_start=3')
  })
})

describe('GenBank locations of a transcript', () => {
  type Row = [type: string, start: number, end: number]
  const locations = (
    rows: Row[],
    { strand = 1, circularLength, ...more }: Record<string, any> = {},
  ) =>
    formatFeatWithSubfeatures({
      feature: createFeature({
        id: 'tx',
        refName: 'chr1',
        type: 'mRNA',
        start: 0,
        end: 300,
        strand,
        subfeatures: rows.map(([type, start, end]) => ({ type, start, end })),
        ...more,
      }),
      minPos: 0,
      circularLength,
      genomeLength: circularLength,
    })
      .split('\n')
      .filter(line => /^ {5}(mRNA|CDS|gene) /.test(line))
      .map(line => line.trim().split(/\s+/))

  const bed12: Row[] = [
    ['five_prime_UTR', 0, 20],
    ['five_prime_UTR', 50, 60],
    ['CDS', 60, 100],
    ['CDS', 200, 230],
    ['three_prime_UTR', 230, 300],
  ]

  it('joins the exons a transcript of CDS and UTR rows implies', () => {
    expect(locations(bed12)).toEqual([
      ['mRNA', 'join(1..20,51..100,201..300)'],
      ['CDS', 'join(61..100,201..230)'],
    ])
    expect(locations(bed12, { strand: -1 })).toEqual([
      ['mRNA', 'complement(join(1..20,51..100,201..300))'],
      ['CDS', 'complement(join(61..100,201..230))'],
    ])
  })

  it('keeps the open ends of one marked partial', () => {
    expect(
      locations(bed12, { start_range: '.,1', end_range: '300,.' })[0],
    ).toEqual(['mRNA', 'join(<1..20,51..100,201..>300)'])
  })

  it('carries one across a circular origin', () => {
    expect(locations(bed12, { circularLength: 220 })).toEqual([
      ['mRNA', 'join(1..20,51..100,201..220,1..80)'],
      ['CDS', 'join(61..100,201..220,1..10)'],
    ])
  })

  it('leaves a gene holding CDS rows and no transcript one span', () => {
    expect(
      locations(
        [
          ['CDS', 60, 100],
          ['CDS', 200, 230],
        ],
        { type: 'gene' },
      ),
    ).toEqual([
      ['gene', '1..300'],
      ['CDS', 'join(61..100,201..230)'],
    ])
  })

  it("counts a GTF's stop codon as coding", () => {
    const exons: Row[] = [
      ['exon', 0, 100],
      ['exon', 200, 300],
    ]
    expect(
      locations([
        ...exons,
        ['CDS', 60, 100],
        ['CDS', 200, 230],
        ['stop_codon', 230, 233],
      ])[1],
    ).toEqual(['CDS', 'join(61..100,201..233)'])
    expect(
      locations(
        [...exons, ['CDS', 200, 230], ['CDS', 63, 100], ['stop_codon', 60, 63]],
        { strand: -1 },
      )[1],
    ).toEqual(['CDS', 'complement(join(61..100,201..230))'])
    expect(
      locations([
        ...exons,
        ['CDS', 60, 98],
        ['stop_codon', 98, 100],
        ['stop_codon', 200, 201],
      ])[1],
    ).toEqual(['CDS', 'join(61..100,201..201)'])
  })

  it('joins the mRNA over the base a +1 frameshift skips, and keeps it out of the CDS', () => {
    expect(
      locations([
        ['CDS', 0, 150],
        ['CDS', 151, 300],
      ]),
    ).toEqual([
      ['mRNA', '1..300'],
      ['CDS', 'join(1..150,152..300)'],
    ])
  })

  it('keeps the two frames of a -1 frameshift apart in the CDS and joined in the mRNA', () => {
    expect(
      locations([
        ['five_prime_UTR', 0, 20],
        ['CDS', 20, 155],
        ['CDS', 154, 280],
        ['three_prime_UTR', 280, 300],
      ]),
    ).toEqual([
      ['mRNA', '1..300'],
      ['CDS', 'join(21..155,155..280)'],
    ])
  })
})

describe('GenBank CDS label', () => {
  const geneWithCDS = (cds: Record<string, unknown>) =>
    createFeature({
      id: 'gene-1',
      name: 'TP53',
      refName: 'chr1',
      start: 0,
      end: 300,
      strand: 1,
      type: 'gene',
      subfeatures: [{ id: 'cds-1', type: 'CDS', start: 0, end: 300, ...cds }],
    })
  const cdsLines = (cds: Record<string, unknown>) => {
    const lines = formatFeatWithSubfeatures({
      feature: geneWithCDS(cds),
      minPos: 0,
    })
      .split('\n')
      .map(line => line.trim())
    return lines.slice(lines.findIndex(line => line.startsWith('CDS')))
  }

  it('labels a CDS named by its protein accession with the gene symbol', () => {
    expect(cdsLines({ name: 'NP_000537.3' })).toContain('/label="TP53"')
  })

  it('keeps a /label the file wrote on the CDS', () => {
    expect(cdsLines({ name: 'p53', label: 'p53 protein' })).toContain(
      '/label="p53 protein"',
    )
  })
})

describe('GenBank qualifier values', () => {
  // the shape GenBank import gives a Prokka CDS with no gene above it
  it('repeats a repeated qualifier, writes numbers bare, a flag with no value and EC_number in capitals', () => {
    const cds = createFeature({
      id: 'SAKAI_05417',
      name: 'lsoB',
      refName: 'pOSAK1',
      start: 970,
      end: 1351,
      strand: -1,
      type: 'CDS',
      gene: 'lsoB',
      inference: [
        'ab initio prediction:Prodigal:v2.6',
        'similar to AA sequence:UniProtKB:Q7DKW4',
      ],
      ec_number: '3.2.2.22',
      codon_start: '1',
      transl_table: '11',
      pseudo: 'true',
    })
    const lines = formatFeatWithSubfeatures({ feature: cds, minPos: 0 })
      .split('\n')
      .map(line => line.trim())
    expect(lines.slice(3)).toEqual([
      '/inference="ab initio prediction:Prodigal:v2.6"',
      '/inference="similar to AA sequence:UniProtKB:Q7DKW4"',
      '/EC_number="3.2.2.22"',
      '/codon_start=1',
      '/transl_table=11',
      '/pseudo',
    ])
  })
})

describe('GenBank CDS qualifiers', () => {
  // the shape GenBank import gives a CDS under a gene: every piece carries the
  // CDS's qualifiers, /gene and /codon_start among them
  const qualifiers = {
    name: 'lacZ',
    gene: 'lacZ',
    label: 'lacZ',
    codon_start: '1',
    product: 'beta-galactosidase',
    protein_id: 'AAA24053.1',
    transl_except: '(pos:1..3,aa:Met)',
    translation: 'MTMITDSLAVVLQ',
  }
  const gene = createFeature({
    id: 'gene-lacZ',
    name: 'lacZ',
    refName: 'chr1',
    start: 0,
    end: 3075,
    strand: 1,
    type: 'gene',
    subfeatures: [
      {
        id: 'mrna-lacZ',
        type: 'mRNA',
        start: 0,
        end: 3075,
        subfeatures: [
          { id: 'exon-lacZ', type: 'exon', start: 0, end: 3075 },
          { ...qualifiers, id: 'cds-lacZ', type: 'CDS', start: 0, end: 3075 },
        ],
      },
    ],
  })

  it('writes the qualifiers of a CDS under a gene, each once', () => {
    const lines = formatFeatWithSubfeatures({ feature: gene, minPos: 0 })
      .split('\n')
      .map(line => line.trim())
    const cds = lines.slice(lines.findIndex(line => line.startsWith('CDS')))
    expect(cds).toEqual([
      'CDS             1..3075',
      '/gene="lacZ"',
      '/label="lacZ"',
      '/codon_start=1',
      '/product="beta-galactosidase"',
      '/protein_id="AAA24053.1"',
      '/transl_except=(pos:1..3,aa:Met)',
      `/translation="${qualifiers.translation}"`,
    ])
  })

  // the shape GenBank import gives a join() CDS with no gene to sit under
  it('writes a spliced CDS of its own as one join() line', () => {
    const rest = {
      product: qualifiers.product,
      protein_id: qualifiers.protein_id,
      transl_except: qualifiers.transl_except,
      translation: qualifiers.translation,
    }
    const own = { ...rest, name: 'AmpR', label: 'AmpR', note: 'whole CDS' }
    const cds = createFeature({
      ...own,
      id: 'cds-AmpR',
      refName: 'chr1',
      start: 0,
      end: 300,
      strand: 1,
      type: 'CDS',
      subfeatures: [
        { ...rest, id: 'p1', type: 'CDS', start: 0, end: 100, phase: 0 },
        { ...rest, id: 'p2', type: 'CDS', start: 200, end: 300, phase: 2 },
      ],
    })
    const lines = formatFeatWithSubfeatures({ feature: cds, minPos: 0 })
      .split('\n')
      .map(line => line.trim())
    expect(lines).toEqual([
      'CDS             join(1..100,201..300)',
      '/label="AmpR"',
      '/codon_start=1',
      '/product="beta-galactosidase"',
      '/protein_id="AAA24053.1"',
      '/transl_except=(pos:1..3,aa:Met)',
      `/translation="${qualifiers.translation}"`,
      '/note="whole CDS"',
    ])
  })
})
