import { screen } from '@testing-library/react'

import {
  createViewNoWait,
  doBeforeEach,
  setup,
  volvoxConfigWithTracks,
} from './util.tsx'

setup()

beforeEach(() => {
  doBeforeEach()
})

afterEach(() => {
  window.history.replaceState({}, '', '/')
})

const tour = JSON.stringify({
  goal: 'Zoom in',
  steps: [{ type: 'press', key: 'ArrowUp' }],
})

function openLink() {
  window.history.replaceState({}, '', `/?tour=${encodeURIComponent(tour)}`)
}

test('a link’s tour plays for a reader', async () => {
  openLink()
  await createViewNoWait(volvoxConfigWithTracks([]), false)
  await screen.findByTestId('tour-instruction', {}, { timeout: 20000 })
}, 40000)

test('a link’s tour does not play in admin mode', async () => {
  openLink()
  await createViewNoWait(volvoxConfigWithTracks([]), true)
  await screen.findByText('Help')
  expect(screen.queryByTestId('tour-instruction')).toBeNull()
  expect(window.location.search).not.toContain('tour')
}, 40000)
