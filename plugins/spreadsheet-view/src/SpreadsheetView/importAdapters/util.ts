import {
  isBareHeader,
  isUcscDirective,
} from '@jbrowse/core/util/parseLineByLine'

import { isNumber } from './isNumber.ts'

// a row is placed by its cells of these names, so no later column takes one
const LOCUS_COLUMNS = new Set([
  'refName',
  'start',
  'end',
  'mateRefName',
  'mateStart',
  'mateEnd',
])

function parseExtraColNames(
  headerNames: string[],
  coreColCount: number,
  numExtraColumns: number,
) {
  // field_N names whatever the header leaves unnamed: a leading provenance
  // comment can pass for a header that names none
  const named = headerNames.slice(coreColCount)
  return Array.from(
    { length: Math.max(numExtraColumns, named.length) },
    (_v, i) => {
      const name = named[i] || `field_${i}`
      return LOCUS_COLUMNS.has(name) ? `${name}_${i}` : name
    },
  )
}

export function parseExtraCols(
  cols: string[],
  extraNames: string[],
  coreColCount: number,
) {
  return Object.fromEntries(
    extraNames.map((n, i) => {
      const r = cols[i + coreColCount]
      return [n, isNumber(r) ? +r : r]
    }),
  )
}

// unstranded is undefined here and 0 in plugin-bed's helper; every consumer
// reads `strand ?? 0`
export function parseStrand(strand?: string) {
  return strand === '+' ? 1 : strand === '-' ? -1 : undefined
}

export function textToLines(text: string) {
  return text
    .split(/\n|\r\n|\r/)
    .map(f => f.trim())
    .filter(f => f !== '')
}

export function bufferToLines(buffer: Uint8Array) {
  return textToLines(new TextDecoder('utf8').decode(buffer))
}

function isBedHeaderLine(line: string) {
  return line.startsWith('#') || isUcscDirective(line)
}

export function filterBedHeaderLines(lines: string[]) {
  return lines.filter(line => !isBedHeaderLine(line))
}

// a BED-like file's data lines and columns: the core columns its first data
// line has, then extras named by its last leading `#` line, or by a first row of
// column names with no `#`
export function computeBedColumns(lines: string[], coreColumns: string[]) {
  const dataLines = filterBedHeaderLines(lines)
  const first = dataLines[0]
  const bareHeader =
    first !== undefined && isBareHeader(first, 1) ? first : undefined
  const rest = bareHeader === undefined ? dataLines : dataLines.slice(1)
  const firstDataLine = lines.findIndex(line => !isBedHeaderLine(line))
  const lastHeaderLine =
    bareHeader ??
    lines
      .slice(0, firstDataLine === -1 ? lines.length : firstDataLine)
      .findLast(line => line.startsWith('#'))
  const headerNames =
    lastHeaderLine
      ?.replace(/^#/, '')
      .split('\t')
      .map(t => t.trim()) ?? []
  const fieldCount = rest[0]?.split('\t').length
  const numExtraColumns = Math.max(0, (fieldCount ?? 0) - coreColumns.length)
  const extraNames = parseExtraColNames(
    headerNames,
    coreColumns.length,
    numExtraColumns,
  )
  const names = [...coreColumns.slice(0, fieldCount), ...extraNames]
  return {
    rest,
    extraNames,
    headerNames,
    columns: names.map(name => ({ name })),
  }
}
