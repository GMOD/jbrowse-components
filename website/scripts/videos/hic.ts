// The Hi-C tour, whose subject is a location box rather than a menu.
import { displaySettled } from '@jbrowse/browser-test-utils'

import { hicVideoFixtures } from '../specs/hic.ts'
import { LOCATION_BOX } from './shared.ts'

import type { VideoSpec } from '../video-spec-types.ts'

const { chr9Only, junctionLoc } = hicVideoFixtures

export const hicVideos: VideoSpec[] = [
  // THE PAGE'S CENTRAL CLAIM IS A CHANGE, and hic_structural_variants.md states
  // it twice in prose because a still cannot hold it: "the matrix is fetched for
  // every pair of displayed regions ... open a second and JBrowse also fetches
  // the contacts BETWEEN the two". `hic/bcr_abl1_translocation` is of the state
  // after, with both windows already open and both callouts already on it, so
  // the reader is shown a wedge and told what it would have been. The wedge
  // appearing is the argument.
  //
  // What the tour adds beyond the appearing: that nothing was configured. The
  // section says so outright — "nothing needs configuring for this; it falls out
  // of navigating to two locations at once" — and a figure of a finished view
  // cannot distinguish that from a session someone set up. One text entry into
  // the box the reader already uses is the whole of it.
  //
  // The terminal scan two sections down is deliberately not filmed. It prints a
  // ranking, which is text, and a page can print text.
  {
    name: 'hic/two_regions',
    description:
      "One chr9 window becomes two: the chr22 window typed into the location box beside it, and the wedge between each track's two triangles filling in K562 while it stays empty in GM12878",
    goal: "Open two chromosomes side by side and find K562's BCR-ABL1 fusion",
    url: chr9Only,
    // The figure's 1500 width, not the corpus's 1920, because a matrix's depth
    // and its binsize both turn on screen width. Each pair draws at depth
    // proportional to its on-screen distance, and the display takes the
    // coarsest binsize at most twice bpPerPx: past a 1600px track area the
    // two-region state drops from the figure's 5 kb to 2 kb, the red speckle
    // the page warns about.
    //
    // At this width each region's triangle is ~296px deep, inside the 310px
    // lanes. The chr9×chr22 block reaches ~380px, so its lowest corner (the
    // breakpoint contacts) is cut; the block still fills K562's wedge and
    // leaves GM12878's white. The figure's 380px lanes would hold it in a
    // 1218px frame.
    //
    // The app is 68px of genes, two 310px matrices and the view's chrome:
    // 978px throughout, with the caption's strip under it. The payoff line is
    // kept to one line, since two would rise into the K562 lane.
    viewportWidth: 1500,
    viewportHeight: 1078,
    // `displaySettled`, not the figures' `displayPainted`: `drawn` flips on
    // first paint, which an empty canvas mid-fetch satisfies, and the opening
    // beat is ABOUT what is on the diagonal and what is not beside it.
    readySelector: displaySettled('hic-display'),
    // The figure's budget for the same two files. It measured ~50s for the pair
    // at three region pairs per track; the opening window here is one region and
    // therefore cheaper, and the navigation below pays the figure's price.
    readyTimeout: 240000,
    steps: [
      { type: 'hover', selector: '[aria-label="JBrowse"]', hold: 0 },
      {
        type: 'delay',
        ms: 4000,
        say: 'One chr9 window: each Hi-C track is chr9 against itself',
      },
      // The page's instruction, performed: "typing both into the location box
      // separated by a space". `clear: true` because the box already holds the
      // chr9 window, and held long enough afterwards to read both loci in it —
      // the space between them is the entire syntax being taught.
      {
        type: 'type',
        selector: LOCATION_BOX,
        value: junctionLoc,
        clear: true,
        say: "Enter ABL1's chr9 window and BCR's chr22 one, space-separated",
        hold: 1800,
      },
      // Cut on the PRESS, which is where the time goes: the run reported 11.3s
      // filmed on this step alone, since committing the locstring re-lays the
      // view out and kicks both fetches off on the main thread. The typing ahead
      // of it stays on camera, and a keypress moves no cursor, so nothing
      // visible is lost.
      { type: 'press', key: 'Enter', cut: true },
      // A second region is a second PAIR, not a wider fetch: each track now asks
      // for chr9xchr9, chr22xchr22 and chr9xchr22 over range requests into a
      // 55GB and a 20GB file. Minutes, so off camera, with the keypress ahead of
      // it left on.
      { type: 'waitForAppSettled', timeout: 240000, cut: true },
      // The beat the tour exists for: two triangles per lane, and between them a
      // block that is one cell line's fused chromosome and the other's
      // background. The chip NAMES that block, which nothing on screen labels;
      // what it means is the page's caption, and a chip cannot make the claim
      // anyway — the line goes up when the step starts, which here is before
      // there is a wedge to make it about.
      {
        type: 'delay',
        ms: 5000,
        say: 'chr9 meets chr22 in K562 only: the fusion',
      },
    ],
    tailMs: 5000,
  },
]
