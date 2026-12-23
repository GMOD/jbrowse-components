import { readConfObject } from '@jbrowse/core/configuration'
import { clickMenuItem } from '@jbrowse/display-test-utils'
import { getSnapshot } from '@jbrowse/mobx-state-tree'

import { doBeforeEach, getTestSession } from './util.tsx'

import type { WebSessionModel } from '../sessionModel/index.ts'
import type { LinearSyntenyViewModel } from '@jbrowse/plugin-linear-comparative-view'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

beforeEach(() => {
  doBeforeEach()
})

const TRACK_ID = 'volvox_gc'

function deleteFromMenu(
  session: WebSessionModel,
  view: LinearGenomeViewModel,
  trackId: string,
) {
  const config = view.tracks.find(
    t => t.configuration.trackId === trackId,
  )!.configuration
  clickMenuItem(session.getTrackActions(config, view), 'Delete track')
}

function clickUndo(session: WebSessionModel, message: string) {
  const snack = session.snackbarMessages.find(m => m.message === message)
  const undo = snack?.actions?.find(a => a.name === 'Undo')
  if (undo) {
    undo.onClick()
  } else {
    throw new Error(`no Undo on "${message}"`)
  }
}

const shownIds = (view: LinearGenomeViewModel) =>
  view.tracks.map(t => t.configuration.trackId)

test("an admin's deleted config track comes back where it was, open where it was", async () => {
  const { session, view } = await getTestSession(undefined, true)
  await view.launchTrack('volvox_filtered_vcf')
  await view.launchTrack(TRACK_ID)
  await view.launchTrack('volvox_cram')
  const shownBefore = getSnapshot(view.tracks[1]!)
  const index = session.jbrowse.tracks.findIndex(t => t.trackId === TRACK_ID)
  const configCount = session.jbrowse.tracks.length
  const name = readConfObject(view.tracks[1]!.configuration, 'name')

  deleteFromMenu(session, view, TRACK_ID)

  expect(session.jbrowse.tracks.some(t => t.trackId === TRACK_ID)).toBe(false)
  expect(shownIds(view)).toEqual(['volvox_filtered_vcf', 'volvox_cram'])

  clickUndo(session, `Deleted ${name}`)

  expect(session.jbrowse.tracks).toHaveLength(configCount)
  expect(session.jbrowse.tracks[index]!.trackId).toBe(TRACK_ID)
  expect(shownIds(view)).toEqual([
    'volvox_filtered_vcf',
    TRACK_ID,
    'volvox_cram',
  ])
  expect(getSnapshot(view.tracks[1]!)).toEqual(shownBefore)
})

test("an admin's edits to a deleted track come back with it", async () => {
  const { session, view } = await getTestSession(undefined, true)
  await view.launchTrack(TRACK_ID)
  session.updateTrackConfiguration({
    ...session.jbrowse.tracks.find(t => t.trackId === TRACK_ID)!,
    name: 'Edited GC',
  })

  deleteFromMenu(session, view, TRACK_ID)
  expect(session.trackConfigDeltas[TRACK_ID]).toBeUndefined()

  clickUndo(session, 'Deleted Edited GC')

  expect(session.tracks.find(t => t.trackId === TRACK_ID)!.name).toBe(
    'Edited GC',
  )
  expect(readConfObject(view.tracks[0]!.configuration, 'name')).toBe(
    'Edited GC',
  )
})

test("a non-admin's deleted session track comes back to the session", async () => {
  const { session, view } = await getTestSession(undefined, false)
  session.addSessionTrackConf({
    ...session.jbrowse.tracks.find(t => t.trackId === TRACK_ID)!,
    trackId: 'my_gc',
    name: 'My GC',
  })
  await view.launchTrack('my_gc')
  const configCount = session.jbrowse.tracks.length

  deleteFromMenu(session, view, 'my_gc')
  expect(session.sessionTracks).toHaveLength(0)
  expect(view.tracks).toHaveLength(0)

  clickUndo(session, 'Deleted My GC')

  expect(session.sessionTracks.map(t => t.trackId)).toEqual(['my_gc'])
  expect(session.jbrowse.tracks).toHaveLength(configCount)
  expect(shownIds(view)).toEqual(['my_gc'])
})

test('an edited session track deleted and put back keeps its edit past the save wait', async () => {
  jest.useFakeTimers()
  try {
    const { session, view } = await getTestSession(undefined, false)
    session.addTrackConf({
      ...session.jbrowse.tracks.find(t => t.trackId === TRACK_ID)!,
      trackId: 'my_gc',
      name: 'My GC',
    })
    await view.launchTrack('my_gc', { settings: { height: 222 } })

    deleteFromMenu(session, view, 'my_gc')
    clickUndo(session, 'Deleted My GC')
    jest.advanceTimersByTime(1000)

    expect(session.getTrackConfigChanges('my_gc')).toEqual([
      expect.objectContaining({ to: 222 }),
    ])
    expect(view.tracks[0]!.displays[0]!.height).toBe(222)
  } finally {
    jest.useRealTimers()
  }
})

const configIds = (session: WebSessionModel) =>
  session.jbrowse.tracks.map(t => t.trackId)

test("Ctrl+Z after an admin deletes a config track does what the snackbar's Undo does", async () => {
  const { rootModel, session, view } = await getTestSession(undefined, true)
  const { history } = rootModel
  await view.launchTrack('volvox_filtered_vcf')
  await view.launchTrack(TRACK_ID)
  history.flushPendingRecord()
  const configsBefore = configIds(session)
  const shownBefore = shownIds(view)

  deleteFromMenu(session, view, TRACK_ID)
  history.undo()

  expect(configIds(session)).toEqual(configsBefore)
  expect(shownIds(view)).toEqual(shownBefore)
  expect(readConfObject(view.tracks[1]!.configuration, 'trackId')).toBe(
    TRACK_ID,
  )
})

test('Ctrl+Y after that Ctrl+Z deletes the track again, and Ctrl+Z brings it back', async () => {
  const { rootModel, session, view } = await getTestSession(undefined, true)
  const { history } = rootModel
  await view.launchTrack(TRACK_ID)
  history.flushPendingRecord()
  const configsBefore = configIds(session)

  deleteFromMenu(session, view, TRACK_ID)
  history.undo()
  history.redo()

  expect(configIds(session)).not.toContain(TRACK_ID)
  expect(shownIds(view)).toEqual([])

  history.undo()

  expect(configIds(session)).toEqual(configsBefore)
  expect(shownIds(view)).toEqual([TRACK_ID])
})

test("the snackbar's Undo is a history step too, so Ctrl+Z and Ctrl+Y walk across it", async () => {
  const { rootModel, session, view } = await getTestSession(undefined, true)
  const { history } = rootModel
  await view.launchTrack(TRACK_ID)
  history.flushPendingRecord()
  const configsBefore = configIds(session)
  const name = readConfObject(view.tracks[0]!.configuration, 'name')

  deleteFromMenu(session, view, TRACK_ID)
  clickUndo(session, `Deleted ${name}`)
  expect(shownIds(view)).toEqual([TRACK_ID])
  history.undo()

  expect(configIds(session)).not.toContain(TRACK_ID)
  expect(shownIds(view)).toEqual([])

  history.undo()
  expect(configIds(session)).toEqual(configsBefore)
  expect(shownIds(view)).toEqual([TRACK_ID])

  history.redo()
  history.redo()
  expect(configIds(session)).toEqual(configsBefore)
  expect(shownIds(view)).toEqual([TRACK_ID])
})

test("the snackbar's Undo after Ctrl+Z already restored the track leaves it as it is", async () => {
  const { rootModel, session, view } = await getTestSession(undefined, true)
  const { history } = rootModel
  await view.launchTrack(TRACK_ID)
  history.flushPendingRecord()
  const configsBefore = configIds(session)
  const name = readConfObject(view.tracks[0]!.configuration, 'name')

  deleteFromMenu(session, view, TRACK_ID)
  history.undo()
  clickUndo(session, `Deleted ${name}`)

  expect(configIds(session)).toEqual(configsBefore)
  expect(shownIds(view)).toEqual([TRACK_ID])
})

async function openHubTracks() {
  const { rootModel, session, view } = await getTestSession(undefined, true)
  const { trackId: _, ...conf } = session.jbrowse.tracks.find(
    t => t.trackId === TRACK_ID,
  )!
  const connection = session.addConnectionConf({
    type: 'JB2TrackHubConnection',
    connectionId: 'hub',
    name: 'Hub',
  })
  // given tracks, so it does not fetch
  session.makeConnection(connection, {
    tracks: [
      { ...conf, trackId: 'hub_gc', name: 'Hub GC' },
      { ...conf, trackId: 'hub_gc2', name: 'Hub GC 2' },
    ],
  })
  await view.launchTrack('hub_gc')
  await view.launchTrack('hub_gc2')
  rootModel.history.flushPendingRecord()
  return { history: rootModel.history, session, view }
}

test("the snackbar's Undo puts back a deleted hub track, and leaves one Ctrl+Z restored as it is", async () => {
  const { history, session, view } = await openHubTracks()

  deleteFromMenu(session, view, 'hub_gc')
  expect(shownIds(view)).toEqual(['hub_gc2'])
  history.undo()
  clickUndo(session, 'Deleted Hub GC')
  expect(shownIds(view)).toEqual(['hub_gc', 'hub_gc2'])

  history.redo()
  expect(shownIds(view)).toEqual(['hub_gc2'])
  clickUndo(session, 'Deleted Hub GC')
  expect(shownIds(view)).toEqual(['hub_gc', 'hub_gc2'])
})

test("the snackbar's Undo leaves a hub track opened again by hand as it is", async () => {
  const { session, view } = await openHubTracks()

  deleteFromMenu(session, view, 'hub_gc')
  await view.launchTrack('hub_gc')
  clickUndo(session, 'Deleted Hub GC')

  expect(shownIds(view)).toEqual(['hub_gc2', 'hub_gc'])
})

test('Undo of a bulk hub delete restores the rest after one was opened again by hand', async () => {
  const { session, view } = await openHubTracks()

  session.deleteTrackConfsWithUndo(
    ['hub_gc', 'hub_gc2'].map(id => session.getTrackById(id)!),
  )
  await view.launchTrack('hub_gc')
  clickUndo(session, 'Deleted 2 tracks')

  expect(shownIds(view).toSorted()).toEqual(['hub_gc', 'hub_gc2'])
})

test('Undo restores a hub track to the view it was not opened again in', async () => {
  const { session, view } = await openHubTracks()
  const other = (await session.launchView('LinearGenomeView', {
    displayedRegions: view.displayedRegions,
  })) as LinearGenomeViewModel
  await other.launchTrack('hub_gc')

  deleteFromMenu(session, view, 'hub_gc')
  await view.launchTrack('hub_gc')
  clickUndo(session, 'Deleted Hub GC')

  expect(shownIds(view).toSorted()).toEqual(['hub_gc', 'hub_gc2'])
  expect(shownIds(other)).toEqual(['hub_gc'])
})

const snapshotIds = (view: LinearGenomeViewModel) =>
  getSnapshot(view.tracks).map(t => t.configuration)

test('Ctrl+Z after the snackbar put back the first track in a view nothing has read deletes it again', async () => {
  const { rootModel, session, view } = await getTestSession(undefined, true)
  const { history } = rootModel
  await view.launchTrack('volvox_filtered_vcf')
  await view.launchTrack(TRACK_ID)
  history.flushPendingRecord()
  const configsBefore = configIds(session)
  const name = readConfObject(view.tracks[0]!.configuration, 'name')

  deleteFromMenu(session, view, 'volvox_filtered_vcf')
  clickUndo(session, `Deleted ${name}`)
  history.undo()

  expect(configIds(session)).not.toContain('volvox_filtered_vcf')
  expect(snapshotIds(view)).toEqual([TRACK_ID])

  history.undo()
  expect(configIds(session)).toEqual(configsBefore)
  expect(snapshotIds(view)).toEqual(['volvox_filtered_vcf', TRACK_ID])
})

test('Ctrl+Z after the snackbar put back a bulk delete that took the first track deletes them again', async () => {
  const { rootModel, session, view } = await getTestSession(undefined, true)
  const { history } = rootModel
  await view.launchTrack('volvox_filtered_vcf')
  await view.launchTrack(TRACK_ID)
  await view.launchTrack('volvox_cram')
  history.flushPendingRecord()
  const configsBefore = configIds(session)

  session.deleteTrackConfsWithUndo(
    ['volvox_cram', 'volvox_filtered_vcf'].map(id => session.getTrackById(id)!),
  )
  clickUndo(session, 'Deleted 2 tracks')
  history.undo()

  expect(snapshotIds(view)).toEqual([TRACK_ID])

  history.undo()
  expect(configIds(session)).toEqual(configsBefore)
  expect(snapshotIds(view)).toEqual([
    'volvox_filtered_vcf',
    TRACK_ID,
    'volvox_cram',
  ])
})

test('a bulk delete given the same track twice counts it once', async () => {
  const { session, view } = await getTestSession(undefined, true)
  await view.launchTrack('volvox_filtered_vcf')
  await view.launchTrack(TRACK_ID)
  const vcf = session.getTrackById('volvox_filtered_vcf')!
  const gc = session.getTrackById(TRACK_ID)!

  session.deleteTrackConfsWithUndo([vcf, vcf, gc])

  expect(
    session.snackbarMessages.some(m => m.message === 'Deleted 2 tracks'),
  ).toBe(true)
})

const SYNTENY_ID = 'volvox_all_vs_all'

async function threeRowSynteny(
  session: WebSessionModel,
): Promise<LinearSyntenyViewModel> {
  const view = await session.launchView('LinearSyntenyView', {
    views: ['volvox_del', 'volvox', 'volvox_ins'].map(assembly => ({
      type: 'LinearGenomeView' as const,
      assembly,
    })),
  })
  expect(view.levels).toHaveLength(2)
  return view
}

const bandSnapshots = (view: LinearSyntenyViewModel) =>
  view.levels.map(level => getSnapshot(level.tracks))

test.each([[[1]], [[0, 1]]])(
  'deleting a synteny track shown on bands %j closes it on each, and Undo puts back what was there',
  async bands => {
    const { session } = await getTestSession(undefined, true)
    const view = await threeRowSynteny(session)
    await view.launchTrack('volvox_del.paf', { level: 0 })
    for (const level of bands) {
      await view.launchTrack(SYNTENY_ID, { level })
    }
    const before = bandSnapshots(view)
    expect(before.map(tracks => tracks.length)).toEqual([
      bands.includes(0) ? 2 : 1,
      1,
    ])

    const conf = session.getTrackById(SYNTENY_ID)!
    session.deleteTrackConfWithUndo(conf)

    expect(
      bandSnapshots(view).map(tracks => tracks.map(t => t.configuration)),
    ).toEqual([['volvox_del.paf'], []])

    clickUndo(session, `Deleted ${conf.name}`)

    expect(bandSnapshots(view)).toEqual(before)
  },
)

test('removing a connection closes its track on a lower synteny band', async () => {
  const { session } = await getTestSession(undefined, true)
  const view = await threeRowSynteny(session)
  const { trackId: _, ...conf } = session.jbrowse.tracks.find(
    t => t.trackId === SYNTENY_ID,
  )!
  const connection = session.addConnectionConf({
    type: 'JB2TrackHubConnection',
    connectionId: 'hub',
    name: 'Hub',
  })
  // given tracks, so it does not fetch
  session.makeConnection(connection, {
    tracks: [{ ...conf, trackId: 'hub_synteny' }],
  })
  await view.launchTrack('hub_synteny', { level: 1 })
  expect(view.levels[1]!.tracks).toHaveLength(1)

  session.deleteConnection(connection)

  expect(view.levels[1]!.tracks).toHaveLength(0)
  expect(session.connectionTrackConfigs).toEqual({})
})
