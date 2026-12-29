// How the docs sidebar's search box matches a query against the nav's pages and
// orders its results. Runs in the browser (DocsSidebarNav.astro).

export interface SearchableLink {
  label: string
  // the label with its section heading in front ("Adapter: BamAdapter")
  text: string
  // the page's `search_tags` frontmatter
  tags: string
  isReference: boolean
}

function words(text: string) {
  return (
    text
      .match(/[A-Z]+(?![a-z])|[A-Z]?[a-z]+|\d+/g)
      ?.map(word => word.toLowerCase()) ?? []
  )
}

function squash(text: string) {
  return text.toLowerCase().replaceAll(/[^a-z0-9]/g, '')
}

export function queryTokens(query: string) {
  return query.split(/\s+/).map(squash).filter(Boolean)
}

// A token matches from the start of any word, camelCase humps included, and may
// run on into the next: "hic" finds "Hi-C track" and "LinearHicDisplay" but not
// "Hierarchical", and "vcf" finds "SplitVcfTabixAdapter".
export function matchesText(text: string, tokens: string[]) {
  const all = words(text)
  const tails = all.map((_, i) => all.slice(i).join(''))
  return tokens.every(token => tails.some(tail => tail.startsWith(token)))
}

// One or two letters have to be the whole tag, or "sv" finds every page tagged
// "svg".
function matchesTag(tags: string, token: string) {
  return tags
    .split(' ')
    .some(tag => tag === token || (token.length > 2 && tag.startsWith(token)))
}

export function matchesLink(link: SearchableLink, tokens: string[]) {
  return tokens.every(
    token => matchesText(link.text, [token]) || matchesTag(link.tags, token),
  )
}

// Lower is better: the name typed in full, then a page tagged with the words,
// then a reference page whose name starts with them, then a label that has them.
// Guides and tutorials whose label has them tie, which leaves them in nav order:
// "synteny" lists the synteny view's guide before the "Synteny (…)" tutorials.
function linkRank(link: SearchableLink, tokens: string[]) {
  const query = tokens.join('')
  const label = squash(link.label)
  if (label === query) {
    return 0
  } else if (tokens.every(token => matchesTag(link.tags, token))) {
    return 1
  } else if (link.isReference && label.startsWith(query)) {
    return 2
  } else {
    return matchesText(link.label, tokens) ? 3 : 4
  }
}

const NAMED_DOCS = 10
const NAMED_REFERENCE = 4
const FILL = 6

// One flat list: a name typed in full, guides and tutorials by name, others that
// mention the words, then a few generated reference pages by name. `named` is
// every nav page the query matches and `mentions` the full-text hits, best first.
// Before the full-text search answers, `mentions` is undefined and the list is
// the rows it will start with, so nothing drawn early moves.
export function orderResults<T extends SearchableLink & { path: string }>(
  named: T[],
  mentions: (T & { isBlog?: boolean })[] | undefined,
  tokens: string[],
): T[] {
  const ranked = named
    .map(link => ({ link, rank: linkRank(link, tokens) }))
    .sort((a, b) => a.rank - b.rank)
  const pick = (keep: (r: (typeof ranked)[number]) => boolean) =>
    ranked.filter(keep).map(r => r.link)
  const results = new Map<string, T>()
  const add = (links: T[], limit: number) => {
    for (const link of links) {
      if (results.size < limit && !results.has(link.path)) {
        results.set(link.path, link)
      }
    }
  }
  add(pick(r => r.rank === 0), NAMED_DOCS)
  add(pick(r => !r.link.isReference), NAMED_DOCS)
  if (mentions) {
    add(
      mentions.filter(m => !m.isReference && !m.isBlog),
      FILL,
    )
    add(
      pick(r => r.link.isReference),
      results.size + NAMED_REFERENCE,
    )
    add(mentions, FILL)
  }
  return [...results.values()]
}
