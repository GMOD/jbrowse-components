import '@testing-library/jest-dom'

import { waitFor } from '@testing-library/react'

import {
  createView,
  doBeforeEach,
  setup,
  volvoxConfigWithTracks,
} from './util.tsx'

setup()

const config = volvoxConfigWithTracks(['volvox_test_vcf', 'gff3tabix_genes'])

beforeEach(() => {
  doBeforeEach()
})

const delay = { timeout: 30000 }

test('jb.addView opens one more view through the launcher, beside the open one', async () => {
  const { view, session } = await createView(config)
  const jb = window.jb!
  const { viewId } = await jb.addView(
    {
      type: 'LinearGenomeView',
      assembly: 'volvox',
      loc: 'ctgA:40,000-50,000',
      tracks: ['gff3tabix_genes'],
      displayName: 'second locus',
    },
    5000,
  )
  expect(session.views.map(v => v.id)).toEqual([view.id, viewId])
  const second = jb.session.views.find(v => v.id === viewId)!
  expect(second.displayName).toBe('second locus')
  await waitFor(() => {
    expect(second.ownTracks.map(t => t.configuration.trackId)).toEqual([
      'gff3tabix_genes',
    ])
  }, delay)
}, 90000)
