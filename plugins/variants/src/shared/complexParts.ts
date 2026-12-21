import { assembleLocString, getBpDisplayStr } from '@jbrowse/core/util'
import { svClassOfToken } from '@jbrowse/core/util/svAlt'

import type { Feature } from '@jbrowse/core/util'

/** One interval a complex record lists: a stretch deleted, duplicated or inverted. */
export interface ComplexPart {
  svType: string
  refName: string
  start: number
  end: number
  // inside the record's own span; a dispersed duplication's source sits
  // elsewhere, on another chromosome even
  within: boolean
}

const PART = /^([A-Za-z]+)_(.+):(\d+)-(\d+)$/

/**
 * The intervals a GATK-SV or gnomAD-SV complex record lists in
 * `INFO/CPX_INTERVALS`, `DUP_chr19:874127-874388`, in file order. They are what
 * the caller states and say nothing of how the pieces join. The records band
 * drew them inside the record's box and stopped (2026-12-21): no spec defines
 * the field, and a dispersed duplication, the commonest kind, has no piece
 * inside it.
 */
export function complexPartsOf(feature: Feature): ComplexPart[] {
  const info = feature.get('INFO') as Record<string, unknown> | undefined
  const stated = info?.CPX_INTERVALS
  const refName = feature.get('refName')
  const recordStart = feature.get('start')
  const recordEnd = feature.get('end')
  return (Array.isArray(stated) ? stated : []).flatMap((text: unknown) => {
    const match = PART.exec(String(text))
    const svType = match ? svClassOfToken(match[1]!) : ''
    if (!match || svType === '' || svType === 'OTHER') {
      return []
    }
    const start = Math.max(0, Number(match[3]) - 1)
    const end = Number(match[4])
    if (end <= start) {
      return []
    }
    return [
      {
        svType,
        refName: match[2]!,
        start,
        end,
        // callers differ by a base on whether an interval counts the padding one
        within:
          match[2] === refName &&
          start >= recordStart - 1 &&
          end <= recordEnd + 1,
      },
    ]
  })
}

function partLocString({ refName, start, end }: ComplexPart) {
  return assembleLocString({ refName, start, end })
}

/**
 * The parts outside their record by where they are, with every class listed
 * there: an inverted duplication's source is both DUP and INV.
 */
export function partsElsewhere(parts: readonly ComplexPart[]) {
  const typesAt = new Map<string, { part: ComplexPart; svTypes: string[] }>()
  for (const part of parts) {
    if (!part.within) {
      const locString = partLocString(part)
      const held = typesAt.get(locString)
      if (held) {
        held.svTypes.push(part.svType)
      } else {
        typesAt.set(locString, { part, svTypes: [part.svType] })
      }
    }
  }
  return [...typesAt].map(([locString, { part, svTypes }]) => ({
    locString,
    types: svTypes.join(', '),
    length: part.end - part.start,
  }))
}

/** "DEL 4.3Kbp; DUP, INV 219bp at chr19:57,042,826..57,043,044" */
export function complexPartsText(parts: readonly ComplexPart[]) {
  return [
    ...parts
      .filter(part => part.within)
      .map(part => `${part.svType} ${getBpDisplayStr(part.end - part.start)}`),
    ...partsElsewhere(parts).map(
      ({ types, length, locString }) =>
        `${types} ${getBpDisplayStr(length)} at ${locString}`,
    ),
  ].join('; ')
}
