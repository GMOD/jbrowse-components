import {
  linkRank,
  matchesLink,
  matchesText,
  queryTokens,
} from './sidebar-match.ts'

import type { SearchableLink } from './sidebar-match.ts'

function link(label: string, rest: Partial<SearchableLink> = {}) {
  return { label, text: label, tags: '', isReference: false, ...rest }
}

const links = [
  link('Basic usage', { tags: 'share session svg' }),
  link('Hi-C track'),
  link('Variant track', { tags: 'vcf snp' }),
  link('SV inspector view'),
  link('Hierarchical track selector'),
  link('SplitVcfTabixAdapter', { isReference: true }),
  link('VcfAdapter', { isReference: true }),
  link('LinearHicDisplay', { isReference: true }),
]

function best(query: string) {
  const tokens = queryTokens(query)
  return links
    .filter(l => matchesLink(l, tokens))
    .sort((a, b) => linkRank(a, tokens) - linkRank(b, tokens))
    .map(l => l.label)
}

test('matches from the start of a word, across hyphens and camelCase', () => {
  expect(best('hic')).toEqual(['Hi-C track', 'LinearHicDisplay'])
  expect(best('hi-c')).toEqual(best('hic'))
  expect(matchesText('GWASTrack', ['track'])).toBe(true)
})

test('a guide tagged with the word comes before the reference pages', () => {
  expect(best('vcf')).toEqual([
    'Variant track',
    'SplitVcfTabixAdapter',
    'VcfAdapter',
  ])
})

test('a reference page typed in full comes first', () => {
  expect(best('vcfadapter')[0]).toBe('VcfAdapter')
})

test('a short token does not match the start of a longer tag', () => {
  expect(best('sv')).toEqual(['SV inspector view'])
})

test('tokens match in any order', () => {
  expect(best('track variant')).toEqual(['Variant track'])
})
