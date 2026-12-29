import { matchesLink, orderResults, queryTokens } from './sidebar-match.ts'

import type { SearchableLink } from './sidebar-match.ts'

function link(label: string, rest: Partial<SearchableLink> = {}) {
  return {
    label,
    text: label,
    tags: '',
    isReference: false,
    path: label,
    ...rest,
  }
}
const reference = { isReference: true }

const links = [
  link('Basic usage', { tags: 'share session svg' }),
  link('Hi-C track'),
  link('Variant track', { tags: 'vcf snp' }),
  link('SV inspector view'),
  link('Hierarchical track selector'),
  link('SplitVcfTabixAdapter', reference),
  link('VcfAdapter', reference),
  link('LinearHicDisplay', reference),
]

function search(
  query: string,
  mentions: ReturnType<typeof link>[] | undefined = [],
) {
  const tokens = queryTokens(query)
  const named = links.filter(l => matchesLink(l, tokens))
  return orderResults(named, mentions, tokens).map(l => l.label)
}

test('matches from the start of a word, across hyphens and camelCase', () => {
  expect(search('hic')).toEqual(['Hi-C track', 'LinearHicDisplay'])
  expect(search('hi-c')).toEqual(search('hic'))
})

test('guides come first, then pages that mention it, then reference pages', () => {
  const mentions = [link('VcfTabixAdapter', reference), link('Trio calls')]
  expect(search('vcf', mentions)).toEqual([
    'Variant track',
    'Trio calls',
    'VcfAdapter',
    'SplitVcfTabixAdapter',
    'VcfTabixAdapter',
  ])
})

test('the rows drawn before the text search answers keep their place', () => {
  const tokens = queryTokens('vcf')
  const named = links.filter(l => matchesLink(l, tokens))
  expect(orderResults(named, undefined, tokens).map(l => l.label)).toEqual([
    'Variant track',
  ])
  expect(search('vcf', [link('Trio calls')])[0]).toBe('Variant track')
})

test('guides whose label has the word keep the nav order', () => {
  const pages = [link('Linear synteny view'), link('Synteny (MCScan)')]
  expect(orderResults(pages, [], ['synteny'])).toEqual(pages)
})

test('a reference page typed in full comes first', () => {
  expect(search('vcfadapter', [link('Trio calls')])[0]).toBe('VcfAdapter')
})

test('a blog post only fills a short list', () => {
  const blog = { ...link('v1.0 Release'), isBlog: true }
  expect(search('hic', [blog])).toEqual([
    'Hi-C track',
    'LinearHicDisplay',
    'v1.0 Release',
  ])
})

test('a short token does not match the start of a longer tag', () => {
  expect(search('sv')).toEqual(['SV inspector view'])
})

test('tokens match in any order', () => {
  expect(search('track variant')).toEqual(['Variant track'])
})
