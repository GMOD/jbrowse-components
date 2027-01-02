import {
  BP_QUANTITY_SOURCE,
  getBpRangeDisplayStr,
  parseBpString,
} from './bpUtils.ts'
import { toLocale } from './numericUtils.ts'
import { shorten } from './stringUtils.ts'

export interface ParsedLocString {
  assemblyName?: string
  refName: string
  start?: number
  end?: number
  reversed?: boolean
}

// Thrown when the input doesn't resolve to any known refName. Callers
// (e.g. the LGV locstring path) catch this to fall back to alternative
// interpretations like "refname start end" triplets — string-matching
// the error message would be brittle.
export class UnknownRefNameError extends Error {
  name = 'UnknownRefNameError'
}

// Thrown when a name search yields no hits and the input isn't coordinate-shaped.
// Typed so callers can render it as a soft "not found" warning instead of an
// error. Here rather than in the LGV plugin so the embed's NavButton, which
// cannot depend on that plugin, can tell a miss from a failure.
export class SearchResultsNotFoundError extends Error {
  name = 'SearchResultsNotFoundError'
}

// matches coordinate strings: "100", "100-200", "100..200", "100.." (open-ended).
// Each coordinate may carry a metric unit suffix, so "34M-35M" and "1.5kb..2kb"
// parse too; the numbers are converted eagerly here and nothing downstream ever
// sees the shorthand. Assembled locStrings are always plain digits; of the
// shorthand only getBpRangeDisplayStr's "28.94-29.06 Mbp" is ever written,
// for a hover or a header to read, never as a locString to key on.
// groups: [1]=start [2]=end (if range) [3]=trailing separator (if open-ended)
const COORD_REGEX = new RegExp(
  String.raw`^(${BP_QUANTITY_SOURCE})(?:(?:\.\.|[-–])(${BP_QUANTITY_SOURCE}))?(\.\.|[-–])?$`,
  'i',
)

// matches optional "{assemblyName}" prefix followed by the rest of the location
// groups: [1]=assemblyName (without braces) [2]=remainder
const ASSEMBLY_REGEX = /^(?:\{([^}]+)\})?(.+)/

// matches a range whose unit is written once, after the end, as in
// "162.10-162.32Mb": the way a paper or a slide writes a range. Both numbers are
// read in that unit. groups: [1]=start [2]=end [3]=unit
const SHARED_UNIT_REGEX =
  /^(-?\d+(?:\.\d+)?)(?:\.\.|[-–])(-?\d+(?:\.\d+)?)([kmg](?:bp?)?)$/i

// "162.10-162.32Mb" reads both ends in Mb. A bare start takes the end's unit
// only when that reading is a range, so "1000-2kb" keeps meaning 1000bp to
// 2kb, as it did before this form was accepted; "1-2kb" means 1kb to 2kb.
function parseSharedUnit(suffix: string) {
  const match = SHARED_UNIT_REGEX.exec(suffix)
  if (match) {
    const [, startStr, endStr, unit] = match
    const start = parseBpString(`${startStr}${unit}`)!
    const end = parseBpString(`${endStr}${unit}`)!
    if (start <= end) {
      return { start, end }
    }
  }
  return undefined
}

function parseCoords(suffix: string, locString: string) {
  // strip commas before matching so regex only needs to handle plain digits
  suffix = suffix.replaceAll(',', '')
  const shared = parseSharedUnit(suffix)
  if (shared) {
    return shared
  }
  const match = COORD_REGEX.exec(suffix)
  const [, startStr, endStr, trailing] = match ?? []
  const start = startStr === undefined ? undefined : parseBpString(startStr)
  if (start === undefined) {
    throw new Error(
      `could not parse range "${suffix}" on location "${locString}"`,
    )
  }
  const end = endStr ? parseBpString(endStr) : trailing ? undefined : start
  if (end !== undefined && end < start) {
    throw new Error(`found start greater than end in "${locString}"`)
  }
  return { start, end }
}

// A unit typed on its own after a locstring, as in "chr1:162.10-162.32 Mb",
// belongs to that locstring: one ending in a coordinate, so "chr1 Mb" stays two
// tokens. Only units carrying a "b" ("Mb", "kbp", "bp") are
// joined, so a sequence named "M" or "G" is never swallowed as a unit.
const LONE_UNIT_REGEX = /^(?:[kmg]bp?|bp)$/i

// a run without spaces, save those inside an "{assembly name}" prefix
const WORDS_REGEX = /(?:\{[^{}]*\}|\S)+/g

/**
 * Split whitespace-separated locstrings into one string per locstring, joining
 * a lone unit token onto the locstring before it.
 */
export function splitLocStrings(input: string) {
  const out: string[] = []
  for (const token of input.match(WORDS_REGEX) ?? []) {
    const prev = out.at(-1)
    if (
      prev !== undefined &&
      /:[^:]*\d$/.test(prev) &&
      LONE_UNIT_REGEX.test(token)
    ) {
      out[out.length - 1] = prev + token
    } else {
      out.push(token)
    }
  }
  return out
}

export function parseLocStringOneBased(
  locString: string,
  isValidRefName: (refName: string, assemblyName?: string) => boolean,
): ParsedLocString {
  if (!locString) {
    throw new Error('no location string provided, could not parse')
  }

  // handle reverse strand notation e.g. "chr1:1-100[rev]"
  locString = (locString.match(WORDS_REGEX) ?? []).join('')
  let reversed = false
  if (locString.endsWith('[rev]')) {
    reversed = true
    locString = locString.slice(0, -5)
  }

  // extract optional assembly name in braces e.g. "{hg19}chr1:1-100"
  const assemblyMatch = ASSEMBLY_REGEX.exec(locString)
  if (!assemblyMatch) {
    throw new Error(`invalid location string: "${locString}"`)
  }

  const [, assemblyName, location] = assemblyMatch
  // reject empty braces e.g. "{}chr1:1-100"
  if (!assemblyName && location!.startsWith('{}')) {
    throw new Error(`no assembly name was provided in location "${location}"`)
  }

  // refNames can contain colons (see SAM spec), so find the last colon to split
  const lastColonIdx = location!.lastIndexOf(':')
  // no colon means just a refName with no coordinates e.g. "chr1"
  if (lastColonIdx === -1) {
    if (isValidRefName(location!, assemblyName)) {
      return { assemblyName, refName: location!, reversed }
    }
    throw new UnknownRefNameError(`Unknown feature or sequence "${location}"`)
  }

  // split into refName (prefix) and coordinate part (suffix) at the last colon
  const prefix = location!.slice(0, lastColonIdx)
  const suffix = location!.slice(lastColonIdx + 1)
  const prefixValid = isValidRefName(prefix, assemblyName)
  const locationValid = isValidRefName(location!, assemblyName)

  // both interpretations valid is ambiguous e.g. refName "chr1:1" and "chr1" both exist
  if (prefixValid && locationValid) {
    throw new Error(`ambiguous location string: "${locString}"`)
  }
  // the colon is part of the refName, not a coordinate separator
  if (locationValid) {
    return { assemblyName, refName: location!, reversed }
  }
  // standard case: prefix is refName, suffix is coordinates
  if (prefixValid) {
    // colon with no suffix means just refName e.g. "chr1:"
    if (!suffix) {
      return { assemblyName, refName: prefix, reversed }
    }
    const coords = parseCoords(suffix, locString)
    return { assemblyName, refName: prefix, reversed, ...coords }
  }
  throw new UnknownRefNameError(
    `unknown reference sequence name in location "${locString}"`,
  )
}

export function parseLocString(
  locString: string,
  isValidRefName: (refName: string, assemblyName?: string) => boolean,
) {
  const parsed = parseLocStringOneBased(locString, isValidRefName)
  // a typed 0 is already the first base, counted from 0
  if (parsed.start) {
    parsed.start -= 1
  }
  return parsed
}

/**
 * Assemble a 1-based "locString" from an interbase genomic location
 * @param region - Region
 * @example
 * ```ts
 * assembleLocString({ refName: 'chr1', start: 0, end: 100 })
 * // ↳ 'chr1:1..100'
 * ```
 * @example
 * ```ts
 * assembleLocString({ assemblyName: 'hg19', refName: 'chr1', start: 0, end: 100 })
 * // ↳ '{hg19}chr1:1..100'
 * ```
 * @example
 * ```ts
 * assembleLocString({ refName: 'chr1' })
 * // ↳ 'chr1'
 * ```
 * @example
 * ```ts
 * assembleLocString({ refName: 'chr1', start: 0 })
 * // ↳ 'chr1:1..'
 * ```
 * @example
 * ```ts
 * assembleLocString({ refName: 'chr1', end: 100 })
 * // ↳ 'chr1:1..100'
 * ```
 * @example
 * ```ts
 * assembleLocString({ refName: 'chr1', start: 0, end: 1 })
 * // ↳ 'chr1:1'
 * ```
 */
export function assembleLocString(region: ParsedLocString) {
  return assembleLocStringWith(region, toLocale)
}

/**
 * A locString for a label or tooltip, where width matters more than the last
 * base: "chr13:110.1-114.4 Mbp" rather than "chr13:110,100,481..114,364,328".
 * Falls back to the exact coordinates wherever they are no longer than the
 * shortened ones, and parses back as a locString's range. Shows where
 * something is, so pair it with {@link assembleLocString} wherever the exact
 * coordinates are the point (feature details, copied text).
 */
export function assembleLocStringShort(region: ParsedLocString) {
  const { refName, start, end } = region
  return start === undefined || end === undefined
    ? assembleLocString(region)
    : `${refName}:${getBpRangeDisplayStr(start, end)}`
}

/**
 * Same as {@link assembleLocString}, but with the coordinates left unformatted:
 * no thousand separators, and never affected by the `numberGrouping` display
 * preference. Use this wherever the result is compared, keyed on, or parsed
 * rather than read — block keys, dedup buckets, locStrings handed back to
 * `parseLocString` — both because it is faster (block calculations assemble a
 * great many of these) and because a display convention shifting under an
 * identity string is a correctness bug, not a cosmetic one.
 */
export function assembleLocStringRaw(region: ParsedLocString) {
  return assembleLocStringWith(region)
}

/**
 * One space-separated string for a set of regions — what the header of a
 * multi-region view says it is showing, and what an export of those regions
 * labels itself with.
 *
 * The assembly name appears only when the regions disagree about it: naming it
 * on every one of a dozen same-assembly blocks is noise, and dropping it where
 * they differ loses the only thing telling them apart.
 */
export function assembleLocStrings(regions: ParsedLocString[]) {
  const sameAssembly = regions.every(
    r => r.assemblyName === regions[0]!.assemblyName,
  )
  return regions
    .map(r =>
      assembleLocString({
        ...r,
        assemblyName: sameAssembly ? undefined : r.assemblyName,
      }),
    )
    .join(' ')
}

function assembleLocStringWith(
  region: ParsedLocString,
  cb = (n: number): string | number => n,
) {
  const { assemblyName, refName, start, end, reversed } = region
  const assemblyNameString = assemblyName ? `{${assemblyName}}` : ''
  let startString: string
  if (start !== undefined) {
    startString = `:${cb(start + 1)}`
  } else if (end !== undefined) {
    startString = ':1'
  } else {
    startString = ''
  }
  let endString: string
  if (end !== undefined) {
    endString =
      start !== undefined && (start + 1 === end || start === end)
        ? ''
        : `..${cb(end)}`
  } else {
    endString = start !== undefined ? '..' : ''
  }
  let rev = ''
  if (reversed) {
    rev = '[rev]'
  }
  return `${assemblyNameString}${refName}${startString}${endString}${rev}`
}

export function compareLocs(locA: ParsedLocString, locB: ParsedLocString) {
  const assemblyComp =
    locA.assemblyName || locB.assemblyName
      ? (locA.assemblyName || '').localeCompare(locB.assemblyName || '')
      : 0
  if (assemblyComp) {
    return assemblyComp
  }

  const refComp =
    locA.refName || locB.refName
      ? (locA.refName || '').localeCompare(locB.refName || '')
      : 0
  if (refComp) {
    return refComp
  }

  if (locA.start !== undefined && locB.start !== undefined) {
    const startComp = locA.start - locB.start
    if (startComp) {
      return startComp
    }
  }
  if (locA.end !== undefined && locB.end !== undefined) {
    const endComp = locA.end - locB.end
    if (endComp) {
      return endComp
    }
  }
  return 0
}

export function compareLocStrings(
  a: string,
  b: string,
  isValidRefName: (refName: string, assemblyName?: string) => boolean,
) {
  const locA = parseLocString(a, isValidRefName)
  const locB = parseLocString(b, isValidRefName)
  return compareLocs(locA, locB)
}

/**
 * A cursor/coordinate readout: `{assembly}chr1:1,234`, with the refName
 * shortened and the coordinate locale-grouped. The *display* counterpart to
 * {@link assembleLocString} — this one is for showing a single position to a
 * user, never for a location string that will be parsed back.
 */
export function stringify(
  {
    refName,
    coord,
    assemblyName,
    oob,
  }: {
    assemblyName?: string
    coord: number
    refName?: string
    oob?: boolean
  },
  useAssemblyName?: boolean,
) {
  return [
    assemblyName && useAssemblyName ? `{${assemblyName}}` : '',
    refName
      ? `${shorten(refName)}:${toLocale(coord)}${oob ? ' (out of bounds)' : ''}`
      : '',
  ].join('')
}
