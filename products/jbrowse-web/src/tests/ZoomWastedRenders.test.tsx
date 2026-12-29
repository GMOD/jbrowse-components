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

import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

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

// Each moves the view a frame's worth. The pan is by whole pixels, as a drag's
// is, and starts mid-contig so that no frame of it is stopped at an edge.
const GESTURES: [string, (view: LinearGenomeViewModel) => void][] = [
  [
    'zoom',
    view => {
      view.zoomTo(view.bpPerPx * 1.03)
    },
  ],
  [
    'pan',
    view => {
      view.scrollTo(view.offsetPx + 7)
    },
  ],
]

// All of them: one still loading has mounted little of what the gesture could
// waste, and passes unlooked at.
async function everyTrackDrawn() {
  await waitFor(
    () => {
      expect(
        document.querySelectorAll('[data-display-drawn="true"]'),
      ).toHaveLength(TRACKS.length)
    },
    { timeout: 45000 },
  )
}

test('no component renders per frame of a gesture over unchanged values', async () => {
  const { view } = await createView(volvoxConfigWithTracks(TRACKS))
  for (const trackId of TRACKS) {
    view.showTrack(trackId)
  }
  const wasted: Record<string, Record<string, string[]>> = {}
  for (const [name, move] of GESTURES) {
    view.setNewView(5, 1000)
    await everyTrackDrawn()
    const census = censusWastedRenders()
    try {
      const from = [view.bpPerPx, view.offsetPx]
      // The first frame is what the others are compared to, so it is not
      // judged. Never awaited, so no timer fires inside the gesture: on a
      // loaded machine a frame outlasts the view's debounce, and what a settled
      // viewport rebuilds would count as rebuilt per frame.
      for (let i = 0; i <= FRAMES; i++) {
        act(() => {
          move(view)
        })
        census.frame()
      }
      expect([view.bpPerPx, view.offsetPx]).not.toEqual(from)
      wasted[name] = census.wasted(FRAMES / 2)
    } finally {
      census.stop()
    }
  }
  expect(wasted).toEqual({ zoom: {}, pan: {} })
}, 90000)
