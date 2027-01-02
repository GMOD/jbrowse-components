import { configScopedKey } from './configScopedKey.ts'

function keyAt(url: string) {
  window.history.replaceState(null, '', url)
  return configScopedKey('recentlyUsedTracks', ['hg38'])
}

afterEach(() => {
  window.history.replaceState(null, '', '/')
})

test('a config is one key whether its link is a query or a share link', () => {
  const queried = keyAt('/?config=a.json')
  expect(queried).toBe('recentlyUsedTracks-/-a.json-hg38')
  expect(keyAt('/#config=a.json&session=share-x')).toBe(queried)
  expect(keyAt('/#config=b.json&session=share-x')).not.toBe(queried)
})
