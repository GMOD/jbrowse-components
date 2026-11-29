import { createPluginCrashMarker } from './pluginCrashMarker.ts'

const KEY = 'plugin-load-marker'
const gwas = { name: 'GWAS', umdUrl: 'https://example.com/gwas.js' }

function boot(url: string, marker?: string) {
  window.history.replaceState(null, '', url)
  if (marker !== undefined) {
    localStorage.setItem(KEY, marker)
  }
  return createPluginCrashMarker(() => KEY)
}

// jsdom implements no navigation and says so on the virtual console, so the
// reload itself is a no-op here and what is pinned is the state left behind
function quietly(fn: () => void) {
  const spy = jest.spyOn(console, 'error').mockImplementation(() => {})
  fn()
  spy.mockRestore()
}

beforeEach(() => {
  window.dispatchEvent(new Event('pagehide'))
  localStorage.clear()
})

test('arming records what was about to run, and finishing clears it', () => {
  const m = boot('/')
  expect(m.safeMode).toBeUndefined()
  m.arm([gwas])
  expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual([
    'GWAS (https://example.com/gwas.js)',
  ])
  m.finish()
  expect(localStorage.getItem(KEY)).toBeNull()
})

test('leaving the page during the load clears the marker', () => {
  const m = boot('/')
  m.arm([gwas])
  window.dispatchEvent(new Event('pagehide'))
  expect(localStorage.getItem(KEY)).toBeNull()
})

// Arming it unconditionally told a user with no plugins installed, after any
// unrelated crash, that their plugins had failed.
test('an empty list arms nothing', () => {
  boot('/').arm([])
  expect(localStorage.getItem(KEY)).toBeNull()
})

test('a marker left by a crash turns safe mode on and names the suspects', () => {
  const m = boot('/', JSON.stringify(['P (x)', 'Q (y)']))
  expect(m.safeMode).toEqual({
    reason: 'previousLaunchFailed',
    suspects: ['P (x)', 'Q (y)'],
  })
})

test('a marker from a build that did not record names still means safe mode', () => {
  const m = boot('/', '1')
  expect(m.safeMode).toEqual({ reason: 'previousLaunchFailed', suspects: [] })
})

test('nothing is accused when safe mode was asked for', () => {
  const m = boot('/?safeMode=1', JSON.stringify(['P (x)']))
  expect(m.safeMode).toEqual({ reason: 'requested', suspects: [] })
})

test('a valueless ?safeMode counts', () => {
  expect(boot('/?safeMode').safeMode?.reason).toBe('requested')
})

test('safeMode is read from the hash when the params live there', () => {
  expect(boot('/#config=volvox/config.json&safeMode=1').safeMode?.reason).toBe(
    'requested',
  )
})

test('safe mode is decided once, when the marker is made', () => {
  const m = boot('/')
  localStorage.setItem(KEY, JSON.stringify(['P (x)']))
  expect(m.safeMode).toBeUndefined()
})

// Clearing it during a safe-mode boot re-armed the plugins for the next load,
// which reproduced the crash: the app worked every *other* time it was opened.
test('a safe-mode boot does not clear the marker', () => {
  const m = boot('/', '1')
  m.finish()
  expect(localStorage.getItem(KEY)).toBe('1')
})

test('clearing forgets the crash', () => {
  boot('/', '1').clear()
  expect(localStorage.getItem(KEY)).toBeNull()
})

test('asking for safe mode puts it in the url', () => {
  const m = boot('/?config=volvox/config.json')
  quietly(() => {
    m.reloadInSafeMode()
  })
  expect(window.location.search).toContain('safeMode=1')
  expect(window.location.search).toContain('config=volvox')
})

test('turning them back on clears the marker that turned safe mode on', () => {
  const m = boot('/?config=volvox/config.json&safeMode=1', '1')
  quietly(() => {
    m.reloadWithPlugins()
  })
  expect(localStorage.getItem(KEY)).toBeNull()
  expect(window.location.search).not.toContain('safeMode')
})
