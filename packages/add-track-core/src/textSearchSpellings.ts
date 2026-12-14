/**
 * The members of a track's `textSearch` by the names v1–v4 gave them inside
 * `textSearching`, each answering its current name.
 */
export const retiredTextSearchMembers = {
  indexingAttributes: 'attributes',
  indexingFeatureTypesToExclude: 'excludeTypes',
  indexingFeatureTypesToInclude: 'includeTypes',
  textSearchAdapter: 'adapter',
} as const

/**
 * The `textSearch` members v1.3 wrote on the track itself, by the names it
 * gave them there.
 */
export const retiredTrackTextSearchKeys = {
  textSearchAdapter: 'adapter',
  textSearchIndexingAttributes: 'attributes',
} as const

/** A track's `textSearch` settings, as a config file spells them. */
export interface TextSearch {
  attributes?: string[]
  excludeTypes?: string[]
  includeTypes?: string[]
  adapter?: unknown
  [key: string]: unknown
}

const textSearchRenames: Record<string, string> = retiredTextSearchMembers
const trackKeyRenames: Record<string, string> = retiredTrackTextSearchKeys

function entriesOf(bag: unknown): [string, unknown][] {
  return typeof bag === 'object' && bag !== null ? Object.entries(bag) : []
}

// `entries` under their current names, a current name winning over the old
// one beside it; the entries `renames` does not name stay when `keep`
function inCurrentNames(
  entries: [string, unknown][],
  renames: Record<string, string>,
  keep: boolean,
): Record<string, unknown> {
  return {
    ...Object.fromEntries(
      entries.flatMap(([key, value]): [string, unknown][] => {
        const current = Object.hasOwn(renames, key) ? renames[key] : undefined
        return current === undefined ? [] : [[current, value]]
      }),
    ),
    ...Object.fromEntries(
      keep ? entries.filter(([key]) => !Object.hasOwn(renames, key)) : [],
    ),
  }
}

/**
 * A raw track entry's `textSearch` in the current spelling, as the app's
 * `retired` lift loads it: `textSearch`, then v4's `textSearching`, then v1.3's
 * keys on the track itself, each member taken whole from the newest spelling
 * that names it. For a reader that has not hydrated the entry.
 */
export function currentTextSearch(track: object): TextSearch | undefined {
  const members = new Map(entriesOf(track))
  const v13 = inCurrentNames(entriesOf(track), trackKeyRenames, false)
  const textSearch = members.get('textSearch')
  const textSearching = members.get('textSearching')
  return textSearch || textSearching || Object.keys(v13).length
    ? {
        ...v13,
        ...inCurrentNames(entriesOf(textSearching), textSearchRenames, true),
        ...inCurrentNames(entriesOf(textSearch), textSearchRenames, true),
      }
    : undefined
}
