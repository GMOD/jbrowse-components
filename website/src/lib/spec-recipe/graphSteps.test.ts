import { recipeDialogHtml } from './html.ts'
import { buildRecipe } from './recipe.ts'

function stepsOf(spec: unknown) {
  const recipe = buildRecipe(
    `https://jbrowse.org/code/jb2/main/?config=test_data/graphgenomeview/hprc.json&session=spec-${encodeURIComponent(JSON.stringify(spec))}`,
  )!
  return {
    unmapped: recipe.unmapped,
    titles: recipe.steps.flatMap(s => [
      s.title,
      ...(s.substeps ?? []).map(sub => sub.title),
    ]),
  }
}

const lgv = (track: object) => ({
  views: [
    {
      type: 'LinearGenomeView',
      assembly: 'hg38',
      loc: 'chr6:32,500,000-32,560,000',
      tracks: [track],
    },
  ],
})

test("a graph track's settings are track menu steps", () => {
  const { titles, unmapped } = stepsOf(
    lgv({
      trackId: 'hprc_minigraph_segments',
      type: 'LinearGraphDisplay',
      layout: { mode: 'force', spread: 'open' },
      nodes: { encoding: { color: { field: 'position' } } },
      bubbles: { show: false },
      sites: { small: { show: true } },
    }),
  )
  expect(titles).toEqual(
    expect.arrayContaining([
      'Track menu → Layout → Force-directed',
      'Track menu → Color → Reference position',
      'Track menu → Show → Show bubble halos (unchecked)',
      'Track menu → Show → Show small sites (checked)',
      'Track menu → Graph settings... → Bubble spread → Open bubbles',
    ]),
  )
  expect(unmapped).toEqual([])
})

test('the same names on a standalone view name its toolbar', () => {
  const { titles } = stepsOf({
    views: [
      {
        type: 'GraphGenomeView',
        gfaLocation: { uri: 'x.gfa' },
        spec: { layout: { mode: 'force' }, deletions: { show: true } },
      },
    ],
  })
  expect(titles).toEqual(
    expect.arrayContaining([
      'Graph view toolbar → Layout → Force-directed layout',
      'Graph view menu → Show → Show links that skip reference (checked)',
    ]),
  )
})

test('a graph setting on any other display is not a graph setting', () => {
  const { unmapped } = stepsOf(
    lgv({
      trackId: 'hprc_minigraph_segments',
      type: 'LinearBasicDisplay',
      layout: { mode: 'force' },
    }),
  )
  expect(unmapped).toEqual(['layout.mode'])
})

const graphFigureIn = (config: string) =>
  buildRecipe(
    `https://jbrowse.org/code/jb2/main/?config=test_data/graphgenomeview/${config}&session=spec-${encodeURIComponent(
      JSON.stringify({
        views: [
          {
            type: 'LinearGenomeView',
            assembly: 'hg38',
            tracks: [
              { trackId: 'hg38_ncbiRefSeq_ucsc', height: 70 },
              'hprc_minigraph_segments',
            ],
          },
        ],
      }),
    )}`,
  )

const graphFigure = graphFigureIn('hprc.json')

// paper_hprc.json pins graph plugin 10.6.0, which names it RgfaTabixAdapter
test.each(['hprc.json', 'paper_hprc.json'])(
  'a graph track in %s is added through the pangenome graph form, from its plugin',
  config => {
    const graph = graphFigureIn(config)?.steps.find(step =>
      step.example?.includes('HPRC v2.1 graph'),
    )
    expect(graph?.title).toContain(
      'choose **Add pangenome graph track**, and set **File type** to **Indexed GFA',
    )
    expect(graph?.note).toContain('GraphGenomeView plugin')
  },
)

test('a graph track on a walk file is added as haplotype walks', () => {
  const spec = {
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'K12',
        tracks: ['ecoli_cactus_graph'],
      },
    ],
  }
  const config = 'https://jbrowse.org/demos/ecoli_pangenome/config.json'
  const recipe = buildRecipe(
    `https://jbrowse.org/code/jb2/main/?config=${encodeURIComponent(config)}&session=spec-${encodeURIComponent(JSON.stringify(spec))}`,
  )
  expect(recipe?.steps.map(step => step.title)).toContainEqual(
    expect.stringContaining(
      'set **File type** to **Haplotype walks (.walks.gz)**',
    ),
  )
})

test('the CLI tab names a styled track it cannot rebuild and drops the styled claim', () => {
  expect(graphFigure?.cli?.missing).toEqual(['HPRC v2.1 graph (rGFA segments)'])
  const html = graphFigure ? recipeDialogHtml(graphFigure, 'g') : ''
  expect(html).toContain('is not among them')
  expect(html).not.toContain('styled</a> as in the figure')
})

test('a track the graph form does not build goes in as pasted JSON', () => {
  const recipe = buildRecipe(
    `https://jbrowse.org/code/jb2/main/?config=test_data/graphgenomeview/pangenome_cattle.json&session=spec-${encodeURIComponent(
      JSON.stringify({
        sessionTracks: [
          {
            type: 'FeatureTrack',
            trackId: 'carriage',
            name: 'Strains per segment',
            assemblyNames: ['bosTau9'],
            adapter: { type: 'GfaTabixAdapter', uri: 'graph.segs.bed.gz' },
          },
        ],
        views: [
          {
            type: 'LinearGenomeView',
            assembly: 'bosTau9',
            tracks: [
              'bovine_minigraph_bubbles',
              'bovine_bubble_score',
              'carriage',
            ],
          },
        ],
      }),
    )}`,
  )
  const titleOf = (name: string) =>
    recipe?.steps.find(step => step.example?.includes(name))?.title
  expect(titleOf('pangenome bubbles')).toContain(
    'set **File type** to **Minigraph bubbles',
  )
  for (const name of ['variability', 'Strains per segment']) {
    expect(titleOf(name)).not.toContain('Add pangenome graph track')
    expect(titleOf(name)).toContain('Add track from pasted JSON')
  }
})
