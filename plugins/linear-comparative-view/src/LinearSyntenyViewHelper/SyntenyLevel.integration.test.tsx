import { createJBrowseTheme } from '@jbrowse/core/ui'
import { createTestSession } from '@jbrowse/web/testUtils'
import { ThemeProvider } from '@mui/material'
import { fireEvent, render, screen } from '@testing-library/react'
import { when } from 'mobx'

import { SyntenyLevel } from './SyntenyLevel.tsx'

import type { LinearSyntenyViewModel } from '../LinearSyntenyView/model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

beforeEach(() => {
  fetchMock.mockResponse(async request =>
    request.url.includes('moved') ? { status: 404 } : '',
  )
})

const assembly = (name: string) => ({
  name,
  sequence: {
    type: 'ReferenceSequenceTrack',
    trackId: `${name}_refseq`,
    adapter: {
      type: 'FromConfigSequenceAdapter',
      features: [
        {
          refName: 'ctgA',
          uniqueId: `${name}-ctgA`,
          start: 0,
          end: 16000,
          seq: 'a'.repeat(16000),
        },
      ],
    },
  },
})

async function renderLevel(trackIds: string[]) {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
  const session = createTestSession()
  session.addAssemblyConf(assembly('volvox'))
  session.addAssemblyConf(assembly('volvox2'))
  const view = (await session.launchView('LinearSyntenyView', {
    views: [{ assembly: 'volvox' }, { assembly: 'volvox2' }],
  })) as LinearSyntenyViewModel
  view.setWidth(800)
  await when(() => view.pendingLaunch === undefined)
  const level = view.levels[0]!
  for (const trackId of trackIds) {
    session.addSessionTrackConf({
      trackId,
      name: trackId,
      type: 'SyntenyTrack',
      assemblyNames: ['volvox', 'volvox2'],
      adapter: {
        type: 'PAFAdapter',
        pafLocation: { uri: `${trackId}.paf`, locationType: 'UriLocation' },
        assemblyNames: ['volvox', 'volvox2'],
      },
    })
    await level.launchTrack(trackId)
  }
  await when(
    () =>
      level.linearSyntenyDisplays.length === trackIds.length &&
      level.linearSyntenyDisplays.every(
        d => d.dataCurrent || d.error !== undefined,
      ),
  )
  expect(consoleError.mock.calls.map(c => `${c[0]}`).sort()).toEqual(
    trackIds
      .filter(id => id.includes('moved'))
      .sort()
      .map(id => expect.stringContaining(`HTTP 404 fetching ${id}.paf`)),
  )
  consoleError.mockRestore()
  render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <SyntenyLevel level={level} />
    </ThemeProvider>,
  )
  return { session, level }
}

test('one failed PAF among loaded ones gets the file fix on the shared banner', async () => {
  const { session } = await renderLevel(['moved', 'fine'])

  const button = await screen.findByTestId('file_fix_button')
  expect(button.textContent).toBe('Fix file location...')
  fireEvent.click(button)
  expect(session.DialogProps).toMatchObject({ trackName: 'moved' })
}, 20000)

// The canvas is absolutely positioned, so a static banner beside it is painted
// under it: the buttons showed and the message did not.
test('the banner paints over the canvas', async () => {
  await renderLevel(['moved'])

  const canvas = await screen.findByTestId('synteny_canvas')
  let banner = await screen.findByText(/HTTP 404 fetching moved\.paf/)
  while (banner.parentElement !== canvas.parentElement) {
    banner = banner.parentElement!
  }
  expect(getComputedStyle(banner).position).not.toBe('static')
}, 20000)

// The level draws one banner for every failed display on its canvas. Two 404s
// are often one moved directory, which got no fix while the banner offered one
// only for a lone failure.
test("two failed PAFs offer the first one's fix, then the second's once it reloads", async () => {
  const { session, level } = await renderLevel(['moved', 'movedToo'])
  const [moved] = level.linearSyntenyDisplays

  fireEvent.click(await screen.findByTestId('file_fix_button'))
  expect(session.DialogProps).toMatchObject({ trackName: 'moved' })
  session.removeActiveDialog()

  fetchMock.mockResponse(async request =>
    request.url.includes('movedToo') ? { status: 404 } : '',
  )
  moved!.reload()
  await when(() => moved!.error === undefined && moved!.dataCurrent)
  fireEvent.click(await screen.findByTestId('file_fix_button'))
  expect(session.DialogProps).toMatchObject({ trackName: 'movedToo' })
}, 20000)

test('three displays refetching over their ribbons share one chip', async () => {
  const { level } = await renderLevel(['fine', 'fineToo', 'fineThree'])

  const settle: (() => void)[] = []
  for (const display of level.linearSyntenyDisplays) {
    void display.runFetch(
      () =>
        new Promise<void>(resolve => {
          settle.push(resolve)
        }),
    )
  }

  const chips = await screen.findAllByTestId('progress-chip')
  expect(chips.map(chip => chip.textContent)).toEqual([
    expect.stringContaining('Loading 3 tracks'),
  ])
  for (const resolve of settle) {
    resolve()
  }
}, 20000)
