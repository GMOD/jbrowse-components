// How the docs sidebar's search box matches a query against the nav, and which
// match Enter opens. Runs in the browser (DocsSidebarNav.astro).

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

// Lower is better. A name typed in full wins outright, so "bamadapter" still
// opens its reference page; otherwise every guide comes before any reference
// page, and a page tagged with the words before one that has them in its label.
export function linkRank(link: SearchableLink, tokens: string[]) {
  if (squash(link.label) === tokens.join('')) {
    return 0
  }
  const strength = tokens.every(token => matchesTag(link.tags, token))
    ? 1
    : matchesText(link.label, tokens)
      ? 2
      : 3
  return strength + (link.isReference ? 10 : 0)
}
