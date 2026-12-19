// The graph tours, on the pangenome pages: loading a graph and reading it at a
// locus, opening an allele on its strain, and the HPRC callset clustering.
import { menuCascade, sessionSpec } from '../screenshot-spec-helpers.ts'
import {
  PGGB_GRAPH_TRACK_JSON,
  pggbVideoFixtures,
} from '../specs/graph-ecoli.ts'
import { GRAPH_DRAWN } from '../specs/graph-fixtures.ts'
import { hprcClusterFixtures } from '../specs/graph-hprc.ts'
import { cactusVideoFixtures } from '../specs/pangenome_cactus.ts'
import {
  cascade,
  displayReady,
  leaveMenu,
  trackMenu,
  zoomToSteps,
} from './shared.ts'

import type { VideoSpec, VideoStep } from '../video-spec-types.ts'

const {
  config: PGGB_CONFIG,
  genesTrack,
  variantsTrack,
  genotypeBand,
  locusWindow,
  tourWindow: PGGB_TOUR_WINDOW,
  strainLaunchNode: PGGB_STRAIN_NODE,
  strainLaunchSession: PGGB_STRAIN_LAUNCH,
  graphTrackId: PGGB_GRAPH_TRACK,
} = pggbVideoFixtures

// K12 with its genes and the graph's genotype band, nothing of the graph
// itself, 20 kb out from the IS5 element. The band is what says which strains
// take which path through a bubble once the graph lane draws under it: a graph
// lane beside only genes cannot be read. The segments track is absent rather
// than hidden, because `doPasteConfigSubmit` rejects a `trackId` the session
// already holds.
const pggbTourStart = sessionSpec(PGGB_CONFIG, {
  sessionTracks: [genesTrack, variantsTrack],
  views: [
    {
      type: 'LinearGenomeView',
      assembly: 'K12',
      loc: PGGB_TOUR_WINDOW,
      tracks: [
        { trackId: 'K12_genes', type: 'LinearBasicDisplay', height: 70 },
        genotypeBand,
      ],
    },
  ],
})

const cactusTourStart = sessionSpec(cactusVideoFixtures.config, {
  sessionTracks: [
    cactusVideoFixtures.genesTrack,
    cactusVideoFixtures.variantsTrack,
  ],
  views: [
    {
      type: 'LinearGenomeView',
      assembly: 'K12',
      loc: cactusVideoFixtures.tourWindow,
      tracks: [
        { trackId: 'K12_genes', type: 'LinearBasicDisplay', height: 70 },
        cactusVideoFixtures.genotypeBand,
      ],
    },
  ],
})

const GRAPH_WORKFLOW = 'Add pangenome graph track'
const WALKS_FILE_TYPE = 'Haplotype walks (.walks.gz)'
const URL_INPUT = '[data-testid="urlInput"]'
const SAMPLE_INPUT = '[data-testid="graph-sample-input"]'
const TRACK_NAME_INPUT = '[data-testid="graph-track-name-input"]'
const WORDMARK = '[aria-label="JBrowse"]'

// File → Open track... → Add pangenome graph track, the form, Submit: the one
// way both E. coli pages load a graph, each field read off the page's own fence
// through `pageFenceText`. It ends AT Submit, since
// `finishAddTrack` dismisses the widget itself.
function addGraphTrackSteps(json: string): VideoStep[] {
  const conf = JSON.parse(json) as {
    name: string
    assemblyNames: string[]
    adapter: {
      uri?: string
      walksUri?: string
      assemblyNameToPanSN?: Record<string, string>
    }
  }
  const { uri, walksUri, assemblyNameToPanSN } = conf.adapter
  const sample = assemblyNameToPanSN?.[conf.assemblyNames[0]!]
  return [
    {
      type: 'click',
      text: 'File',
      say: 'Load the graph by URL from File, Open track',
      hold: 700,
    },
    { type: 'waitForText', text: 'Open track...' },
    { type: 'click', text: 'Open track...' },
    { type: 'waitForText', text: 'Main file' },
    // the workflow select, by the option it is showing
    {
      type: 'click',
      text: 'Add a track from file or URL',
      hold: 700,
    },
    { type: 'waitForText', text: GRAPH_WORKFLOW },
    { type: 'click', text: GRAPH_WORKFLOW },
    ...(walksUri
      ? [{ type: 'click', text: WALKS_FILE_TYPE } as VideoStep]
      : []),
    { type: 'waitForSelector', selector: URL_INPUT },
    {
      type: 'type',
      selector: URL_INPUT,
      value: walksUri ? `${walksUri}.walks.gz` : `${uri}.graph.bed.gz`,
    },
    ...(sample
      ? [{ type: 'type', selector: SAMPLE_INPUT, value: sample } as VideoStep]
      : []),
    {
      type: 'type',
      selector: TRACK_NAME_INPUT,
      value: conf.name,
      clear: true,
    },
    { type: 'delay', ms: 2000 },
    { type: 'click', text: 'Submit' },
  ]
}

// A pasted config with no `displayId` gets `<trackId>-<displayType>`.
const K12_GENES_READY = displayReady('K12_genes-LinearBasicDisplay')
const CFT073_GENES_READY = displayReady('CFT073_genes-LinearBasicDisplay')

const CLOSE_VIEW = 'button[aria-label="Close view"]'
// The view header's drawer toggle, whose title says which way it goes.
const OPEN_SELECTOR = 'button[title="Open track selector"]'
const CLOSE_SELECTOR = 'button[title="Close track selector"]'
// The config's own all-vs-all, as the reader's track list names it.
const AVA_TRACK = 'ecoli_pggb_ava'
const AVA_ENTRY = `[data-testid="htsTrackLabel-Tracks,${AVA_TRACK}"]`
const AVA_PAIRWISE_DRAWN = displayReady(`${AVA_TRACK}-LGVSyntenyDisplay`)
const AVA_LANES_DRAWN = displayReady(`${AVA_TRACK}-MultiWaySyntenyDisplay`)
const SMALL_SITES = cascade('menuitem', 'Show small sites')
const LANES_DISPLAY = cascade('menuitem', 'Multi-way synteny display')

export const pangenomeVideos: VideoSpec[] = [
  {
    name: 'pangenome/pggb_subgraph_launch',
    description:
      "A pggb graph from a K12 session that has none of it: add the page's track through the graph form, which opens as the graph of the window, then select the IS5 element on the scale bar and zoom to it, where the graph cuts again",
    goal: 'Load a pggb graph into a K12 session and read it at IS5',
    url: pggbTourStart,
    // the app stood at 621 before the genotype band's ~110px, and 890 left
    // 90 px of it below the frame at its tallest
    viewportHeight: 980,
    readySelector: K12_GENES_READY,
    readyTimeout: 120000,
    steps: [
      ...addGraphTrackSteps(PGGB_GRAPH_TRACK_JSON),
      {
        type: 'waitForSelector',
        selector: GRAPH_DRAWN,
        timeout: 180000,
        cut: true,
      },
      { type: 'hover', selector: WORDMARK, hold: 0 },
      {
        type: 'delay',
        ms: 2600,
        say: 'The graph draws under the genes, cut from the window on screen',
      },
      ...zoomToSteps(
        locusWindow,
        'Select the IS5 element on the scale bar and zoom to it',
      ),
      { type: 'waitForAppSettled', timeout: 120000, cut: true },
      {
        type: 'waitForSelector',
        selector: GRAPH_DRAWN,
        timeout: 120000,
      },
      { type: 'hover', selector: WORDMARK, hold: 0 },
      {
        type: 'delay',
        ms: 3000,
        say: 'At IS5 the graph re-cuts: strains without the element take the arc past it',
      },
    ],
    tailMs: 2500,
  },
  // Filmed on the IS1 element past flhD, the page's own graph figure's locus. A
  // Minigraph-Cactus graph caps a segment at 1024 bp, so the private stretch
  // arrives as one node where a pggb cut of the same event draws a chain.
  {
    name: 'pangenome_cactus/subgraph_launch',
    description:
      "The Minigraph-Cactus graph into an empty K12 session: add the page's track through the graph form, which opens as the graph of the window, then select the IS1 element past flhD on the scale bar and zoom to it, where the graph cuts again",
    goal: 'Load a Minigraph-Cactus graph into K12 and read it at IS1',
    url: cactusTourStart,
    // the app stood at 621 before the genotype band's ~110px, and 890 left
    // 90 px of it below the frame at its tallest
    viewportHeight: 980,
    readySelector: K12_GENES_READY,
    readyTimeout: 120000,
    steps: [
      ...addGraphTrackSteps(cactusVideoFixtures.segmentsTrackJson),
      {
        type: 'waitForSelector',
        selector: GRAPH_DRAWN,
        timeout: 180000,
        cut: true,
      },
      { type: 'hover', selector: WORDMARK, hold: 0 },
      {
        type: 'delay',
        ms: 2600,
        say: 'The graph draws under the genes, cut from the window on screen',
      },
      ...zoomToSteps(
        cactusVideoFixtures.locusWindow,
        'Select the IS1 element past flhD and zoom to it',
      ),
      { type: 'waitForAppSettled', timeout: 120000, cut: true },
      {
        type: 'waitForSelector',
        selector: GRAPH_DRAWN,
        timeout: 120000,
      },
      { type: 'hover', selector: WORDMARK, hold: 0 },
      {
        type: 'delay',
        ms: 3000,
        say: 'At IS1 the graph re-cuts: the element is one node the other strains skip',
      },
    ],
    tailMs: 2500,
  },
  // The route the page gives, step for step. The fold draws the 93 bp node
  // into its arc, so small sites go on from the track menu before the
  // right-click can find it. The node's menu (Node details, Highlight in K12,
  // Open in CFT073, Open in K12 around this node) offers no Replace current
  // view, so the K12 view is closed on camera once CFT073's has arrived under
  // it. CFT073's genes alone are ssuE beside pyrD, so the config's all-vs-all
  // goes on as lanes, at their defaults, to show what sits between them in
  // every other strain.
  {
    name: 'pangenome/pggb_out_to_strain',
    description:
      "A CFT073 allele opened on CFT073's own coordinates: show small sites on the graph's arc past K12's elfA to ycbF, right-click its node and take Open in CFT073, close the K12 view, and turn on the all-vs-all synteny as multi-way lanes, where every other strain's lane holds the seven genes CFT073 lacks",
    goal: 'Open a graph allele on its own strain',
    url: PGGB_STRAIN_LAUNCH,
    // K12's view stands at 710px and CFT073's with its lanes at 591, but the
    // node's menu runs to 795 under the arc and the Display types submenu's
    // Multi-way row to 798: the frame holds them above the caption strip.
    // Arriving under K12's, CFT073's view runs off the frame's foot until the
    // close lifts it.
    viewportHeight: 900,
    readySelector: GRAPH_DRAWN,
    readyTimeout: 120000,
    steps: [
      { type: 'hover', selector: WORDMARK, hold: 0 },
      {
        type: 'delay',
        ms: 2400,
        say: "CFT073's path takes the arc under K12's elfA to ycbF",
      },
      {
        type: 'click',
        selector: trackMenu(PGGB_GRAPH_TRACK),
        say: "Draw the arc's node and open it on CFT073",
        hold: 700,
      },
      ...menuCascade(['Show', 'Show small sites']),
      { type: 'click', selector: SMALL_SITES },
      ...leaveMenu(SMALL_SITES),
      // the redraw is quick enough to film
      { type: 'waitForSelector', selector: GRAPH_DRAWN, timeout: 120000 },
      { type: 'delay', ms: 900 },
      {
        type: 'rightclick',
        anchor: { view: 0, graphNode: PGGB_STRAIN_NODE },
        hold: 900,
      },
      { type: 'waitForText', text: 'Open in CFT073' },
      // each click before a cut holds 0: the cut's own beat shows it start work
      { type: 'click', text: 'Open in CFT073', hold: 0 },
      {
        type: 'waitForSelector',
        selector: CFT073_GENES_READY,
        timeout: 120000,
        cut: true,
      },
      { type: 'hover', selector: WORDMARK, hold: 0 },
      { type: 'delay', ms: 1200 },
      // the first match is the first view's, K12's
      {
        type: 'hover',
        selector: CLOSE_VIEW,
        say: 'Close the K12 view',
        hold: 1600,
      },
      { type: 'click', selector: CLOSE_VIEW, hold: 0 },
      { type: 'hover', selector: WORDMARK, hold: 0 },
      { type: 'waitForAppSettled', timeout: 120000, cut: true },
      {
        type: 'click',
        selector: OPEN_SELECTOR,
        say: 'Turn on the all-vs-all synteny as lanes',
        hold: 700,
      },
      { type: 'waitForSelector', selector: AVA_ENTRY },
      { type: 'delay', ms: 700 },
      { type: 'click', selector: AVA_ENTRY, hold: 0 },
      {
        type: 'waitForSelector',
        selector: AVA_PAIRWISE_DRAWN,
        timeout: 180000,
        cut: true,
      },
      { type: 'click', selector: CLOSE_SELECTOR, hold: 0 },
      { type: 'waitForAppSettled', timeout: 120000, cut: true },
      {
        type: 'click',
        selector: trackMenu(AVA_TRACK),
        hold: 700,
      },
      ...menuCascade(['Display types', 'Multi-way synteny display']),
      { type: 'click', selector: LANES_DISPLAY, hold: 0 },
      {
        type: 'waitForSelector',
        selector: AVA_LANES_DRAWN,
        timeout: 180000,
        cut: true,
      },
      { type: 'waitForAppSettled', timeout: 120000, cut: true },
      // the menu icon keeps focus, and its tooltip, once the cascade closes
      { type: 'click', selector: WORDMARK, hold: 0 },
      { type: 'waitForText', text: 'Track menu', hidden: true },
      {
        type: 'delay',
        ms: 3500,
        say: 'CFT073 alone lacks elfA to ycbF',
      },
    ],
    tailMs: 3000,
  },
  // The heaviest thing filmed here: 464 rows through an RPC, hence the long
  // timeouts and the cut. The filter is already on the lane.
  {
    name: 'pangenome/hprc_cluster_callset',
    description:
      "HPRC's 462 haplotypes clustered by genotype from the track menu, so haplotypes with the same alleles gather into blocks",
    goal: 'Cluster 462 haplotypes so the ones with the same alleles sit together',
    url: hprcClusterFixtures.session,
    // the dendrogram draws beside the rows, so the app holds at 765px, and the
    // track menu runs to 875: the frame holds it above the caption strip
    viewportHeight: 976,
    readySelector: hprcClusterFixtures.ready,
    readyTimeout: 360000,
    steps: [
      {
        type: 'click',
        selector: trackMenu(hprcClusterFixtures.trackId),
        say: 'Cluster the haplotypes by genotype from the track menu',
        hold: 700,
      },
      ...menuCascade(['Clustering', 'Cluster rows by genotype...']),
      {
        type: 'click',
        text: 'Cluster rows by genotype...',
      },
      { type: 'waitForText', text: 'Run clustering' },
      { type: 'delay', ms: 1500 },
      { type: 'click', text: 'Run clustering' },
      // the dendrogram, not the dialog closing, says the reorder landed
      {
        type: 'waitForSelector',
        selector: hprcClusterFixtures.clustered,
        timeout: 360000,
        cut: true,
      },
      {
        type: 'delay',
        ms: 3500,
        say: 'Haplotypes with the same alleles now gather into blocks',
      },
    ],
    tailMs: 4000,
  },
]
