import {
  generateCodonTable,
  getGeneticCode,
  ncbiGeneticCodes,
  parseTranslTable,
  relativizeTranslExcept,
  codonTable,
} from './geneticCodes.ts'

describe('getGeneticCode', () => {
  // codonTable is now *defined* as table 1's, so this no longer guards drift
  // between two literals — it pins that the convenience export still resolves
  // the standard code and stays case-expanded.
  it('the standard codonTable export is table 1, case-expanded', () => {
    expect(codonTable).toBe(getGeneticCode(1).codonTable)
    expect(codonTable.ATG).toBe('M')
    expect(codonTable.atg).toBe('M')
    expect(codonTable.TGA).toBe('*')
  })

  it('defaults to the standard code', () => {
    expect(getGeneticCode().id).toBe(1)
    expect(getGeneticCode(1).name).toBe('Standard')
  })

  it('standard code: ATG=M, TGA=stop, ATA=I', () => {
    const { codonTable: t } = getGeneticCode(1)
    expect(t.ATG).toBe('M')
    expect(t.TGA).toBe('*')
    expect(t.ATA).toBe('I')
  })

  it('vertebrate mitochondrial (2): TGA=W, ATA=M, AGA/AGG=stop', () => {
    const { codonTable: t } = getGeneticCode(2)
    expect(t.TGA).toBe('W')
    expect(t.ATA).toBe('M')
    expect(t.AGA).toBe('*')
    expect(t.AGG).toBe('*')
  })

  it('bacterial (11): standard residues but alternative start codons', () => {
    const code = getGeneticCode(11)
    expect(code.codonTable.TGA).toBe('*')
    // GTG/TTG are valid initiators in bacteria
    expect(code.starts).toEqual(expect.arrayContaining(['ATG', 'GTG', 'TTG']))
  })

  it('is case-insensitive (soft-masked sequence)', () => {
    expect(getGeneticCode(2).codonTable.tga).toBe('W')
  })

  it('falls back to the standard code for an unknown id', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    expect(getGeneticCode(999).codonTable.TGA).toBe('*')
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('reads an ambiguous codon whose readings give one residue', () => {
    const { codonTable: t } = getGeneticCode(1)
    // RefSeq writes these, since the residue is known where the base is not
    expect([t.CTN, t.ctn, t.YTR, t.MGR, t.GGN, t.CGN]).toEqual([
      'L',
      'L',
      'L',
      'R',
      'G',
      'R',
    ])
    // a stop codon written ambiguously is a stop: TRA is TAA or TGA
    expect(t.TRA).toBe('*')
    // and these, whose readings disagree, stay unknown
    expect([t.ATN, t.TAN, t.NNN, t.TRG]).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ])
    // each table reads them its own way: TGA is tryptophan in table 2, so TGR
    // is one residue there and two under the standard code
    expect([getGeneticCode(2).codonTable.TGR, t.TGR]).toEqual(['W', undefined])
  })

  it('resolves a split codon family per table, not once for all of them', () => {
    // TAR is TAA or TAG. Both are glutamine in the ciliate code and both are
    // stops under the standard one, so it resolves in each; table 14 reads TAA
    // as tyrosine and TAG as a stop, so there it cannot.
    expect(getGeneticCode(6).codonTable.TAR).toBe('Q')
    expect(getGeneticCode(1).codonTable.TAR).toBe('*')
    expect(getGeneticCode(14).codonTable.TAR).toBeUndefined()
    // AGR is arginine under the standard code, a stop in table 2 and serine in
    // table 5
    expect([1, 2, 5].map(id => getGeneticCode(id).codonTable.AGR)).toEqual([
      'R',
      '*',
      'S',
    ])
  })

  it('reads an ambiguous start codon whose readings are all starts', () => {
    // table 11 starts on ATT, ATC, ATA and ATG, so ATH starts a protein
    // whichever base it holds and the file deposits its M
    expect(getGeneticCode(11).starts).toEqual(
      expect.arrayContaining(['ATH', 'ATY', 'ATW', 'ATM', 'ATG']),
    )
    // the standard code starts on ATG, TTG and CTG, so YTG is a start whichever
    // it is, and TTR is not, since TTA is no start
    expect(getGeneticCode(1).starts).toEqual(
      expect.arrayContaining(['ATG', 'YTG']),
    )
    expect(getGeneticCode(1).starts).not.toContain('TTR')
    // a start need not name a residue, which is why the two are read apart:
    // every base ATN stands for starts table 11, so the protein begins on M,
    // while as an inner codon it is isoleucine or methionine and reads as
    // neither
    expect(getGeneticCode(11).starts).toContain('ATN')
    expect(getGeneticCode(11).codonTable.ATN).toBeUndefined()
  })

  it('keeps a caller its own codons, whatever they spell', () => {
    // a published export: a caller may hand it RNA, or a table of its own, and
    // expanding the IUPAC codons must not drop what it passed
    const rna = generateCodonTable({ AUG: 'M', UUU: 'F' })
    expect([rna.AUG, rna.aug, rna.UUU]).toEqual(['M', 'M', 'F'])
    expect(generateCodonTable({ atg: 'M' }).ATG).toBe('M')
  })

  it('every NCBI table has 64-codon strings', () => {
    for (const t of ncbiGeneticCodes) {
      expect(t.ncbieaa).toHaveLength(64)
      expect(t.sncbieaa).toHaveLength(64)
      // 64 codons in eight cases apiece is 512, so past that is the ambiguous
      // codons the table also resolves
      expect(
        Object.keys(getGeneticCode(t.id).codonTable).length,
      ).toBeGreaterThan(512)
    }
  })
})

describe('parseTranslTable', () => {
  it('parses a string value from the GFF adapter', () => {
    expect(parseTranslTable('2')).toBe(2)
  })
  it('parses the first element of a repeated attribute', () => {
    expect(parseTranslTable(['11'])).toBe(11)
  })
  it('returns undefined for missing or invalid values', () => {
    expect(parseTranslTable(undefined)).toBeUndefined()
    expect(parseTranslTable('')).toBeUndefined()
    expect(parseTranslTable('abc')).toBeUndefined()
    expect(parseTranslTable('0')).toBeUndefined()
  })
})

describe('relativizeTranslExcept', () => {
  it('shifts forward-strand positions to feature-relative coords', () => {
    // absolute 1-based pos 107..109 -> 0-based half-open 106..109 -> minus the
    // feature start (100) -> 6..9
    expect(
      relativizeTranslExcept({
        raw: '(pos:107..109,aa:Sec)',
        featureStart: 100,
        featureLength: 30,
        strand: 1,
      }),
    ).toEqual([{ start: 6, end: 9, aa: 'U' }])
  })

  it('reverses minus-strand positions against the feature length', () => {
    // relative 6..9 reversed over length 30 -> 21..24
    expect(
      relativizeTranslExcept({
        raw: '(pos:107..109,aa:TERM)',
        featureStart: 100,
        featureLength: 30,
        strand: -1,
      }),
    ).toEqual([{ start: 21, end: 24, aa: '*' }])
  })

  it('strips NCBI complement() wrapper around minus-strand positions', () => {
    // genomic 1-based 107..109 inside complement() -> 0-based 106..109 -> minus
    // feature start (100) -> 6..9 -> reversed over length 30 -> 21..24
    expect(
      relativizeTranslExcept({
        raw: '(pos:complement(107..109),aa:Sec)',
        featureStart: 100,
        featureLength: 30,
        strand: -1,
      }),
    ).toEqual([{ start: 21, end: 24, aa: 'U' }])
  })

  it('strips an NCBI contig-accession prefix', () => {
    expect(
      relativizeTranslExcept({
        raw: '(pos:NC_000003.11:107..109,aa:Sec)',
        featureStart: 100,
        featureLength: 30,
        strand: 1,
      }),
    ).toEqual([{ start: 6, end: 9, aa: 'U' }])
  })

  it('reads a value GenBank wrapped after its comma', () => {
    expect(
      relativizeTranslExcept({
        raw: '(pos:107..109, aa:Sec)',
        featureStart: 100,
        featureLength: 30,
        strand: 1,
      }),
    ).toEqual([{ start: 6, end: 9, aa: 'U' }])
  })

  it('strips both complement() wrapper and accession prefix together', () => {
    expect(
      relativizeTranslExcept({
        raw: '(pos:complement(NC_000003.11:107..109),aa:Sec)',
        featureStart: 100,
        featureLength: 30,
        strand: -1,
      }),
    ).toEqual([{ start: 21, end: 24, aa: 'U' }])
  })

  it('takes the first range of a join() split codon', () => {
    // a codon split across an intron: only the first base/range is needed since
    // every base of a codon maps to the same codon index after stitching
    expect(
      relativizeTranslExcept({
        raw: '(pos:join(107..108,140),aa:Sec)',
        featureStart: 100,
        featureLength: 60,
        strand: 1,
      }),
    ).toEqual([{ start: 6, end: 8, aa: 'U' }])
  })

  it('does not mistake accession digits for coordinates', () => {
    // NC_000003.11 contains the digits 000003/11 which must not be read as a pos
    expect(
      relativizeTranslExcept({
        raw: '(pos:NC_000003.11:107..109,aa:Sec)',
        featureStart: 100,
        featureLength: 30,
        strand: 1,
      }),
    ).toEqual([{ start: 6, end: 9, aa: 'U' }])
  })

  it('maps a standard 3-letter residue name to its 1-letter code', () => {
    // NCBI spells a substituted residue with its 3-letter name, e.g. the CUG
    // initiator of PTEN-L (NM_001304717) is `aa:Leu`. A 3-letter code must
    // collapse to a single character or it lengthens the protein string and
    // frame-shifts every downstream residue index.
    expect(
      relativizeTranslExcept({
        raw: '(pos:107..109,aa:Leu)',
        featureStart: 100,
        featureLength: 30,
        strand: 1,
      }),
    ).toEqual([{ start: 6, end: 9, aa: 'L' }])
  })

  it('passes an already-1-letter code through unchanged', () => {
    expect(
      relativizeTranslExcept({
        raw: '(pos:107..109,aa:W)',
        featureStart: 100,
        featureLength: 30,
        strand: 1,
      }),
    ).toEqual([{ start: 6, end: 9, aa: 'W' }])
  })

  it('maps the IUPAC ambiguity codes to single letters', () => {
    // Asx/Glx/Xle/Xaa are multi-character names that must collapse to B/Z/J/X
    const at = (aa: string) =>
      relativizeTranslExcept({
        raw: `(pos:107..109,aa:${aa})`,
        featureStart: 100,
        featureLength: 30,
        strand: 1,
      })[0]!.aa
    expect(at('Asx')).toBe('B')
    expect(at('Glx')).toBe('Z')
    expect(at('Xle')).toBe('J')
    expect(at('Xaa')).toBe('X')
  })

  it('degrades an unknown multi-character code to X (never frame-shifts)', () => {
    expect(
      relativizeTranslExcept({
        raw: '(pos:107..109,aa:Zzz)',
        featureStart: 100,
        featureLength: 30,
        strand: 1,
      }),
    ).toEqual([{ start: 6, end: 9, aa: 'X' }])
  })
})
