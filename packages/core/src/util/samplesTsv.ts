import { fetchAndMaybeUnzipText } from './fetchAndMaybeUnzip.ts'
import { getFileName } from './getFileName.ts'
import { openLocation } from './io/index.ts'
import { shorten2 } from './stringUtils.ts'

import type PluginManager from '../PluginManager.ts'
import type { BaseOptions } from '../data_adapters/BaseAdapter/types.ts'
import type { FileLocation } from './types/data.ts'

export type SamplesTsvRow = Record<string, string> & { name: string }

export interface SamplesTsvResult {
  sources: SamplesTsvRow[]
  warnings: string[]
}

export const samplesTsvAdapterConfigSchemaFields = {
  /**
   * #slot
   */
  samplesTsvLocation: {
    type: 'maybeFileLocation',
    description:
      "optional samples table: tab-separated, with a required header row whose first cell is not read. The first column is the key, each sample's name as the adapter spells it (a VCF sample, a MultiWiggle subtrack name, a bedGraph value column header, a MAF species id), or on a BED a value of `rows.field`. Every other column is an attribute of that row, which displays group, sort, filter and color rows by, show in the tooltip and draw as `rows.annotations` columns; a blank cell is no value. Reserved columns: `label` names the row; `color` colors it, below `rows.colors` and a `rows.color` by attribute; `sample`, `sampleName`, `HP` and `source` name a row, so `rows.filter` refuses them and a column to filter by needs another name; a VCF's table ignores `sampleName`, `HP` and `sole` with a warning; on a MAF, `assemblyName` names the assembly a species' rows open in, and `assemblyConfigLocation` is ignored, since it goes in `samples`. On VCF, MultiWiggle, bedGraph and MAF the track shows only the samples the table lists, with a warning naming the rest, and a table naming none is an error. On a BED the table adds attributes only, never adding or removing a row. An adapter naming no samples, such as MAF discovering species from the file, takes the table's rows",
  },
} as const

/**
 * The metadata rows for the samples an adapter names, each carrying only the
 * columns it fills, plus a warning for the
 * samples the table leaves out, which no row is drawn for. Rows naming samples
 * the adapter lacks are dropped silently: one project-wide table serving
 * several tracks is the normal shape. `names` undefined means the adapter lists
 * no samples of its own, so the rows become the set.
 *
 * The table narrowing the samples stays, though `rows.filter` now chooses
 * rows too: a table that only annotated, weighed on 2026-11-12, would show
 * samples an existing config's table leaves out.
 *
 * A table matching none of `names` throws. Falling back to `names` would show
 * every sample when the config asked for a curated subset, and an empty result
 * draws a blank track with no banner. The message quotes both sides of the
 * mismatch, because a prefix is what separates `1000GP_HG00096` from
 * `HG00096`.
 *
 * `fileLabel` names the file in a message; `namesLabel` names where `names`
 * came from ("the VCF").
 */
export function parseSamplesTsv(
  txt: string,
  names: readonly string[] | undefined,
  fileLabel: string,
  namesLabel: string,
): SamplesTsvResult {
  const lines = txt.split(/\n|\r\n|\r/)
  const header = lines[0]!.split('\t')
  const metadataSet = new Set<string>()
  const duplicates = new Set<string>()
  const metadataLines = lines
    .slice(1)
    .filter(line => line.trim())
    .map(line => {
      const [name, ...rest] = line.split('\t')
      return {
        ...Object.fromEntries(
          header.slice(1).flatMap((col, idx) => {
            const value = rest[idx]
            return value ? [[col, value] as const] : []
          }),
        ),
        name: name!,
      }
    })
    .filter(row => {
      if (metadataSet.has(row.name)) {
        duplicates.add(row.name)
        return false
      }
      metadataSet.add(row.name)
      return true
    })
  const warnings: string[] = []
  if (duplicates.size) {
    warnings.push(
      `${duplicates.size} samples appear more than once in the metadata file ${fileLabel}; the first row of each is used: ${shorten2([...duplicates].join(','))}`,
    )
  }
  if (!names) {
    return { sources: metadataLines, warnings }
  }
  const nameSet = new Set(names)
  const namesNotInMetadata = [...nameSet].filter(f => !metadataSet.has(f))
  const sources = metadataLines.filter(f => nameSet.has(f.name))
  if (sources.length === 0 && names.length > 0) {
    const example = metadataLines[0]?.name
    throw new Error(
      example === undefined
        ? `The samples metadata file ${fileLabel} has a header but no sample rows, so this track has no rows to draw`
        : `No sample in the metadata file ${fileLabel} matches ${namesLabel}, so this track has no rows to draw: its first column reads "${example}" where ${namesLabel} names "${names[0]}". Check for an added prefix or suffix, or for the sample IDs being in a different column.`,
    )
  }
  if (namesNotInMetadata.length) {
    warnings.push(
      `${namesNotInMetadata.length} of the ${names.length} samples in ${namesLabel} are not in the metadata file ${fileLabel} (${metadataLines.length} lines) and are not shown: ${shorten2(namesNotInMetadata.join(','))}`,
    )
  }
  return { sources, warnings }
}

/**
 * An adapter's samples merged with its `samplesTsvLocation` table: the bare
 * `names` when the slot is unset, otherwise {@link parseSamplesTsv}'s rows.
 * The warnings come back rather than going to `console.warn`, because this runs
 * in a worker whose console nobody reads.
 */
export async function getSamplesTsvSources({
  location,
  names,
  namesLabel,
  pluginManager,
  opts,
}: {
  location: FileLocation | undefined
  names: readonly string[] | undefined
  namesLabel: string
  pluginManager?: PluginManager
  opts?: BaseOptions
}): Promise<SamplesTsvResult> {
  if (!location) {
    return { sources: (names ?? []).map(name => ({ name })), warnings: [] }
  }
  const txt = await fetchAndMaybeUnzipText(
    openLocation(location, pluginManager),
    opts,
    'Downloading sample metadata',
  )
  return parseSamplesTsv(
    txt,
    names,
    'uri' in location ? location.uri : getFileName(location),
    namesLabel,
  )
}

/**
 * A samples table as a listing naming no field, so its rows give attributes
 * to the rows a display draws and add none.
 */
export async function samplesTsvRowListing({
  location,
  pluginManager,
  opts,
}: {
  location: FileLocation | undefined
  pluginManager?: PluginManager
  opts?: BaseOptions
}) {
  const { sources, warnings } = await getSamplesTsvSources({
    location,
    names: undefined,
    namesLabel: '',
    pluginManager,
    opts,
  })
  return {
    sources: sources.map(({ name, label, color, ...attributes }) => ({
      name,
      ...(label ? { label } : {}),
      ...(color ? { color } : {}),
      ...(Object.keys(attributes).length ? { attributes } : {}),
    })),
    ...(warnings.length ? { warnings } : {}),
  }
}
