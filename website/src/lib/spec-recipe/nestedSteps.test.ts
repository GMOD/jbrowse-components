import { recipeDialogHtml } from './html.ts'
import { buildRecipe } from './recipe.ts'

function recipeOf(spec: unknown, config = 'test_data/volvox/config.json') {
  return buildRecipe(
    `https://jbrowse.org/code/jb2/main/?config=${config}&session=spec-${encodeURIComponent(JSON.stringify(spec))}`,
  )!
}

const twoTracks = recipeOf({
  views: [
    {
      type: 'LinearGenomeView',
      assembly: 'volvox',
      loc: 'ctgA:1-5000',
      tracks: [
        { trackId: 'volvox_cram', height: 300, pileup: { softclips: { show: true } } },
        { trackId: 'volvox_filtered_vcf', height: 90 },
      ],
    },
  ],
})

test("a track's settings sit under the step that adds it", () => {
  const adds = twoTracks.steps.filter(s => s.example?.includes('“'))
  expect(adds.map(s => s.substeps?.map(sub => sub.title))).toEqual([
    [expect.stringContaining('Show soft clipping')],
    undefined,
  ])
})

test('only the first track step says how a track is added', () => {
  const [first, second] = twoTracks.steps.filter(s => s.example?.includes('“'))
  expect(first?.title).toContain('File → Open track...')
  expect(second?.title).toMatch(/^Add the next track the same way\./)
})

test('the Spec tab names the config by a url a reader can open', () => {
  expect(recipeDialogHtml(twoTracks, 'd')).toContain(
    'href="https://jbrowse.org/code/jb2/main/test_data/volvox/config.json"',
  )
})

test("the mismatches' quality fade is the checkbox under Mismatches", () => {
  const recipe = recipeOf({
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'volvox',
        loc: 'ctgA:1-5000',
        tracks: [
          {
            trackId: 'volvox_cram',
            pileup: { mismatches: { encoding: { opacity: 'baseQuality' } } },
          },
        ],
      },
    ],
  })
  const add = recipe.steps.find(s => s.example?.includes('“'))
  expect(add?.substeps?.map(sub => sub.title)).toEqual([
    expect.stringContaining('Show low-quality mismatches faded (checked)'),
  ])
  expect(recipe.unmapped).toEqual([])
})

test("a track's height is layout, and gets no step", () => {
  expect(recipeDialogHtml(twoTracks, 'd')).not.toContain('px here')
  expect(twoTracks.unmapped).toEqual([])
})

test('nested steps render as a list inside their step', () => {
  expect(recipeDialogHtml(twoTracks, 'd')).toMatch(
    /<li>[^]*?<ol class="spec-substeps"><li><span class="spec-step-title">Track menu/,
  )
})

test("a reference sequence track is checked in the selector, not added", () => {
  const recipe = recipeOf({
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'volvox',
        loc: 'ctgA:1-100',
        tracks: ['volvox_refseq'],
      },
    ],
  })
  expect(recipe.steps.map(s => s.title)).toContain(
    'Show the sequence: check **Reference sequence (volvox)** in the track selector.',
  )
})

test("a synteny row's steps sit under the row", () => {
  const recipe = recipeOf(
    {
      views: [
        {
          type: 'LinearSyntenyView',
          views: [
            { assembly: 'grape', loc: 'Pp01' },
            { assembly: 'peach', loc: 'chr1' },
          ],
          tracks: [['grape_peach_synteny_mcscan']],
        },
      ],
    },
    'test_data/config_dotplot.json',
  )
  const row = recipe.steps.find(s => s.title === 'Row 2 (peach)')
  expect(row?.substeps?.[0]?.example).toBe('This figure is at chr1.')
})

test('only the first row of a synteny view says how a track is added', () => {
  const recipe = recipeOf({
    views: [
      {
        type: 'LinearSyntenyView',
        views: ['volvox', 'volvox_del'].map(assembly => ({
          assembly,
          loc: 'ctgA',
          tracks: ['volvox_cram'],
        })),
      },
    ],
  })
  const [first, second] = recipe.steps
    .filter(s => s.title.startsWith('Row'))
    .map(row => row.substeps?.[1]?.title)
  expect(first).toContain('**Add track...**')
  expect(second).toMatch(/^Add the next track the same way\./)
})

test('a later pane picks a genome an earlier pane opened instead of opening it again', () => {
  const pane = { type: 'LinearGenomeView', assembly: 'volvox', tracks: ['volvox_cram'] }
  const recipe = recipeOf({ views: [pane, pane] })
  const genomeSteps = recipe.steps.map(step => step.substeps?.[0]?.title)
  expect(genomeSteps[0]).toMatch(/^Open your genome/)
  expect(genomeSteps[1]).toBe("Pick the same genome in the new view's import form.")
})

test('a track with inline features is pasted as JSON, not opened from a file', () => {
  const recipe = recipeOf({
    views: [{ type: 'LinearGenomeView', assembly: 'volvox', tracks: ['arc_track'] }],
  })
  expect(recipe.steps[1]?.title).toContain('**Add track from pasted JSON**')
  expect(recipe.steps[1]?.title).not.toContain('Needs')
})

test('a breakpoint split view opens from the first panel, and a later panel adds only its own tracks', () => {
  const recipe = recipeOf({
    views: [
      {
        type: 'BreakpointSplitView',
        views: [
          {
            type: 'LinearGenomeView',
            assembly: 'volvox',
            loc: 'ctgA:1-5000',
            tracks: ['volvox_cram'],
          },
          {
            type: 'LinearGenomeView',
            assembly: 'volvox',
            loc: 'ctgB:1-5000',
            tracks: ['volvox_cram', 'volvox_filtered_vcf'],
          },
        ],
      },
    ],
  })
  const titles = recipe.steps.map(s => s.title)
  expect(titles.filter(t => t.startsWith('Open your genome'))).toHaveLength(1)
  expect(titles[1]).toBe('Go to your region in the location box.')
  expect(titles[2]).toContain('File → Open track...')
  expect(titles).toContainEqual(
    expect.stringContaining('**Show both breakends** → **Stacked panels**'),
  )
  expect(recipe.steps.at(-1)).toMatchObject({
    title: 'Panel 2',
    substeps: [{ example: expect.stringContaining('volvox filtered vcf') }],
  })
})

test('a session track written as a bare uri names its file type', () => {
  const recipe = recipeOf({
    sessionTracks: [
      {
        type: 'VariantTrack',
        trackId: 'my_calls',
        assemblyNames: ['volvox'],
        uri: 'https://example.org/calls.vcf.gz',
      },
    ],
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'volvox',
        loc: 'ctgA:1-5000',
        tracks: [{ trackId: 'my_calls', runClustering: true }],
      },
    ],
  })
  const add = recipe.steps.find(s => s.title.includes('Open track'))
  expect(add?.title).toContain('VCF')
  expect(add?.substeps?.map(s => s.title)).toContainEqual(
    expect.stringContaining('Cluster rows by genotype...'),
  )
})
