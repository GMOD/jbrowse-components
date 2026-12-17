import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { sessionSpec } from '../screenshot-spec-helpers.ts'
import { graphTrack } from './graph-fixtures.ts'

import type { ScreenshotSpec } from '../screenshot-spec-types.ts'

// graphRegionUrl in ~/src/jb2hubs/website/src/components/pangenomeLinks.ts
// builds the same session; re-copy it when that file moves a window or prop.
const HPRC_PAGE = 'https://genomes.jbrowse.org/pangenomes/hprc'
const HPRC_DQB1_ANSWER = `${HPRC_PAGE}/?region=${encodeURIComponent('chr6:32,655,001-32,670,000')}`
export const PORTAL_CONFIG =
  'https://jbrowse.org/pangenome/hprc-grch38/config.json'

const MHC_WINDOW = { refName: 'chr6', start: 32510000, end: 32600000 }

const FORMS_MAP = '.ui-lanes'
const OPEN_IN_JBROWSE = '.ui-actions a.ui-btn'

// The graph launch after the tutorial's C4 step hides the variant matrix.
export function portalGraphLaunch({
  loc = `${MHC_WINDOW.refName}:${MHC_WINDOW.start + 1}-${MHC_WINDOW.end}`,
  mode = 'auto',
  engine,
}: {
  loc?: string
  mode?: 'auto' | 'force'
  engine?: 'fmmm' | 'stress'
} = {}) {
  return sessionSpec(PORTAL_CONFIG, {
    views: [
      {
        type: 'LinearGenomeView',
        displayName: 'HLA / MHC graph',
        assembly: 'hg38',
        loc,
        tracks: [
          {
            trackId: 'hg38_ncbiRefSeq_ucsc',
            transcripts: { mode: 'representative' },
            compactness: 'compact',
            height: 60,
          },
          graphTrack('hprc_minigraph_segments', {
            layout: { mode, ...(engine ? { engine } : {}) },
            nodes: { encoding: { color: { field: 'position' } } },
            height: 320,
          }),
        ],
      },
    ],
  })
}

// Haplotypes chosen by name, for the figures whose page step names them.
export const PORTAL_LOCI = {
  amylase: {
    loc: 'chr1:103610001-103760000',
    lanes: ['HG01361#1', 'HG00133#2', 'HG00133#1', 'NA18608#2', 'HG00232#1'],
  },
  igl: {
    loc: 'chr22:22800001-22850000',
    lanes: ['HG00099#1', 'HG002#1', 'HG00097#1', 'HG002#2', 'HG01074#1'],
  },
}

interface LaunchSession {
  views: { tracks: unknown[]; [key: string]: unknown }[]
  sessionTracks?: object[]
}

// A launch as the HPRC page builds it, saved by scripts/fetch-hprc-launches.ts;
// `haplotypes` is a launch the page has dropped.
export function portalLaunchSession(
  locus: string,
  launch: string,
): LaunchSession {
  const file = new URL(`hprc_${locus}_${launch}.session.json`, import.meta.url)
  return JSON.parse(readFileSync(fileURLToPath(file), 'utf8'))
}

export function portalLaunch(locus: string, launch: string) {
  return sessionSpec(PORTAL_CONFIG, portalLaunchSession(locus, launch))
}

interface LanesTrack {
  rows: { kept: string[]; labels: Record<string, string> }
  height: number
}

function isLanesTrack(track: unknown): track is LanesTrack {
  return (
    typeof track === 'object' &&
    track !== null &&
    'rows' in track &&
    'height' in track
  )
}

// The haplotypes launch with the first few lanes of each structural form, read
// off each lane's "1 of N alike" label, so a lane's text reads at page width.
export function portalLaunchFewLanes(locus: string, perForm: number) {
  return sessionSpec(PORTAL_CONFIG, fewLanesSession(locus, perForm))
}

export function fewLanesSession(locus: string, perForm: number) {
  const session = portalLaunchSession(locus, 'haplotypes')
  for (const view of session.views) {
    for (const track of view.tracks) {
      if (isLanesTrack(track)) {
        const seen = new Map<string, number>()
        const kept = track.rows.kept.filter(name => {
          const form = track.rows.labels[name]?.split(' of ')[1] ?? name
          const count = (seen.get(form) ?? 0) + 1
          seen.set(form, count)
          return count <= perForm
        })
        track.rows.kept = kept
        track.rows.labels = Object.fromEntries(
          kept.map(name => [name, track.rows.labels[name] ?? name]),
        )
        track.height = 51 * (kept.length + 1)
      }
    }
  }
  return session
}

export function portalLanesView({
  loc,
  lanes,
}: {
  loc: string
  lanes: string[]
}) {
  return {
    type: 'LinearGenomeView',
    assembly: 'hg38',
    loc,
    tracks: [
      {
        trackId: 'hg38_ncbiRefSeq_ucsc',
        transcripts: { mode: 'representative' },
        compactness: 'compact',
        height: 60,
      },
      {
        trackId: 'hprc_v2_1_walk_lanes',
        type: 'MultiWaySyntenyDisplay',
        rows: { sort: lanes, kept: lanes },
        height: 51 * (lanes.length + 1),
      },
    ],
  }
}

export function portalHaplotypeLanes(locus: { loc: string; lanes: string[] }) {
  return sessionSpec(PORTAL_CONFIG, { views: [portalLanesView(locus)] })
}

export const genomesPangenomeSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'pangenome/genomes_hprc_loci',
    noSession: true,
    url: HPRC_DQB1_ANSWER,
    readySelector: FORMS_MAP,
    readyTimeout: 180000,
    viewportWidth: 1100,
    viewportHeight: 640,
    liveLabel: 'Open the HPRC page',
    diffThreshold: 0.02,
    annotations: [
      {
        type: 'box',
        anchor: { selector: OPEN_IN_JBROWSE },
        strokeWidth: 3,
      },
    ],
  },
]
