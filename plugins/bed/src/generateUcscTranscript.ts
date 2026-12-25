import { copyExcept } from './copyExcept.ts'
import { toNumberList } from './numberColumns.ts'

import type { NumberListColumn } from './numberColumns.ts'
import type { MinimalFeature } from './types.ts'

interface UcscTranscriptCheck {
  thickStart?: number
  thickEnd?: number
  blockCount?: number
  strand?: number
}

interface ValidUcscTranscriptCheck {
  thickStart: number
  thickEnd: number
  blockCount: number
  strand: number
}

// type guard: narrows input fields to required when true
// strand===0 means unstranded — likely not a gene
//
// Blocks are what make a transcript, and UCSC's own format definition calls
// them exons. Thickness says whether the transcript CODES, which is a separate
// axis: an lncRNA, a spliced EST and any other 12-column feature with
// thickStart===thickEnd is a transcript by every structural measure, so it is
// not tested here. `generateUcscTranscript` reads the same equality to emit
// exons and no CDS.
//
// This does conflate a spliced alignment with a transcript, deliberately: a
// bigPsl track (`est`, `intronEst`, `mrna`, `xenoMrna`, IsoSeq) has an empty
// thick range too, so it promotes where the same alignment as GFF3
// `cDNA_match` does not. BED12 carries no column that separates one from an
// lncRNA, and the promotion stays honest without one — no CDS children, so the
// sequence panel withholds CDS and protein and HGVS stays `n.`, and the type
// is `transcript` rather than `mRNA`.
export function isUcscTranscript(
  input: UcscTranscriptCheck,
): input is ValidUcscTranscriptCheck {
  return (
    input.thickStart !== undefined &&
    input.thickEnd !== undefined &&
    input.blockCount !== undefined &&
    input.blockCount > 0 &&
    input.strand !== undefined &&
    input.strand !== 0
  )
}

interface Span {
  start: number
  end: number
}

// The UCSC frame of each coding span, both in genomic order. `known` is
// undefined where exonFrames gives none, and that span continues from its
// nearest neighbour in transcript order: counting from the CDS start is wrong
// for a transcript whose 5' end is incomplete, which starts out of frame.
function codingFrames(
  spans: Span[],
  strand: number,
  known: (number | undefined)[],
) {
  function inTranscriptOrder<T>(list: T[]) {
    return strand > 0 ? list : list.toReversed()
  }
  const widths = inTranscriptOrder(spans.map(s => s.end - s.start))
  const frames = inTranscriptOrder(known)
  const firstKnown = frames.findIndex(frame => frame !== undefined)
  const basesBefore = widths
    .slice(0, Math.max(firstKnown, 0))
    .reduce((a, b) => a + b, 0)
  let frame = ((((frames[firstKnown] ?? 0) - basesBefore) % 3) + 3) % 3
  const out: number[] = []
  for (const [i, width] of widths.entries()) {
    frame = frames[i] ?? frame
    out.push(frame)
    frame = (frame + width) % 3
  }
  return inTranscriptOrder(out)
}

// exonFrames' entry for each block makeBlocks kept, which leaves out a
// zero-length one. A list that does not match the blocks says nothing about
// which frame is whose, so it is not read.
function framesOfBlocks(
  exonFrames: number[] | undefined,
  blockSizes: number[] | undefined,
  blockCount: number,
) {
  const frames = blockSizes
    ? exonFrames?.filter((_, i) => blockSizes[i]! > 0)
    : exonFrames
  return frames?.length === blockCount ? frames : undefined
}

// convert UCSC exonFrames (0,1,2) to GFF phase: frame 0→0, frame 1→2, frame 2→1
// UCSC frame = bases from start of codon; GFF phase = bases to skip to reach next codon
// https://genome.ucsc.edu/FAQ/FAQformat.html#format1 (bigGenePred exonFrames)
// https://github.com/The-Sequence-Ontology/Specifications/blob/master/gff3.md (phase)
function frameToPhase(frame: number) {
  return (3 - frame) % 3
}

interface UcscTranscriptInput {
  uniqueId: string
  strand: number
  thickStart: number
  thickEnd: number
  refName: string
  start: number
  end: number
  subfeatures: MinimalFeature[]
  [key: string]: unknown
}

interface UcscTranscriptOutput extends MinimalFeature {
  uniqueId: string
  strand: number
  type: 'mRNA' | 'transcript'
  refName: string
  start: number
  end: number
  subfeatures: MinimalFeature[]
  [key: string]: unknown
}

const TRANSCRIPT_OWN = new Set([
  'strand',
  'uniqueId',
  'start',
  'end',
  'thickStart',
  'thickEnd',
  'refName',
  'subfeatures',
  'chrom',
  'chromStart',
  'chromEnd',
  'chromStarts',
  'blockStarts',
  'blockSizes',
  'blockCount',
])

export function generateUcscTranscript(
  data: UcscTranscriptInput,
): UcscTranscriptOutput {
  const {
    strand,
    uniqueId,
    start,
    end,
    thickStart,
    thickEnd,
    refName,
    subfeatures: oldSubfeatures,
  } = data
  const rest = copyExcept(data, TRANSCRIPT_OWN)

  // exonFrames from bigGenePred - the @gmod/bed parser returns it in genomic order.
  // _exonFrames fallback supports BED files that use the underscore-prefixed column
  // name, which the parser leaves as raw text because it is not a standard column.
  const exonFrames = toNumberList(
    (rest.exonFrames ?? rest._exonFrames) as NumberListColumn | undefined,
  )

  const blocks = oldSubfeatures.filter(child => child.type === 'block')
  const blockFrames = framesOfBlocks(
    exonFrames,
    toNumberList(data.blockSizes as NumberListColumn | undefined),
    blocks.length,
  )
  // paired before the sort, so a frame stays with its block
  const feats = blocks
    .map((block, i) => ({ block, frame: blockFrames?.[i] }))
    .sort((a, b) => a.block.start - b.block.start)

  const fiveUTR = strand > 0 ? 'five_prime_UTR' : 'three_prime_UTR'
  const threeUTR = strand > 0 ? 'three_prime_UTR' : 'five_prime_UTR'

  // thickStart===thickEnd is UCSC for no coding region, and the block walk
  // below cannot express that: a thick point inside a block would emit a
  // zero-length CDS carrying a phase, and one outside every block would make
  // the whole transcript UTR.
  //
  // cdsStartStat and cdsEndStat `none` alone do not mean non-coding: UCSC's
  // GENCODE bigGenePred (gencodeV44.bb through V50) writes `none` on every
  // transcript, and reading it as non-coding stripped the CDS from all 370,886
  // of V50's coding ones, TP53 included. exonFrames tells them apart there:
  // every coding transcript has a block with a frame, every other one has -1
  // throughout.
  const { cdsEndStat, cdsStartStat } = rest
  if (
    thickStart === thickEnd ||
    (cdsStartStat === 'none' &&
      cdsEndStat === 'none' &&
      !exonFrames?.some(frame => frame >= 0))
  ) {
    return {
      ...rest,
      uniqueId,
      strand,
      type: 'transcript',
      refName,
      start,
      end,
      subfeatures: feats.map(({ block }) => ({ ...block, type: 'exon' })),
    }
  }

  const coding = feats.filter(
    ({ block }) => thickStart < block.end && thickEnd > block.start,
  )
  const frames = codingFrames(
    coding.map(({ block }) => ({
      start: Math.max(block.start, thickStart),
      end: Math.min(block.end, thickEnd),
    })),
    strand,
    coding.map(({ frame }) =>
      frame !== undefined && frame >= 0 ? frame : undefined,
    ),
  )

  const subfeatures: MinimalFeature[] = []
  let codingIndex = 0
  for (const { block } of feats) {
    const { start: bStart, end: bEnd } = block

    if (thickStart >= bEnd) {
      // entire block is 5' UTR
      subfeatures.push({ type: fiveUTR, start: bStart, end: bEnd, refName })
    } else if (thickEnd <= bStart) {
      // entire block is 3' UTR
      subfeatures.push({ type: threeUTR, start: bStart, end: bEnd, refName })
    } else {
      // block overlaps CDS region - may have UTR on either side
      if (bStart < thickStart) {
        subfeatures.push({
          type: fiveUTR,
          start: bStart,
          end: thickStart,
          refName,
        })
      }

      subfeatures.push({
        type: 'CDS',
        phase: frameToPhase(frames[codingIndex++]!),
        start: Math.max(bStart, thickStart),
        end: Math.min(bEnd, thickEnd),
        refName,
      })

      if (bEnd > thickEnd) {
        subfeatures.push({
          type: threeUTR,
          start: thickEnd,
          end: bEnd,
          refName,
        })
      }
    }
  }

  return {
    ...rest,
    uniqueId,
    strand,
    type: 'mRNA',
    refName,
    start,
    end,
    subfeatures,
  }
}
