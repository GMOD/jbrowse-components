import Plugin from '@jbrowse/core/Plugin'
import { readConfObject, setConf } from '@jbrowse/core/configuration'
import { extendViewType } from '@jbrowse/core/pluggableElementTypes'
import { suppressTeardownNoise } from '@jbrowse/display-test-utils'
import { isAlive } from '@jbrowse/mobx-state-tree'
import { waitFor } from '@testing-library/react'

import { createCircularGenomeView } from './index.ts'

import type PluginManager from '@jbrowse/core/PluginManager'

jest.mock('./makeWorkerInstance', () => () => {})
// Every assembly below is a config, so nothing here resolves a hub — this keeps
// it that way. Passing a hub NAME would make a unit test fetch over the network,
// and it is one character of difference from what these tests already write.
jest.mock('@jbrowse/core/util/fetchHub', () => ({ fetchHub: jest.fn() }))

function refSeq(refName: string, uniqueId: string, seq: string) {
  return { refName, uniqueId, start: 0, end: seq.length, seq }
}

const assembly = {
  name: 'volvox',
  sequence: {
    type: 'ReferenceSequenceTrack',
    trackId: 'volvox_refseq',
    adapter: {
      type: 'FromConfigSequenceAdapter',
      features: [
        refSeq('ctgA', 'firstId', 'cattgttgcggagttgaaca'),
        refSeq('ctgB', 'secondId', 'ACATGCTAGCTACGTGCATG'),
      ],
    },
  },
}

function variantTrack(trackId: string) {
  return {
    type: 'VariantTrack',
    trackId,
    name: trackId,
    assemblyNames: ['volvox'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  }
}

const shownIds = (view: { tracks: { configuration: { trackId: string } }[] }) =>
  view.tracks.map(t => t.configuration.trackId).sort()

const regionNames = (view: { displayedRegions: { refName: string }[] }) =>
  view.displayedRegions.map(r => r.refName)

// The circular view draws its whole figure from displayedRegions, and only the
// view's `launch` can build them — an empty displayedRegions is the import
// form. So a controller that seeded nothing would mount to an empty ring.
suppressTeardownNoise()

test('the whole assembly is on the ring when no regions are named', async () => {
  const el = document.createElement('div')
  const controller = createCircularGenomeView(el, { assembly })
  const state = await controller.whenReady()
  const { view } = state.session
  // the launch autorun waits on a measured width, which jsdom never supplies
  view.setWidth(800)

  await waitFor(() => {
    expect(regionNames(view)).toEqual(['ctgA', 'ctgB'])
  })
  controller.destroy()
})

test('regions restricts the ring at build time', async () => {
  const el = document.createElement('div')
  const controller = createCircularGenomeView(el, {
    assembly,
    regions: ['ctgB'],
  })
  const state = await controller.whenReady()
  const { view } = state.session
  view.setWidth(800)

  await waitFor(() => {
    expect(regionNames(view)).toEqual(['ctgB'])
  })
  controller.destroy()
})

test('hiding a chromosome reports the session', async () => {
  const onSessionChange = jest.fn()
  const controller = createCircularGenomeView(document.createElement('div'), {
    assembly,
    onSessionChange,
  })
  const { session } = await controller.whenReady()
  const { view } = session
  view.setWidth(800)
  await waitFor(() => {
    expect(regionNames(view)).toEqual(['ctgA', 'ctgB'])
  })

  view.setDisplayedRegions(view.displayedRegions.slice(1))

  await waitFor(() => {
    expect(regionNames(onSessionChange.mock.lastCall[0].view)).toEqual(['ctgB'])
  })
  controller.destroy()
})

// Re-stating the region names redraws the ring. It goes through the view's own
// `view` field rather than a setDisplayedRegions written here, so the alias and
// glob resolution is the one the URL and session-spec launches use.
test('update({ regions }) redraws the ring', async () => {
  const el = document.createElement('div')
  const controller = createCircularGenomeView(el, { assembly })
  const state = await controller.whenReady()
  const { view } = state.session
  view.setWidth(800)
  await waitFor(() => {
    expect(regionNames(view)).toEqual(['ctgA', 'ctgB'])
  })

  await controller.update({ regions: ['ctgB'] })
  await waitFor(() => {
    expect(regionNames(view)).toEqual(['ctgB'])
  })

  // an empty list is "the whole assembly", the same as never naming any
  await controller.update({ regions: [] })
  await waitFor(() => {
    expect(regionNames(view)).toEqual(['ctgA', 'ctgB'])
  })
  controller.destroy()
})

// The write door is declarative: a host states the track set it wants and the
// controller opens and closes to match, rather than the host diffing its own
// state into add/remove calls. Closing is the half that has to be stated — a
// list is a wanted set, not an addition.
test('update({ tracks }) opens what it names and closes what it omits', async () => {
  const el = document.createElement('div')
  const controller = createCircularGenomeView(el, { assembly, tracks: [] })
  const state = await controller.whenReady()
  const { view } = state.session

  await controller.update({ tracks: [variantTrack('t1')] })
  expect(shownIds(view)).toEqual(['t1'])

  await controller.update({ tracks: [variantTrack('t2')] })
  expect(shownIds(view)).toEqual(['t2'])

  await controller.update({ tracks: [] })
  expect(shownIds(view)).toEqual([])
  controller.destroy()
})

const oneFeature = [{ refName: 'ctgA', uniqueId: 'f', start: 1, end: 5 }]

function withFeatures(trackId: string) {
  return {
    ...variantTrack(trackId),
    adapter: { type: 'FromConfigAdapter', features: oneFeature },
  }
}

test.each(['at build', 'later'])(
  'a track stated %s, restated with other features under its id, refetches where it is and keeps the edits made to it',
  async when => {
    const tracks = [variantTrack('t1'), variantTrack('t2')]
    const controller = createCircularGenomeView(document.createElement('div'), {
      assembly,
      tracks: when === 'later' ? [] : tracks,
    })
    const state = await controller.whenReady()
    const { session } = state
    session.view.setWidth(800)
    await controller.update({ tracks })
    const shown = [...session.view.tracks]
    const call = jest.spyOn(state.rpcManager, 'call')
    const fetchedWith = (text: string) =>
      call.mock.calls.filter(args => JSON.stringify(args[2]).includes(text))
    await waitFor(() => {
      expect(fetchedWith('"FromConfigAdapter"').length).toBeGreaterThan(0)
    })
    expect(fetchedWith('"uniqueId":"f"')).toHaveLength(0)
    setConf(shown[0]!.configuration, 'name', 'Edited')

    await controller.update({
      tracks: [withFeatures('t1'), variantTrack('t2')],
    })

    expect(session.view.tracks[0]).toBe(shown[0])
    expect(session.view.tracks[1]).toBe(shown[1])
    expect(readConfObject(shown[0]!.configuration, 'name')).toBe('Edited')
    await waitFor(() => {
      expect(fetchedWith('"uniqueId":"f"').length).toBeGreaterThan(0)
    })
    controller.destroy()
  },
)

// A field the host leaves out of an update is left alone — otherwise a host
// that only re-states its region names would close every track by saying
// nothing about them.
test('a field an update omits is untouched', async () => {
  const el = document.createElement('div')
  const controller = createCircularGenomeView(el, {
    assembly,
    tracks: [variantTrack('t1')],
  })
  const state = await controller.whenReady()

  await controller.update({ regions: ['ctgB'] })
  expect(shownIds(state.session.view)).toEqual(['t1'])
  controller.destroy()
})

// An update that lands before the async build settles has to survive it: a
// notebook cell or a Shiny observer fires as soon as the widget is created,
// which is long before a hub fetch and an assembly load have finished.
test('an update before the build settles is applied when the engine arrives', async () => {
  const el = document.createElement('div')
  const controller = createCircularGenomeView(el, { assembly, tracks: [] })

  const updated = controller.update({ tracks: [variantTrack('t1')] })
  const state = await controller.whenReady()
  await updated

  expect(shownIds(state.session.view)).toEqual(['t1'])
  controller.destroy()
})

test('a full-config track seeds the catalog, not sessionTracks (no shadow copy)', async () => {
  const el = document.createElement('div')
  const controller = createCircularGenomeView(el, {
    assembly,
    tracks: [variantTrack('t1')],
  })
  const state = await controller.whenReady()

  expect(shownIds(state.session.view)).toEqual(['t1'])
  expect(state.session.sessionTracks).toHaveLength(0)
  controller.destroy()
})

// The documented way to extend a view menu calls the captured method unbound,
// so a menuItems that reaches a sibling through `this` throws once a track is
// open and the menu never opens
test('a plugin can extend the view menu while a track is open', async () => {
  class MenuPlugin extends Plugin {
    name = 'MenuPlugin'
    install(pluginManager: PluginManager) {
      extendViewType(pluginManager, 'CircularView', stateModel =>
        stateModel.extend(self => {
          const superMenuItems = self.menuItems
          return {
            views: {
              menuItems() {
                return [...superMenuItems(), { label: 'Extra', onClick() {} }]
              },
            },
          }
        }),
      )
    }
    configure() {}
  }
  const controller = createCircularGenomeView(document.createElement('div'), {
    assembly,
    plugins: [MenuPlugin],
    tracks: [variantTrack('t1')],
  })
  const state = await controller.whenReady()

  const labels = state.session.view
    .menuItems()
    .map(m => ('label' in m ? m.label : undefined))
  expect(labels).toContain('Tracks')
  expect(labels.at(-1)).toBe('Extra')
  controller.destroy()
})

// React unmount does not own the engine: without an explicit teardown the MST
// tree stays alive with its autoruns running and its RPC worker pool orphaned,
// which is a per-mount leak for hosts that mount and discard repeatedly (a
// Jupyter cell re-run, an SPA route change).
test('destroy tears down the engine, not just the React root', async () => {
  const controller = createCircularGenomeView(document.createElement('div'), {
    assembly,
  })
  const state = await controller.whenReady()
  const destroyDrivers = jest.spyOn(state.rpcManager, 'destroy')

  controller.destroy()

  expect(destroyDrivers).toHaveBeenCalled()
  expect(isAlive(state)).toBe(false)
})

test('destroy is idempotent, and works before the first build settles', async () => {
  const controller = createCircularGenomeView(document.createElement('div'), {
    assembly,
  })

  // StrictMode runs a ref callback's cleanup immediately after setup, so this
  // lands before the async build ever renders
  expect(() => {
    controller.destroy()
    controller.destroy()
  }).not.toThrow()
  await controller.whenReady()
})

test('an option nothing reads is named, and a known one is not', () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const known = {
    assembly,
    tracks: [],
    regions: ['ctgA'],
    onSessionChange: () => {},
    onError: () => {},
  }
  createCircularGenomeView(document.createElement('div'), known).destroy()
  expect(warn).not.toHaveBeenCalled()

  const v4 = { ...known, onChange: () => {}, height: 400 }
  createCircularGenomeView(document.createElement('div'), v4).destroy()
  expect(warn).toHaveBeenCalledTimes(1)
  expect(warn.mock.lastCall?.[0]).toContain(
    'createCircularGenomeView does not take onChange, height',
  )
  warn.mockRestore()
})
