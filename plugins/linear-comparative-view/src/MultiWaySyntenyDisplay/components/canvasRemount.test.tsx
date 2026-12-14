import { setConf } from '@jbrowse/core/configuration'
import { createJBrowseTheme } from '@jbrowse/core/ui'
import { ThemeProvider } from '@mui/material'
import { act, render } from '@testing-library/react'

import { createDisplayWithSession } from '../testEnv.ts'
import ReactComponent from './ReactComponent.tsx'

const mockCanvases: HTMLCanvasElement[] = []

jest.mock('../MultiWayRenderer.ts', () => ({
  MultiWayRenderer: (canvas: HTMLCanvasElement) => {
    mockCanvases.push(canvas)
    return new Promise(() => {})
  },
}))

test('a mark type edit rebuilds the backend on a fresh canvas, and a color edit keeps both', async () => {
  const { display } = createDisplayWithSession({
    rpc: () => new Promise(() => {}),
  })
  setConf(display, 'laneTracks', [
    { marks: [{ mark: 'bar', encoding: { y: 'score' } }] },
  ])
  render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <ReactComponent model={display} />
    </ThemeProvider>,
  )
  await act(async () => {})
  expect(mockCanvases).toHaveLength(1)

  act(() => {
    setConf(display.configuration.laneTracks[0]!.marks[0]!, 'encoding', {
      y: 'score',
      color: { value: 'red' },
    })
  })
  await act(async () => {})
  expect(mockCanvases).toHaveLength(1)

  act(() => {
    setConf(display.configuration.laneTracks[0]!.marks[0]!, 'mark', {
      type: 'point',
    })
  })
  await act(async () => {})
  expect(mockCanvases).toHaveLength(2)
  expect(mockCanvases[1]).not.toBe(mockCanvases[0])
})
