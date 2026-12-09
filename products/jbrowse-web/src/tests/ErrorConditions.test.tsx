import { isSessionWithPublishTrackConf } from '@jbrowse/core/util'

import chromeSizesConfig from '../../test_data/404_chrom_sizes/config.json' with { type: 'json' }
import brokenTrackConfig from '../../test_data/volvox/config_broken.json' with { type: 'json' }
import brokenOpenConfig from '../../test_data/volvox/config_broken_open.json' with { type: 'json' }
import wrongAssemblyTest from '../../test_data/wrong_assembly.json' with { type: 'json' }
import {
  createView,
  createViewNoWait,
  doBeforeEach,
  mockConsole,
} from './util.tsx'

const delay = { timeout: 30000 }

beforeEach(() => {
  doBeforeEach()
})

test('404 sequence file', async () => {
  await mockConsole(async () => {
    const { findAllByText } = await createViewNoWait(chromeSizesConfig)
    await findAllByText(
      /HTTP 404 fetching grape.chrom.sizes.nonexist/,
      {},
      delay,
    )
  })
}, 30000)

test('a track on an assembly the session lacks is refused with a snackbar', async () => {
  await mockConsole(async () => {
    const { view, findAllByText } = await createViewNoWait(wrongAssemblyTest)
    await view.launchTrack('volvox_wrong_assembly')
    expect(view.tracks).toHaveLength(0)
    await findAllByText(
      /is on wombat, and the LinearGenomeView it was asked into shows volvox/,
      {},
      delay,
    )
  })
}, 30000)

test('invalid track config surfaces as a snackbar, not a crash', async () => {
  await mockConsole(async () => {
    const { view, findAllByText } = await createViewNoWait(brokenTrackConfig)
    const track = view.showTrack('broken_config_demo')

    // showTrack swallows the validation error: nothing is opened and no throw
    // escapes to crash the app
    expect(track).toBeUndefined()
    expect(view.tracks).toHaveLength(0)

    await findAllByText(/invalid configuration/, {}, delay)
  })
}, 30000)

test('adding an invalid sessionTrack config surfaces a snackbar, not a crash', async () => {
  await mockConsole(async () => {
    // adminMode false routes through the typed sessionTracks array, which
    // validates on push (this is the "Copy and open track" crash path)
    const { session, findAllByText } = await createViewNoWait(
      brokenTrackConfig,
      false,
    )
    if (!isSessionWithPublishTrackConf(session)) {
      throw new Error('session cannot add tracks')
    }
    const added = session.publishTrackConf({
      type: 'FeatureTrack',
      trackId: 'broken_copy',
      name: 'Broken copy',
      assemblyNames: ['volvox'],
      adapter: {
        type: 'Gff3TabixAdapter',
        gffGzLocation: {
          uri: 'volvox.sort.gff3.gz',
          locationType: 'UriLocation',
        },
        index: {
          indexType: 'NOTVALID',
          location: {
            uri: 'volvox.sort.gff3.gz.tbi',
            locationType: 'UriLocation',
          },
        },
      },
    })

    expect(added).toBeUndefined()
    await findAllByText(/invalid configuration/, {}, delay)
  })
}, 30000)

test('a broken track open at session restore is dropped, not a crash', async () => {
  await mockConsole(async () => {
    // The track is open at load but its config can't hydrate. Session load drops
    // it (keeping the invariant that view.tracks only holds usable tracks)
    // rather than crashing. Wait for the assembly to finish loading (via
    // view.initialized): otherwise the test ends while that's still in
    // flight, and its resolution after teardown throws "require a file after
    // the Jest environment has been torn down" from assembly.ts's dynamic
    // adapter-class import.
    const { view } = await createView(brokenOpenConfig)
    expect(view.tracks).toHaveLength(0)

    // toggling still works with no broken track lingering in the view
    expect(() => view.hideTrack('broken_config_demo')).not.toThrow()
  })
}, 30000)
