import { createJBrowseTheme } from '@jbrowse/core/ui'
import { getSession } from '@jbrowse/core/util'
import { destroy, isAlive } from '@jbrowse/mobx-state-tree'
import { createTestSession } from '@jbrowse/web/testUtils'
import { ThemeProvider } from '@mui/material'
import { act, fireEvent, render, waitFor } from '@testing-library/react'
import { autorun } from 'mobx'

import conf from '../../../../../test_data/test_order/config.json' with { type: 'json' }
import {
  getRowStr,
  noMatchingTracksMessage,
} from '../../TrackTable/components/util.ts'
import { setTracksShown } from '../../TrackTable/tableSelection.ts'
import { getRootKeys } from '../../TrackTable/tableUtil.ts'
import { trackTableModelFactory } from '../../TrackTable/trackTableModel.ts'
import HierarchicalTrackSelector from './HierarchicalTrackSelector.tsx'

import type { HierarchicalTrackSelectorModel } from '../model.ts'

// test data

// mock
jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

function timeout(ms: number) {
  return new Promise(res => setTimeout(res, ms))
}

afterEach(() => {
  jest.restoreAllMocks()
  localStorage.clear()
  sessionStorage.clear()
})

test('no tracks', () => {
  const session = createTestSession()
  const firstView = session.addView('LinearGenomeView')
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )
  expect(model.allTracks[0]!.tracks.length).toBe(0)
})

test('sm uncategorized tracks', async () => {
  // session tracks
  const session = addTestData(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  const { findAllByTestId: f } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )
  expect((await f(/htsTrackLabel/)).map(e => e.textContent)).toMatchSnapshot()
})

test('sm categorized tracks', async () => {
  const session = addTestData(createTestSession())

  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  await firstView.launchTrack(session.sessionTracks[0]!.trackId)
  await firstView.launchTrack(session.sessionTracks[1]!.trackId)
  firstView.tracks[0]!.configuration.setSlot('category', ['Foo Category'])
  firstView.tracks[1]!.configuration.setSlot('category', [
    'Foo Category',
    'Bar Category',
  ])
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  const { findAllByTestId: f } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )

  expect((await f(/htsTrackLabel/)).map(e => e.textContent)).toMatchSnapshot()
})

test('localstorage preference - collapse categorized tracks', async () => {
  localStorage.setItem(
    'collapsedCategories-/-volMyt1-LinearGenomeView',
    '[["Tracks-Foo Category",true]]',
  )
  const session = addCategorizedTestData(createTestSession({ adminMode: true }))

  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  await firstView.launchTrack('fooC')
  await firstView.launchTrack('barC')
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  const { findAllByTestId: f } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )
  await timeout(1000)
  expect((await f(/htsTrackLabel/)).map(e => e.textContent)).toMatchSnapshot()
})

test('configuration preference - collapse categorized tracks', async () => {
  const session = addCategorizedTestData(
    createTestSession({
      adminMode: true,
      jbrowseConfig: {
        configuration: {
          hierarchical: {
            defaultCollapsed: {
              categoryNames: ['Foo Category'],
            },
          },
        },
      },
    }),
  )

  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  await firstView.launchTrack('fooC')
  await firstView.launchTrack('barC')
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  const { findAllByTestId: f } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )

  expect((await f(/htsTrackLabel/)).map(e => e.textContent)).toMatchSnapshot()
})

// a non-admin's added tracks land in session.sessionTracks and the selector
// groups them under "Session tracks" from that membership (not a trackId
// suffix), so a track's own category nests beneath it.
test('session tracks are grouped under the Session tracks category', () => {
  const session = addTestData(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  const tracksGroup = model.hierarchy.children[0]!
  const sessionCategory = tracksGroup.children.find(
    c => c.name === ' Session tracks',
  )!
  expect(sessionCategory).toBeDefined()
  expect(
    sessionCategory.children
      .map(c => c.name)
      .sort((a, b) => a.localeCompare(b)),
  ).toEqual(['barC', 'fooC'])
})

// the five sorting tests below draw their tracks from test_order/config.json,
// whose tracks are all `volvox` — so the view has to be on volvox too. They
// used to name volMyt1, an assembly no such session has, and passed only
// because an unresolvable view assembly used to switch assembly filtering off
// entirely rather than match nothing (see filterTracks)
test('unsorted categories', async () => {
  const session = createTestSession({
    jbrowseConfig: conf,
  })
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volvox',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })

  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  const { findAllByTestId } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )

  expect(
    (await findAllByTestId(/htsTrackLabel/)).map(e => e.textContent),
  ).toMatchSnapshot()
})

test('configuration preference - sorting categories', async () => {
  const session = createTestSession({
    jbrowseConfig: {
      tracks: shuffle(conf.tracks),
      configuration: {
        hierarchical: {
          sort: {
            categories: true,
          },
        },
      },
    },
  })

  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volvox',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })

  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  const { findAllByTestId } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )

  expect(
    (await findAllByTestId(/htsCategory/)).map(e => e.textContent),
  ).toMatchSnapshot()
})

test('configuration preference - sorting track names', async () => {
  const session = createTestSession({
    jbrowseConfig: {
      tracks: shuffle(conf.tracks),
      configuration: {
        hierarchical: {
          sort: {
            trackNames: true,
          },
        },
      },
    },
  })

  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volvox',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })

  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  const { findAllByTestId } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )

  expect(
    (await findAllByTestId(/htsCategory/)).map(e => e.textContent),
  ).toMatchSnapshot()
})

// the tree's order is the config's alone: a choice an older build stored under
// these keys once overrode every config on the origin, a hub's included
test('a stored sort choice does not override the config', async () => {
  localStorage.setItem('sortTrackNames', 'false')
  localStorage.setItem('sortCategories', 'false')
  const session = createTestSession({
    jbrowseConfig: {
      tracks: shuffle(conf.tracks),
      configuration: {
        hierarchical: {
          sort: {
            trackNames: true,
            categories: true,
          },
        },
      },
    },
  })
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  const { findAllByTestId } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )

  const categories = (await findAllByTestId(/htsCategory-/)).map(
    e => e.textContent,
  )
  expect(categories).toEqual(categories.toSorted())
})

test('ctrl+click toggles track selection', async () => {
  const session = addTestData(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  const { findAllByTestId } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )

  // find all track labels and get the first one
  const trackLabels = await findAllByTestId(/htsTrackLabel/)
  const trackLabel = trackLabels[0]!
  const formControlLabel = trackLabel.closest('label')!

  // initially no selection
  expect(model.selection.length).toBe(0)

  // ctrl+click adds to selection
  fireEvent.click(formControlLabel, { ctrlKey: true })
  expect(model.selection.length).toBe(1)

  // ctrl+click again removes from selection
  fireEvent.click(formControlLabel, { ctrlKey: true })
  expect(model.selection.length).toBe(0)
})

test('meta+click (Cmd on Mac) toggles track selection', async () => {
  const session = addTestData(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  const { findAllByTestId } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )

  const trackLabels = await findAllByTestId(/htsTrackLabel/)
  const trackLabel = trackLabels[0]!
  const formControlLabel = trackLabel.closest('label')!

  expect(model.selection.length).toBe(0)

  // meta+click (Cmd on Mac) adds to selection
  fireEvent.click(formControlLabel, { metaKey: true })
  expect(model.selection.length).toBe(1)

  // meta+click again removes from selection
  fireEvent.click(formControlLabel, { metaKey: true })
  expect(model.selection.length).toBe(0)
})

test('ctrl+click on multiple tracks adds all to selection', async () => {
  const session = addTestData(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  const { findAllByTestId } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )

  const trackLabels = await findAllByTestId(/htsTrackLabel/)
  expect(trackLabels.length).toBeGreaterThanOrEqual(2)

  const formControlLabel1 = trackLabels[0]!.closest('label')!
  const formControlLabel2 = trackLabels[1]!.closest('label')!

  expect(model.selection.length).toBe(0)

  // ctrl+click first track
  fireEvent.click(formControlLabel1, { ctrlKey: true })
  expect(model.selection.length).toBe(1)

  // ctrl+click second track
  fireEvent.click(formControlLabel2, { ctrlKey: true })
  expect(model.selection.length).toBe(2)

  // ctrl+click first track again removes it
  fireEvent.click(formControlLabel1, { ctrlKey: true })
  expect(model.selection.length).toBe(1)
})

test('regular click does not affect selection', async () => {
  const session = addTestData(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  const { findAllByTestId } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )

  const trackLabels = await findAllByTestId(/htsTrackLabel/)
  const trackLabel = trackLabels[0]!
  const formControlLabel = trackLabel.closest('label')!

  // first add to selection with ctrl+click
  fireEvent.click(formControlLabel, { ctrlKey: true })
  expect(model.selection.length).toBe(1)

  // regular click should not change selection
  fireEvent.click(formControlLabel)
  expect(model.selection.length).toBe(1)
})

test('checkbox click toggles track visibility', async () => {
  const session = addTestData(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  const { findAllByRole } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )

  const checkboxes = await findAllByRole('checkbox')
  const checkbox = checkboxes[0]! as HTMLInputElement

  // initially track is not shown
  expect(checkbox.checked).toBe(false)
  expect(firstView.tracks.length).toBe(0)

  // click checkbox to show track — the show goes through the async
  // launchTrack path now
  fireEvent.click(checkbox)
  await waitFor(() => {
    expect(firstView.tracks.length).toBe(1)
  })

  // click checkbox again to hide track
  fireEvent.click(checkbox)
  await waitFor(() => {
    expect(firstView.tracks.length).toBe(0)
  })
})

test('filter text filters tracks', async () => {
  const session = addTestData(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  const { findAllByTestId, queryAllByTestId } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )

  // initially all tracks visible (includes reference sequence track)
  const initialLabels = await findAllByTestId(/htsTrackLabel/)
  const initialCount = initialLabels.length

  // filter to only show fooC
  model.setFilterText('fooC')

  // wait for re-render and check filtered results
  await timeout(100)
  const filteredLabels = queryAllByTestId(/htsTrackLabel/)
  expect(filteredLabels.length).toBe(1)
  expect(filteredLabels[0]!.textContent).toBe('fooC')

  // clear filter shows all tracks again
  model.clearFilterText()
  await timeout(100)
  const clearedLabels = queryAllByTestId(/htsTrackLabel/)
  expect(clearedLabels.length).toBe(initialCount)
})

test('model tracks favorites', () => {
  const session = addTestData(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  // initially no favorites
  expect(model.favorites.length).toBe(0)
  expect(model.isFavorite('fooC')).toBe(false)

  // add to favorites
  model.addToFavorites('fooC')
  expect(model.favorites.length).toBe(1)
  expect(model.isFavorite('fooC')).toBe(true)

  // add another
  model.addToFavorites('barC')
  expect(model.favorites.length).toBe(2)

  // remove from favorites
  model.removeFromFavorites('fooC')
  expect(model.favorites.length).toBe(1)
  expect(model.isFavorite('fooC')).toBe(false)
  expect(model.isFavorite('barC')).toBe(true)

  // clear all favorites
  model.clearFavorites()
  expect(model.favorites.length).toBe(0)
})

test('model tracks recently used', () => {
  const session = addTestData(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  // initially no recently used
  expect(model.recentlyUsed.length).toBe(0)
  expect(model.isRecentlyUsed('fooC')).toBe(false)

  // add to recently used
  model.addToRecentlyUsed('fooC')
  expect(model.recentlyUsed.length).toBe(1)
  expect(model.isRecentlyUsed('fooC')).toBe(true)

  // adding same track again doesn't duplicate
  model.addToRecentlyUsed('fooC')
  expect(model.recentlyUsed.length).toBe(1)

  // add another
  model.addToRecentlyUsed('barC')
  expect(model.recentlyUsed.length).toBe(2)

  // clear recently used
  model.clearRecentlyUsed()
  expect(model.recentlyUsed.length).toBe(0)
})

test('model selection methods', () => {
  const session = addTestData(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  const tracks = model.allTrackConfigurations.map(t => t.trackId)
  expect(tracks.length).toBeGreaterThanOrEqual(2)

  // initially no selection
  expect(model.selection.length).toBe(0)
  expect(model.isSelected(tracks[0]!)).toBe(false)

  // setSelection replaces entire selection
  model.setSelection([tracks[0]!])
  expect(model.selection.length).toBe(1)
  expect(model.isSelected(tracks[0]!)).toBe(true)

  // addToSelection appends
  model.addToSelection([tracks[1]!])
  expect(model.selection.length).toBe(2)
  expect(model.isSelected(tracks[0]!)).toBe(true)
  expect(model.isSelected(tracks[1]!)).toBe(true)

  // addToSelection deduplicates
  model.addToSelection([tracks[0]!])
  expect(model.selection.length).toBe(2)

  // removeFromSelection removes specific tracks
  model.removeFromSelection([tracks[0]!])
  expect(model.selection.length).toBe(1)
  expect(model.isSelected(tracks[0]!)).toBe(false)
  expect(model.isSelected(tracks[1]!)).toBe(true)

  // clearSelection removes all
  model.clearSelection()
  expect(model.selection.length).toBe(0)
})

// deleting a track takes it out of the selector's track map, so the selected
// trackId stops resolving and the shopping cart stops counting a track that no
// longer exists
test('deleting a selected track drops it from the selection', () => {
  const session = addTestData(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  const track = session.tracks.find(t => t.trackId === 'fooC')!
  model.setSelection([track.trackId])
  expect(model.selection.length).toBe(1)

  session.deleteTrackConf(track)
  expect(model.selection.length).toBe(0)
  expect(model.selectionSet.size).toBe(0)
})

// a non-admin's edit to an admin track resolves through a fresh merged config
// object (ADR-032), so a selection keyed by config identity kept counting the
// track in the cart while its row went back to looking unselected
test('editing a track keeps it selected', () => {
  const session = createTestSession({
    adminMode: false,
    jbrowseConfig: {
      tracks: [
        {
          trackId: 'fooC',
          name: 'fooC',
          assemblyNames: ['volMyt1'],
          type: 'FeatureTrack',
          adapter: { type: 'FromConfigAdapter', features: [] },
        },
      ],
    },
  })
  addTestAssembly(session)
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  model.setSelection(['fooC'])
  expect(model.isSelected('fooC')).toBe(true)

  session.updateTrackConfiguration({
    trackId: 'fooC',
    name: 'renamed',
    assemblyNames: ['volMyt1'],
    type: 'FeatureTrack',
    adapter: { type: 'FromConfigAdapter', features: [] },
  })

  expect(model.isSelected('fooC')).toBe(true)
  expect(model.selection.length).toBe(1)
})

test('category collapse and expand', async () => {
  const session = addTestData(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  // collapse a category
  model.setCategoryCollapsed('Tracks', true)
  expect(model.categoryMode.get('Tracks')).toBe('collapsed')

  // toggle category
  model.toggleCategory('Tracks')
  expect(model.categoryMode.get('Tracks')).toBeUndefined()
})

// collapsed and folder are the same slot, so a category that was collapsed
// before being turned into a folder comes back expanded, not collapsed
test('leaving folder mode expands the category', () => {
  const session = addTestDataWithDeepCategories(
    createTestSession({ adminMode: true }),
  )
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel
  const histone = 'Tracks-Epigenomics,Histone Marks'

  model.setCategoryCollapsed(histone, true)
  model.setFolderCategory(histone, true)
  expect(model.categoryMode.get(histone)).toBe('folder')

  model.setFolderCategory(histone, false)
  expect(model.categoryMode.get(histone)).toBeUndefined()
  expect(trackNames(model)).toContain('H3K4me3')
})

// a folder is a mode the user chose, not an accordion that happens to be shut,
// so a bulk collapse can't quietly turn it into a collapsed category — which
// "expand all" would then open, losing the folder for good
test('bulk collapse leaves folders alone', () => {
  const session = addTestDataWithDeepCategories(
    createTestSession({ adminMode: true }),
  )
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel
  const histone = 'Tracks-Epigenomics,Histone Marks'

  model.setFolderCategory(histone, true)
  model.setCategoriesCollapsed([histone], true)
  expect(model.categoryMode.get(histone)).toBe('folder')

  model.toggleCategory(histone)
  expect(model.categoryMode.get(histone)).toBe('folder')
})

// -------------------------- Track table model tests -

test('table model filter text', () => {
  const session = addTestData(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel
  const table = trackTableModelFactory().create({})
  table.setTrackSource(
    () => model.allTrackConfigurations,
    getSession(model),
    model.assemblyNames,
  )

  // initially empty filter
  expect(table.filterText).toBe('')

  // set filter text
  table.setFilterText('foo')
  expect(table.filterText).toBe('foo')

  // rows should be filtered
  const filteredRows = table.rows.filter(r => r.name.includes('foo'))
  expect(table.rows.length).toBe(filteredRows.length)
})

test('table model column filters', () => {
  const session = addTestData(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel
  const table = trackTableModelFactory().create({})
  table.setTrackSource(
    () => model.allTrackConfigurations,
    getSession(model),
    model.assemblyNames,
  )

  // initially no filters
  expect(table.filters.size).toBe(0)

  // the reference sequence track joins allTrackConfigurations only once
  // assemblyManager.get has resolved the assembly, so warm it before counting
  void model.allTrackConfigurations.length

  // all rows visible initially
  const initialRowCount = table.filteredRows.length

  // set a filter
  table.setFilter('adapter', ['FromConfigAdapter'])
  expect(table.filters.get('adapter')).toEqual(['FromConfigAdapter'])

  // filteredRows should only include matching rows
  expect(table.filteredRows.every(r => r.adapter === 'FromConfigAdapter')).toBe(
    true,
  )

  // clear filter by setting empty array
  table.setFilter('adapter', [])
  expect(table.filteredRows.length).toBe(initialRowCount)
})

// the table model is created per-dialog and destroyed on close; verify
// destroy tears it down without cascading into the shared session track configs
test('table model destroy is safe', () => {
  const session = addTestData(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel
  const table = trackTableModelFactory().create({})
  table.setTrackSource(
    () => model.allTrackConfigurations,
    getSession(model),
    model.assemblyNames,
  )

  // exercise the afterAttach autorun so there's a disposer to clean up
  expect(table.fields.length).toBeGreaterThan(0)
  const sharedConf = model.allTrackConfigurations[0]!
  expect(isAlive(sharedConf)).toBe(true)

  destroy(table)

  expect(isAlive(table)).toBe(false)
  // destroying the table model must not destroy the session-owned configs it
  // merely referenced
  expect(isAlive(sharedConf)).toBe(true)
  expect(model.allTrackConfigurations.length).toBeGreaterThan(0)
})

test('setTracksShown toggles tracks on the view', async () => {
  const session = addTestData(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  setTracksShown(model, ['fooC', 'barC'], true)
  await waitFor(() => {
    expect([...model.shownTrackIds].toSorted()).toEqual(['barC', 'fooC'])
  })

  setTracksShown(model, ['fooC'], false)
  await waitFor(() => {
    expect([...model.shownTrackIds]).toEqual(['barC'])
  })
})

test('table model rows contain expected data', () => {
  const session = addTestData(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel
  const table = trackTableModelFactory().create({})
  table.setTrackSource(
    () => model.allTrackConfigurations,
    getSession(model),
    model.assemblyNames,
  )

  // rows should have expected structure
  expect(table.rows.length).toBeGreaterThan(0)

  const row = table.rows.find(r => r.id === 'fooC')
  expect(row).toBeDefined()
  expect(row!.name).toBe('fooC')
  expect(row!.adapter).toBe('FromConfigAdapter')
  expect(row!.conf).toBeDefined()
})

test('table model fields includes expected columns', () => {
  const session = addTestData(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel
  const table = trackTableModelFactory().create({})
  table.setTrackSource(
    () => model.allTrackConfigurations,
    getSession(model),
    model.assemblyNames,
  )

  expect(table.fields).toContain('name')
  expect(table.fields).toContain('adapter')
})

test('table model multiple column filters', () => {
  const session = addTestData(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel
  const table = trackTableModelFactory().create({})
  table.setTrackSource(
    () => model.allTrackConfigurations,
    getSession(model),
    model.assemblyNames,
  )

  const initialCount = table.filteredRows.length

  // apply filter to adapter column
  table.setFilter('adapter', ['FromConfigAdapter'])
  const afterFirstFilter = table.filteredRows.length

  // apply second filter - results should be intersection
  table.setFilter('name', ['fooC'])
  const afterSecondFilter = table.filteredRows.length

  expect(afterSecondFilter).toBeLessThanOrEqual(afterFirstFilter)
  expect(afterFirstFilter).toBeLessThanOrEqual(initialCount)

  // verify the remaining row matches both filters
  if (afterSecondFilter > 0) {
    expect(table.filteredRows[0]!.adapter).toBe('FromConfigAdapter')
    expect(table.filteredRows[0]!.name).toBe('fooC')
  }
})

test('table model filter with multiple values', () => {
  const session = addTestData(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel
  const table = trackTableModelFactory().create({})
  table.setTrackSource(
    () => model.allTrackConfigurations,
    getSession(model),
    model.assemblyNames,
  )

  // filter with multiple allowed values (OR logic within column)
  table.setFilter('name', ['fooC', 'barC'])

  // should include rows matching either value
  const names = table.filteredRows.map(r => r.name)
  expect(names).toContain('fooC')
  expect(names).toContain('barC')
})

test('table model column visibility', () => {
  const session = addTestData(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel
  const table = trackTableModelFactory().create({})
  table.setTrackSource(
    () => model.allTrackConfigurations,
    getSession(model),
    model.assemblyNames,
  )

  // the adapter is never a default column, but the user can show it
  expect(table.shownColumns(9)).not.toContain('adapter')
  table.setColumnVisible('adapter', true)
  expect(table.shownColumns(9)).toContain('adapter')
  table.setColumnVisible('adapter', false)
  expect(table.shownColumns(9)).not.toContain('adapter')
})

test('table and hierarchical filter text are independent', () => {
  const session = addTestData(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel
  const table = trackTableModelFactory().create({})
  table.setTrackSource(
    () => model.allTrackConfigurations,
    getSession(model),
    model.assemblyNames,
  )

  // set hierarchical filter
  model.setFilterText('foo')
  expect(model.filterText).toBe('foo')
  expect(table.filterText).toBe('')

  // set table filter
  table.setFilterText('bar')
  expect(model.filterText).toBe('foo')
  expect(table.filterText).toBe('bar')

  // clear hierarchical filter
  model.clearFilterText()
  expect(model.filterText).toBe('')
  expect(table.filterText).toBe('bar')
})

test('table filter drilling down behavior', () => {
  const session = addTestDataWithCategories(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel
  const table = trackTableModelFactory().create({})
  table.setTrackSource(
    () => model.allTrackConfigurations,
    getSession(model),
    model.assemblyNames,
  )

  // get initial state
  const allRows = table.filteredRows
  const initialCount = allRows.length
  expect(initialCount).toBeGreaterThanOrEqual(3)

  // simulate selecting a category facet value
  table.setFilter('category', ['Genes'])
  const afterCategoryFilter = table.filteredRows

  // should have fewer rows after filtering
  expect(afterCategoryFilter.length).toBeLessThan(initialCount)

  // all remaining rows should have the selected category
  expect(afterCategoryFilter.every(r => r.category === 'Genes')).toBe(true)

  // add another filter - simulate drilling down
  table.setFilter('adapter', ['FromConfigAdapter'])
  const afterDrillDown = table.filteredRows

  // should have equal or fewer rows
  expect(afterDrillDown.length).toBeLessThanOrEqual(afterCategoryFilter.length)

  // all rows should match both filters
  for (const row of afterDrillDown) {
    expect(row.category).toBe('Genes')
    expect(row.adapter).toBe('FromConfigAdapter')
  }

  // clearing one filter should show more rows again
  table.setFilter('category', [])
  expect(table.filteredRows.length).toBeGreaterThanOrEqual(
    afterDrillDown.length,
  )
})

test('table filter tracks unique values per column', () => {
  const session = addTestDataWithCategories(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel
  const table = trackTableModelFactory().create({})
  table.setTrackSource(
    () => model.allTrackConfigurations,
    getSession(model),
    model.assemblyNames,
  )

  // get unique categories from rows
  const categories = [
    ...new Set(table.rows.map(r => r.category).filter(Boolean)),
  ]

  // should have multiple categories from test data
  expect(categories.length).toBeGreaterThanOrEqual(2)
  expect(categories).toContain('Genes')
  expect(categories).toContain('Alignments')
})

// -------------------------- utility function tests -

test('getRootKeys includes string, number, and boolean values', () => {
  const obj = {
    name: 'track1',
    year: 2020,
    active: true,
    nested: { a: 1 },
    list: [1, 2],
    empty: null,
    missing: undefined,
  }
  const keys = getRootKeys(obj)
  expect(keys).toContain('name')
  expect(keys).toContain('year')
  expect(keys).toContain('active')
  expect(keys).not.toContain('nested')
  expect(keys).not.toContain('list')
  expect(keys).not.toContain('empty')
  expect(keys).not.toContain('missing')
})

test('getRootKeys handles empty object', () => {
  expect(getRootKeys({})).toEqual([])
})

test('getRowStr extracts regular fields', () => {
  const row = { id: '1', name: 'track1', category: 'Genes' }
  expect(getRowStr('name', row)).toBe('track1')
  expect(getRowStr('category', row)).toBe('Genes')
})

test('getRowStr extracts metadata fields', () => {
  const row = { id: '1', metadata: { tissue: 'brain', year: 2020 } }
  expect(getRowStr('metadata.tissue', row)).toBe('brain')
  expect(getRowStr('metadata.year', row)).toBe('2020')
})

test('getRowStr returns empty string for missing fields', () => {
  const row = { id: '1', metadata: {} }
  expect(getRowStr('missing', row)).toBe('')
  expect(getRowStr('metadata.missing', row)).toBe('')
})

// -------------------------- metadata table model tests -

test('table model exposes metadata keys from tracks', () => {
  const session = addTestDataWithMetadata(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel
  const table = trackTableModelFactory().create({})
  table.setTrackSource(
    () => model.allTrackConfigurations,
    getSession(model),
    model.assemblyNames,
  )

  expect(table.metadataKeys).toContain('tissue')
  expect(table.metadataKeys).toContain('species')
})

test('table model search matches non-string metadata', () => {
  const session = addTestDataWithMetadata(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel
  const table = trackTableModelFactory().create({})
  table.setTrackSource(
    () => model.allTrackConfigurations,
    getSession(model),
    model.assemblyNames,
  )

  // search for numeric metadata value
  table.setFilterText('2020')
  expect(table.rows.length).toBeGreaterThan(0)
  expect(table.rows.some(r => r.metadata.year === 2020)).toBe(true)

  // search for boolean metadata value
  table.setFilterText('true')
  expect(table.rows.length).toBeGreaterThan(0)
})

test('table model filters on metadata columns', () => {
  const session = addTestDataWithMetadata(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel
  const table = trackTableModelFactory().create({})
  table.setTrackSource(
    () => model.allTrackConfigurations,
    getSession(model),
    model.assemblyNames,
  )

  const initialCount = table.filteredRows.length

  // filter on metadata.tissue
  table.setFilter('metadata.tissue', ['brain'])
  expect(table.filteredRows.length).toBeLessThan(initialCount)
  expect(table.filteredRows.every(r => r.metadata.tissue === 'brain')).toBe(
    true,
  )
})

test('table model fields include metadata columns with prefix', () => {
  const session = addTestDataWithMetadata(createTestSession())
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel
  const table = trackTableModelFactory().create({})
  table.setTrackSource(
    () => model.allTrackConfigurations,
    getSession(model),
    model.assemblyNames,
  )

  const metadataFields = table.fields.filter(f => f.startsWith('metadata.'))
  expect(metadataFields).toContain('metadata.tissue')
  expect(metadataFields).toContain('metadata.species')
})

// -------------------------- category-based folder tests -

test('category-based folder hides children when toggled', async () => {
  const session = addTestDataWithDeepCategories(
    createTestSession({ adminMode: true }),
  )
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  const { findAllByTestId } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )

  // all tracks should be visible initially
  const trackLabels = await findAllByTestId(/htsTrackLabel/)
  const names = trackLabels.map(e => e.textContent)
  expect(names).toContain('H3K4me3')
  expect(names).toContain('H3K27ac')
  expect(names).toContain('Regular Track')
})

test('category-based folder hierarchy model groups correctly', () => {
  const session = addTestDataWithDeepCategories(
    createTestSession({ adminMode: true }),
  )
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  const tracksGroup = model.hierarchy.children[0]!
  const epigenomicsCategory = tracksGroup.children.find(
    c => c.name === 'Epigenomics',
  )!
  expect(epigenomicsCategory).toBeDefined()

  const histoneCategory = epigenomicsCategory.children.find(
    c => c.name === 'Histone Marks',
  )
  expect(histoneCategory).toBeDefined()
  expect(histoneCategory!.type).toBe('category')
  expect(histoneCategory!.children.length).toBe(2)
})

test('a folder category hides its children', () => {
  const session = addTestDataWithDeepCategories(
    createTestSession({ adminMode: true }),
  )
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      {
        assemblyName: 'volMyt1',
        refName: 'ctgA',
        start: 0,
        end: 1000,
      },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  const tracksGroup = model.hierarchy.children[0]!
  const epigenomicsCategory = tracksGroup.children.find(
    c => c.name === 'Epigenomics',
  )!
  const histoneCategory = epigenomicsCategory.children.find(
    c => c.name === 'Histone Marks',
  )!

  expect(trackNames(model)).toContain('H3K4me3')
  expect(trackNames(model)).toContain('H3K27ac')

  model.setFolderCategory(histoneCategory.id, true)

  expect(trackNames(model)).not.toContain('H3K4me3')
  expect(trackNames(model)).not.toContain('H3K27ac')
  expect(trackNames(model)).toContain('Regular Track')
  // the folder row reports what it is hiding, whether or not any is shown
  expect(model.folderCategoryStats.get(histoneCategory.id)).toEqual({
    active: 0,
    total: 2,
  })
})

// A folder swallows its subtree, and a collapsed category hides it, so without
// this a query would match a track and render nothing at all
test('filtering reaches tracks inside a folder or a collapsed category', () => {
  const session = addTestDataWithDeepCategories(
    createTestSession({ adminMode: true }),
  )
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel
  const histone = 'Tracks-Epigenomics,Histone Marks'

  model.setFolderCategory(histone, true)
  model.setFilterText('H3K4me3')
  expect(trackNames(model)).toEqual(['H3K4me3'])

  model.setFolderCategory(histone, false)
  model.setCategoryCollapsed(histone, true)
  expect(trackNames(model)).toEqual(['H3K4me3'])

  // clearing the box restores exactly the mode the user left behind
  model.clearFilterText()
  expect(model.categoryMode.get(histone)).toBe('collapsed')
  expect(trackNames(model)).not.toContain('H3K4me3')
})

test('the tree and the table share one filter box and one set of facet filters', () => {
  const session = addTestDataWithDeepCategories(
    createTestSession({ adminMode: true }),
  )
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel
  const table = model.trackTable

  table.setFilter('category', ['Epigenomics, Histone Marks'])
  expect(trackNames(model).toSorted()).toEqual(['H3K27ac', 'H3K4me3'])
  expect(table.sortedRows.map(r => r.name).toSorted()).toEqual([
    'H3K27ac',
    'H3K4me3',
  ])
  expect(model.trackTable.matchCounts?.matched).toBe(2)

  model.setFilterText('27ac')
  expect(trackNames(model)).toEqual(['H3K27ac'])
  expect(table.sortedRows.map(r => r.name)).toEqual(['H3K27ac'])

  table.setFilter('category', [])
  model.clearFilterText()
  expect(model.trackTable.matchCounts).toBeUndefined()
  expect(trackNames(model)).toContain('Regular Track')
})

// Epigenomics is a top-level category that also holds a direct track (Regular
// Track). collapseSubCategories must collapse only the nested Histone Marks
// subcategory, not the top-level Epigenomics; collapseTopLevelCategories does
// the reverse. Regression for findSubCategories sweeping in top-level
// categories that happen to contain tracks.
test('collapseSubCategories vs collapseTopLevelCategories scope', () => {
  const session = addTestDataWithDeepCategories(
    createTestSession({ adminMode: true }),
  )
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  model.clearCategoryModes()
  model.collapseSubCategories()
  expect(model.categoryMode.get('Tracks-Epigenomics,Histone Marks')).toBe(
    'collapsed',
  )
  expect(model.categoryMode.get('Tracks-Epigenomics')).toBeUndefined()

  model.clearCategoryModes()
  model.collapseTopLevelCategories()
  expect(model.categoryMode.get('Tracks-Epigenomics')).toBe('collapsed')
  expect(
    model.categoryMode.get('Tracks-Epigenomics,Histone Marks'),
  ).toBeUndefined()
})

// one mode per category in memory, but still two localStorage keys, so a build
// without this change reads back what this one wrote
test('category modes persist as the collapsed and folder lists', async () => {
  const session = addTestDataWithDeepCategories(
    createTestSession({ adminMode: true }),
  )
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  model.setCategoryCollapsed('Tracks-Epigenomics', true)
  model.setFolderCategory('Tracks-Epigenomics,Histone Marks', true)
  await timeout(1)

  expect(
    JSON.parse(
      localStorage.getItem('collapsedCategories-/-volMyt1-LinearGenomeView')!,
    ),
  ).toEqual([['Tracks-Epigenomics', true]])
  expect(
    JSON.parse(
      localStorage.getItem('folderCategories-/-volMyt1-LinearGenomeView')!,
    ),
  ).toEqual(['Tracks-Epigenomics,Histone Marks'])
})

// Foo Category holds fooC and the Bar Category subcategory, which holds barC.
// Each call is a fresh visit, reading what the last one left in localStorage
function categorizedSelector(
  hierarchical: Record<string, unknown> = {},
  connections: Record<string, unknown>[] = [],
) {
  const session = addCategorizedTestData(
    createTestSession({
      adminMode: true,
      jbrowseConfig: { configuration: { hierarchical }, connections },
    }),
  )
  const view = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model = view.activateTrackSelector() as HierarchicalTrackSelectorModel
  return { session, model }
}

function featureTrack(trackId: string, category: string[]) {
  return {
    trackId,
    name: trackId,
    assemblyNames: ['volMyt1'],
    type: 'FeatureTrack',
    category,
    adapter: { type: 'FromConfigAdapter', features: [] },
  }
}

function rowMode(model: HierarchicalTrackSelectorModel, id: string) {
  return model.rows.find(r => r.item.id === id)?.mode
}

const foo = 'Tracks-Foo Category'
const fooBar = 'Tracks-Foo Category,Bar Category'
const collapsedKey = 'collapsedCategories-/-volMyt1-LinearGenomeView'
const folderKey = 'folderCategories-/-volMyt1-LinearGenomeView'

// an untouched visit stores no choices, so a default the admin adds later
// still reaches this user
test('a collapse default added after a visit still applies', async () => {
  categorizedSelector()
  await timeout(1)
  expect(localStorage.getItem(collapsedKey)).toBe('[]')

  const { model } = categorizedSelector({
    defaultCollapsed: { categoryNames: ['Foo Category'] },
  })
  expect(rowMode(model, foo)).toBe('collapsed')
})

test('subCategories collapses a subcategory that appears after load', () => {
  const { session, model } = categorizedSelector({
    defaultCollapsed: { subCategories: true },
  })
  expect(rowMode(model, foo)).toBe('expanded')
  expect(rowMode(model, fooBar)).toBe('collapsed')

  session.publishTrackConf(
    featureTrack('bazC', ['Foo Category', 'Baz Category']),
  )
  expect(rowMode(model, 'Tracks-Foo Category,Baz Category')).toBe('collapsed')
})

// a choice against the config's default is the one kind that must be stored
// as an explicit expanded, or the next visit resolves the default again
test('expanding a default collapse and listing a default folder survive a reload', async () => {
  const hierarchical = {
    defaultCollapsed: { categoryNames: ['Foo Category'] },
    defaultFolderCategories: ['Foo Category,Bar Category'],
  }
  const { model } = categorizedSelector(hierarchical)
  expect(rowMode(model, foo)).toBe('collapsed')
  model.toggleCategory(foo)
  expect(rowMode(model, fooBar)).toBe('folder')

  const { findByTestId, findByText } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )
  fireEvent.click(await findByTestId('htsCategoryMenu-Bar Category'))
  fireEvent.click(await findByText('Show as list'))
  expect(rowMode(model, fooBar)).toBe('expanded')
  await timeout(1)
  expect(JSON.parse(localStorage.getItem(collapsedKey)!)).toEqual([
    [foo, false],
    [fooBar, false],
  ])

  const reloaded = categorizedSelector(hierarchical).model
  expect(rowMode(reloaded, foo)).toBe('expanded')
  expect(rowMode(reloaded, fooBar)).toBe('expanded')
})

// an older build wrote its defaults into the lists, and v4 wrote an expand as
// [id, false]; both read back as the user's own choices
test('category lists an older build wrote still read', () => {
  localStorage.setItem(collapsedKey, JSON.stringify([[foo, false]]))
  localStorage.setItem(folderKey, JSON.stringify([fooBar]))
  const { model } = categorizedSelector({
    defaultCollapsed: { categoryNames: ['Foo Category'] },
  })
  expect(rowMode(model, foo)).toBe('expanded')
  expect(rowMode(model, fooBar)).toBe('folder')
})

test('topLevelCategories collapses top-level categories only', () => {
  const { model } = categorizedSelector({
    defaultCollapsed: { topLevelCategories: true },
  })
  expect(rowMode(model, foo)).toBe('collapsed')
  model.toggleCategory(foo)
  expect(rowMode(model, fooBar)).toBe('expanded')
})

test('a default folder wins over a default collapse, and Expand all passes it by', async () => {
  const { model } = categorizedSelector({
    defaultCollapsed: { topLevelCategories: true, subCategories: true },
    defaultFolderCategories: ['Foo Category,Bar Category'],
  })
  expect(rowMode(model, foo)).toBe('collapsed')
  const { findByTestId, findByText } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )
  fireEvent.click(await findByTestId('htsCategoryMenu-Tracks'))
  fireEvent.click(await findByText('Expand all categories'))
  expect(rowMode(model, foo)).toBe('expanded')
  expect(rowMode(model, fooBar)).toBe('folder')
})

test("a connection's categories take the collapse defaults once it loads, and keep the user's choices", async () => {
  // restored in afterEach
  jest.spyOn(global, 'fetch').mockImplementation(async () =>
    Response.json({
      tracks: [featureTrack('h1', ['Cat']), featureTrack('h2', ['Cat', 'Sub'])],
    }),
  )
  const visit = () =>
    categorizedSelector(
      { defaultCollapsed: { topLevelCategories: true, subCategories: true } },
      [
        {
          connectionId: 'hub',
          type: 'JB2TrackHubConnection',
          name: 'Hub',
          assemblyNames: ['volMyt1'],
          configJsonLocation: { uri: 'https://example.com/config.json' },
        },
      ],
    )
  const hub = 'connection-hub'
  const cat = `${hub}-Cat`
  const sub = `${hub}-Cat,Sub`

  const { session, model } = visit()
  expect(rowMode(model, hub)).toBe('collapsed')
  model.toggleCategory(hub)
  expect(session.connectionInstances).toHaveLength(1)
  await waitFor(() => {
    expect(rowMode(model, cat)).toBe('collapsed')
  })
  model.toggleCategory(cat)
  expect(rowMode(model, sub)).toBe('collapsed')

  model.toggleCategory(hub)
  expect(rowMode(model, hub)).toBe('collapsed')
  model.toggleCategory(hub)
  expect(rowMode(model, cat)).toBe('expanded')

  // the connection is dormant again after a reload, so its row is shut
  const { model: reloaded } = visit()
  expect(rowMode(reloaded, hub)).toBe('collapsed')
  reloaded.toggleCategory(hub)
  await waitFor(() => {
    expect(rowMode(reloaded, cat)).toBe('expanded')
  })
  expect(rowMode(reloaded, sub)).toBe('collapsed')
})

// a track the user adds has to show up, so the config's collapse defaults
// skip Session tracks and the categories under it
test('a session track added after load is drawn, and collapsing Session tracks sticks', () => {
  const visit = () => {
    const session = addTestAssembly(
      createTestSession({
        jbrowseConfig: {
          configuration: {
            hierarchical: {
              defaultCollapsed: {
                topLevelCategories: true,
                subCategories: true,
              },
            },
          },
          tracks: [featureTrack('siteTrack', ['Foo Category'])],
        },
      }),
    )
    const view = session.addView('LinearGenomeView', {
      displayedRegions: [
        { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
      ],
    })
    const model = view.activateTrackSelector() as HierarchicalTrackSelectorModel
    session.addTrackConf(featureTrack('mine', ['Foo Category']))
    return model
  }
  const sessionTracks = 'Tracks- Session tracks'

  const model = visit()
  expect(rowMode(model, foo)).toBe('collapsed')
  expect(rowMode(model, sessionTracks)).toBe('expanded')
  expect(trackNames(model)).toContain('mine')

  model.toggleCategory(sessionTracks)
  expect(trackNames(model)).not.toContain('mine')
  expect(rowMode(visit(), sessionTracks)).toBe('collapsed')
})

// a locus jump hands the selector a new array of the same assembly names
test('navigating within an assembly rebuilds no track list', () => {
  const session = addTestData(createTestSession())
  const view = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  view.setWidth(800)
  const model = view.activateTrackSelector() as HierarchicalTrackSelectorModel
  const builds: unknown[] = []
  const dispose = autorun(() => {
    builds.push(model.allTracks)
  })
  view.setDisplayedRegions([
    { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 500 },
  ])
  dispose()
  expect(builds.length).toBe(1)
})

// another tab may have saved favorites since this one loaded them
test('a change to one setting rewrites only its own key', () => {
  const session = addTestData(createTestSession())
  const view = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model = view.activateTrackSelector() as HierarchicalTrackSelectorModel
  localStorage.setItem('favoriteTracks-/}', JSON.stringify(['otherTab']))
  model.addToRecentlyUsed('fooC')
  expect(JSON.parse(localStorage.getItem('favoriteTracks-/}')!)).toEqual([
    'otherTab',
  ])
})

test('stored category modes that are not pairs are skipped, and later ones save', () => {
  localStorage.setItem(collapsedKey, JSON.stringify([null, [foo, true]]))
  const { model } = categorizedSelector()
  expect(rowMode(model, foo)).toBe('collapsed')
  model.setCategoryCollapsed('Tracks', true)
  expect(JSON.parse(localStorage.getItem(collapsedKey)!)).toEqual([
    [foo, true],
    ['Tracks', true],
  ])
})

test('a bulk collapse saves once', () => {
  const { model } = categorizedSelector()
  const setItem = jest.spyOn(Storage.prototype, 'setItem')
  model.setCategoriesCollapsed([foo, fooBar], true)
  const keys = setItem.mock.calls.map(([key]) => key)
  setItem.mockRestore()
  expect(keys).toEqual([collapsedKey, folderKey])
})

test('a stored favorites value that is not a list of ids reads as none', () => {
  localStorage.setItem('favoriteTracks-/}', JSON.stringify({ fooC: true }))
  const session = addTestData(createTestSession())
  const view = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model = view.activateTrackSelector() as HierarchicalTrackSelectorModel
  expect(model.favorites).toEqual([])
  model.addToFavorites('fooC')
  expect(model.isFavorite('fooC')).toBe(true)
})

// a row virtualized away under the pointer gets no mouseout, so the next row
// entered has to clear the tooltip
test('entering a row without a description hides the tooltip', async () => {
  const session = addTestAssembly(createTestSession({ adminMode: true }))
  session.publishTrackConf({
    trackId: 'described',
    name: 'described',
    description: 'a description',
    category: ['Cat'],
    assemblyNames: ['volMyt1'],
    type: 'FeatureTrack',
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  const view = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model = view.activateTrackSelector() as HierarchicalTrackSelectorModel
  const { findByTestId, findByText, getByTestId, queryByText } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )
  fireEvent.mouseOver(await findByTestId('htsTrackLabel-Tracks,described'))
  expect(await findByText('a description')).toBeTruthy()
  fireEvent.mouseOver(getByTestId('htsCategory-Cat'))
  await waitFor(() => {
    expect(queryByText('a description')).toBeNull()
  })
})

test('a description waits for the pointer to settle before it opens', async () => {
  const session = addTestAssembly(createTestSession({ adminMode: true }))
  session.publishTrackConf({
    trackId: 'described',
    name: 'described',
    description: 'a description',
    assemblyNames: ['volMyt1'],
    type: 'FeatureTrack',
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  const view = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model = view.activateTrackSelector() as HierarchicalTrackSelectorModel
  const { findByTestId, findByText, queryByText } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )
  fireEvent.mouseOver(await findByTestId('htsTrackLabel-Tracks,described'))
  await new Promise(resolve => setTimeout(resolve, 300))
  expect(queryByText('a description')).toBeNull()
  expect(await findByText('a description')).toBeTruthy()
})

// An undescribed track still carries an empty data-tooltip; resting on it
// opened nothing but started MUI's no-delay window, so the next row popped.
test('resting on an undescribed track does not make the next description open at once', async () => {
  const session = addTestAssembly(createTestSession({ adminMode: true }))
  for (const [trackId, description] of [
    ['plain', undefined],
    ['described', 'a description'],
  ] as const) {
    session.publishTrackConf({
      trackId,
      name: trackId,
      description,
      assemblyNames: ['volMyt1'],
      type: 'FeatureTrack',
      adapter: { type: 'FromConfigAdapter', features: [] },
    })
  }
  const view = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model = view.activateTrackSelector() as HierarchicalTrackSelectorModel
  const { findByTestId, getByTestId, findByText, queryByText } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )
  fireEvent.mouseOver(await findByTestId('htsTrackLabel-Tracks,plain'))
  await new Promise(resolve => setTimeout(resolve, 700))
  fireEvent.mouseOver(getByTestId('htsTrackLabel-Tracks,described'))
  await new Promise(resolve => setTimeout(resolve, 100))
  expect(queryByText('a description')).toBeNull()
  expect(await findByText('a description')).toBeTruthy()
})

test('a description written in HTML renders as HTML in the tooltip', async () => {
  const session = addTestAssembly(createTestSession({ adminMode: true }))
  session.publishTrackConf({
    trackId: 'described',
    name: 'described',
    description: 'From <a href="https://example.com/x">the paper</a>',
    assemblyNames: ['volMyt1'],
    type: 'FeatureTrack',
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  const view = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model = view.activateTrackSelector() as HierarchicalTrackSelectorModel
  const { findByTestId, findByRole } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )
  const label = await findByTestId('htsTrackLabel-Tracks,described')
  expect(label.closest('label')!.getAttribute('aria-description')).toBe(
    'From the paper',
  )
  fireEvent.mouseOver(label)
  const tooltip = await findByRole('tooltip')
  await waitFor(() => {
    expect(tooltip.querySelector('a')?.textContent).toBe('the paper')
  })
  expect(tooltip.textContent).not.toContain('<a')
})

// a hub track type JBrowse can't draw arrives as a "(Unknown)" stand-in whose
// checkbox is disabled; "Show all" must not open it either
test('Show all and Add to selection on a category skip the tracks whose checkbox is disabled', async () => {
  const session = addTestAssembly(createTestSession({ adminMode: true }))
  for (const [trackId, name] of [
    // listed first, so it would be open by the time the drawable one is
    ['undrawable', 'undrawable (Unknown)'],
    ['drawable', 'drawable'],
  ] as const) {
    session.publishTrackConf({
      trackId,
      name,
      category: ['Cat'],
      assemblyNames: ['volMyt1'],
      type: 'FeatureTrack',
      adapter: { type: 'FromConfigAdapter', features: [] },
    })
  }
  const view = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model = view.activateTrackSelector() as HierarchicalTrackSelectorModel
  const { findByTestId, findByText } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )
  fireEvent.click(await findByTestId('htsCategoryMenu-Cat'))
  fireEvent.click(await findByText('Show all'))
  await waitFor(() => {
    expect(model.shownTrackIds.has('drawable')).toBe(true)
  })
  expect(model.shownTrackIds.has('undrawable')).toBe(false)

  fireEvent.click(await findByTestId('htsCategoryMenu-Cat'))
  fireEvent.click(await findByText('Add to selection'))
  expect([...model.selectionSet]).toEqual(['drawable'])
})

// a category's menu offers only the rows that would change something for its
// tracks, so an empty selection has no "Remove from selection" and an all-shown
// category no "Show all"
test("a category's menu shows only the rows that apply", async () => {
  const session = addTestAssembly(createTestSession({ adminMode: true }))
  for (const trackId of ['one', 'two']) {
    session.publishTrackConf({
      trackId,
      name: trackId,
      category: ['Cat'],
      assemblyNames: ['volMyt1'],
      type: 'FeatureTrack',
      adapter: { type: 'FromConfigAdapter', features: [] },
    })
  }
  const view = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model = view.activateTrackSelector() as HierarchicalTrackSelectorModel
  const { findByTestId, findByRole } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )
  const trackRows = new Set([
    'Add to selection',
    'Remove from selection',
    'Show all',
    'Hide all',
  ])
  async function menuRows() {
    fireEvent.click(await findByTestId('htsCategoryMenu-Cat'))
    const menu = await findByRole('menu')
    return [...menu.querySelectorAll('[role="menuitem"]')]
      .map(e => e.textContent)
      .filter(t => trackRows.has(t))
  }
  async function pick(name: string) {
    fireEvent.click(await findByRole('menuitem', { name }))
    await waitFor(() => {
      expect(document.querySelector('[role="menu"]')).toBeNull()
    })
  }

  expect(await menuRows()).toEqual(['Add to selection', 'Show all'])
  await pick('Show all')
  await waitFor(() => {
    expect(model.shownTrackIds.size).toBe(2)
  })
  expect(await menuRows()).toEqual(['Add to selection', 'Hide all'])
  await pick('Add to selection')
  expect(model.selectionSet.size).toBe(2)
  expect(await menuRows()).toEqual(['Remove from selection', 'Hide all'])
})

// a typo on the way to a match empties the tree, which must not forget where
// the user was or what they turned on
test('a filter matching nothing keeps the offset and the anchor', async () => {
  const session = addTestAssembly(createTestSession({ adminMode: true }))
  for (let i = 0; i < 200; i++) {
    session.publishTrackConf({
      trackId: `track${i}`,
      name: `track ${i}`,
      assemblyNames: ['volMyt1'],
      type: 'FeatureTrack',
      adapter: { type: 'FromConfigAdapter', features: [] },
    })
  }
  const view = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model = view.activateTrackSelector() as HierarchicalTrackSelectorModel
  const { getByTestId, queryByText } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )
  // the scroll container, found from a row since clearing may remount it
  const scroller = () => {
    let el = getByTestId('htsCategory-Tracks').parentElement
    while (el && el.style.overflowY !== 'auto') {
      el = el.parentElement
    }
    return el!
  }
  const filter = (text: string) => {
    act(() => {
      model.setFilterText(text)
    })
  }

  scroller().scrollTop = 3000
  fireEvent.scroll(scroller())
  filter('nomatch')
  expect(queryByText(noMatchingTracksMessage)).toBeTruthy()
  filter('')
  expect(queryByText(noMatchingTracksMessage)).toBeNull()
  expect(scroller().scrollTop).toBe(3000)

  filter('150')
  await act(async () => {
    await model.toggleTrack('track150')
  })
  filter('nomatch')
  filter('')
  const { top } = model.rows.find(r => r.item.name === 'track 150')!
  // a third of the mocked useMeasure's height, which puts the offset below 0:
  // jsdom keeps that where a browser caps it
  expect(scroller().scrollTop).toBeCloseTo(top - 100000 / 3)
})

// a group row with no tracks, no subcategories and nothing to delete has no
// item to put in a menu, so it draws no button that opens nothing
test('a group row with an empty menu draws no menu button', () => {
  const session = addTestData(
    createTestSession({ jbrowseConfig: withConnection }),
  )
  const view = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model = view.activateTrackSelector() as HierarchicalTrackSelectorModel
  const { getByTestId, queryByTestId } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )
  getByTestId('htsCategory-Conn')
  expect(queryByTestId('htsCategoryMenu-Conn')).toBeNull()
  getByTestId('htsCategoryMenu-Tracks')

  act(() => {
    model.setTrackList('favorites')
  })
  getByTestId('htsCategory-Favorite tracks')
  expect(queryByTestId('htsCategoryMenu-Favorite tracks')).toBeNull()
  act(() => {
    model.addToFavorites('fooC')
  })
  getByTestId('htsCategoryMenu-Favorite tracks')
})

// the exemption from the filter's forced-open is for groups that are shut
// because they aren't loaded: opening one shows nothing, and only a click is
// supposed to hydrate it
test('a filter leaves a dormant connection shut', () => {
  const session = addTestDataWithDeepCategories(
    createTestSession({
      adminMode: true,
      jbrowseConfig: {
        connections: [
          {
            connectionId: 'conn1',
            type: 'JBrowse1Connection',
            name: 'Conn',
            assemblyNames: ['volMyt1'],
          },
        ],
      },
    }),
  )
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  model.setFilterText('H3K4me3')
  const row = model.rows.find(r => r.item.id === 'connection-conn1')
  expect(row!.mode).toBe('collapsed')
  expect(session.connectionInstances.length).toBe(0)
})

// the group holding the config's own tracks is collapsible like any other, so
// exempting every top-level row from the filter's forced-open left a search
// over a collapsed "Tracks" group rendering nothing at all
const withConnection = {
  connections: [
    {
      connectionId: 'conn1',
      type: 'JBrowse1Connection',
      name: 'Conn',
      assemblyNames: ['volMyt1'],
    },
  ],
}

test('filtering reaches tracks inside a collapsed top-level group', () => {
  const session = addTestDataWithDeepCategories(
    createTestSession({ adminMode: true, jbrowseConfig: withConnection }),
  )
  const firstView = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model =
    firstView.activateTrackSelector() as HierarchicalTrackSelectorModel

  model.setCategoryCollapsed('Tracks', true)
  model.setFilterText('H3K4me3')
  expect(trackNames(model)).toEqual(['H3K4me3'])

  model.clearFilterText()
  expect(model.categoryMode.get('Tracks')).toBe('collapsed')
  expect(trackNames(model)).toEqual([])
})

// a group row's collapse pair reaches every category under it, and the
// Tree | Table toggle is its table; only a connection's group row offers to
// delete it
test('a group row collapses all, and a connection row deletes its connection', async () => {
  const session = addTestDataWithDeepCategories(
    createTestSession({ adminMode: true, jbrowseConfig: withConnection }),
  )
  const view = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model = view.activateTrackSelector() as HierarchicalTrackSelectorModel
  const { findByTestId, findByText, queryByText } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )

  fireEvent.click(await findByTestId('htsCategoryMenu-Tracks'))
  expect(queryByText('Open as table...')).toBeNull()
  fireEvent.click(await findByText('Collapse all categories'))
  expect(model.categoryMode.get('Tracks-Epigenomics')).toBe('collapsed')
  expect(queryByText('Delete connection...')).toBeNull()

  fireEvent.click(await findByTestId('htsCategoryMenu-Conn'))
  fireEvent.click(await findByText('Delete connection...'))
  expect(session.DialogProps).toMatchObject({
    deleteDialogDetails: { name: 'Conn' },
  })
})

test('under a filter a group row offers no collapse, and one keeping nothing says so over a connection', async () => {
  const session = addTestDataWithDeepCategories(
    createTestSession({ adminMode: true, jbrowseConfig: withConnection }),
  )
  const view = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model = view.activateTrackSelector() as HierarchicalTrackSelectorModel
  const { findByTestId, findByRole, getByTestId, getByText, queryByText } =
    render(
      <ThemeProvider theme={createJBrowseTheme()}>
        <HierarchicalTrackSelector model={model} toolbarHeight={20} />
      </ThemeProvider>,
    )
  act(() => {
    model.setFilterText('zzz')
  })
  getByTestId('htsCategory-Conn')
  getByText(noMatchingTracksMessage)

  act(() => {
    model.setFilterText('H3K4me3')
  })
  expect(queryByText(noMatchingTracksMessage)).toBeNull()
  fireEvent.click(await findByTestId('htsCategoryMenu-Tracks'))
  await findByRole('menu')
  expect(queryByText('Collapse all categories')).toBeNull()
})

test("a visitor deletes a connection they added, and not one the site's config defines", () => {
  const session = createTestSession({ jbrowseConfig: withConnection })
  const added = session.addConnectionConf({
    connectionId: 'mine',
    type: 'JBrowse1Connection',
    name: 'Mine',
    assemblyNames: ['volMyt1'],
  })
  const view = session.addView('LinearGenomeView', {})
  const model = view.activateTrackSelector() as HierarchicalTrackSelectorModel

  expect(model.removableConnection('connection-mine')).toBe(added)
  expect(model.removableConnection('connection-conn1')).toBeUndefined()
})

// with no connection the config's own tracks still draw their group row, so a
// track with no category sits under a heading rather than loose above the
// first category bar
test('a lone group still draws its row, which collapses its categories', async () => {
  const session = addTestDataWithDeepCategories(
    createTestSession({ adminMode: true }),
  )
  const view = session.addView('LinearGenomeView', {
    displayedRegions: [
      { assemblyName: 'volMyt1', refName: 'ctgA', start: 0, end: 1000 },
    ],
  })
  const model = view.activateTrackSelector() as HierarchicalTrackSelectorModel
  expect(model.rows[0]!.item.id).toBe('Tracks')
  expect(
    model.rows.find(r => r.item.name === 'Reference sequence (volMyt1)')!.depth,
  ).toBe(1)

  const { findByTestId, findByText } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <HierarchicalTrackSelector model={model} toolbarHeight={20} />
    </ThemeProvider>,
  )
  fireEvent.click(await findByTestId('htsCategoryMenu-Tracks'))
  fireEvent.click(await findByText('Collapse all categories'))
  expect(model.categoryMode.get('Tracks-Epigenomics')).toBe('collapsed')
  expect(trackNames(model)).toEqual(['Reference sequence (volMyt1)'])
})

// the names of the track rows the tree is currently drawing
function trackNames(model: HierarchicalTrackSelectorModel) {
  return model.rows.filter(r => r.item.type === 'track').map(r => r.item.name)
}

// -------------------------- test utils -

function addTestDataWithMetadata(
  session: ReturnType<typeof createTestSession>,
) {
  session.addAssemblyConf({
    name: 'volMyt1',
    sequence: {
      trackId: 'sequenceConfigId',
      type: 'ReferenceSequenceTrack',
      adapter: {
        type: 'FromConfigSequenceAdapter',
        features: [
          {
            refName: 'ctgA',
            uniqueId: 'firstId',
            start: 0,
            end: 10,
            seq: 'cattgttgcg',
          },
        ],
      },
    },
  })

  for (let i = 0; i < 10; i++) {
    session.publishTrackConf({
      trackId: `metaTrack${i}`,
      name: `Meta Track ${i}`,
      assemblyNames: ['volMyt1'],
      type: 'FeatureTrack',
      adapter: { type: 'FromConfigAdapter', features: [] },
      metadata: {
        tissue: i < 5 ? 'brain' : 'liver',
        species: 'human',
        year: 2020 + i,
        active: i % 2 === 0,
      },
    })
  }
  return session
}

function addTestAssembly(session: ReturnType<typeof createTestSession>) {
  session.addAssemblyConf({
    name: 'volMyt1',
    sequence: {
      trackId: 'sequenceConfigId',
      type: 'ReferenceSequenceTrack',
      adapter: {
        type: 'FromConfigSequenceAdapter',
        features: [
          {
            refName: 'ctgA',
            uniqueId: 'firstId',
            start: 0,
            end: 10,
            seq: 'cattgttgcg',
          },
        ],
      },
    },
  })
  return session
}

function addTestData(session: ReturnType<typeof createTestSession>) {
  addTestAssembly(session)
  session.publishTrackConf({
    trackId: 'fooC',
    name: 'fooC',
    assemblyNames: ['volMyt1'],
    type: 'FeatureTrack',
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  session.publishTrackConf({
    trackId: 'barC',
    name: 'barC',
    assemblyNames: ['volMyt1'],
    type: 'FeatureTrack',
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  return session
}

// fooC/barC as admin config tracks with categories set in-config, for the
// category-collapse tests: admin tracks group by their own category, not under
// the non-admin "Session tracks" bucket.
function addCategorizedTestData(session: ReturnType<typeof createTestSession>) {
  session.addAssemblyConf({
    name: 'volMyt1',
    sequence: {
      trackId: 'sequenceConfigId',
      type: 'ReferenceSequenceTrack',
      adapter: {
        type: 'FromConfigSequenceAdapter',
        features: [
          { refName: 'ctgA', uniqueId: 'firstId', start: 0, end: 10, seq: 'c' },
        ],
      },
    },
  })
  session.publishTrackConf({
    trackId: 'fooC',
    name: 'fooC',
    assemblyNames: ['volMyt1'],
    type: 'FeatureTrack',
    category: ['Foo Category'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  session.publishTrackConf({
    trackId: 'barC',
    name: 'barC',
    assemblyNames: ['volMyt1'],
    type: 'FeatureTrack',
    category: ['Foo Category', 'Bar Category'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  return session
}

function addTestDataWithCategories(
  session: ReturnType<typeof createTestSession>,
) {
  session.addAssemblyConf({
    name: 'volMyt1',
    sequence: {
      trackId: 'sequenceConfigId',
      type: 'ReferenceSequenceTrack',
      adapter: {
        type: 'FromConfigSequenceAdapter',
        features: [
          {
            refName: 'ctgA',
            uniqueId: 'firstId',
            start: 0,
            end: 10,
            seq: 'cattgttgcg',
          },
        ],
      },
    },
  })

  session.publishTrackConf({
    trackId: 'geneTrack1',
    name: 'Gene Track 1',
    assemblyNames: ['volMyt1'],
    type: 'FeatureTrack',
    category: ['Genes'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  session.publishTrackConf({
    trackId: 'geneTrack2',
    name: 'Gene Track 2',
    assemblyNames: ['volMyt1'],
    type: 'FeatureTrack',
    category: ['Genes'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  session.publishTrackConf({
    trackId: 'alignmentTrack1',
    name: 'Alignment Track 1',
    assemblyNames: ['volMyt1'],
    type: 'FeatureTrack',
    category: ['Alignments'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  session.publishTrackConf({
    trackId: 'variantTrack1',
    name: 'Variant Track 1',
    assemblyNames: ['volMyt1'],
    type: 'FeatureTrack',
    category: ['Variants'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  return session
}

function addTestDataWithDeepCategories(
  session: ReturnType<typeof createTestSession>,
) {
  session.addAssemblyConf({
    name: 'volMyt1',
    sequence: {
      trackId: 'sequenceConfigId',
      type: 'ReferenceSequenceTrack',
      adapter: {
        type: 'FromConfigSequenceAdapter',
        features: [
          {
            refName: 'ctgA',
            uniqueId: 'firstId',
            start: 0,
            end: 10,
            seq: 'cattgttgcg',
          },
        ],
      },
    },
  })

  session.publishTrackConf({
    trackId: 'h3k4me3',
    name: 'H3K4me3',
    assemblyNames: ['volMyt1'],
    type: 'FeatureTrack',
    category: ['Epigenomics', 'Histone Marks'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  session.publishTrackConf({
    trackId: 'h3k27ac',
    name: 'H3K27ac',
    assemblyNames: ['volMyt1'],
    type: 'FeatureTrack',
    category: ['Epigenomics', 'Histone Marks'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  session.publishTrackConf({
    trackId: 'regularTrack',
    name: 'Regular Track',
    assemblyNames: ['volMyt1'],
    type: 'FeatureTrack',
    category: ['Epigenomics'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  return session
}

function shuffle<T>(copy: T[]) {
  const array = [...copy]
  let currentIndex = array.length

  // While there remain elements to shuffle...
  while (currentIndex !== 0) {
    // Pick a remaining element...
    const randomIndex = Math.floor(Math.random() * currentIndex)
    currentIndex--

    // And swap it with the current element.
    ;[array[currentIndex], array[randomIndex]] = [
      array[randomIndex]!,
      array[currentIndex]!,
    ]
  }
  return array
}
