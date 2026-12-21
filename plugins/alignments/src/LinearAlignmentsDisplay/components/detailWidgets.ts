import {
  countOfTotal,
  coverageRows,
  formatLenRange,
} from '@jbrowse/alignments-core'
import { openFeatureWidget } from '@jbrowse/core/util'

import {
  SPLICE_JUNCTION_NAME,
  breakendBase,
  junctionClass,
  junctionCountLabel,
  junctionName,
  mapq0Rows,
  readGapRow,
} from '../../features/junctions/junctionClass.ts'
import {
  junctionMotifLabel,
  strandVotes,
} from '../../features/junctions/motif.ts'
import { getModificationCallName } from '../../shared/modificationData.ts'
import { getCigarTypeLabel, isInterbaseType } from '../../shared/types.ts'
import { junctionFeatureId } from './junctionArcs.ts'
import { getCoverageBin, getInterbaseBin } from './positionStats.ts'

import type { PileupDataResult } from '../../RenderAlignmentDataRPC/types.ts'
import type { IndicatorHitResult } from '../../features/indicator/types.ts'
import type { MergedJunction } from '../../features/junctions/junctions.ts'
import type { ModificationHitResult } from '../../features/modification/hitTest.ts'
import type { CigarHitResult } from '../../shared/hitTestTypes.ts'
import type { CoverageBin } from './positionStats.ts'
import type { CoverageRow } from '@jbrowse/alignments-core'
import type { SimpleFeatureSerialized } from '@jbrowse/core/util'
import type { IAnyStateTreeNode } from '@jbrowse/mobx-state-tree'

export function openIndicatorWidget(
  model: IAnyStateTreeNode,
  indicatorHit: IndicatorHitResult,
  refName: string,
  blockRpcData: PileupDataResult,
) {
  // Same interbase-only bin the hover tooltip reads, so a hoverable bar is
  // exactly a clickable one — the depth/SNP tallies play no part here.
  const bin = getInterbaseBin(indicatorHit.position, blockRpcData)
  if (!bin) {
    return
  }

  const featureData: SimpleFeatureSerialized = {
    uniqueId: `indicator-${indicatorHit.indicatorType}-${refName}-${indicatorHit.position}`,
    name: `Coverage ${getCigarTypeLabel(indicatorHit.indicatorType)}`,
    type: indicatorHit.indicatorType,
    refName,
    start: indicatorHit.position,
    end: indicatorHit.position,
    depth: bin.interbaseDepth,
  }

  const interbaseEntry = bin.interbase[indicatorHit.indicatorType]
  if (interbaseEntry) {
    featureData.count = countOfTotal(interbaseEntry.count, bin.interbaseDepth)
    // The avg only says something when the range doesn't collapse to one length.
    const sizeStr = formatLenRange(interbaseEntry.minLen, interbaseEntry.maxLen)
    featureData.length =
      interbaseEntry.minLen === interbaseEntry.maxLen
        ? sizeStr
        : `${sizeStr} (avg ${interbaseEntry.avgLen.toFixed(1)}bp)`
    if (interbaseEntry.topSeq) {
      featureData['top sequence'] =
        `${interbaseEntry.topSeq} (${interbaseEntry.topSeqCount}/${interbaseEntry.count} reads)`
    }
  }

  openFeatureWidget(model, featureData)
}

// The same breakdown the hover table renders, as widget fields. The Total row
// is dropped because the widget states the depth as its own field.
export function coverageWidgetFields(bin: CoverageBin) {
  return Object.fromEntries(
    coverageRows(bin)
      .filter(row => row.key !== 'total')
      .map(row => [coverageFieldName(row), coverageFieldValue(row)]),
  )
}

function coverageFieldName(row: CoverageRow) {
  return row.base !== undefined
    ? `SNP ${row.label}`
    : row.color !== undefined
      ? `modification ${row.label}`
      : row.label
}

function coverageFieldValue({ reads, avgProb, strands }: CoverageRow) {
  const prob = avgProb === undefined ? '' : ` avg prob ${avgProb}`
  const counts = strands === undefined ? '' : ` (${strands})`
  return `${reads}${prob}${counts}`
}

export function openCoverageWidget(
  model: IAnyStateTreeNode,
  position: number,
  refName: string,
  blockRpcData: PileupDataResult,
) {
  // Coverage widget omits interbase — those are reached by clicking the
  // interbase histogram bars (openIndicatorWidget).
  const bin = getCoverageBin(position, blockRpcData)
  if (!bin) {
    return
  }

  const featureData: SimpleFeatureSerialized = {
    uniqueId: `coverage-${refName}-${position}`,
    name: 'Coverage',
    type: 'coverage',
    refName,
    start: position,
    end: position + 1,
    depth: bin.depth,
    ...coverageWidgetFields(bin),
  }

  openFeatureWidget(model, featureData)
}

function baseAt(bp: number) {
  return { start: bp, end: bp + 1 }
}

export function junctionWidgetFeature(
  junction: Omit<MergedJunction, 'key'>,
  groupKey: string,
) {
  const { kind, refName, start, endRefName, end, feet } = junction
  const uniqueId = junctionFeatureId(groupKey, junction)
  // a join between two references is a breakend and its mate, as a VCF BND
  // reads, since a span from one to the other is no location
  const location =
    endRefName === refName
      ? { uniqueId, refName, start, end }
      : {
          uniqueId,
          refName,
          ...baseAt(breakendBase(start, feet[0])),
          mate: { refName: endRefName, ...baseAt(breakendBase(end, feet[1])) },
        }
  const gap = readGapRow(junction)
  const scored = {
    ...location,
    score: junction.count,
    ...Object.fromEntries(
      [...mapq0Rows(junction), ...(gap ? [gap] : [])].map(
        ({ label, value }) => [label, value],
      ),
    ),
  }
  const motif = junctionMotifLabel(junction.motif, junction.strand)
  const votes = strandVotes(
    junction.fwd,
    junction.rev,
    junction.count,
    junction.strand,
  )
  // Named like its siblings (openIndicatorWidget, openCigarWidget) so the
  // widget has a heading; without one it opened titled by nothing, leaving the
  // bare `type: 'skip'` to explain what had been clicked.
  return kind === 'splice'
    ? {
        ...scored,
        name: SPLICE_JUNCTION_NAME,
        type: 'skip',
        strand: junction.strand,
        ...(votes === undefined ? {} : { strand_votes: votes }),
        ...(motif === undefined ? {} : { splice_motif: motif }),
      }
    : kind === 'gapDeletion'
      ? {
          ...scored,
          name: junctionName(kind),
          type: 'deletion',
          description: `${junctionCountLabel(kind)}: ${junction.count}`,
        }
      : {
          ...scored,
          name: junctionName(kind),
          type: `split_${junctionClass(kind)}`,
        }
}

export function openJunctionWidget(
  model: IAnyStateTreeNode,
  junction: Omit<MergedJunction, 'key'>,
  groupKey: string,
) {
  openFeatureWidget(model, junctionWidgetFeature(junction, groupKey))
}

// Per-read modification details, parallel to openCigarWidget for a mismatch.
// The coverage-level aggregate (count, avg prob, strands) is shown by clicking
// the coverage bar; this widget reports the single read's call at this base.
export function openModificationWidget(
  model: IAnyStateTreeNode,
  modHit: ModificationHitResult,
  refName: string,
  snpBase: string | undefined,
) {
  const featureData: SimpleFeatureSerialized = {
    uniqueId: `modification-${refName}-${modHit.position}-${modHit.modType ?? 'unknown'}`,
    name: modHit.modType
      ? getModificationCallName(modHit.modType, modHit.noMod, modHit.context)
      : 'Modification',
    type: 'modification',
    refName,
    start: modHit.position,
    end: modHit.position + 1,
    modType: modHit.modType,
    probability: `${(modHit.probability * 100).toFixed(1)}%`,
    color: modHit.color,
  }
  if (snpBase) {
    featureData.snpBase = snpBase
  }
  openFeatureWidget(model, featureData)
}

export function openCigarWidget(
  model: IAnyStateTreeNode,
  cigarHit: CigarHitResult,
  refName: string,
) {
  // An insertion or clip sits between two reference bases and covers none,
  // so its span is empty and its length, counted in read bases, is stated.
  const interbase = isInterbaseType(cigarHit.type)
  const featureData: SimpleFeatureSerialized = {
    uniqueId: `${cigarHit.type}-${refName}-${cigarHit.position}`,
    name: getCigarTypeLabel(cigarHit.type),
    type: cigarHit.type,
    refName,
    start: cigarHit.position,
    end: interbase ? cigarHit.position : cigarHit.position + cigarHit.length,
  }

  // base (mismatch) and sequence (insertion) are populated mutually exclusively
  // by the hit-testers, so copy whichever the hit carries rather than
  // re-deriving the type here. Every mismatch is 1bp, so a "Length: 1" row
  // there is noise.
  if (cigarHit.base) {
    featureData.base = cigarHit.base
  }
  if (cigarHit.qual !== undefined) {
    featureData.quality = cigarHit.qual
  }
  if (interbase || cigarHit.length > 1) {
    featureData.length = cigarHit.length
  }
  if (cigarHit.sequence) {
    featureData.sequence = cigarHit.sequence
  }

  openFeatureWidget(model, featureData)
}
