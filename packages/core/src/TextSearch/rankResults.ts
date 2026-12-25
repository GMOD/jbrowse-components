import type BaseResult from './BaseResults.ts'

const byName = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })

// `HLA-B`, `hla b` and `HLAB` are one name
const words = (name: string) =>
  name.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []

// how a hit matches, best first. TRAV11 and TRAV1-1 are two genes, so the name
// as typed comes before the same letters punctuated otherwise. `laterWord` is
// the RAS of `K-RAS`: a word that opens a name, as in `Hoxa-10`, only begins it
const asTyped = 0
const ownName = 1
const otherName = 2
const laterWord = 3
const startOfOwnName = 4
const startOfAName = 5
const elsewhere = 6

function matchOf(
  result: BaseResult,
  names: string[],
  typed: string,
  query: string[],
) {
  const joined = query.join('')
  const phrase = ` ${query.join(' ')} `
  const split = names.map(words)
  const spelled = split.map(name => name.join(''))
  if (names[0]!.toLowerCase() === typed) {
    return asTyped
  } else if (spelled[0] === joined) {
    return ownName
  } else if (result.isExact() || spelled.includes(joined)) {
    return otherName
  } else if (
    // a sentence says "WRKY DNA-binding protein 2" of any gene
    names.some(
      (name, i) =>
        !/\s/.test(name) && ` ${split[i]!.join(' ')} `.indexOf(phrase) > 0,
    )
  ) {
    return laterWord
  } else if (spelled[0]!.startsWith(joined)) {
    return startOfOwnName
  } else if (spelled.some(name => name.startsWith(joined))) {
    return startOfAName
  } else {
    return elsewhere
  }
}

/**
 * Search hits, best match first. This ranks and never filters: the adapters
 * have decided what matches, some of it on text a hit does not carry.
 *
 * A name the query spells whole comes before one it begins. Among hits with a
 * whole name or word in common, the one with the most names leads, since a
 * well-known gene has collected more of them (`p16` is CDKN2A before H3P10).
 * Among hits the query only begins, the shortest name leads, then BRCA1 before
 * BRCA2. What is still tied keeps its adapter's order.
 */
export function rankResults(results: BaseResult[], queryString: string) {
  const typed = queryString.trim().toLowerCase()
  const query = words(typed)
  return query.length
    ? results
        .map(result => {
          const names = result.names?.length
            ? result.names
            : [result.getLabel(), result.getDisplayString()]
          const match = matchOf(result, names, typed, query)
          return {
            result,
            match,
            name: names[0]!,
            known:
              match <= laterWord
                ? new Set(names.map(name => name.toLowerCase())).size
                : 0,
          }
        })
        .sort(
          (a, b) =>
            a.match - b.match ||
            b.known - a.known ||
            a.name.length - b.name.length ||
            byName.compare(a.name, b.name),
        )
        .map(({ result }) => result)
    : results
}
