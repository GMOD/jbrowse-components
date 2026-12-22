import { displaySettled } from '@jbrowse/browser-test-utils'

import { PARK_CURSOR, sessionSpec } from '../screenshot-spec-helpers.ts'
import { ECOLI_DEMO_BASE } from './demoBase.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// The hosted config's pggb tracks are newer than jbrowse.org/code/jb2/latest,
// so these figures load it against the local build.
const CONFIG = `${ECOLI_DEMO_BASE}/config.json`

// Red is the rows' own Inverted color, so no box uses it. The 50 kb arm at
// K12 213-263 kb is left out: its dotplot stroke shows, but its rows draw no
// red, so its box framed nothing above.
const UNTANGLE_ARMS = [
  {
    k12: 'chr:302,899-501,436',
    iai39: 'chr:228,426-443,280',
    color: '#2e7d32',
  },
  {
    k12: 'chr:914,963-1,194,177',
    iai39: 'chr:2,058,958-2,336,701',
    color: '#6a1b9a',
  },
  {
    k12: 'chr:1,635,838-2,229,302',
    iai39: 'chr:906,630-1,574,975',
    color: '#1565c0',
  },
  {
    k12: 'chr:3,946,786-4,171,723',
    iai39: 'chr:3,083,154-3,330,675',
    color: '#00838f',
  },
]

export const pangenomeSpecs: ScreenshotSpec[] = [
  // IAI39 has K12's 3,941-4,166 kb inverted at 3,079-3,332 kb of its own
  // chromosome, so its row is on another stretch and drawn reversed. `spans`
  // runs each row from yihL to rhaB on K12's scale.
  {
    mode: 'url',
    name: 'pangenome/pggb_rows_yih',
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'K12',
          loc: 'chr:4,058,001-4,100,500',
          trackLabels: 'hidden',
          tracks: [
            {
              trackId: 'ecoli_pggb_ava',
              legend: { show: false },
              axis: { show: false },
              rows: {
                labels: {
                  CFT073: 'yihO to yihT and the frv genes absent · CFT073',
                  IAI39: 'Every gene present, moved and inverted · IAI39',
                },
                spans: {
                  K12: 'chr:4058001-4096500',
                  CFT073: 'chr:4583401-4616400',
                  Sakai: 'chr:4853901-4896600',
                  NCTC86: 'chr:4430251-4468700',
                  IAI39: 'chr:3218001-3259000[rev]',
                },
              },
              height: 480,
            },
          ],
        },
      ],
    }),
    readySelector: displaySettled('multiway-synteny-display'),
    readyTimeout: 120000,
    viewportWidth: 1000,
    viewportHeight: 670,
    tooltip: 'hide',
  },
  // odgi pav picks this window: all four strains are 29-40% absent in it.
  {
    mode: 'url',
    name: 'pangenome/maf',
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'K12',
          loc: 'chr:4,540,000-4,600,000',
          tracks: [
            { trackId: 'K12_genes' },
            {
              // `pggb -V` already flattens the snarl tree, so a length filter
              // here drops real indels.
              trackId: 'ecoli_pggb_variants',
              rows: 'haplotype',
              // Below 170 the track clips its key's Insertions section.
              height: 170,
            },
            {
              trackId: 'ecoli_pggb_maf',
              height: 130,
            },
          ],
        },
      ],
    }),
    // No ruler tick draws at this window's left edge, so gate on the MAF.
    readySelector: displaySettled('maf-display'),
    readyTimeout: 90000,
    viewportWidth: 1000,
    viewportHeight: 745,
    tooltip: 'hide',
    actions: [PARK_CURSOR],
    // every non-K12 MAF row breaks across mcrBC-hsdRMS, ~4,571-4,590 kb; the
    // pill sits in that empty stretch
    annotations: [
      {
        type: 'text',
        text: 'No other strain aligns',
        leader: true,
        fontSize: 15,
        anchor: { trackId: 'ecoli_pggb_maf', loc: 'chr:4,572,500', fracY: 0.6 },
        dx: 55,
      },
    ],
  },

  // The BED's own itemRgb (scripts/untangle_to_bed.py) colors the rows. No
  // gene lane: at 4.6 Mb the K12 genes trip the too-many-features gate.
  {
    mode: 'url',
    name: 'pangenome/pggb_untangle_rows',
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'K12',
          loc: 'chr:1-4,641,652',
          tracks: [
            {
              trackId: 'ecoli_pggb_untangle_rows',
              height: 240,
            },
          ],
        },
      ],
    }),
    readyText: 'untangle per strain',
    readyTimeout: 90000,
    viewportWidth: 1000,
    viewportHeight: 450,
    tooltip: 'hide',
    actions: [PARK_CURSOR],
    // No `fracY`, so each box spans all four rows and the grey control rows
    // sit inside it.
    annotations: UNTANGLE_ARMS.map(({ k12, color }) => ({
      type: 'box' as const,
      color,
      strokeWidth: 3,
      anchor: { trackId: 'ecoli_pggb_untangle_rows', loc: k12 },
    })),
  },

  // The dotplot does not show the collapsed repeat: the two records sharing
  // K12 3,941,447 are a breakpoint. Keep the repeat out of its caption.
  {
    mode: 'url',
    name: 'pangenome/pggb_untangle_dotplot',
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'DotplotView',
          tracks: ['ecoli_pggb_untangle'],
          // x is views[0] (hview), y is views[1] (vview)
          views: [{ assembly: 'K12' }, { assembly: 'IAI39' }],
        },
      ],
    }),
    readyTimeout: 120000,
    // the rows figure's width, so the two stack flush
    viewportWidth: 1000,
    viewportHeight: 746,
    annotations: UNTANGLE_ARMS.map(({ k12, iai39, color }) => ({
      type: 'box' as const,
      color,
      strokeWidth: 3,
      anchor: { hLoc: k12, vLoc: iai39 },
    })),
  },
  {
    mode: 'compose',
    name: 'pangenome/pggb_untangle_inversion',
    parts: ['pangenome/pggb_untangle_rows', 'pangenome/pggb_untangle_dotplot'],
  },

  // K12's 3,931-4,172 kb, where the Minigraph-Cactus graph leaves IAI39 out:
  // its row reads one strain lower there than pggb's. The two spikes off the top
  // of pggb's row are the rrnC and rrnB operons, whose copies it folds together.
  {
    mode: 'url',
    name: 'pangenome/pggb_depth_by_builder',
    url: sessionSpec(CONFIG, {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'K12',
          loc: 'chr:3,850,001-4,250,000',
          highlight: [
            {
              refName: 'chr',
              start: 3931182,
              end: 4171748,
              assemblyName: 'K12',
              label: 'moved and inverted in IAI39',
              color: 'rgba(120,120,120,0.10)',
            },
          ],
          tracks: [
            { trackId: 'ecoli_depth_by_builder', height: 220 },
            { trackId: 'ecoli_pggb_pav', mark: 'rect', height: 200 },
          ],
        },
      ],
    }),
    readySelector: displaySettled('wiggle-display'),
    readyTimeout: 90000,
    viewportWidth: 1000,
    viewportHeight: 660,
    tooltip: 'hide',
    actions: [PARK_CURSOR],
  },
]
