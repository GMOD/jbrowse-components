import { translateStitchedCDS } from './convertCodingSequenceToPeptides.ts'
import {
  getGeneticCode,
  parseTranslTable,
  relativizeTranslExcept,
} from './geneticCodes.ts'
import { revlist } from './revlist.ts'
import { revcom, stitch } from './seqUtils.ts'
import { tagValues } from './tagValues.ts'
import {
  codingRows,
  featureType,
  getSubfeatures,
  isCDS,
  isExon,
  isSelenocysteine,
} from './transcriptGeometry.ts'

import type { TranslExcept } from './geneticCodes.ts'
import type { Feature } from './simpleFeature.ts'

export interface CdsSegment {
  start: number
  end: number
  phase: number
}

/** Whether a row carries GFF3's or GenBank's mark of trans-splicing */
export function statesTransSplicing(f: Feature) {
  return (
    f.get('trans_splicing') !== undefined ||
    /trans[-_ ]splicing/i.test(String(f.get('exception')))
  )
}

/**
 * Whether a transcript joins pieces transcribed apart, as chloroplast rps12 and
 * plant mitochondrial nad1, nad2 and nad5 do: holding an exon or CDS row on
 * another strand than the one the transcript reads on, or several rows of
 * either and a mark, which GFF3 and GTF write `exception=trans-splicing` and
 * GenBank `/trans_splicing`. The rows' genome order is then not their
 * transcription order, so neither the protein nor a position along the
 * transcript can be read off them.
 */
export function isTransSpliced(transcript: Feature) {
  const exons = getSubfeatures(transcript).filter(isExon)
  const cds = getSubfeatures(transcript).filter(isCDS)
  const readOn = transcript.get('strand') === -1 ? -1 : 1
  return (
    [...exons, ...cds].some(
      part => (part.get('strand') || readOn) !== readOn,
    ) ||
    ((exons.length > 1 || cds.length > 1) &&
      [transcript, cds[0]].some(f => f && statesTransSplicing(f)))
  )
}

/**
 * A transcript's CDS segments in genome coordinates, sorted and deduplicated,
 * the stop codon a GTF writes apart included (`codingRows`). A GFF3 file can
 * repeat a CDS row, and the duplicated bases would stitch into the translation
 * and frameshift the protein. A standalone polyprotein CDS carries cleavage
 * products rather than CDS children, so its own span is the one segment.
 */
export function transcriptCDS(transcript: Feature): CdsSegment[] {
  const seen = new Set<string>()
  const cds: CdsSegment[] = []
  const sorted = codingRows(transcript).toSorted(
    (a, b) => a.get('start') - b.get('start'),
  )
  for (const sub of sorted) {
    const start = sub.get('start')
    const end = sub.get('end')
    const key = `${start}-${end}`
    if (start < end && !seen.has(key)) {
      seen.add(key)
      cds.push({ start, end, phase: sub.get('phase') ?? 0 })
    }
  }
  if (cds.length === 0 && isCDS(transcript)) {
    const start = transcript.get('start')
    const end = transcript.get('end')
    if (start < end) {
      cds.push({ start, end, phase: transcript.get('phase') ?? 0 })
    }
  }
  return cds
}

/**
 * The genetic code a transcript translates with: a `transl_table` on it or on
 * its CDS, else the assembly's code for its contig, else undefined for the
 * standard code.
 */
export function transcriptGeneticCodeId(
  transcript: Feature,
  assemblyGeneticCodeId?: number,
) {
  const cds = getSubfeatures(transcript).find(isCDS)
  return (
    parseTranslTable(transcript.get('transl_table')) ??
    parseTranslTable(cds?.get('transl_table')) ??
    assemblyGeneticCodeId
  )
}

// selenocysteine rows, written as the `transl_except` NCBI would give
function selenocysteineRows(transcript: Feature) {
  const rows = getSubfeatures(transcript).filter(isSelenocysteine)
  return rows.length
    ? rows
        .map(f => `(pos:${f.get('start') + 1}..${f.get('end')},aa:Sec)`)
        .join(',')
    : undefined
}

/**
 * The codons a transcript's file says read as another residue: `transl_except`
 * (RefSeq's), read off the CDS by NCBI convention or the transcript itself, or
 * GENCODE's and Ensembl's selenocysteine rows. In the transcript-relative,
 * strand-corrected frame `translateTranscript` translates in.
 * `circularLength` as `translateTranscript` takes it.
 */
export function transcriptTranslExcept(
  transcript: Feature,
  circularLength?: number,
) {
  const cds = getSubfeatures(transcript).find(isCDS)
  const raw =
    transcript.get('transl_except') ??
    cds?.get('transl_except') ??
    selenocysteineRows(transcript)
  const start = transcript.get('start')
  return raw
    ? relativizeTranslExcept({
        raw,
        featureStart: start,
        featureLength: transcript.get('end') - start,
        strand: transcript.get('strand'),
        circularLength,
      })
    : undefined
}

function cutAt5Prime(feature: Feature) {
  const cut = feature.get('strand') === -1 ? 'end' : 'start'
  return feature.get('originCut') === cut
}

/**
 * Whether a feature's 5' end lies past where the feature begins: an adapter cut
 * it off at a circular origin (`originCut`), or NCBI's GFF3 puts a `.` in the
 * `start_range=.,N` of a plus-strand feature or the `end_range=N,.` of a
 * minus-strand one.
 */
function isOpenAt5Prime(feature: Feature) {
  const range = feature.get('strand') === -1 ? 'end_range' : 'start_range'
  return (
    cutAt5Prime(feature) || String(feature.get(range)).split(',').includes('.')
  )
}

// GenBank's signal and transit peptides begin their protein
function isNTerminal(feature: Feature) {
  return /^(sig|transit)_peptide$/i.test(featureType(feature))
}

/**
 * Whether a transcript's first coding base is known not to begin its start
 * codon, so its first codon reads as the residue it codes for: its 5'-most CDS
 * is open there, GENCODE or Ensembl tags it `cds_start_NF`, or the transcript
 * lost its 5' end at a circular origin, and its first CDS rows may be there. So
 * too for a piece read on its own: a mature peptide, or a CDS row its opener
 * marks `continuesCDS`, having others 5' of it.
 */
export function lacksStartCodon(transcript: Feature) {
  const rows = getSubfeatures(transcript)
    .filter(isCDS)
    .toSorted((a, b) => a.get('start') - b.get('start'))
  const first =
    (transcript.get('strand') === -1 ? rows.at(-1) : rows[0]) ?? transcript
  return (
    (!isCDS(first) && !isNTerminal(first)) ||
    first.get('continuesCDS') === true ||
    isOpenAt5Prime(first) ||
    cutAt5Prime(transcript) ||
    [transcript, first].some(f =>
      tagValues(f.get('tag')).includes('cds_start_NF'),
    )
  )
}

/**
 * A transcript's protein as JBrowse shows it: its CDS stitched in order, read
 * with its genetic code and, unless its start codon is missing, that code's
 * alternative initiators, with any `transl_except` applied. `seq` is the genome
 * under the transcript, its start to its end. Undefined for a transcript with
 * no CDS, or a trans-spliced one (`isTransSpliced`). `cds` and `translExcept`
 * are the transcript-relative, strand-corrected frame the protein was read in,
 * for a caller placing residues back on it. `circularLength` is the length of
 * the circular sequence whose origin the transcript runs past, `seq` then going
 * round it.
 */
export function translateTranscript({
  transcript,
  seq,
  assemblyGeneticCodeId,
  circularLength,
}: {
  transcript: Feature
  seq: string
  assemblyGeneticCodeId?: number
  circularLength?: number
}):
  | { protein: string; cds: CdsSegment[]; translExcept?: TranslExcept[] }
  | undefined {
  const start = transcript.get('start')
  const relative = transcriptCDS(transcript).map(c => ({
    ...c,
    start: c.start - start,
    end: c.end - start,
  }))
  if (relative.length === 0 || isTransSpliced(transcript)) {
    return undefined
  }
  const minus = transcript.get('strand') === -1
  const cds = minus ? revlist(relative, seq.length) : relative
  const translExcept = transcriptTranslExcept(transcript, circularLength)
  const { codonTable, starts } = getGeneticCode(
    transcriptGeneticCodeId(transcript, assemblyGeneticCodeId),
  )
  // Reverse-complementing the span instead costs its length per isoform: DMD's
  // 2.2Mb, thirty times over, to read 11kb of CDS.
  const forward = stitch(relative, seq)
  return {
    protein: translateStitchedCDS({
      cds,
      stitched: minus ? revcom(forward) : forward,
      codonTable,
      starts: lacksStartCodon(transcript) ? undefined : starts,
      translExcept,
    }),
    cds,
    translExcept,
  }
}
