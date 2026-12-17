import { deflateSync } from 'node:zlib'

import { UCSC_HG38_CONFIG } from '../screenshot-spec-helpers.ts'
import { PARK_CURSOR } from '../screenshot-spec-types.ts'
import { readSession } from './protein_variants.ts'

import type { Annotation, ScreenshotSpec } from '../screenshot-spec-types.ts'

// The genomes_proteins.md gallery: a genome view over one or two close-up
// structures. ~/src/protein-figure-builders/gallery/build_gallery.py writes
// the sessions, aiming each camera at the contact the caption names, and
// prints the distances the captions quote:
//   5MG7 Arg273 NH2 to a DNA phosphate 2.9 Å; 7B49 His273 NE2 3.9 Å
//   APOE AlphaFold (ε3) Arg61 to Glu109 2.8 Å; 1B68 (ε4) Arg112 to Glu109
//   2.5 Å, Arg61 to Glu109 9.1 Å
//   9MOV factor V Arg506 to activated protein C Asp354 (chymotrypsin Asp189,
//   the S1 pocket's floor) 2.8 Å
//   5UAK Phe508 to Arg1070 3.4 Å
//   Funk 2025 scan, codon 273: 5 of its 6 missense changes score above 0.
// The GWAS tracks' top rows: rs429358 (APOE C112R, ε4), -log10 p 917, and
// rs6025 (F5 R506Q, Leiden), 249.

function galleryUrl(file: string) {
  return `?config=${UCSC_HG38_CONFIG}&session=encoded-${deflateSync(
    JSON.stringify(readSession(file)),
  ).toString('base64url')}`
}

const container = (id: string) => `[data-testid="view-container-${id}"]`
const molstar = (id: string) =>
  `${container(id)} [data-testid="protein-view-molstar"]`

function gallerySpec({
  name,
  lgv,
  panels,
  viewportWidth = 1800,
  viewportHeight = 1150,
  hide = [],
  annotations,
}: {
  name: string
  lgv: string
  panels: { id: string; pill: string }[]
  viewportWidth?: number
  viewportHeight?: number
  hide?: string[]
  annotations: Annotation[]
}): ScreenshotSpec {
  return {
    mode: 'url',
    name: `protein/${name}`,
    url: galleryUrl(`${name}.session.json`),
    readySelector: `body${panels
      .map(p => `:has(${container(p.id)} [data-testid="protein-view-ready"])`)
      .join('')}`,
    readyTimeout: 300000,
    hideSelectors: [
      '.msp-viewport-controls',
      '.msp-viewport-top-left-controls',
      '.msp-background-tasks',
      '.msp-highlight-info',
      '[data-testid="header-alignment-quality"]',
      ...hide,
    ],
    tooltip: 'hide',
    viewportWidth,
    viewportHeight,
    actions: [
      { type: 'waitForAppSettled' },
      PARK_CURSOR,
      { type: 'delay', ms: 800 },
    ],
    annotations: [
      ...panels.map(p => ({
        type: 'text' as const,
        text: p.pill,
        fontSize: 30,
        maxWidth: 700,
        anchor: {
          selector: molstar(p.id),
          alignX: 'left' as const,
          alignY: 'top' as const,
        },
        dx: 14,
        dy: 46,
      })),
      ...[lgv, ...panels.map(p => p.id)].map((id, i) => ({
        type: 'circle' as const,
        text: 'ABC'[i]!,
        radius: 16,
        anchor: {
          selector: container(id),
          alignX: 'left' as const,
          alignY: 'top' as const,
        },
        dx: 18,
        dy: 16,
      })),
      ...annotations,
    ],
  }
}

function callout(
  text: string,
  anchor: Annotation['anchor'],
  dx: number,
  dy: number,
): Annotation {
  return {
    type: 'text',
    text,
    fontSize: 22,
    maxWidth: 560,
    leader: true,
    anchor,
    dx,
    dy,
  }
}

export const proteinGallerySpecs: ScreenshotSpec[] = [
  gallerySpec({
    name: 'tp53_r273h',
    lgv: 'lgv-TP53',
    panels: [
      { id: 'protein-TP53-5mg7', pill: 'WILD TYPE' },
      { id: 'protein-TP53-7b49', pill: 'R273H' },
    ],
    viewportHeight: 1235,
    // the highlight's residue labels go to the nearest visible copy, another
    // molecule of the assembly; the callouts and distances name the contact
    hide: ['[data-testid="protein-view-highlight-labels"]'],
    annotations: [
      {
        type: 'legend',
        fontSize: 18,
        entries: [
          { label: 'p53 broken', color: '#c51b1b' },
          { label: 'p53 works', color: '#4f8fc6' },
        ],
        // in the band over the codon 265 to 269 dots, the scan's lowest
        anchor: {
          trackId: 'tp53-sge',
          loc: 'chr17:7673825',
          fracY: 0,
          dy: -18,
        },
      },
      callout(
        'Codon 273: most changes break p53',
        { trackId: 'tp53-sge', loc: 'chr17:7673802', fracY: 0.3 },
        260,
        -10,
      ),
      // The residue anchor lands on another copy of the assembly, so these
      // point at the camera's target, between Arg273 and the phosphate. The
      // sessions draw no measurement line (Mol* draws it dashed, its label
      // half hidden by the backbone), so the callouts carry the distances.
      callout(
        'Arg273 N → DNA: 2.9 Å',
        { selector: molstar('protein-TP53-5mg7'), dx: -20, dy: 20 },
        20,
        215,
      ),
      callout(
        'His273 N → DNA: 3.9 Å',
        { selector: molstar('protein-TP53-7b49'), dx: -20, dy: 20 },
        60,
        215,
      ),
    ],
  }),
  gallerySpec({
    name: 'apoe_e4',
    lgv: 'lgv-APOE',
    panels: [
      { id: 'protein-APOE-af', pill: 'ε3' },
      { id: 'protein-APOE-1b68', pill: 'ε4: C112R' },
    ],
    viewportHeight: 1200,
    annotations: [
      callout(
        'rs429358, the ε4 change: the top hit',
        { trackId: 'finngen_r12_ad_apoe', loc: 'chr19:44908684', fracY: 0.06 },
        120,
        40,
      ),
      callout('Glu109 holds Arg61', { residue: 'A:127', view: 1 }, 60, -150),
      callout('Arg112 takes Glu109', { residue: 'A:112', view: 2 }, 60, -150),
      callout('Arg61 left free', { residue: 'A:61', view: 2 }, -60, -160),
    ],
  }),
  gallerySpec({
    name: 'f5_leiden',
    lgv: 'lgv-F5',
    panels: [
      { id: 'protein-F5-9mov', pill: 'FACTOR Va + ACTIVATED PROTEIN C' },
    ],
    viewportWidth: 1600,
    viewportHeight: 1285,
    annotations: [
      // five linked SNPs sit within a few px of the top, so the pill names
      // the value rather than "the top hit"
      callout(
        'rs6025, the Leiden change: −log10 p 249',
        { trackId: 'finngen_r12_vte_f5', loc: 'chr1:169549811', fracY: 0.06 },
        120,
        40,
      ),
      callout(
        "Arg506 in the protease's cutting pocket",
        { residue: 'A:506', view: 1 },
        250,
        -220,
      ),
    ],
  }),
  gallerySpec({
    name: 'cftr_f508',
    lgv: 'lgv-CFTR',
    panels: [{ id: 'protein-CFTR-5uak', pill: 'CFTR' }],
    viewportWidth: 1600,
    viewportHeight: 1180,
    // the ClinVar key sat on the variants; the caption names the red
    hide: ['[data-testid="floating-legend"]'],
    annotations: [
      callout(
        'Phe508 packs against Arg1070',
        // Phe508 carries its own label, so this names the residue beside it
        { residue: 'A:1070', view: 1 },
        130,
        60,
      ),
    ],
  }),
]
