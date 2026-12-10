import { fireEvent } from '@testing-library/react'

import {
  createView,
  doBeforeEach,
  findDisplayPainted,
  setup,
  volvoxConfigWithTracks,
} from './util.tsx'

setup()

beforeEach(() => {
  doBeforeEach()
})

const timeout = { timeout: 30000 }

function withVolvoxCytobands(
  config: ReturnType<typeof volvoxConfigWithTracks>,
) {
  const cytobands = {
    adapter: {
      type: 'CytobandAdapter',
      cytobandLocation: {
        localPath:
          require.resolve('../../../jbrowse-img/data/volvox/volvox.cytoband.txt'),
        locationType: 'LocalPathLocation',
      },
    },
  }
  return {
    ...config,
    assemblies: config.assemblies.map(a =>
      a.name === 'volvox' ? { ...a, cytobands } : a,
    ),
  }
}

test('the view menu opens the assembly cytobands as a track, once', async () => {
  const { view, session, findByTestId, findByText } = await createView(
    withVolvoxCytobands(volvoxConfigWithTracks([])),
  )
  async function clickOpenCytobandTrack() {
    fireEvent.click(await findByTestId('view_menu_icon', {}, timeout))
    fireEvent.click(await findByText('Show', {}, timeout))
    fireEvent.click(await findByText('Open cytoband track', {}, timeout))
  }

  await clickOpenCytobandTrack()
  await findDisplayPainted('feature-display', timeout)
  await clickOpenCytobandTrack()
  await view.navToLocString('ctgA:15,001-30,000')
  view.setShowCytobands(false)
  const markup = await view.exportSvg({ save: false })
  expect(markup).toContain('fill="rgb(136,0,0)"')

  expect(view.tracks.map(t => t.configuration.trackId)).toEqual([
    'volvox-cytobands',
  ])
  expect(
    session.sessionTracks.filter(t => t.trackId === 'volvox-cytobands'),
  ).toHaveLength(1)
}, 60000)
