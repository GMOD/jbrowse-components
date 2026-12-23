// The structural-variant tours: getting a callset in, putting a cohort's
// genotypes in an order, and following one call to every locus it visits.
import { displaySettled } from '@jbrowse/browser-test-utils'

import {
  SHOW_BOTH_BREAKENDS,
  STACKED_PANELS,
} from '../../../packages/sv-core/src/labels.ts'
import { breakendChainFixtures as breakendChain } from '../specs/cancer_sv.ts'
import { svVideoFixtures } from '../specs/sv.ts'
import { SORT_BY_GENOTYPE, multisvVideoFixtures } from '../specs/ui.ts'

import type { VideoSpec } from '../video-spec-types.ts'

const { assembly, callsetUrl, emptySession } = svVideoFixtures
const {
  deletionSpan,
  matrixReady,
  matrixTrackId,
  unsorted: unsortedRhdPanel,
} = multisvVideoFixtures

const WORDMARK = '[aria-label="JBrowse"]'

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

  // cancer_sv.md shows the menu, the dialog and the three panels as stills. The
  // clip is the reads at one breakpoint coming back as curves that leave one
  // panel and arrive in the next, a correspondence stills can only assert.
  {
    name: 'sv/breakend_chain',
    description:
      "COLO829's chr3 breakend followed to chr10 and chr12: Show both breakends from the call's right-click menu, Stacked panels, and a panel per locus with each tumor read's pieces joined",
    goal: 'Follow a rearrangement from one call to every locus it visits',
    url: breakendChain.start,
    viewportHeight: 1080,
    readySelector: displaySettled('pileup-display'),
    readyTimeout: 300000,
    steps: [
      { type: 'hover', selector: WORDMARK, hold: 0 },
      {
        type: 'delay',
        ms: 3500,
        say: 'Split tumor reads stop at two chr3 breakpoints, their clipped ends in color',
      },
      // by locus rather than by feature, which the app's tour player cannot ring
      {
        type: 'rightclick',
        anchor: {
          trackId: breakendChain.callsetTrackId,
          loc: breakendChain.breakend,
          fracY: 0.2,
        },
        say: 'Right-click the call to open the other loci those reads visit',
        hold: 1600,
      },
      { type: 'waitForText', text: SHOW_BOTH_BREAKENDS },
      { type: 'click', text: SHOW_BOTH_BREAKENDS },
      { type: 'waitForText', text: 'Window size (bp)' },
      { type: 'delay', ms: 1200 },
      {
        type: 'click',
        text: STACKED_PANELS,
        say: 'Stacked panels gives each locus along the chain a panel',
        hold: 2400,
      },
      { type: 'click', selector: '[role="dialog"] button::-p-text(Open)' },
      // three 10 kb windows of a 200x CRAM
      { type: 'waitForAppSettled', timeout: 300000, cut: true },
      {
        type: 'click',
        selector: 'button[aria-label="Close view"]',
        say: 'Close the view it came from',
        hold: 0,
      },
      { type: 'hover', selector: WORDMARK, hold: 0 },
      { type: 'waitForAppSettled', timeout: 300000 },
      {
        type: 'delay',
        ms: 6000,
        say: 'chr3, chr10 and chr12: curves join the pieces of each tumor read',
      },
    ],
    tailMs: 5000,
  },
]
