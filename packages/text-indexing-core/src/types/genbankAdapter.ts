import { Buffer } from 'node:buffer'

import { featureSpans, parseFeatureTable, parseRecords } from '@gmod/genbank'

import { trixLine } from '../util.ts'
import { readLines } from './common.ts'

import type { IndexerOptions } from '../util.ts'

interface Group {
  start: number
  end: number
  values: Set<string>
}

// a GenBank file names no `Name`; its `/label` is what the track labels first
function qualifierFor(attribute: string) {
  return attribute === 'Name' ? 'label' : attribute
}

// as GenbankAdapter reads one: an older plasmid editor writes Latin-1, and only
// the whole file says it is not UTF-8
function decodeGenbank(bytes: Buffer) {
  try {
    return new TextDecoder('utf8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

/**
 * A GenBank file's features as trix records, under the refNames
 * `GenbankAdapter` gives its records. A `gene` and the CDS under it repeat one
 * `/locus_tag`, so a feature is grouped with the others sharing its
 * `/locus_tag`, else with those sharing its `/gene` that it overlaps or abuts,
 * and indexed once over their union: a plastome's two inverted-repeat copies of
 * a gene stay two hits.
 *
 * Each feature spans where the adapter places it, so a join across a circular
 * record's origin runs past the record's end and a span on another entry is
 * left out. The file is parsed whole, as the adapter does.
 */
export async function* indexGenbank({
  config,
  attributesToIndex,
  inLocation,
  outDir,
  onStart,
  onUpdate,
  checkAbort,
  fetcher,
}: IndexerOptions) {
  const { trackId } = config
  let bytes = ''
  for await (const line of readLines({
    file: inLocation,
    outDir,
    onStart,
    onUpdate,
    checkAbort,
    fetcher,
    encoding: 'latin1',
  })) {
    bytes += `${line}\n`
  }
  for (const { refName, length, circular, featureLines } of parseRecords(
    decodeGenbank(Buffer.from(bytes, 'latin1')),
  )) {
    const groups = new Map<string, Group[]>()
    for (const entry of parseFeatureTable(featureLines)) {
      const { key, qualifiers } = entry
      const spans = featureSpans(entry, refName, length, circular)
      const values = attributesToIndex.flatMap(
        attribute => qualifiers.get(qualifierFor(attribute)) ?? [],
      )
      if (key !== 'source' && spans.length > 0 && values.length > 0) {
        const from = Math.min(...spans.map(s => s.start)) + 1
        const to = Math.max(...spans.map(s => s.end))
        const locusTag = qualifiers.get('locus_tag')?.[0]
        const id = locusTag ?? qualifiers.get('gene')?.[0] ?? `${key}:${from}`
        const sharing = groups.get(id) ?? []
        // past the origin of a circular record, a CDS is numbered a lap from
        // the gene it is in
        const laps = circular ? [0, length, -length] : [0]
        const beside = sharing
          .flatMap(group => laps.map(lap => ({ group, lap })))
          .find(
            ({ group, lap }) =>
              from + lap <= group.end + 1 && group.start <= to + lap + 1,
          )
        const { group, lap } = beside ?? {
          group: locusTag ? sharing[0] : undefined,
          lap: 0,
        }
        if (group) {
          group.start = Math.min(group.start, from + lap)
          group.end = Math.max(group.end, to + lap)
          // a group begun past the origin joins a feature crossing it a lap on
          if (group.start < 1) {
            group.start += length
            group.end += length
          }
          for (const value of values) {
            group.values.add(value)
          }
        } else {
          groups.set(id, [
            ...sharing,
            { start: from, end: to, values: new Set(values) },
          ])
        }
      }
    }
    for (const { start, end, values } of [...groups.values()].flat()) {
      yield trixLine(`${refName}:${start}..${end}`, trackId, [...values])
    }
  }
}
