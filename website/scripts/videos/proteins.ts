// The protein tours. One is filmed against genomes.jbrowse.org's released app,
// because what it documents is that specific launcher; the other two take the
// same gene menu on the local build, where the workspace tiling actions and the
// launch dialog's split button are both readable.
import { deflateSync } from 'node:zlib'

import { UCSC_HG38_CONFIG } from '../screenshot-spec-helpers.ts'
import { proteinLaunchFixtures } from '../specs/features.ts'
import { proteinTourFixtures } from '../specs/msa.ts'
import { readSession } from '../specs/protein_variants.ts'

import type { VideoSpec, VideoStep } from '../video-spec-types.ts'

const TP53_MENU_ANCHOR = {
  trackId: proteinTourFixtures.geneTrack,
  loc: 'chr17:7,676,000',
  // near the top of the band: `representative` draws one gene row, so a centred
  // right-click lands on empty canvas and opens the view's own menu
  fracY: 0.2,
}

const hoverAt = (locus: string, hold: number, say?: string): VideoStep => ({
  type: 'hover',
  anchor: { trackId: proteinTourFixtures.geneTrack, loc: locus },
  hold,
  ...(say ? { say } : {}),
})

const R248_LOCUS = 'chr17:7,674,220'

// Measured: residue 119, in the DNA-binding core. Beside the genome view the
// protein view's alignment shows residues 1-136, so a hover past that lights
// the fold but not the alignment's column.
const CORE_RESIDUE_LOCUS = 'chr17:7,676,010'

// A linear view's bottom edge, which resizes all of its tracks.
const RESIZE_ALL_TRACKS = '[data-testid="resize-all-tracks"]'

// The Protein Browser's TP53 session without its alignment: the genome view
// and the DNA-bound structure, coloured by AlphaMissense, half the width each.
const hero = readSession('protein_browser_tp53.session.json')
// CGG on the reverse strand: the first codon base is the higher coordinate
const R248_CHANGES = [
  { name: 'R248W (c.742C>T)', start: 7674220, color: '#d1007a' },
  { name: 'R248G (c.742C>G)', start: 7674220, color: '#8a8f98' },
  { name: 'R248Q (c.743G>A)', start: 7674219, color: '#d1007a' },
  { name: 'R248L (c.743G>T)', start: 7674219, color: '#8a8f98' },
  { name: 'R248P (c.743G>C)', start: 7674219, color: '#8a8f98' },
]
const R248_TRACK = {
  type: 'FeatureTrack',
  trackId: 'tp53-r248',
  name: 'Codon 248 single-base missense changes',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'FromConfigAdapter',
    features: R248_CHANGES.map((c, i) => ({
      uniqueId: `r248-${i}`,
      refName: 'chr17',
      start: c.start,
      end: c.start + 1,
      name: c.name,
      color: c.color,
    })),
  },
}

const heroSession = {
  ...hero,
  sessionTracks: [R248_TRACK],
  highlights: [
    {
      assemblyName: 'hg38',
      refName: 'chr17',
      start: 7674218,
      end: 7674221,
      label: 'R248',
    },
  ],
  views: hero.views
    .filter(v => v.type !== 'MsaView')
    .map(v =>
      v.type === 'LinearGenomeView'
        ? {
            ...v,
            loc: 'chr17:7674176-7674266[rev]',
            tracks: [
              { trackId: 'hg38-ncbiRefSeqSelect', height: 60 },
              {
                trackId: 'tp53-r248',
                type: 'LinearBasicDisplay',
                height: 150,
                encoding: { color: { value: "jexl:get(feature,'color')" } },
              },
            ],
          }
        : {
            ...v,
            height: 440,
            encoding: undefined,
            structures: (v.structures as object[]).map(st => ({
              ...st,
              pdbId: '2xwr',
              initialTranscriptResidues: [{ start: 248, end: 248 }],
            })),
          },
    ),
  layout: {
    id: 'branch-root',
    direction: 'row',
    size: 1,
    children: [
      {
        id: 'panel-left',
        size: 50,
        activeTabId: 'tab-left',
        tabs: [{ id: 'tab-left', viewIds: ['lgv-TP53'] }],
      },
      {
        id: 'panel-right',
        size: 50,
        activeTabId: 'tab-right',
        tabs: [{ id: 'tab-right', viewIds: ['protein-TP53-3kmd'] }],
      },
    ],
  },
}
const HERO_URL = `?config=${encodeURIComponent(UCSC_HG38_CONFIG)}&session=encoded-${deflateSync(
  JSON.stringify(heroSession),
).toString('base64url')}`

export const proteinVideos: VideoSpec[] = [
  // Two views rather than three: each gets half the frame, wide enough to read
  // a codon in the genome and a residue on the fold. `tiled_views` below is the
  // three-view tour.
  {
    name: 'proteins/variant_to_residue',
    description:
      'TP53 exon 7 in the genome view over the five single-base missense changes at codon 248, beside the p53 core domain: hovering the R248 codon marks that residue in the fold',
    goal: 'Hover a cancer-hotspot codon in the genome and see the residue in the structure',
    url: HERO_URL,
    viewportHeight: 700,
    readySelector: '[data-testid="protein-view-ready"]',
    readyTimeout: 300000,
    steps: [
      { type: 'delay', ms: 4000 },
      { type: 'click', selector: 'button[title="Reset Zoom"]' },
      { type: 'delay', ms: 2500 },
      {
        type: 'hover',
        anchor: { trackId: 'hg38-ncbiRefSeqSelect', loc: R248_LOCUS },
        hold: 3500,
        say: 'Hover the R248 codon, a cancer hotspot in TP53',
      },
      {
        type: 'delay',
        ms: 3500,
        say: 'One codon in the genome, one residue on the structure',
      },
    ],
    tailMs: 1200,
  },
  {
    name: 'proteins/genomes_protein_launch',
    description:
      'From a gene to its AlphaFold structure on genomes.jbrowse.org: the right-click launcher, the dialog resolving a UniProt entry, and the connected view answering a hover with a residue',
    goal: 'From a gene to its AlphaFold structure, linked base by residue',
    url: proteinTourFixtures.session,
    // The dialog's default opens the structure beside the genome view: 401px of
    // app before the launch and 918px after, with the caption's strip under
    // it.
    viewportHeight: 1018,
    readyTimeout: 120000,
    readySelector: '::-p-text(NCBI RefSeq)',
    steps: [
      { type: 'hover', selector: '[aria-label="JBrowse"]', hold: 0 },
      {
        type: 'rightclick',
        anchor: TP53_MENU_ANCHOR,
        say: 'Right-click TP53 and launch its protein structure',
        hold: 900,
      },
      { type: 'hover', selector: '[data-testid="cascading-submenu-launch"]' },
      { type: 'waitForText', text: 'Protein view...' },
      { type: 'click', text: 'Protein view...' },
      // off camera while the dialog fills itself from UniProt and AlphaFold
      {
        type: 'waitForSelector',
        selector: '[data-testid="protein-launch-button"]:not([disabled])',
        timeout: 180000,
        cut: true,
      },
      { type: 'delay', ms: 3000 },
      {
        type: 'click',
        selector: '[data-testid="protein-launch-button"]',
      },
      {
        type: 'waitForSelector',
        selector: '[data-testid="protein-view-ready"]',
        timeout: 300000,
        cut: true,
      },
      { type: 'delay', ms: 2000 },
      hoverAt(
        proteinTourFixtures.codingLocus,
        3000,
        'Hover a coding position: the structure lights its residue',
      ),
      // between the two coding hovers, so "nothing highlighted" reads as an
      // answer rather than as the tour having stopped
      hoverAt(
        proteinTourFixtures.intronicLocus,
        3000,
        'An intron maps to no residue',
      ),
      hoverAt(CORE_RESIDUE_LOCUS, 0),
      {
        type: 'delay',
        ms: 3500,
        say: 'Each coding base of the genome maps to one residue of the structure',
      },
    ],
    tailMs: 1200,
  },
  // Both launchers ask the session to split the new view off to the right, and
  // `Arrange all views > Side by side` is what lays the
  // three views out one to a column. `findConnectedMsaView` bridges the
  // alignment and the structure through the genome view both point at.
  {
    name: 'proteins/tiled_views',
    description:
      'A gene menu to a genome view, a cross-species alignment and an AlphaFold structure tiled side by side with the workspace layout, and one hover in the genome walking a residue through both',
    goal: 'Tile a gene, its ortholog alignment and its structure, linked by hover',
    url: proteinTourFixtures.session,
    // the tallest column once tiled, plus the payoff's two-line caption under it
    viewportHeight: 1060,
    readySelector: '::-p-text(NCBI RefSeq)',
    readyTimeout: 120000,
    steps: [
      { type: 'hover', selector: '[aria-label="JBrowse"]', hold: 0 },
      {
        type: 'rightclick',
        anchor: TP53_MENU_ANCHOR,
        say: "Align TP53 with 15 of its orthologs from the gene's menu",
        hold: 900,
      },
      { type: 'hover', selector: '[data-testid="cascading-submenu-launch"]' },
      { type: 'waitForText', text: 'MSA view...' },
      { type: 'click', text: 'MSA view...' },
      { type: 'waitForText', text: 'Orthologs' },
      // fewer than the dialog's 100, which also reads better a third of the
      // screen wide
      {
        type: 'type',
        selector: 'input[type="number"]',
        value: '15',
        clear: true,
      },
      // Submit waits on hgdownload's CDS
      {
        type: 'waitForSelector',
        selector: 'button:not([disabled])::-p-text(Submit)',
        timeout: 120000,
        cut: true,
      },
      { type: 'click', selector: 'button::-p-text(Submit)' },
      // the aligner queue; the toolbar mounts once `orthologParams` clears
      {
        type: 'waitForSelector',
        selector: '[data-testid="view_menu"]',
        timeout: 300000,
        cut: true,
      },
      { type: 'click', selector: '[data-testid="view_menu"]' },
      { type: 'click', selector: '[role="menuitem"]::-p-text(Zoom)' },
      { type: 'click', text: 'Fit width' },
      { type: 'delay', ms: 1500 },
      {
        type: 'rightclick',
        anchor: TP53_MENU_ANCHOR,
        say: 'Then launch its AlphaFold structure the same way',
        hold: 900,
      },
      { type: 'hover', selector: '[data-testid="cascading-submenu-launch"]' },
      { type: 'waitForText', text: 'Protein view...' },
      { type: 'click', text: 'Protein view...' },
      {
        type: 'waitForSelector',
        selector: 'button:not([disabled])::-p-text(Launch)',
        timeout: 180000,
        cut: true,
      },
      { type: 'delay', ms: 2000 },
      { type: 'click', selector: 'button::-p-text(Launch)' },
      {
        type: 'waitForSelector',
        selector: '[data-testid="protein-view-ready"]',
        timeout: 300000,
        cut: true,
      },
      // every panel's `+` menu carries the whole-workspace commands; this is
      // the strip's own add button, not the kebab inside the tab label
      {
        type: 'click',
        selector:
          '[data-tab-strip] > div:not([role="tablist"]) button:first-of-type',
        say: 'Tile the three views side by side',
      },
      {
        type: 'click',
        text: 'Arrange all views',
      },
      {
        type: 'click',
        text: 'Side by side',
        hold: 1000,
      },
      { type: 'waitForAppSettled', timeout: 120000 },
      hoverAt(
        proteinTourFixtures.codingLocus,
        3000,
        'Hover a coding position: the alignment and structure follow',
      ),
      hoverAt(proteinTourFixtures.secondCodingLocus, 0),
      {
        type: 'delay',
        ms: 3500,
        say: 'One genome position: one alignment column, one residue on the structure',
      },
    ],
    tailMs: 1200,
  },
  {
    name: 'proteins/annotation_1d',
    description:
      "The gene menu to a linear genome view whose genome is a protein: the launch dialog's split button, then the 1D view arriving with its tracks in residue coordinates",
    goal: "Open TP53's protein as a genome of its own, with tracks on it",
    url: proteinLaunchFixtures.session,
    // The 1D view alone, its tracks dragged 280px shorter: 979px of app, with
    // the caption's strip under it. The plugin's own track heights stand it at
    // 1259px, so it is shortened while it is still arriving under the genome
    // view, and never stands alone past the frame.
    viewportHeight: 1080,
    // the UCSC hub config is ~570 tracks and pulls four remote plugins
    readySelector: '::-p-text(NCBI RefSeq)',
    readyTimeout: 120000,
    steps: [
      { type: 'hover', selector: '[aria-label="JBrowse"]', hold: 0 },
      {
        type: 'rightclick',
        anchor: proteinLaunchFixtures.geneAnchor,
        say: 'Open a view whose genome is the protein itself',
        hold: 900,
      },
      { type: 'hover', selector: '[data-testid="cascading-submenu-launch"]' },
      { type: 'waitForText', text: 'Protein view...' },
      { type: 'click', text: 'Protein view...' },
      {
        type: 'waitForSelector',
        selector: 'button:not([disabled])::-p-text(Launch)',
        timeout: 180000,
        cut: true,
      },
      { type: 'delay', ms: 2500 },
      {
        type: 'click',
        selector: 'button[aria-label="More launch options"]',
        say: 'The arrow beside Launch holds the 1D annotation view',
        hold: 2500,
      },
      { type: 'click', text: 'Launch 1D protein annotation view' },
      {
        type: 'waitForText',
        text: 'type: Natural variant',
        timeout: 120000,
        cut: true,
      },
      { ...proteinLaunchFixtures.waitForClinVar, cut: true },
      { type: 'waitForAppSettled', cut: true },
      // The launch ignores the dialog's "Open beside" box, so the 1D view
      // arrives under the genome view; a beat on that.
      { type: 'delay', ms: 1500 },
      // The 1D view's bottom edge resizes every track at once, each by its
      // share of the height, and sticks to the window's bottom while the view
      // overflows it. `view: 1` is the 1D view's own edge.
      {
        type: 'drag',
        fromAnchor: { view: 1, selector: RESIZE_ALL_TRACKS },
        toAnchor: { view: 1, selector: RESIZE_ALL_TRACKS, dy: -280 },
        dragMs: 900,
        say: 'Drag its bottom edge up to fit the window',
      },
      { type: 'hover', selector: '[aria-label="JBrowse"]', hold: 0 },
      { type: 'waitForAppSettled' },
      // The first close button is the first view's.
      {
        type: 'hover',
        selector: 'button[aria-label="Close view"]',
        say: 'Close the genome view',
        hold: 2200,
      },
      // no hold: the 1D view moves up under the pointer, onto its own close
      // button's tooltip
      { type: 'click', selector: 'button[aria-label="Close view"]', hold: 0 },
      { type: 'hover', selector: '[aria-label="JBrowse"]', hold: 0 },
      { type: 'waitForAppSettled' },
      {
        type: 'delay',
        ms: 4000,
        say: 'UniProt, AlphaFold and ClinVar tracks, by residue',
      },
    ],
    tailMs: 3000,
  },
]
