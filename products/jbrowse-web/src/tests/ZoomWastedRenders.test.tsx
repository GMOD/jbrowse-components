import { act, render, waitFor } from '@testing-library/react'
import { computed, observable, runInAction } from 'mobx'
import { observer } from 'mobx-react'

import {
  createView,
  doBeforeEach,
  setup,
  volvoxConfigWithTracks,
} from './util.tsx'
import { censusWastedRenders } from './wastedRenders.ts'

setup()

beforeEach(() => {
  doBeforeEach()
})

const FRAMES = 20

// One of each display type, so a getter is watched whichever display it is on.
const TRACKS = [
  'volvox_microarray',
  'volvox_microarray_multi_multirowxy',
  'volvox_gc',
  'volvox_filtered_vcf',
  'volvox_test_vcf',
  'gff3tabix_genes',
  'volvox_alignments_pileup_coverage',
  'volvox_bedpe',
  'volvox_mouse_inheritance_rows',
  'volvox_gwas',
  'volvox_ld',
  'volvox_maf',
]

test('names a component that renders over equal values, and no other', () => {
  const zoom = observable.box(1)
  const items = observable.array([1])
  const fresh = computed(() => ({ zoomed: zoom.get() > 0 }), { name: 'fresh' })
  const Wasteful = observer(function Wasteful() {
    return <i>{String(fresh.get().zoomed)}</i>
  })
  const Owed = observer(function Owed() {
    return <i>{`${fresh.get().zoomed} ${zoom.get()}`}</i>
  })
  const Listing = observer(function Listing() {
    return <i>{`${fresh.get().zoomed} ${items.length}`}</i>
  })
  const census = censusWastedRenders()
  try {
    render(
      <>
        <Wasteful />
        <Owed />
        <Listing />
      </>,
    )
    census.frame()
    for (let i = 0; i < 3; i++) {
      act(() => {
        runInAction(() => {
          zoom.set(zoom.get() + 1)
          items.push(i)
        })
      })
      census.frame()
    }
    expect(census.wasted(3)).toEqual({ Wasteful: ['fresh'] })
  } finally {
    census.stop()
  }
})

test('no component renders per zoom frame over unchanged values', async () => {
  const census = censusWastedRenders()
  try {
    const { view } = await createView(volvoxConfigWithTracks(TRACKS))
    view.setNewView(5, 0)
    for (const trackId of TRACKS) {
      view.showTrack(trackId)
    }
    await waitFor(
      () => {
        expect(
          document.querySelectorAll('[data-display-drawn="true"]').length,
        ).toBeGreaterThanOrEqual(TRACKS.length - 2)
      },
      { timeout: 45000 },
    )
    census.frame()
    // Never awaited, so no timer fires inside the gesture: on a loaded machine
    // a frame outlasts the view's debounce, and what a settled viewport
    // rebuilds would count as rebuilt per frame.
    for (let i = 0; i < FRAMES; i++) {
      act(() => {
        view.zoomTo(view.bpPerPx * 1.03)
      })
      census.frame()
    }
    expect(census.wasted(FRAMES / 2)).toEqual({})
  } finally {
    census.stop()
  }
}, 90000)
