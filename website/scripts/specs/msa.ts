import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'

import {
  UCSC_HG38_CONFIG,
  menuCascade,
  sessionSpec,
} from '../screenshot-spec-helpers.ts'

import type {
  Annotation,
  ScreenshotAction,
  ScreenshotSpec,
} from '../screenshot-spec-types.ts'

// Loads genomes.jbrowse.org's own hg38 config, whose MsaView plugin tracks the
// store's `latest/` bundle. A stage that times out on "Orthologs" or "Rows to
// align" means the store serves an older plugin, not a broken spec.
//
// NLRP1 because its pyrin domain is present in human and absent in mouse.
const NLRP1_WINDOW = 'chr17:5,495,000-5,591,000'

const NLRP1_LGV = {
  type: 'LinearGenomeView',
  assembly: 'hg38',
  loc: NLRP1_WINDOW,
  tracks: [
    {
      trackId: 'hg38-ncbiRefSeqCurated',
      transcripts: { mode: 'representative' },
      height: 60,
    },
  ],
}

const NLRP1_SESSION = sessionSpec(UCSC_HG38_CONFIG, { views: [NLRP1_LGV] })

const RIGHT_CLICK_NLRP1: ScreenshotAction = {
  type: 'rightclick',
  anchor: { trackId: 'hg38-ncbiRefSeqCurated', feature: 'NLRP1' },
}

// Submit stays disabled until the transcript's protein sequence arrives.
const OPEN_LAUNCH_DIALOG: ScreenshotAction[] = [
  { type: 'click', text: 'MSA view...' },
  { type: 'waitForText', text: 'Orthologs' },
  {
    type: 'waitForSelector',
    selector: 'button:not([disabled])::-p-text(Submit)',
    // The hgdownload 2bit read often outlasts the 30s default.
    timeout: 120000,
  },
]

// Gate on `Pyrin_NALPs`, not NACHT: eutils rate-limits with 429s, rows then
// silently lose their domain calls, and a NACHT gate passes without the pyrin
// block. The timeout covers EBI's Clustal Omega queue.
const ALIGNMENT_TIMEOUT = 420000

const SUBMIT_AND_WAIT: ScreenshotAction[] = [
  { type: 'click', selector: 'button::-p-text(Submit)' },
  { type: 'waitForText', text: 'Pyrin_NALPs', timeout: ALIGNMENT_TIMEOUT },
]

const domainCallout = (
  text: string,
  domain: string,
  dx: number,
): Annotation => ({
  type: 'text',
  text,
  fontSize: 18,
  leader: true,
  anchor: { domain },
  dx,
  dy: -125,
})

// The protein tour's session. A hover does not scroll the alignment panel, so
// the window covers only the gene's right-hand end (TP53 is minus strand), and
// at 20 kb ClinVar paints "Too many features".
const TP53_WINDOW = 'chr17:7,674,400-7,676,600'
const TP53_GENE_TRACK = 'hg38-ncbiRefSeqCurated'
const TP53_CLINVAR_TRACK = 'hg38-clinvarMain'

export const proteinTourFixtures = {
  geneTrack: TP53_GENE_TRACK,
  // Measured on this transcript: residue 34, residue 134, and the intron
  // between them.
  codingLocus: 'chr17:7,676,250',
  secondCodingLocus: 'chr17:7,675,200',
  intronicLocus: 'chr17:7,674,600',
  session: sessionSpec(UCSC_HG38_CONFIG, {
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'hg38',
        loc: TP53_WINDOW,
        tracks: [
          {
            trackId: TP53_GENE_TRACK,
            // The right-click resolves against the band, as in NLRP1_LGV.
            transcripts: { mode: 'representative' },
            height: 60,
          },
          { trackId: TP53_CLINVAR_TRACK, height: 90 },
        ],
      },
    ],
  }),
}

// The protein browser's Open in JBrowse session for TP53 with Colour set to
// AlphaMissense, its structure grown to the window's height so the right-hand
// column has no blank under it.
const PROTEIN_BROWSER_TP53 = (() => {
  const session = JSON.parse(
    readFileSync(
      fileURLToPath(
        new URL('protein_browser_tp53.session.json', import.meta.url),
      ),
      'utf8',
    ),
  ) as { views: { type: string; height?: number }[] }
  for (const view of session.views) {
    if (view.type === 'ProteinView') {
      view.height = 1030
    }
  }
  return deflateSync(JSON.stringify(session)).toString('base64url')
})()

const PROTEIN_BROWSER_PAGE =
  'https://genomes.jbrowse.org/protein-browser/?gene=TP53&ref=9606&residue=248&label=Cancer+hotspot+R248&structure=3kmd'

export const msaSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'protein/protein_browser_page',
    noSession: true,
    url: PROTEIN_BROWSER_PAGE,
    readyText: 'More about residue 248',
    readyTimeout: 90000,
    viewportWidth: 1100,
    viewportHeight: 640,
    liveLabel: 'Open TP53 in the protein browser',
    diffThreshold: 0.02,
    actions: [
      { type: 'click', selector: '.msv-advanced-switch input' },
      {
        type: 'type',
        selector: '.msv-advanced > label:nth-child(2) select',
        value: 'Al',
      },
      { type: 'press', key: 'Enter' },
      { type: 'delay', ms: 500 },
    ],
  },
  {
    mode: 'url',
    name: 'protein/protein_browser_tp53',
    url: `?config=${UCSC_HG38_CONFIG}&session=encoded-${PROTEIN_BROWSER_TP53}`,
    readySelector:
      'body:has([data-testid="protein-view-ready"]):has([data-testid="msa_canvas"])',
    readyTimeout: 300000,
    // the ClinVar key sat on the variants; the caption names the colors
    hideSelectors: ['.msp-background-tasks', '[data-testid="floating-legend"]'],
    tooltip: 'hide',
    viewportWidth: 2000,
    viewportHeight: 1300,
    annotations: [
      {
        type: 'text',
        text: 'Codon 248',
        fontSize: 22,
        leader: true,
        anchor: {
          trackId: 'hg38-ncbiRefSeqSelect',
          loc: 'chr17:7,674,220',
          fracY: 0.3,
        },
        dx: 110,
        dy: 40,
      },
      {
        type: 'text',
        text: 'Arg248, magenta in each chain',
        fontSize: 22,
        leader: true,
        anchor: { residue: 'A:248' },
        dx: -420,
        dy: 250,
      },
    ],
  },
  {
    mode: 'url',
    name: 'genomes_msa/launch_sequence',
    url: NLRP1_SESSION,
    stages: [
      {
        actions: [
          RIGHT_CLICK_NLRP1,
          ...menuCascade(['Launch', 'MSA view...']),
          // asserts genomes.jbrowse.org still offers both launchers, as the
          // tutorial says
          { type: 'waitForText', text: 'Protein view...' },
          ...OPEN_LAUNCH_DIALOG,
        ],
        annotations: [{ type: 'box', anchor: { text: 'Submit' } }],
        viewportHeight: 720,
      },
      {
        actions: [
          ...SUBMIT_AND_WAIT,
          // the alignment fills the window, so the genome view's empty half
          // under it does not
          {
            type: 'click',
            selector:
              '[data-panel-id]:has([data-testid="msa_canvas"]) button[aria-label="Panel menu"]',
          },
          { type: 'click', text: 'Maximize panel' },
          // A bare `Zoom` text would match the genome view's "Zoom on scroll".
          { type: 'click', selector: '[data-testid="view_menu"]' },
          { type: 'click', selector: '[role="menuitem"]::-p-text(Zoom)' },
          { type: 'click', text: 'Fit width' },
          // the domain key would cover the alignment's right-hand columns
          // (open, it lists ~30 entries whose colors repeat, so it names no
          // block either); collapsed after the gate, which waits on its
          // `Pyrin_NALPs` row
          { type: 'click', selector: 'button[title="Collapse key"]' },
          { type: 'delay', ms: 500 },
        ],
        // in the toolbar's empty right-hand side, above the columns each names
        annotations: [
          domainCallout('Pyrin', 'Pyrin_NALPs', -60),
          domainCallout('NACHT', 'NACHT', -30),
          domainCallout('FIIND', 'FIIND', -70),
          domainCallout('CARD', 'CARD_ASC_NALP1', -10),
        ],
        viewportHeight: 700,
      },
    ],
    tooltip: 'hide',
    viewportHeight: 900,
    readyTimeout: 120000,
  },
  {
    // Uses only hosted-config tracks, so no protein3d or msaview release can
    // change this figure.
    mode: 'url',
    name: 'genomes_msa/genomic_domains',
    url: sessionSpec(UCSC_HG38_CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          // reversed so the minus-strand gene reads N terminus first
          loc: 'chr17:5,512,000-5,588,000[rev]',
          tracks: [
            {
              trackId: 'hg38-ncbiRefSeqCurated',
              transcripts: { mode: 'representative' },
              height: 60,
            },
            // unipDomain has one feature per record per isoform; unfiltered,
            // FIIND appears eleven times.
            {
              trackId: 'hg38-unipDomain',
              filter: [{ field: 'uniProtId', equal: 'Q9C000' }],
              height: 90,
            },
          ],
        },
      ],
    }),
    readyText: 'UniProt - Domains',
    readyTimeout: 120000,
    tooltip: 'hide',
    viewportHeight: 405,
  },
]
