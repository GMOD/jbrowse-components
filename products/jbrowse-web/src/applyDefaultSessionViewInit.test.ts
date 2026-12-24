import { applyDefaultSessionViewInit } from './applyDefaultSessionViewInit.ts'

import type { InitState } from '@jbrowse/plugin-linear-genome-view'

// the shape applyDefaultSessionViewInit duck-types. A defaultSession view that
// has not navigated yet has an empty assemblyNames (derived from
// displayedRegions), so only its pending launch names an assembly
function makeSession(
  pendingLaunch?: InitState,
  aliases: Record<string, string> = {},
  assemblyNames = ['volvox', 'volvox2'],
) {
  const applied: InitState[] = []
  const notices: string[] = []
  return {
    applied,
    notices,
    session: {
      assemblyNames,
      notify: (message: string) => {
        notices.push(message)
      },
      assemblyManager: {
        getCanonicalAssemblyName: (asmName: string) => aliases[asmName],
      },
      views: [
        {
          type: 'LinearGenomeView',
          assemblyNames: [],
          pendingLaunch,
          setLaunch: (arg: InitState) => applied.push(arg),
        },
      ],
    },
  }
}

// &extendSession=true means "layer onto the defaultSession", but the URL params
// replaced the view's pending launch outright, so a config that opened tracks
// through `tracks` lost them the moment a URL set `loc`
test('url params layer over a pending launch instead of replacing it', () => {
  const { session, applied } = makeSession({
    assembly: 'volvox',
    tracks: ['genes'],
  })

  applyDefaultSessionViewInit(session, {
    loc: 'ctgB:1-100',
    assembly: 'volvox',
  })

  expect(applied).toEqual([
    { assembly: 'volvox', tracks: ['genes'], loc: 'ctgB:1-100' },
  ])
})

// without &assembly= there was nowhere left to read one from, so the whole
// launch — the url's loc included — was dropped with no diagnostic
test('an assembly-less url falls back to the pending launch assembly', () => {
  const { session, applied } = makeSession({ assembly: 'volvox' })

  applyDefaultSessionViewInit(session, { loc: 'ctgB:1-100' })

  expect(applied).toEqual([{ assembly: 'volvox', loc: 'ctgB:1-100' }])
})

// the pending launch's tracks and loc belong to the assembly it names, so they
// can't ride along into a different one — they'd open tracks whose adapters
// resolve no refNames, which reads as an empty track rather than an error
test('a url that switches assemblies drops the pending launch', () => {
  const { session, applied } = makeSession({
    assembly: 'volvox',
    tracks: ['genes'],
    loc: 'ctgA:1-100',
  })

  applyDefaultSessionViewInit(session, { assembly: 'volvox2' })

  expect(applied).toEqual([{ assembly: 'volvox2' }])
})

test('url tracks join the pending launch’s tracks, each once', () => {
  const genes = { trackId: 'genes', height: 200 }
  const { session, applied } = makeSession({
    assembly: 'volvox',
    loc: 'ctgA:1-100',
    tracks: [genes, 'reads'],
    highlight: ['ctgA:1-10'],
  })

  applyDefaultSessionViewInit(session, {
    tracks: ['variants', 'genes'],
    highlight: ['ctgA:20-30'],
  })

  expect(applied).toEqual([
    {
      assembly: 'volvox',
      loc: 'ctgA:1-100',
      tracks: [genes, 'reads', 'variants'],
      highlight: ['ctgA:1-10', 'ctgA:20-30'],
    },
  ])
})

// a view ignores `regions` beside a `loc`, so the config's own `loc` made the
// link's `&regions=` do nothing
test('url regions replace the location of the pending launch', () => {
  const { session, applied } = makeSession({
    assembly: 'volvox',
    loc: 'ctgA:1-100',
    grow: 0.2,
    tracks: ['genes'],
  })

  applyDefaultSessionViewInit(session, { regions: ['ctgB'] })

  expect(applied).toEqual([
    { assembly: 'volvox', regions: ['ctgB'], tracks: ['genes'] },
  ])
})

test('a pending launch naming no assembly is for the one the view shows', () => {
  const applied: InitState[] = []
  const { session } = makeSession()
  const view = {
    type: 'LinearGenomeView',
    assemblyNames: ['volvox'],
    pendingLaunch: { tracks: ['genes'] },
    setLaunch: (arg: InitState) => applied.push(arg),
  }

  applyDefaultSessionViewInit(
    { ...session, views: [view] },
    { tracks: ['reads'] },
  )

  expect(applied).toEqual([{ assembly: 'volvox', tracks: ['genes', 'reads'] }])
})

test('no resolvable assembly applies nothing, and says so', () => {
  const { session, applied, notices } = makeSession()

  applyDefaultSessionViewInit(session, { loc: 'ctgB:1-100', tracks: ['a'] })

  expect(applied).toEqual([])
  expect(notices).toEqual([
    '&loc=, &tracks= in this link was not applied: the default session shows no assembly, so the link needs &assembly=.',
  ])
})

test('the only assembly there is needs no naming', () => {
  const { session, applied } = makeSession(undefined, {}, ['volvox'])

  applyDefaultSessionViewInit(session, { loc: 'ctgB:1-100' })

  expect(applied).toEqual([{ assembly: 'volvox', loc: 'ctgB:1-100' }])
})

test('a default session with no linear genome view says what it left out', () => {
  const { session, notices } = makeSession()

  applyDefaultSessionViewInit(
    { ...session, views: [{ type: 'DotplotView' }] },
    { loc: 'ctgB:1-100' },
  )

  expect(notices).toEqual([
    '&loc= in this link was not applied: the default session has no linear genome view.',
  ])
})

// an alias is the same assembly, so &assembly=hg38 over a defaultSession naming
// GRCh38 is not a switch — a raw `===` read it as one and dropped every track
test('an aliased assembly keeps the pending launch', () => {
  const { session, applied } = makeSession(
    { assembly: 'GRCh38', tracks: ['genes'] },
    { GRCh38: 'GRCh38', hg38: 'GRCh38' },
  )

  applyDefaultSessionViewInit(session, { assembly: 'hg38', loc: 'chr1:1-100' })

  expect(applied).toEqual([
    { assembly: 'hg38', tracks: ['genes'], loc: 'chr1:1-100' },
  ])
})

// two names the manager doesn't know fall back to comparing them as written,
// rather than both resolving to undefined and matching each other
test('unrecognized assembly names still compare as written', () => {
  const { session, applied } = makeSession({
    assembly: 'volvox',
    tracks: ['genes'],
  })

  applyDefaultSessionViewInit(session, { assembly: 'volvox2' })

  expect(applied).toEqual([{ assembly: 'volvox2' }])
})
