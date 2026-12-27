import { findMenuItem, sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'
import { when } from 'mobx'

import { syntenyFetchesLanded } from '../LinearSyntenyDisplay/testUtils.ts'

import type { LinearSyntenyViewModel } from './model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

const assembly = (name: string) => sequenceAssembly(name, { ctgA: 16000 })

function setup() {
  const session = createTestSession()
  session.addAssemblyConf(assembly('volvox'))
  session.addAssemblyConf(assembly('volvox2'))
  return session
}

const views = [{ assembly: 'volvox' }, { assembly: 'volvox2' }]

// The synteny half of the same invariant the dotplot test covers:
// `pendingAutoDiagonalize` is raised before any render can paint, and only the
// init that raised it lowers it by completing the reorder. An init superseded
// in between must hand the gate to its replacement — left raised, `settled` is
// false forever and a capture hangs instead of failing.
test('an init pass declares the diagonalize gate rather than only raising it', async () => {
  const session = setup()
  const view = (await session.launchView('LinearSyntenyView', {
    views,
  })) as LinearSyntenyViewModel
  // what an init that requested a reorder and was superseded leaves behind
  view.beginAutoDiagonalize(true)
  view.setWidth(800)

  await when(() => view.pendingLaunch === undefined)
  expect(view.pendingAutoDiagonalize).toBe(false)
})

// the import form's submit runs no init, so only the return can lower the gate
test('returning to the import form lowers a failed launch reorder gate', async () => {
  const session = setup()
  const view = (await session.launchView('LinearSyntenyView', {
    views,
  })) as LinearSyntenyViewModel
  view.setWidth(800)
  await when(() => view.pendingLaunch === undefined)
  view.beginAutoDiagonalize(true)

  view.clearView()
  expect(view.pendingAutoDiagonalize).toBe(false)
})

// The levels exist from the moment the rows do, but `init` adds the synteny
// tracks several awaits later — and an empty level clears its canvas, reports
// it drawn, and settles vacuously over its (zero) displays. Left ungated, the
// synteny_canvas_done testid appears on a blank band and a capture takes it.
test('a level does not settle while init is still adding its tracks', async () => {
  const session = setup()
  const view = (await session.launchView('LinearSyntenyView', {
    views,
  })) as LinearSyntenyViewModel
  view.setWidth(800)

  await when(() => view.levels.length > 0)
  const level = view.levels[0]!
  // the shape that settles vacuously: painted, with nothing left to be
  // unsettled by
  level.markCanvasDrawn()
  expect(level.linearSyntenyDisplays).toHaveLength(0)
  expect(level.settled).toBe(false)

  await when(() => view.pendingLaunch === undefined)
  expect(level.settled).toBe(true)
})

// A row is an LGV, so an authored row can set the LGV's own view props. They
// used to be hand-forwarded one at a time (trackLabels only), which silently
// dropped the rest: a spec asking a panel not to draw amino acids got them
// anyway, with no warning to say why.
test('a row spec sets the LGV view props on its own panel', async () => {
  const session = setup()
  const view = (await session.launchView('LinearSyntenyView', {
    views: [
      {
        assembly: 'volvox',
        translation: { aminoAcids: false },
        trackLabels: 'offset',
      },
      { assembly: 'volvox2' },
    ],
  })) as LinearSyntenyViewModel
  view.setWidth(800)

  await when(() => view.pendingLaunch === undefined)
  expect(view.views[0]!.translation.aminoAcids).toBe(false)
  expect(view.views[0]!.trackLabels).toBe('offset')
  // the row that asked for nothing keeps the defaults
  expect(view.views[1]!.translation.aminoAcids).toBe(true)
})

// The row's launch keys are applied by this view, so they must not reach the
// row's snapshot: partitioned there they would be a second launch, and the row
// would navigate itself over the navigation it was just given. Everything
// else does reach it, so a typo is reported by the row rather than dropped.
test('a row spec leaves its launch keys with the parent and its typos with the row', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const session = setup()
  const view = (await session.launchView('LinearSyntenyView', {
    views: [
      // the typo the spec type refuses is the point, so it goes in past it
      { assembly: 'volvox', loc: 'ctgA:1000-2000', showAminoAcidz: false } as {
        assembly: string
      },
      { assembly: 'volvox2' },
    ],
  })) as LinearSyntenyViewModel
  view.setWidth(800)

  await when(() => view.pendingLaunch === undefined)
  const row = view.views[0]!
  expect(row.pendingLaunch).toBeUndefined()
  expect(row.launch).toEqual({ unknown: { showAminoAcidz: false } })
  expect(warn.mock.calls.flat().join('\n')).toContain(
    'LinearGenomeView ignored unknown key(s): showAminoAcidz',
  )
  warn.mockRestore()
})

test('returning to the import form while the rows are placed drops the rest of the launch', async () => {
  const session = setup()
  session.addSessionTrackConf({
    type: 'SyntenyTrack',
    trackId: 'syn',
    name: 'syn',
    assemblyNames: ['volvox', 'volvox2'],
    adapter: {
      type: 'PAFAdapter',
      pafLocation: { uri: 'x.paf', locationType: 'UriLocation' },
      queryAssembly: 'volvox',
      targetAssembly: 'volvox2',
    },
  })
  const notifyError = jest.spyOn(session, 'notifyError')
  const view = (await session.launchView('LinearSyntenyView', {
    views: views.map(v => ({
      ...v,
      loc: 'ctgA:1000-3000',
      highlight: ['ctgA:1500-2000'],
    })),
    tracks: [['syn']],
  })) as LinearSyntenyViewModel
  view.setWidth(800)
  await when(() => view.views.some(v => v.windowStartBp > 0))

  view.clearView()
  await when(() => view.pendingLaunch === undefined)
  await new Promise(resolve => {
    setTimeout(resolve, 100)
  })
  expect(notifyError).not.toHaveBeenCalled()
  expect(session.highlights).toHaveLength(0)
})

// the read's assembly goes when the view closes, so a circle of it would lose
// its genome
test('a band on a temporary assembly offers no circle', async () => {
  const session = setup()
  session.addTemporaryAssembly(assembly('read'))
  const view = (await session.launchView('LinearSyntenyView', {
    views,
  })) as LinearSyntenyViewModel
  view.setWidth(800)
  await when(() => view.pendingLaunch === undefined)
  const circle = 'Open in circular synteny view'
  expect(findMenuItem(view.menuItems(), circle)).toBeDefined()

  await view.launchTrack('inline', {
    level: 0,
    inlineConf: {
      type: 'SyntenyTrack',
      trackId: 'inline',
      name: 'read vs ref',
      assemblyNames: ['volvox', 'read'],
      adapter: { type: 'FromConfigAdapter', features: [] },
    },
  })
  expect(view.levels[0]!.tracks).toHaveLength(1)
  expect(findMenuItem(view.menuItems(), circle)).toBeUndefined()
  await syntenyFetchesLanded(view)
})
