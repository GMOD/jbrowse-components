import { UCSC_HG38_CONFIG } from '../screenshot-spec-helpers.ts'
import { structureFigure, structurePill, viewPane } from './proteinFigure.ts'
import { readSession, savedSessionUrl } from './savedSession.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

const LGV = 'lgv-BRCA1'
const WT = 'protein-BRCA1-1t15'
const MUT = 'protein-BRCA1-1n5o'
const PILL = { fontSize: 34, dx: 16, dy: 52 }

function badge(text: string, id: string) {
  return {
    type: 'circle' as const,
    text,
    fontSize: 22,
    radius: 15,
    anchor: {
      selector: viewPane(id),
      alignX: 'left' as const,
      alignY: 'top' as const,
    },
    dx: 20,
    dy: 14,
  }
}

// ~/src/protein-figure-builders/hero-figures/build_brca1.py is the builder.
// 1N5O superposed on 1T15
// (Biopython, BRCA1 Calpha): RMSD 0.94 A over 207 residues; Arg1775's
// guanidinium lies 0.9-1.4 A from the BACH1 Phe+3 (1T15 B:11) ring atoms, and
// wild-type Met1775 sits 3.6 A from that Phe. Both cameras look across the
// Met-to-Phe axis from the least occluded side. SGE (Findlay 2018), codon 1775:
// Arg -1.39, Val -1.52, Lys -1.83 (below the -1.328 loss-of-function cut);
// Ile -0.84/-1.03 (in between) and -0.30; Thr -0.70; Leu +0.09/+0.16.
export const proteinBrca1M1775rSpecs: ScreenshotSpec[] = [
  {
    ...structureFigure([WT, MUT]),
    name: 'protein/brca1_m1775r_pocket',
    url: savedSessionUrl(
      UCSC_HG38_CONFIG,
      readSession('brca1_m1775r_pocket.session.json'),
    ),
    viewportWidth: 1600,
    viewportHeight: 1270,
    annotations: [
      structurePill(WT, 'WILD TYPE', PILL),
      structurePill(MUT, 'MUTANT: M1775R', PILL),
      {
        type: 'text',
        text: 'Arg −1.39, Val −1.52, Lys −1.83',
        fontSize: 18,
        maxWidth: 400,
        leader: true,
        anchor: {
          trackId: 'brca1_sge_missense',
          // the next base over, so the head stops short of the dots
          loc: 'chr17:43051071',
          fracY: 0.72,
        },
        dx: 120,
        dy: 20,
      },
      badge('A', LGV),
      badge('B', WT),
      badge('C', MUT),
      {
        type: 'text',
        text: "Met1775 under\nBACH1's Phe (orange)",
        fontSize: 22,
        maxWidth: 400,
        leader: true,
        anchor: { residue: 'A:1775', view: 1 },
        dx: 70,
        dy: 85,
      },
      {
        type: 'text',
        text: "Arg1775 takes\nthe Phe's place",
        fontSize: 22,
        maxWidth: 400,
        leader: true,
        anchor: { residue: 'X:1775', view: 2 },
        dx: 70,
        dy: 110,
      },
    ],
  },
]
