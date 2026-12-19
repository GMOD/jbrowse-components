// The structural-variant tours: getting a callset in, and putting a cohort's
// genotypes in an order.
import { displaySettled } from '@jbrowse/browser-test-utils'

import { cgiabVideoFixtures, svVideoFixtures } from '../specs/sv.ts'
import { SORT_BY_GENOTYPE, multisvVideoFixtures } from '../specs/ui.ts'
import { cascade, leaveMenu, trackMenu } from './shared.ts'

import type { VideoSpec } from '../video-spec-types.ts'

const { assembly, callsetUrl, emptySession } = svVideoFixtures
const {
  deletionSpan,
  matrixReady,
  matrixTrackId,
  unsorted: unsortedRhdPanel,
} = multisvVideoFixtures

// The inert `<g>` in the app bar, where the pointer parks between routes: off
// the wiggle lane, which draws a score tooltip under whatever the pointer is
// left on, and off the view's overview strip, which writes the position under
// the pointer into the view title.
const WORDMARK = '[aria-label="JBrowse"]'

const cgiabCoverageMenu = trackMenu(cgiabVideoFixtures.coverageTrackId)

// The import form's assembly select carries no test id, but it is labelled, so
// the accessible name is the handle — the same word the page uses when it says
// to select hg19.
const ASSEMBLY_SELECT = '::-p-aria([name="Assembly"][role="combobox"])'
const assemblyOption = (name: string) => `li[role="option"]::-p-text(${name})`

export const svVideos: VideoSpec[] = [
  // WHERE GETTING THE DATA IN IS THE DIFFICULTY. sv_inspector_view.md opens by
  // telling the reader to launch the view from the Add menu, paste a URL into
  // the form that appears, and pick an assembly; its three figures are the state
  // before, the state with the URL in the box, and the state after. What none of
  // them carries is that these are one continuous route, and the form is exactly
  // the kind of thing prose is worst at — every instruction names a control the
  // reader has not seen yet.
  //
  // The second half is the page's other prose-only claim, and the more
  // interesting one: "Table filters are reflected in the circular view." That is
  // a statement about two panels moving together, which a pair of stills can
  // only assert. Typing one chromosome into the table's filter drops the rows
  // that do not touch it and the chords go with them, in the same frame.
  {
    name: 'sv/inspector_route',
    description:
      'The SV inspector from the Add menu to a filtered callset: launch the view, paste the SKBR3 VCF into the import form, pick the assembly, and watch the circular overview follow the table filter',
    goal: 'Open a structural-variant callset in the SV inspector, then filter it',
    url: emptySession,
    // One frame holds the import form and the loaded pair alike; the run reports
    // the app at 588px once the table and the circle are standing.
    viewportHeight: 640,
    readySelector: '::-p-text(Select a view to launch)',
    readyTimeout: 120000,
    steps: [
      { type: 'delay', ms: 1800 },
      {
        type: 'click',
        text: 'Add',
        say: 'Launch the SV inspector from the Add menu',
        hold: 900,
      },
      { type: 'waitForText', text: 'SV inspector' },
      { type: 'click', text: 'SV inspector' },
      { type: 'waitForText', text: 'Open file from URL or local computer' },
      { type: 'delay', ms: 1200 },
      { type: 'click', selector: ASSEMBLY_SELECT, hold: 900 },
      { type: 'click', selector: assemblyOption(assembly), hold: 1400 },
      {
        type: 'type',
        selector: '[data-testid="urlInput"]',
        value: callsetUrl,
        say: "Paste the SKBR3 callset's URL and open it",
        hold: 1600,
      },
      // By its testid, not by its label: `::-p-text(Open)` matches the first
      // element CONTAINING the word, which on this form is the "Open file from
      // URL or local computer" tab above it — so a text click landed on the tab
      // and the tour then waited three minutes for a table nothing had asked
      // for.
      {
        type: 'click',
        selector: '[data-testid="open_spreadsheet"]',
      },
      // A whole callset parsed and a genome's worth of chords drawn, off camera.
      { type: 'waitForText', text: 'CHROM', timeout: 180000, cut: true },
      {
        type: 'delay',
        ms: 4000,
        say: 'A table of the calls, and their breakends drawn as chords',
      },
      // The claim the page makes in one sentence and shows in two figures. The
      // Mate column carries the far end of each breakend, so a chromosome typed
      // here keeps every record that TOUCHES it, whichever end it is filed
      // under, and the circle redraws to those chords alone.
      //
      // Bare, because the callset's refNames are: `chrX` matched 0 of 273 rows
      // and the tour ended on "No results found".
      {
        type: 'type',
        selector: '[data-testid="spreadsheet-search"]',
        value: 'X',
        clear: true,
        say: 'Filter the table to chromosome X',
      },
      { type: 'waitForAppSettled', timeout: 120000 },
      {
        type: 'delay',
        ms: 3500,
        say: 'Only the calls touching X stay, in the table and in the circle',
      },
    ],
    tailMs: 4000,
  },

  // sv_multisamples.md says the rows "arrive in the callset's own order", then
  // names the right-click that bands them, and `multisv_rhd` is the banded state
  // alone. The rows before and after carry the same 3202 samples in the same
  // colors, so a before/after pair has no visual link; the clip is the callset
  // order resolving into the three dosages of RHD.
  //
  // The track menu's clustering was the second half of this tour and is cut:
  // it re-keys the rows on the whole window, which undid the bands the clip had
  // just reached, and five other tours film that menu.
  //
  // `Sort rows by genotype here` is a plain action row
  // (variantDisplayMenuItems.ts, `variantContextMenuItems`), so it leaves
  // no menu standing.
  {
    name: 'sv/multisample_sort',
    description:
      'The 1000 Genomes cohort at the RHD deletion: right-click the block for Sort rows by genotype here and the callset order resolves into three dosage bands',
    goal: 'Order 3202 genomes by their genotype at the RHD deletion',
    url: unsortedRhdPanel,
    // `multisv_rhd`'s lanes without its copy-number one, since the sort
    // reorders only the genotype rows: the matrix and its records band at 460
    // and the genes at 120. Every lane is a fixed height, so the app stands at
    // 831px throughout, with the caption's strip under it.
    viewportHeight: 932,
    // The matrix has to be carrying genotypes before the camera starts, because
    // `sortByGenotype` computes the order from `cellData` on the main thread —
    // a right-click before the callset lands opens a menu whose item does
    // nothing.
    readySelector: matrixReady,
    // The figure's own budget for a remote tabix read of a 3202-sample callset.
    readyTimeout: 300000,
    steps: [
      { type: 'hover', selector: '[aria-label="JBrowse"]', hold: 0 },
      {
        type: 'delay',
        ms: 3500,
        say: '3202 samples in callset order, which groups nothing',
      },
      // HGSV_1821's own span, so the click lands at the deletion's midpoint —
      // the same column `multisv_rhd` sorts on, named once in specs/ui.ts. The
      // sort keys on the variant UNDER the pointer (`contextMenuFeature`), so a
      // pixel here rather than a locus would be right only at the width it was
      // measured at, and wrong quietly: a right-click between two records offers
      // a menu with no sort row in it at all.
      {
        type: 'rightclick',
        anchor: { trackId: matrixTrackId, loc: deletionSpan, fracY: 0.5 },
        say: 'Right-click the deletion and sort the rows by genotype there',
        hold: 1800,
      },
      { type: 'waitForText', text: SORT_BY_GENOTYPE },
      { type: 'click', text: SORT_BY_GENOTYPE },
      // ON CAMERA, deliberately. `sortByGenotype` is synchronous over cell data
      // already in memory — no fetch, no worker — so this wait is the app
      // answering again rather than a spinner, and the frame it holds is the one
      // moment the clip exists for. A cut here would hand the reader the two
      // pictures the page already has.
      { type: 'waitForSelector', selector: matrixReady, timeout: 120000 },
      // Off the matrix before the hold: the display draws a crosshair and a
      // genotype tooltip under the pointer, and the pointer is on the bands the
      // hold is of. The wordmark is an svg with no handler, so parking there
      // takes both down and reaches nothing.
      { type: 'hover', selector: '[aria-label="JBrowse"]', hold: 0 },
      {
        type: 'delay',
        ms: 4500,
        say: 'Three bands, top to bottom: both copies deleted, one, then neither',
      },
    ],
    tailMs: 4000,
  },

  // sv_visualization_cgiab.md's copy-number walkthrough lists its menu routes
  // as bullets, and every cgiab figure of the matched pair's coverage is taken
  // with them already applied. The row-per-source default gives each sample an
  // axis of its own, while the claim is that the tumor steps where its own
  // normal holds still, which is only a claim on one axis: Plot type →
  // Overlapping → Scatter puts them there, a three-level cascade whose leaf
  // word appears twice in the one menu. The clip ends on the lane the chr5
  // figure below the embed prints.
  //
  // Set min/max score was filmed here too and cut: local autoscale already
  // gives chr5 0..2, so pinning 0..3 barely moved the picture.
  {
    name: 'sv_cgiab/copy_number_layout',
    description:
      "HG008's tumor and normal coverage brought onto one axis: Plot type → Overlapping → Scatter redraws the two stacked rows as one band of points",
    goal: "Put a tumor's coverage and its normal's on one axis to compare",
    url: cgiabVideoFixtures.coverageAsLoaded,
    // 406px of app at every frame, plus the strip the caption chip is fixed
    // into, which is off the FRAME's bottom rather than the app's.
    //
    // Nesting the plots under a layout put the open submenu's last row under
    // the caption chip, and 600 was tried to clear it: the chip moves down with
    // the frame but the menu stays anchored to the app, so the row stayed
    // covered and the poster — the last frame — gained 194px of page
    // background. The caption names the plot being picked, so the covered row
    // costs less than the dead space.
    viewportHeight: 520,
    // The rows have to be carrying the whole chromosome before the camera
    // starts, or the overlay redraws an empty lane.
    readySelector: displaySettled('wiggle-display'),
    readyTimeout: 180000,
    steps: [
      { type: 'hover', selector: WORDMARK, hold: 0 },
      {
        type: 'delay',
        ms: 3000,
        say: 'Tumor and normal on stacked rows, each autoscaled on its own',
      },
      {
        type: 'click',
        selector: cgiabCoverageMenu,
        say: 'Overlay the two rows as points on one axis',
        hold: 1200,
      },
      { type: 'waitForSelector', selector: cascade('submenu', 'Plot type') },
      {
        type: 'click',
        selector: cascade('submenu', 'Plot type'),
        hold: 1400,
      },
      // The layout is the group a plot name sits under, so "as points, on one
      // axis" is one leaf rather than a radio and then a checkbox. Only the
      // open group's rows are on screen, which is what keeps `Scatter` — a
      // label both groups carry — resolving to this one.
      {
        type: 'waitForSelector',
        selector: cascade('submenu', 'Overlapping'),
      },
      {
        type: 'click',
        selector: cascade('submenu', 'Overlapping'),
        hold: 1400,
      },
      { type: 'waitForSelector', selector: cascade('menuitem', 'Scatter') },
      {
        type: 'click',
        selector: cascade('menuitem', 'Scatter'),
        hold: 1400,
      },
      ...leaveMenu(cascade('submenu', 'Plot type')),
      { type: 'waitForAppSettled', timeout: 120000 },
      {
        type: 'delay',
        ms: 5000,
        say: 'The tumor sits above its normal on 5p, below it on 5q',
      },
    ],
    tailMs: 4000,
  },
]
