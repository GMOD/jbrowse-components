import {
  isGeneLikeType,
  isGeneRowType,
  isSequenceMatchType,
} from './featureTypes.ts'

describe('isGeneLikeType', () => {
  it.each([
    'gene',
    'protein_coding_gene',
    'pseudogene',
    'ncRNA_gene',
    'V_gene_segment',
    'mRNA',
    'lnc_RNA',
    'tRNA',
    'transcript',
    'pseudogenic_transcript',
    'primary_transcript',
    'protein_coding_primary_transcript',
  ])('accepts %s', type => {
    expect(isGeneLikeType(type)).toBe(true)
  })

  it.each([
    'intergenic_region',
    'exon',
    'CDS',
    'mature_protein_region_of_CDS',
    'repeat_region',
    'match',
    'cDNA_match',
    'transcriptional_cis_regulatory_region',
    'transcription_start_site',
    'transcript_region',
    undefined,
  ])('refuses %s', type => {
    expect(isGeneLikeType(type)).toBe(false)
  })
})

describe('isGeneRowType', () => {
  it.each([
    ['gene', true],
    ['ncRNA_gene', true],
    ['pseudogene', true],
    ['V_gene_segment', true],
    ['mRNA', false],
    ['intergenic_region', false],
    [undefined, false],
  ])('%s is %s', (type, expected) => {
    expect(isGeneRowType(type)).toBe(expected)
  })
})

describe('isSequenceMatchType', () => {
  it.each([
    'match',
    'cDNA_match',
    'EST_match',
    'nucleotide_match',
    'protein_match',
    'translated_nucleotide_match',
    'expressed_sequence_match',
  ])('accepts %s', type => {
    expect(isSequenceMatchType(type)).toBe(true)
  })

  it.each(['match_part', 'mismatch', 'gene', 'mRNA', 'exon', undefined])(
    'refuses %s',
    type => {
      expect(isSequenceMatchType(type)).toBe(false)
    },
  )
})
