import { walkConsensus } from './computeConsensus.ts'

import type { ConsensusOptions, ConsensusTally } from './computeConsensus.ts'

export interface ConsensusVariant {
  pos: number // 0-based genomic anchor position
  ref: string
  alt: string
  depth: number
  af: number
  type: 'snv' | 'ins' | 'del' | 'delins'
}

function upper(code: number) {
  return code ? String.fromCharCode(code).toUpperCase() : ''
}

const SIMPLE_BASES = new Set(['A', 'C', 'G', 'T'])

function isSimpleSequence(seq: string) {
  for (const base of seq) {
    if (!SIMPLE_BASES.has(base)) {
      return false
    }
  }
  return true
}

// Second projection over the same per-column pass as computeConsensus: every
// position where the consensus call differs from the reference becomes a
// variant. SNVs are single-base; deletion runs coalesce into one left-anchored
// record; insertions anchor on the preceding reference base, and one directly
// before or inside a deletion joins its record, along with an SNV on the anchor,
// since `bcftools consensus` skips a record that overlaps another. N, IUPAC, and
// base/gap ambiguity calls are not variants — every base in a literal VCF ALT
// must be definite. This is a consensus-vs-reference diff with DP/AF, not
// genotype-likelihood variant calling.
//
// AF differs by kind on purpose. SNVs and deletions report the samtools
// weighted winning-call fraction (callScore/tscore). A winning gap can survive
// a failed callFract gate under samtools's deletion asymmetry, so deletion AF
// may be below callFract. A multi-base insertion has no single column score, so
// its AF is the supporting-read fraction (reads inserting here / depth).
export function computeConsensusVariants(
  reference: string,
  tally: ConsensusTally,
  opts: ConsensusOptions = {},
) {
  const variants: ConsensusVariant[] = []

  let prevRefBase = ''
  let prevRefPos = -1

  let delOpen = false
  // A deletion run whose first column is the region's first column has no
  // reference base in front of it to anchor a VCF record on. Anchoring on the
  // next base instead silently drops the run's first deleted base from REF, so
  // the run is skipped entirely — the FASTA still omits it either way.
  let delUnanchorable = false
  let delAnchorPos = -1
  let delAnchorBase = ''
  let delBases = ''
  let delDepth = 0
  let delScore = 0
  let delTscore = 0
  let delInserted = ''
  let delInsertedAf = 1

  const takeLast = (type: ConsensusVariant['type'], pos: number) => {
    const last = variants.at(-1)
    return last?.type === type && last.pos === pos ? variants.pop() : undefined
  }

  const closeDel = () => {
    if (delOpen) {
      const before = takeLast('ins', delAnchorPos)
      const inserted = (before?.alt.slice(1) ?? '') + delInserted
      const snv = inserted ? takeLast('snv', delAnchorPos) : undefined
      const af = delTscore ? delScore / delTscore : 0
      variants.push({
        pos: delAnchorPos,
        ref: delAnchorBase + delBases,
        alt: (snv?.alt ?? delAnchorBase) + inserted,
        depth: delDepth,
        af: Math.min(af, before?.af ?? 1, delInsertedAf, snv?.af ?? 1),
        type: inserted ? 'delins' : 'del',
      })
    }
    delOpen = false
    delUnanchorable = false
  }

  walkConsensus(
    reference,
    tally,
    opts,
    (refPos, refCode, call, depth, callScore, tscore, ins) => {
      const refBase = upper(refCode)

      if (call === '*') {
        if (delOpen) {
          delBases += refBase
        } else if (!delUnanchorable) {
          if (prevRefBase) {
            delOpen = true
            delAnchorPos = prevRefPos
            delAnchorBase = prevRefBase
            delBases = refBase
            delDepth = depth
            delScore = callScore
            delTscore = tscore
            delInserted = ''
            delInsertedAf = 1
          } else {
            delUnanchorable = true
          }
        }
      } else {
        closeDel()
        if (SIMPLE_BASES.has(call) && refBase && call !== refBase) {
          variants.push({
            pos: refPos,
            ref: refBase,
            alt: call,
            depth,
            af: tscore ? callScore / tscore : 0,
            type: 'snv',
          })
        }
      }

      if (ins && refBase && isSimpleSequence(ins)) {
        const insReads = tally.insertionAfter.get(refPos)?.length ?? 0
        const af = depth ? insReads / depth : 0
        if (delOpen) {
          delInserted += ins
          delInsertedAf = Math.min(delInsertedAf, af)
        } else {
          variants.push({
            pos: refPos,
            ref: refBase,
            alt: refBase + ins,
            depth,
            af,
            type: 'ins',
          })
        }
      }

      prevRefBase = refBase
      prevRefPos = refPos
    },
  )
  closeDel()

  return variants
}

export interface ConsensusVcfEntry {
  refName: string
  variants: ConsensusVariant[]
}

export function variantsToVcf(entries: ConsensusVcfEntry[]) {
  // Merge entries by refName (a rubber-band can span several blocks of the same
  // refName) so each contig appears once and its records are position-sorted.
  // pushed one at a time rather than spread: a divergent 500kb region can
  // exceed the argument-count limit that `push(...variants)` blows up on.
  const byRef = new Map<string, ConsensusVariant[]>()
  for (const { refName, variants } of entries) {
    let arr = byRef.get(refName)
    if (!arr) {
      arr = []
      byRef.set(refName, arr)
    }
    for (const variant of variants) {
      arr.push(variant)
    }
  }

  const lines = [
    '##fileformat=VCFv4.3',
    '##source=jbrowse-consensus',
    '##INFO=<ID=DP,Number=1,Type=Integer,Description="Read depth at the site">',
    '##INFO=<ID=AF,Number=A,Type=Float,Description="Consensus allele fraction">',
    '##INFO=<ID=TYPE,Number=1,Type=String,Description="snv, ins, del, or delins">',
  ]
  for (const refName of byRef.keys()) {
    lines.push(`##contig=<ID=${refName}>`)
  }
  lines.push('#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO')
  for (const [refName, variants] of byRef) {
    variants.sort((a, b) => a.pos - b.pos)
    for (const v of variants) {
      lines.push(
        `${refName}\t${v.pos + 1}\t.\t${v.ref}\t${v.alt}\t.\t.\tDP=${v.depth};AF=${v.af.toFixed(3)};TYPE=${v.type}`,
      )
    }
  }
  return `${lines.join('\n')}\n`
}
