import {
  buildScripts,
  fences,
  longDown,
  nextStatus,
  tutorialHosts,
} from './tutorialHosts.ts'

test('a page needs the servers its fences and scripts fetch from', () => {
  const page = [
    'See https://prose.org/paper and run `scripts/build_x.sh`.',
    '```bash',
    '# https://comment.org/why',
    'curl -O https://data.lab.edu/a.vcf.gz',
    'curl -O "https://data.lab.edu/$name.vcf.gz"',
    'curl -O https://jbrowse.org/demos/b.gz https://raw.githubusercontent.com/x/y',
    '```',
  ].join('\n')
  expect(buildScripts(page)).toEqual(['build_x.sh'])
  expect(tutorialHosts({ 'tutorials/a': fences(page) })).toEqual({
    'data.lab.edu': {
      pages: ['tutorials/a'],
      urls: ['https://data.lab.edu/a.vcf.gz'],
    },
  })
})

test('a server named only through a variable path is still asked', () => {
  expect(
    tutorialHosts({
      'tutorials/a': 'BASE=https://a.org/$release',
      'tutorials/b': 'curl https://a.org/${id}.gz https://$HOST/x',
    }),
  ).toEqual({ 'a.org': { pages: ['tutorials/a', 'tutorials/b'], urls: [] } })
})

test('a server keeps the day it stopped, and leaves the list once it answers', () => {
  const day = (n: number) => new Date(Date.UTC(2026, 0, n)).toISOString()
  const first = nextStatus(undefined, { 'a.org': ['tutorials/a'] }, day(1))
  const second = nextStatus(first, { 'a.org': ['tutorials/a'] }, day(2))
  expect(second.hosts['a.org']).toEqual({
    since: day(1),
    misses: 2,
    pages: ['tutorials/a'],
  })
  expect(longDown(second, 30)).toEqual([])
  const month = nextStatus(second, { 'a.org': ['tutorials/a'] }, day(31))
  expect(longDown(month, 30).map(([host]) => host)).toEqual(['a.org'])
  expect(nextStatus(month, {}, day(32)).hosts).toEqual({})
})
