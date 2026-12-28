import { getPluginManager, volvoxConfigWithTracks } from './util.tsx'

const good = 'volvox_filtered_vcf'
const bad = 'volvox_test_vcf'

function track(trackId: string, extra: Record<string, unknown> = {}) {
  return {
    type: 'VariantTrack',
    configuration: trackId,
    displays: [{ type: 'LinearVariantDisplay' }],
    ...extra,
  }
}

function linearView(tracks: unknown[], extra: Record<string, unknown> = {}) {
  return {
    type: 'LinearGenomeView',
    displayedRegions: [
      { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 1000 },
    ],
    tracks,
    ...extra,
  }
}

async function open(views: unknown[]) {
  const { pluginManager, rootModel } = await getPluginManager(
    volvoxConfigWithTracks([good, bad]),
  )
  const snapshot = { name: 'malformed', views }
  await pluginManager.preloadSessionTypes(snapshot)
  rootModel.setSession(snapshot)
  const session = rootModel.session!
  return {
    views: session.views as unknown as {
      tracks: { configuration: { trackId: string } }[]
      views?: { tracks: { configuration: { trackId: string } }[] }[]
    }[],
    messages: session.snackbarMessages.map(m => m.message),
  }
}

const idsOf = (view: { tracks: { configuration: { trackId: string } }[] }) =>
  view.tracks.map(t => t.configuration.trackId)

beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  jest.restoreAllMocks()
})

const badTrack = track(bad, { minimized: 'yes' })
const removed = `Removed 1 track that could not be loaded: ${bad}`

test('a malformed track leaves its view and the good track beside it', async () => {
  const { views, messages } = await open([
    linearView([track(good), badTrack]),
    linearView([track(good)]),
  ])
  expect(views.map(idsOf)).toEqual([[good], [good]])
  expect(messages).toEqual([removed])
})

test('a malformed track in the only view does not fail the session', async () => {
  const { views, messages } = await open([linearView([badTrack, track(good)])])
  expect(views.map(idsOf)).toEqual([[good]])
  expect(messages).toEqual([removed])
})

test('a session left with no track keeps failing, so autosave cannot empty it', async () => {
  await expect(open([linearView([badTrack])])).rejects.toThrow(/minimized/)
})

test('a view left with no track opens beside a whole one', async () => {
  const { views, messages } = await open([
    linearView([badTrack]),
    linearView([]),
  ])
  expect(views.map(idsOf)).toEqual([[], []])
  expect(messages).toEqual([removed])
})

test("a malformed track in an SV inspector's circular view leaves the inspector", async () => {
  const { views, messages } = await open([
    {
      type: 'SvInspectorView',
      circularView: { type: 'CircularView', tracks: [badTrack] },
    },
    linearView([track(good)]),
  ])
  expect(views).toHaveLength(2)
  expect(messages).toEqual([removed])
})

test("a malformed track in a synteny view's panel leaves the panels", async () => {
  const { views, messages } = await open([
    {
      type: 'LinearSyntenyView',
      views: [linearView([track(good), badTrack]), linearView([track(good)])],
    },
  ])
  expect(views[0]!.views!.map(idsOf)).toEqual([[good], [good]])
  expect(messages).toEqual([removed])
})

test('a view malformed outside its tracks still goes', async () => {
  const { views, messages } = await open([
    linearView([badTrack], { scalebarOnly: 'yes' }),
    linearView([track(good)]),
  ])
  expect(views.map(idsOf)).toEqual([[good]])
  expect(messages).toHaveLength(1)
  expect(messages[0]).toMatch(/^Removed 1 view .*scalebarOnly/)
})
