import { IUPAC_BASES, iupacReadings } from './iupac.ts'
import { revlist } from './revlist.ts'

// NCBI translation tables (genetic codes), parsed from NCBI's authoritative
// gc.prt (ftp.ncbi.nlm.nih.gov/entrez/misc/data/gc.prt). Each table is kept in
// NCBI's compact form: `ncbieaa` gives the amino acid for each of the 64 codons
// in a fixed base order, and `sncbieaa` marks valid start codons with 'M'.
// Storing the raw strings keeps them auditable against NCBI rather than
// hand-transcribed 64-entry maps. Table 1 is the standard code; 2 = vertebrate
// mitochondrial, 11 = bacterial/archaeal/plastid, etc.
export interface NcbiGeneticCode {
  id: number
  name: string
  ncbieaa: string
  sncbieaa: string
}

export const ncbiGeneticCodes: NcbiGeneticCode[] = [
  {
    id: 1,
    name: 'Standard',
    ncbieaa: 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG',
    sncbieaa:
      '---M------**--*----M---------------M----------------------------',
  },
  {
    id: 2,
    name: 'Vertebrate Mitochondrial',
    ncbieaa: 'FFLLSSSSYY**CCWWLLLLPPPPHHQQRRRRIIMMTTTTNNKKSS**VVVVAAAADDEEGGGG',
    sncbieaa:
      '----------**--------------------MMMM----------**---M------------',
  },
  {
    id: 3,
    name: 'Yeast Mitochondrial',
    ncbieaa: 'FFLLSSSSYY**CCWWTTTTPPPPHHQQRRRRIIMMTTTTNNKKSSRRVVVVAAAADDEEGGGG',
    sncbieaa:
      '----------**----------------------MM---------------M------------',
  },
  {
    id: 4,
    name: 'Mold Mitochondrial; Protozoan Mitochondrial; Coelenterate Mitochondrial; Mycoplasma; Spiroplasma',
    ncbieaa: 'FFLLSSSSYY**CCWWLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG',
    sncbieaa:
      '--MM------**-------M------------MMMM---------------M------------',
  },
  {
    id: 5,
    name: 'Invertebrate Mitochondrial',
    ncbieaa: 'FFLLSSSSYY**CCWWLLLLPPPPHHQQRRRRIIMMTTTTNNKKSSSSVVVVAAAADDEEGGGG',
    sncbieaa:
      '---M------**--------------------MMMM---------------M------------',
  },
  {
    id: 6,
    name: 'Ciliate Nuclear; Dasycladacean Nuclear; Hexamita Nuclear',
    ncbieaa: 'FFLLSSSSYYQQCC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG',
    sncbieaa:
      '--------------*--------------------M----------------------------',
  },
  {
    id: 9,
    name: 'Echinoderm Mitochondrial; Flatworm Mitochondrial',
    ncbieaa: 'FFLLSSSSYY**CCWWLLLLPPPPHHQQRRRRIIIMTTTTNNNKSSSSVVVVAAAADDEEGGGG',
    sncbieaa:
      '----------**-----------------------M---------------M------------',
  },
  {
    id: 10,
    name: 'Euplotid Nuclear',
    ncbieaa: 'FFLLSSSSYY**CCCWLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG',
    sncbieaa:
      '----------**-----------------------M----------------------------',
  },
  {
    id: 11,
    name: 'Bacterial, Archaeal and Plant Plastid',
    ncbieaa: 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG',
    sncbieaa:
      '---M------**--*----M------------MMMM---------------M------------',
  },
  {
    id: 12,
    name: 'Alternative Yeast Nuclear',
    ncbieaa: 'FFLLSSSSYY**CC*WLLLSPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG',
    sncbieaa:
      '----------**--*----M---------------M----------------------------',
  },
  {
    id: 13,
    name: 'Ascidian Mitochondrial',
    ncbieaa: 'FFLLSSSSYY**CCWWLLLLPPPPHHQQRRRRIIMMTTTTNNKKSSGGVVVVAAAADDEEGGGG',
    sncbieaa:
      '---M------**----------------------MM---------------M------------',
  },
  {
    id: 14,
    name: 'Alternative Flatworm Mitochondrial',
    ncbieaa: 'FFLLSSSSYYY*CCWWLLLLPPPPHHQQRRRRIIIMTTTTNNNKSSSSVVVVAAAADDEEGGGG',
    sncbieaa:
      '-----------*-----------------------M----------------------------',
  },
  {
    id: 15,
    name: 'Blepharisma Macronuclear',
    ncbieaa: 'FFLLSSSSYY*QCC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG',
    sncbieaa:
      '----------*---*--------------------M----------------------------',
  },
  {
    id: 16,
    name: 'Chlorophycean Mitochondrial',
    ncbieaa: 'FFLLSSSSYY*LCC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG',
    sncbieaa:
      '----------*---*--------------------M----------------------------',
  },
  {
    id: 21,
    name: 'Trematode Mitochondrial',
    ncbieaa: 'FFLLSSSSYY**CCWWLLLLPPPPHHQQRRRRIIMMTTTTNNNKSSSSVVVVAAAADDEEGGGG',
    sncbieaa:
      '----------**-----------------------M---------------M------------',
  },
  {
    id: 22,
    name: 'Scenedesmus obliquus Mitochondrial',
    ncbieaa: 'FFLLSS*SYY*LCC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG',
    sncbieaa:
      '------*---*---*--------------------M----------------------------',
  },
  {
    id: 23,
    name: 'Thraustochytrium Mitochondrial',
    ncbieaa: 'FF*LSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG',
    sncbieaa:
      '--*-------**--*-----------------M--M---------------M------------',
  },
  {
    id: 24,
    name: 'Rhabdopleuridae Mitochondrial',
    ncbieaa: 'FFLLSSSSYY**CCWWLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSSKVVVVAAAADDEEGGGG',
    sncbieaa:
      '---M------**-------M---------------M---------------M------------',
  },
  {
    id: 25,
    name: 'Candidate Division SR1 and Gracilibacteria',
    ncbieaa: 'FFLLSSSSYY**CCGWLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG',
    sncbieaa:
      '---M------**-----------------------M---------------M------------',
  },
  {
    id: 26,
    name: 'Pachysolen tannophilus Nuclear',
    ncbieaa: 'FFLLSSSSYY**CC*WLLLAPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG',
    sncbieaa:
      '----------**--*----M---------------M----------------------------',
  },
  {
    id: 27,
    name: 'Karyorelict Nuclear',
    ncbieaa: 'FFLLSSSSYYQQCCWWLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG',
    sncbieaa:
      '--------------*--------------------M----------------------------',
  },
  {
    id: 28,
    name: 'Condylostoma Nuclear',
    ncbieaa: 'FFLLSSSSYYQQCCWWLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG',
    sncbieaa:
      '----------**--*--------------------M----------------------------',
  },
  {
    id: 29,
    name: 'Mesodinium Nuclear',
    ncbieaa: 'FFLLSSSSYYYYCC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG',
    sncbieaa:
      '--------------*--------------------M----------------------------',
  },
  {
    id: 30,
    name: 'Peritrich Nuclear',
    ncbieaa: 'FFLLSSSSYYEECC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG',
    sncbieaa:
      '--------------*--------------------M----------------------------',
  },
  {
    id: 31,
    name: 'Blastocrithidia Nuclear',
    ncbieaa: 'FFLLSSSSYYEECCWWLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG',
    sncbieaa:
      '----------**-----------------------M----------------------------',
  },
  {
    id: 32,
    name: 'Balanophoraceae Plastid',
    ncbieaa: 'FFLLSSSSYY*WCC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG',
    sncbieaa:
      '---M------*---*----M------------MMMM---------------M------------',
  },
  {
    id: 33,
    name: 'Cephalodiscidae Mitochondrial',
    ncbieaa: 'FFLLSSSSYYY*CCWWLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSSKVVVVAAAADDEEGGGG',
    sncbieaa:
      '---M-------*-------M---------------M---------------M------------',
  },
]

// The codon order shared by every NCBI table — the Base1/Base2/Base3 comment
// rows in gc.prt. codon i = BASE1[i] + BASE2[i] + BASE3[i].
const BASE1 = 'TTTTTTTTTTTTTTTTCCCCCCCCCCCCCCCCAAAAAAAAAAAAAAAAGGGGGGGGGGGGGGGG'
const BASE2 = 'TTTTCCCCAAAAGGGGTTTTCCCCAAAAGGGGTTTTCCCCAAAAGGGGTTTTCCCCAAAAGGGG'
const BASE3 = 'TCAGTCAGTCAGTCAGTCAGTCAGTCAGTCAGTCAGTCAGTCAGTCAGTCAGTCAGTCAGTCAG'

export interface GeneticCode {
  id: number
  name: string
  // case-insensitive codon -> amino acid letter, '*' for a stop codon
  codonTable: Record<string, string>
  // valid start codons (uppercase). An alternative initiator such as GTG codes
  // its normal residue internally but translates as M at the start of a CDS.
  starts: string[]
}

// Parses a GFF/GenBank `transl_table` attribute value into an NCBI table id. The
// GFF adapter yields a string (or an array if the attribute repeated), so this
// normalizes both; returns undefined for a missing or non-positive-integer value
// so callers fall back to their default code.
export function parseTranslTable(value: unknown): number | undefined {
  const raw = Array.isArray(value) ? value[0] : value
  const n = Number(raw)
  return Number.isInteger(n) && n > 0 ? n : undefined
}

// A single `transl_except` exception in 0-based half-open genomic coordinates.
// `aa` is the amino acid that overrides the normal codon translation at this
// position: '*' for a polyA-completed stop (TERM), 'U' for selenocysteine (Sec),
// 'O' for pyrrolysine (Pyl), or another IUPAC 1-letter code for other cases.
export interface TranslExcept {
  start: number
  end: number
  aa: string
}

// The INSDC `transl_except`/`anticodon` `aa:` vocabulary mapped to 1-letter
// codes (https://www.ddbj.nig.ac.jp/ddbj/code-e.html); any unrecognized value
// passes through unchanged (so a code already given as a 1-letter IUPAC symbol
// survives). NCBI spells the substituted residue with its 3-letter name — e.g.
// `aa:Leu` for a CUG initiator (PTEN-L) or `aa:Sec` for selenocysteine — and
// EVERY entry below must collapse to a single character: a multi-character value
// landing in the protein string lengthens it and frame-shifts every downstream
// residue index. TERM is a stop; OTHER is an unspecified residue (X, used when a
// genomic stop is thought erroneous in a model RefSeq); Asx/Glx/Xle/Xaa are the
// IUPAC ambiguity codes; the rest are the 20 standard residues plus Sec/Pyl.
const translExceptAa: Record<string, string> = {
  TERM: '*',
  OTHER: 'X',
  Ala: 'A',
  Arg: 'R',
  Asn: 'N',
  Asp: 'D',
  Cys: 'C',
  Gln: 'Q',
  Glu: 'E',
  Gly: 'G',
  His: 'H',
  Ile: 'I',
  Leu: 'L',
  Lys: 'K',
  Met: 'M',
  Phe: 'F',
  Pro: 'P',
  Ser: 'S',
  Thr: 'T',
  Trp: 'W',
  Tyr: 'Y',
  Val: 'V',
  Sec: 'U',
  Pyl: 'O',
  Asx: 'B',
  Glx: 'Z',
  Xle: 'J',
  Xaa: 'X',
}

/**
 * INSDC's `/transl_except`, a codon read as an amino acid other than the
 * genetic code's: `(pos:<location>,aa:<amino acid>)`. The location is a base
 * range, a single base (a partial stop codon), a `join` of locations on one
 * strand (a codon split by an intron), or any of these inside `complement`. A
 * `<` or `>`
 * marks a partial end and is dropped, as is the contig accession NCBI's
 * genomic GFF3 prefixes coordinates with
 * (`complement(NC_000003.11:49395565..49395567)`).
 */
export interface TranslExceptSite {
  /** 1-based, inclusive, in the order the location lists them */
  ranges: { start: number; end: number }[]
  strand: 1 | -1
  aa: string
}

const rangePattern = /^[<>]?(\d+)(?:\.\.[<>]?(\d+))?$/

function parseRange(text: string) {
  const match = rangePattern.exec(text)
  const start = Number(match?.[1])
  const end = match?.[2] === undefined ? start : Number(match[2])
  return match && start <= end ? { start, end } : undefined
}

function splitTopLevel(text: string) {
  const parts = ['']
  let depth = 0
  for (const ch of text) {
    depth += ch === '(' ? 1 : ch === ')' ? -1 : 0
    if (ch === ',' && depth === 0) {
      parts.push('')
    } else {
      parts[parts.length - 1] += ch
    }
  }
  return parts
}

type Location = Pick<TranslExceptSite, 'ranges' | 'strand'>

function parseJoin(text: string) {
  const items = splitTopLevel(text).map(parseLocation)
  const parsed = items.flatMap(item => (item ? [item] : []))
  const strands = new Set(parsed.map(item => item.strand))
  const [strand] = strands
  return strand && parsed.length === items.length && strands.size === 1
    ? { ranges: parsed.flatMap(item => item.ranges), strand }
    : undefined
}

function parseLocation(text: string): Location | undefined {
  const complement = /^complement\((.+)\)$/.exec(text)
  const join = /^join\((.+)\)$/.exec(text)
  const inner = complement ? parseLocation(complement[1]!) : undefined
  const range = complement || join ? undefined : parseRange(text)
  return complement
    ? inner && { ...inner, strand: inner.strand === 1 ? -1 : 1 }
    : join
      ? parseJoin(join[1]!)
      : range && { ranges: [range], strand: 1 }
}

// The location is bounded so a value missing its `,aa:` cannot make the lazy
// scan run to the end of the string from every `(pos:`, quadratic in length.
const sitePattern = /\(pos:(.{1,500}?),\s*aa:([^)]+)\)/g

function readSites(value: unknown) {
  const text = (Array.isArray(value) ? value.join(',') : String(value)).trim()
  const matches = [...text.matchAll(sitePattern)]
  const leftover = text.replaceAll(sitePattern, '').replaceAll(/[\s,]/g, '')
  return {
    sites: matches.map(([, pos, aa]) => {
      const location = parseLocation(
        pos!.replaceAll(/\s/g, '').replaceAll(/[A-Za-z_][\w.]*:/g, ''),
      )
      return location ? { ...location, aa: aa!.trim() } : undefined
    }),
    whole: matches.length > 0 && leftover === '',
  }
}

/**
 * Every exception a `transl_except` value states, or undefined when any part
 * of it does not read as one. A GFF3 attribute holding an unescaped comma
 * arrives split into an array, so the parts are joined back first.
 */
export function parseTranslExceptSites(value: unknown) {
  const { sites, whole } = readSites(value)
  const parsed = sites.flatMap(site => (site ? [site] : []))
  return whole && parsed.length === sites.length ? parsed : undefined
}

/**
 * The codons a `transl_except` value overrides, one per site that reads, as
 * 0-based half-open genomic intervals. The first range stands for the codon,
 * since every base of a split codon stitches to the same codon index; strand
 * is resolved by the caller. The amino acid is spliced into the protein as
 * is, so it is always one character, an unknown name reading as X.
 */
export function parseTranslExcept(value: unknown): TranslExcept[] {
  return readSites(value).sites.flatMap(site => {
    const first = site?.ranges[0]
    return site && first
      ? [
          {
            start: first.start - 1,
            end: first.end,
            aa:
              translExceptAa[site.aa] ?? (site.aa.length === 1 ? site.aa : 'X'),
          },
        ]
      : []
  })
}

// Converts a raw GFF `transl_except` attribute into the coordinate system
// `convertCodingSequenceToPeptides` expects: feature-relative, and reversed for
// minus-strand features so positions line up with the revcom'd CDS sequence.
// Shared by the protein detail view and the in-track peptide overlay so their
// coordinate handling can't drift. A feature read past the origin of a circular
// sequence `circularLength` long has an end past that length, and a site ahead of
// its start is on the far side of the origin.
export function relativizeTranslExcept({
  raw,
  featureStart,
  featureLength,
  strand,
  circularLength = 0,
}: {
  raw: unknown
  featureStart: number
  featureLength: number
  strand?: number
  circularLength?: number
}): TranslExcept[] {
  const relative = parseTranslExcept(raw).map(e => {
    const shift = (e.start < featureStart ? circularLength : 0) - featureStart
    return { ...e, start: e.start + shift, end: e.end + shift }
  })
  return strand === -1 ? revlist(relative, featureLength) : relative
}

// codon i = BASE1[i] + BASE2[i] + BASE3[i]
const CODONS = Array.from(
  { length: 64 },
  (_, i) => BASE1[i]! + BASE2[i]! + BASE3[i]!,
)

const ncbiCodeById = new Map(ncbiGeneticCodes.map(t => [t.id, t]))

/**
 * Every IUPAC triplet `table` gives one value for, because each of the codons
 * it stands for gives that same value: leucine's `CTN` and `YTR`, arginine's
 * `MGR`, the third base of every fourfold-degenerate family. RefSeq writes
 * them, since the residue is known where the base is not, and a file that
 * resolved a codon is not drawn as a residue the reader has to look up. A
 * triplet whose readings disagree is left out, which is what makes it
 * ambiguous: `ATN` is isoleucine or methionine and belongs to neither.
 *
 * Read over a code's amino acids this gives its codon table, and over its start
 * codons the triplets that start a protein however they are read.
 */
function resolvedCodons(table: Record<string, string>) {
  const resolved: Record<string, string> = {}
  const codes = Object.keys(IUPAC_BASES)
  for (const a of codes) {
    for (const b of codes) {
      for (const c of codes) {
        const codon = a + b + c
        const [first, ...rest] = iupacReadings(codon).map(r => table[r])
        if (first !== undefined && rest.every(aa => aa === first)) {
          resolved[codon] = first
        }
      }
    }
  }
  return resolved
}

/**
 * Expand an uppercase codon -> amino acid map so every case combination of a
 * triplet ('atg', 'Atg', 'aTG', ...) resolves, which is what callers reading
 * raw sequence need, and so does every ambiguous codon that still names one
 * residue (`resolvedCodons`). The caller's own keys are kept whatever they
 * spell, since this is a published export and a caller may pass RNA codons or
 * a table of its own.
 */
export function generateCodonTable(table: Record<string, string>) {
  const tempCodonTable: Record<string, string> = {}
  const whole = { ...table, ...resolvedCodons(table) }
  for (const codon of Object.keys(whole)) {
    const aa = whole[codon]!
    const nucs: string[][] = []
    for (let i = 0; i < 3; i++) {
      const nuc = codon.charAt(i)
      nucs[i] = []
      nucs[i]![0] = nuc.toUpperCase()
      nucs[i]![1] = nuc.toLowerCase()
    }
    for (let i = 0; i < 2; i++) {
      const n0 = nucs[0]![i]!
      for (let j = 0; j < 2; j++) {
        const n1 = nucs[1]![j]!
        for (let k = 0; k < 2; k++) {
          const n2 = nucs[2]![k]!
          const triplet = n0 + n1 + n2
          tempCodonTable[triplet] = aa
        }
      }
    }
  }
  return tempCodonTable
}

// The uppercase-only codon -> amino acid map for a table, plus its start
// codons. `generateCodonTable` case-expands the map; this is the input to that.
function buildRawTable(id: number) {
  const def = ncbiCodeById.get(id)
  if (!def && id !== 1) {
    console.warn(
      `Unknown genetic code (transl_table=${id}); using standard code`,
    )
  }
  const {
    id: resolvedId,
    name,
    ncbieaa,
    sncbieaa,
  } = def ?? ncbiCodeById.get(1)!
  const table: Record<string, string> = {}
  const startTable: Record<string, string> = {}
  for (const [i, codon] of CODONS.entries()) {
    table[codon] = ncbieaa[i]!
    if (sncbieaa[i] === 'M') {
      startTable[codon] = 'M'
    }
  }
  // An ambiguous start codon reads as a start where every codon it stands for
  // is one: table 11's `ATH` is a start as ATT, ATC and ATA all are, and the
  // protein begins on the M the file deposits. Read from the same codons as
  // `table`, so the two cannot drift apart.
  return {
    id: resolvedId,
    name,
    table,
    starts: Object.keys(resolvedCodons(startTable)),
  }
}

function buildGeneticCode(id: number): GeneticCode {
  const { id: resolvedId, name, table, starts } = buildRawTable(id)
  return { id: resolvedId, name, codonTable: generateCodonTable(table), starts }
}

const geneticCodeCache = new Map<number, GeneticCode>()

// Resolves the codon map + start set for an NCBI translation-table id, falling
// back to the standard code (1) for an unrecognized id. Memoized: the result is
// immutable and there are only ~27 tables, so hot callers (the per-frame
// sequence-translation paint) reuse one expanded 64-codon table instead of
// rebuilding it.
export function getGeneticCode(id = 1): GeneticCode {
  let code = geneticCodeCache.get(id)
  if (!code) {
    code = buildGeneticCode(id)
    geneticCodeCache.set(id, code)
  }
  return code
}

/**
 * The standard genetic code's codon map, case-expanded. Callers that translate
 * without knowing (or caring about) a `transl_table` use this; anything reading
 * a feature's declared table should call {@link getGeneticCode} instead.
 *
 * Derived from NCBI table 1 rather than kept as its own literal: the two were
 * duplicated, and a hand-maintained 64-entry map is exactly the kind of thing
 * that drifts silently. Living here (rather than in `seqUtils`, where it used
 * to) is also what keeps the dependency one-way — `geneticCodes` needed
 * `generateCodonTable` from `seqUtils`, so defining this the other way round
 * made the two modules mutually dependent and the const load-order sensitive.
 */
export const codonTable = getGeneticCode(1).codonTable

/**
 * The standard genetic code as a raw uppercase map, i.e. the input
 * {@link generateCodonTable} case-expands into {@link codonTable}. Nothing in
 * this repo needs it — it stays exported because the `@jbrowse/core/util` barrel
 * is the runtime ABI external plugins link against, and jbrowse-plugin-protein3d
 * calls `generateCodonTable(defaultCodonTable)` itself. Dropping it turned that
 * into `Object.keys(undefined)` inside the published plugin, which surfaced as
 * "Could not launch protein view: TypeError".
 */
export const defaultCodonTable = buildRawTable(1).table
