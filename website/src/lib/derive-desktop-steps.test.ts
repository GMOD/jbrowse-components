import {
  desktopAssemblyNodes,
  desktopTrackNodes,
} from './derive-desktop-steps.ts'

import type { RootContent } from 'mdast'

function flatten(nodes: RootContent[] | undefined) {
  const walk = (node: unknown): string => {
    const n = node as { value?: string; children?: unknown[] }
    return n.value ?? (n.children ?? []).map(walk).join('')
  }
  return nodes?.map(walk).join('\n')
}

test('a bgzipped fasta names the two index files the form asks for', () => {
  expect(
    flatten(
      desktopAssemblyNodes({
        name: 'hg38',
        displayName: 'Human (hg38)',
        uri: 'https://example.com/hg38.fa.gz',
      }),
    ),
  ).toMatchInlineSnapshot(`
    "<div class="desktop-steps">
    hg38 is one of the genomes JBrowse Desktop hosts, with gene tracks already set up: on the start screen click Browse hosted genomes and pick it. To load the files of this config instead:
    In JBrowse Desktop, Open your own genome on the start screen (or File → Open genome... in a session), then Open from a URL and paste, one per line:
    https://example.com/hg38.fa.gz
    https://example.com/hg38.fa.gz.fai
    https://example.com/hg38.fa.gz.gzi
    To use copies on this computer, click Use local files and choose these files together.
    JBrowse reads the format off the file name. Then fill in:
    Genome name: hg38Assembly display name (under More options): Human (hg38)
    </div>"
  `)
})

test('a 2bit carries its own names, so the paste is one line', () => {
  expect(
    flatten(desktopAssemblyNodes({ name: 'volvox', uri: 'volvox.2bit' })),
  ).toContain('and paste:\nvolvox.2bit\n')
})

test('a GenBank file is a one-line paste too', () => {
  expect(
    flatten(desktopAssemblyNodes({ name: 'phiX174', uri: 'phiX174.gbk' })),
  ).toContain('and paste:\nphiX174.gbk\n')
})

test('a refName aliases file becomes a More options field', () => {
  expect(
    flatten(
      desktopAssemblyNodes({
        name: 'volvox',
        uri: 'volvox.2bit',
        refNameAliases: { uri: 'volvox.chromAliases.txt' },
      }),
    ),
  ).toContain('refName aliases (under More options): volvox.chromAliases.txt')
})

test('cytobands written as a bare url become a More options field', () => {
  expect(
    flatten(
      desktopAssemblyNodes({
        name: 'volvox',
        uri: 'volvox.2bit',
        cytobands: 'https://example.com/cytoBand.txt',
      }),
    ),
  ).toContain(
    'cytobands (under More options): https://example.com/cytoBand.txt',
  )
})

test('a genome Desktop hosts is offered from its list first', () => {
  const hosted = flatten(
    desktopAssemblyNodes({
      name: 'hg38',
      uri: 'https://example.com/hg38.2bit',
    }),
  )
  expect(hosted).toContain('Browse hosted genomes and pick it')
  expect(hosted).toContain('Open your own genome')
  expect(
    flatten(desktopAssemblyNodes({ name: 'volvox', uri: 'volvox.2bit' })),
  ).not.toContain('Browse hosted genomes')
})

// Refused rather than shown with the unexpressible slot dropped: a reader who
// followed such a tab would get an assembly that behaves differently from the
// one the config file tab describes.
test.each([
  ['an alias the form has no input for', { aliases: ['GRCh38'] }],
  ['a slot only config.json carries', { geneticCodes: { 1: 'x' } }],
  [
    'a non-sibling index',
    {
      sequence: {
        adapter: {
          uri: 'hg38.fa.gz',
          faiLocation: { uri: 'elsewhere/hg38.fa.gz.fai' },
        },
      },
    },
  ],
  ['a sequence file no add-genome format opens', { uri: 'hg38.gff.gz' }],
])('refuses %s', (_name, extra) => {
  expect(
    desktopAssemblyNodes({ name: 'hg38', uri: 'hg38.fa.gz', ...extra }),
  ).toBeUndefined()
})

test.each(['GfaTabixAdapter', 'RgfaTabixAdapter'])(
  'a %s walks the plugin form instead of the paste box',
  type => {
    const config = {
      type: 'GraphTrack',
      trackId: 'hprc_minigraph_segments',
      name: 'HPRC release 2 graph (rGFA segments)',
      assemblyNames: ['hg38'],
      adapter: {
        type,
        uri: 'https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38',
        assemblyNameToPanSN: { hg38: 'GRCh38' },
      },
    }
    const out = flatten(desktopTrackNodes(config, JSON.stringify(config)))
    expect(out).toContain('Add pangenome graph track')
    expect(out).toContain(
      'Indexed GFA (gfa-to-tabix .segs.bed.gz or .graph.bed.gz)',
    )
    expect(out).toContain(
      'https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38.segs.bed.gz',
    )
    expect(out).toContain('GRCh38')
    expect(out).not.toContain('Add track from pasted JSON')
  },
)

test('a format 2 graph track opens its .graph.bed.gz in the form', () => {
  const config = {
    type: 'GraphTrack',
    trackId: 'hprc_graph',
    name: 'HPRC graph',
    assemblyNames: ['hg38'],
    adapter: {
      type: 'GfaTabixAdapter',
      uri: 'https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38',
      format: 2,
    },
  }
  expect(flatten(desktopTrackNodes(config, JSON.stringify(config)))).toContain(
    'https://jbrowse.org/demos/hprc/hprc-v2.1-mc-grch38.graph.bed.gz',
  )
})

test('a graph track with hand-set displays falls back to the paste box', () => {
  const config = {
    type: 'FeatureTrack',
    trackId: 't',
    assemblyNames: ['hg38'],
    adapter: { type: 'MinigraphBubbleAdapter', uri: 'https://x/b.bed.gz' },
    displays: [{ type: 'LinearBasicDisplay', displayId: 'd' }],
  }
  expect(flatten(desktopTrackNodes(config, '{}'))).toContain(
    'Add track from pasted JSON',
  )
})

const SIMPLE_TRACK = {
  type: 'FeatureTrack',
  trackId: 'genes',
  name: 'Genes',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'Gff3TabixAdapter',
    uri: 'https://example.com/genes.gff3.gz',
  },
}

function trackSteps(config: Record<string, unknown>) {
  return flatten(desktopTrackNodes(config, JSON.stringify(config)))
}

test('a one-file track walks the add-track form', () => {
  expect(trackSteps(SIMPLE_TRACK)).toMatchInlineSnapshot(`
    "<div class="desktop-steps">
    In JBrowse Desktop, or in any running JBrowse Web session, open a view on this track’s assembly, then File → Open track... and, in Add a track from file or URL, enter:
    Main file: https://example.com/genes.gff3.gz
    JBrowse reads the adapter and track type off the file name. Then fill in:
    Track name: GenesAssembly: hg38
    Click Add.
    </div>"
  `)
})

test('an index the config names goes in the Index file box', () => {
  const out = trackSteps({
    trackId: 'reads',
    uri: 'https://example.com/reads.cram',
    index: 'https://example.com/reads.cram.crai',
    assemblyNames: ['hg38'],
  })
  expect(out).toContain('Main file: https://example.com/reads.cram')
  expect(out).toContain('Index file: https://example.com/reads.cram.crai')
  expect(out).not.toContain('Add track from pasted JSON')
})

// Each of these carries something the form has no input for, or names an
// adapter or track type other than the one the form infers from the file name.
test.each([
  ['a display', { displays: [{ type: 'LinearBasicDisplay', displayId: 'd' }] }],
  ['display defaults', { displayDefaults: { height: 80 } }],
  ['a category', { category: ['Annotation'] }],
  ['a track type the file name does not imply', { type: 'VariantTrack' }],
  [
    'an adapter the file name does not imply',
    { adapter: { type: 'BedTabixAdapter', uri: 'https://x/genes.gff3.gz' } },
  ],
  [
    'an adapter with an index slot',
    {
      adapter: {
        type: 'Gff3TabixAdapter',
        uri: 'https://x/genes.gff3.gz',
        index: { location: { uri: 'https://x/genes.gff3.gz.csi' } },
      },
    },
  ],
  [
    'an adapter with several files',
    {
      adapter: {
        type: 'MCScanAnchorsAdapter',
        uri: 'https://x/a.anchors',
        bed1: 'https://x/a.bed',
        bed2: 'https://x/b.bed',
      },
    },
  ],
  ['two assemblies', { assemblyNames: ['grape', 'peach'] }],
  [
    'an adapter whose form asks for more',
    {
      type: 'GWASTrack',
      adapter: { type: 'GWASAdapter', uri: 'https://x/pvals.txt.gz' },
    },
  ],
  [
    'a file name no format claims',
    { adapter: { type: 'X', uri: 'genes.xyz' } },
  ],
])('%s keeps the pasted JSON', (_name, extra) => {
  const out = trackSteps({ ...SIMPLE_TRACK, ...extra })
  expect(out).toContain('Add track from pasted JSON')
  expect(out).not.toContain('Add a track from file or URL')
})

test('a synteny track keeps the pasted JSON and its view note', () => {
  const out = trackSteps({
    type: 'SyntenyTrack',
    trackId: 'grape_peach',
    assemblyNames: ['grape', 'peach'],
    adapter: { type: 'PAFAdapter', uri: 'https://x/grape_peach.paf' },
  })
  expect(out).toContain('Add track from pasted JSON')
  expect(out).toContain('Quick start')
})

test('a relative uri on the form route is named as the file to replace', () => {
  const out = trackSteps({
    ...SIMPLE_TRACK,
    adapter: { type: 'Gff3TabixAdapter', uri: 'genes.gff3.gz' },
  })
  expect(out).toContain('Add a track from file or URL')
  expect(out).toContain(
    'genes.gff3.gz is relative to a config.json. Replace it with its URL or its path on this computer.',
  )
})

test('a relative track uri is named as the file to replace before pasting', () => {
  const config = {
    type: 'FeatureTrack',
    trackId: 'genes',
    name: 'Genes',
    assemblyNames: ['volvox'],
    adapter: { type: 'Gff3TabixAdapter', uri: 'volvox.sort.gff3.gz' },
  }
  expect(flatten(desktopTrackNodes(config, JSON.stringify(config)))).toContain(
    'volvox.sort.gff3.gz is relative to a config.json. Replace it with its URL or its path on this computer.',
  )
})

test('a file written as a bare string is named as one to replace too', () => {
  const config = {
    type: 'SyntenyTrack',
    trackId: 'orthologs',
    assemblyNames: ['grape', 'peach'],
    adapter: {
      type: 'MCScanBlocksAdapter',
      uri: 'https://x/grape.blocks',
      genomeColumns: [
        { assemblyName: 'grape', bedLocation: 'grape.bed' },
        { assemblyName: 'peach', bedLocation: 'peach.bed' },
      ],
    },
    textSearch: { adapter: 'trix/orthologs.ix' },
  }
  expect(flatten(desktopTrackNodes(config, JSON.stringify(config)))).toContain(
    'grape.bed, peach.bed, trix/orthologs.ix are relative to a config.json.',
  )
})

test('a synteny track goes on from the paste to the synteny view', () => {
  const synteny = {
    type: 'SyntenyTrack',
    trackId: 'grape_peach',
    assemblyNames: ['grape', 'peach'],
    adapter: { type: 'PAFAdapter', uri: 'https://x/grape_peach.paf' },
  }
  const feature = { ...synteny, type: 'FeatureTrack' }
  expect(flatten(desktopTrackNodes(synteny, '{}'))).toContain(
    'open Add → Linear synteny view, pick the track under Quick start',
  )
  expect(flatten(desktopTrackNodes(feature, '{}'))).not.toContain('Quick start')
})

test('absolute uris and local paths need no replacing', () => {
  const config = {
    type: 'FeatureTrack',
    trackId: 'genes',
    name: 'Genes',
    assemblyNames: ['hg38'],
    adapter: {
      type: 'BigWigAdapter',
      uri: 'https://example.com/a.bw',
      index: { location: { uri: '/data/a.bw.tbi' } },
    },
  }
  expect(
    flatten(desktopTrackNodes(config, JSON.stringify(config))),
  ).not.toContain('relative to a config.json')
})

test('a pasted track with only hosted files says how to use local copies', () => {
  const config = {
    type: 'GraphTrack',
    trackId: 'g',
    assemblyNames: ['mm39'],
    adapter: {
      type: 'GfaTabixAdapter',
      walksUri: 'https://example.com/g.mm39',
      assemblyNameToPanSN: { mm39: 'mm39#0' },
    },
    displays: [{ type: 'LinearGraphDisplay' }],
  }
  expect(flatten(desktopTrackNodes(config, JSON.stringify(config)))).toContain(
    'replace each URL with the file’s path on this computer; JBrowse Web cannot read a path',
  )
  expect(flatten(desktopTrackNodes(config, JSON.stringify(config)))).toContain(
    'A walk track reads https://example.com/g.mm39.walks.gz and the .idx beside it',
  )
})
