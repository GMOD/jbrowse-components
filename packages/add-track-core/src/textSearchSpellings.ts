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
