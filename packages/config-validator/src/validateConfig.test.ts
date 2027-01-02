/**
 * @jest-environment node
 */
import { configManifest } from './configManifest.generated.ts'
import { validateConfig } from './validateConfig.ts'

// A config with nothing wrong with it, cloned and broken per-test. Uses the
// `uri` shorthand deliberately: an adapter written that way never mentions the
// `bamLocation` slot it expands to, and reporting it would be the validator's
// worst failure mode.
function baseConfig() {
  return {
    assemblies: [
      {
        name: 'hg38',
        aliases: ['GRCh38'],
        sequence: {
          type: 'ReferenceSequenceTrack',
          trackId: 'hg38-ref',
          adapter: { type: 'BgzipFastaAdapter', uri: 'hg38.fa.gz' },
        },
      },
    ],
    tracks: [
      {
        type: 'AlignmentsTrack',
        trackId: 'sample_bam',
        name: 'Sample',
        assemblyNames: ['hg38'],
        adapter: { type: 'BamAdapter', uri: 'sample.bam' },
      },
    ],
    defaultSession: {
      name: 'demo',
      // A v5 view takes every setting flat, and the tests below swap this whole
      // entry for other view types and shapes, so the element type is the JSON
      // an author writes rather than this one view's.
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'hg38',
          loc: 'chr1:1-1000',
          tracks: ['sample_bam'],
        },
      ] as Record<string, unknown>[],
    },
  }
}

const errorsOf = (config: unknown) =>
  validateConfig(config).problems.filter(p => p.level === 'error')
const warningsOf = (config: unknown) =>
  validateConfig(config).problems.filter(p => p.level === 'warning')

describe('validateConfig', () => {
  it('accepts a valid config', () => {
    expect(validateConfig(baseConfig()).problems).toEqual([])
  })

  it('reports an adapter that names no file, and not one that reads none', () => {
    const config = baseConfig()
    const adapterOf = (type: string, file = {}) => ({
      ...config,
      tracks: [{ ...config.tracks[0], adapter: { type, ...file } }],
    })
    for (const file of [
      {},
      { uri: '' },
      { bamLocation: {} },
      { bamLocation: { uri: '', locationType: 'UriLocation' } },
    ]) {
      expect(errorsOf(adapterOf('BamAdapter', file))).toContainEqual(
        expect.objectContaining({
          where: 'tracks[0].adapter',
          message: expect.stringContaining('set its "bamLocation"'),
        }),
      )
    }
    for (const file of [{ uri: 'a.bam' }, { bamLocation: { uri: 'a.bam' } }]) {
      expect(errorsOf(adapterOf('BamAdapter', file))).toEqual([])
    }
    expect(errorsOf(adapterOf('FromConfigAdapter'))).toEqual([])
  })

  it('reports a sequence file whose name gives no adapter', () => {
    const withAssembly = (assembly: Record<string, unknown>) => ({
      ...baseConfig(),
      assemblies: [{ name: 'hg38', ...assembly }],
    })
    const adapter = (uri: string, type?: string) => ({
      sequence: { adapter: { uri, ...(type ? { type } : {}) } },
    })
    const unknown = (where: string) => [
      {
        level: 'error',
        where,
        message: expect.stringContaining('"genome.fsa" as a sequence file'),
      },
    ]
    expect(errorsOf(withAssembly({ uri: 'genome.fsa' }))).toEqual(
      unknown('assemblies[0].uri'),
    )
    expect(errorsOf(withAssembly(adapter('genome.fsa')))).toEqual(
      unknown('assemblies[0].sequence.adapter.uri'),
    )
    expect(
      errorsOf(withAssembly(adapter('genome.fsa', 'IndexedFastaAdapter'))),
    ).toEqual([])
    for (const uri of ['hg38.fa', 'hg38.fa.gz', 'hg38.2bit', 'x.gbk?a=b']) {
      expect(errorsOf(withAssembly({ uri }))).toEqual([])
      expect(errorsOf(withAssembly(adapter(uri)))).toEqual([])
    }
    const plugin = {
      ...withAssembly({ uri: 'genome.fsa' }),
      plugins: [{ name: 'Fsa', url: 'https://example.com/fsa.js' }],
    }
    expect(errorsOf(plugin)).toEqual([])
    expect(warningsOf(plugin)).toHaveLength(1)
  })

  it('warns on a search index that names no assembly of the config', () => {
    const index = (assemblyNames: string[]) => ({
      type: 'TrixTextSearchAdapter',
      textSearchAdapterId: 'ix',
      uri: 'trix/hg38.ix',
      assemblyNames,
    })
    const aggregate = (names: string[]) => ({
      ...baseConfig(),
      aggregateTextSearchAdapters: [index(names)],
    })
    const perTrack = (names: string[]) => {
      const config = baseConfig()
      return {
        ...config,
        tracks: [
          { ...config.tracks[0], textSearch: { adapter: index(names) } },
        ],
      }
    }
    expect(validateConfig(aggregate(['hg19'])).problems).toMatchObject([
      {
        level: 'warning',
        where: 'aggregateTextSearchAdapters[0].assemblyNames',
        message: expect.stringContaining('named "hg19"'),
      },
    ])
    expect(validateConfig(perTrack(['hg19'])).problems).toMatchObject([
      {
        level: 'warning',
        where: 'tracks[0].textSearch.adapter.assemblyNames',
        message: expect.stringContaining('named "hg19"'),
      },
    ])
    for (const names of [['hg38'], ['GRCh38'], ['hg19', 'hg38'], []]) {
      expect(validateConfig(aggregate(names)).problems).toEqual([])
      expect(validateConfig(perTrack(names)).problems).toEqual([])
    }
  })

  // with no assemblies listed a PAF-family adapter reads by PanSN name, so the
  // file says which genome each row belongs to
  it('accepts a synteny adapter that lists no assemblies', () => {
    const config = baseConfig()
    config.tracks[0] = {
      ...config.tracks[0]!,
      type: 'SyntenyTrack',
      assemblyNames: ['hg38', 'hg38'],
      adapter: { type: 'PAFAdapter', uri: 'all_vs_all.paf' },
    }
    expect(errorsOf(config)).toEqual([])
  })

  // A row per subadapter `group`, its haplotypes overlaid, as jb2hubs writes
  // the Fiber-seq Compendium.
  it('accepts a quantitative display with rows on a subtrack attribute', () => {
    const base = baseConfig()
    const bigWig = (uri: string, name: string, group: string) => ({
      type: 'BigWigAdapter',
      uri,
      name,
      group,
    })
    const config = {
      ...base,
      tracks: [
        {
          type: 'MultiQuantitativeTrack',
          trackId: 'fiberseq-hap',
          name: 'Fiber-seq Compendium - Hap1/2',
          assemblyNames: ['hg38'],
          adapter: {
            type: 'MultiWiggleAdapter',
            subadapters: [
              bigWig('a.bw', 'GM12878 Hap1', 'GM12878'),
              bigWig('b.bw', 'GM12878 Hap2', 'GM12878'),
            ],
          },
          displays: [
            {
              type: 'LinearWiggleDisplay',
              displayId: 'fiberseq-hap-LinearWiggleDisplay',
              rows: { field: 'group' },
            },
          ],
        },
      ],
      defaultSession: {
        ...base.defaultSession,
        views: [{ ...base.defaultSession.views[0], tracks: ['fiberseq-hap'] }],
      },
    }
    expect(validateConfig(config).problems).toEqual([])
  })

  it('warns about a track table column no track carries, and passes one that a track does', () => {
    const base = baseConfig()
    const config = {
      ...base,
      tracks: [{ ...base.tracks[0]!, metadata: { assay: 'ChIP' } }],
      configuration: {
        hierarchical: {
          table: {
            columns: [
              'metadata.assay',
              'metadata.asay',
              'kinds',
              'name',
              'kind',
            ],
          },
        },
      },
    }
    expect(
      warningsOf(config).map(p => [p.where, p.message.split(';')[0]]),
    ).toEqual([
      [
        'configuration.hierarchical.table.columns[1]',
        'no track in this config has metadata "asay" — did you mean "assay"?, so the table skips this column unless a connection\'s tracks carry it',
      ],
      [
        'configuration.hierarchical.table.columns[2]',
        '"kinds" is not a track table field — did you mean "kind"?',
      ],
      [
        'configuration.hierarchical.table.columns[3]',
        '"name" is always the first column',
      ],
    ])
  })

  // The other half. Where the slot IS declared the config works, so this is a
  // warning rather than an error — but writing one by hand is still backwards,
  // and three configs here were copying their own assembly's FASTA urls into a
  // GC track.
  it('warns when a declared sequenceAdapter is set by hand', () => {
    const config = baseConfig()
    config.tracks[0]!.type = 'QuantitativeTrack'
    config.tracks[0]!.adapter = {
      type: 'GCContentAdapter',
      // @ts-expect-error a declared slot on this adapter
      sequenceAdapter: { type: 'BgzipFastaAdapter', uri: 'hg38.fa.gz' },
    }
    expect(errorsOf(config)).toEqual([])
    const [warning] = warningsOf(config)
    expect(warning?.where).toBe('tracks[0].adapter.sequenceAdapter')
    expect(warning?.message).toContain(
      'only needed to read some OTHER sequence',
    )
  })

  it('warns that the sequenceAdapter a pre-v4 CRAM config carries is never read', () => {
    const config = baseConfig()
    config.tracks[0]!.adapter = {
      type: 'CramAdapter',
      uri: 'sample.cram',
      // @ts-expect-error a slot the adapter declared before v4
      sequenceAdapter: { type: 'IndexedFastaAdapter', uri: 'hg38.fa' },
    }
    expect(errorsOf(config)).toEqual([])
    const [warning] = warningsOf(config)
    expect(warning?.where).toBe('tracks[0].adapter.sequenceAdapter')
    expect(warning?.message).toContain('is never read')
  })

  it("warns on v4's root settings, saying which still land", () => {
    const config = {
      ...baseConfig(),
      configuration: {
        logoPath: { uri: 'logo.svg' },
        highResolutionScaling: 2,
        rpc: { drivers: { WebWorkerRpcDriver: { workerCount: 4 } } },
        formatDetails: { depth: 1 },
      },
    }
    expect(errorsOf(config)).toEqual([])
    expect(
      warningsOf(config).map(p => [
        p.where,
        p.message.includes('never read') ? 'dropped' : 'lifted',
      ]),
    ).toEqual([
      ['configuration.logoPath', 'lifted'],
      ['configuration.highResolutionScaling', 'dropped'],
      ['configuration.rpc.drivers', 'lifted'],
      ['configuration.formatDetails.depth', 'dropped'],
    ])
  })

  it('says a key lifted onto a slot its display lacks is never read', () => {
    const { displays } = configManifest
    expect(displays.LinearWiggleDisplay?.droppedKeys).toContain('jexlFilters')
    expect(displays.LinearBasicDisplay?.movedKeys?.jexlFilters).toEqual([
      'filter',
    ])
  })

  it('says a legacy key nothing reads can be deleted, not that it was rewritten', () => {
    const config = baseConfig()
    // @ts-expect-error a slot every track declared in v4
    config.tracks[0]!.rpcDriverName = 'MainThreadRpcDriver'
    expect(errorsOf(config)).toEqual([])
    expect(warningsOf(config)).toEqual([
      expect.objectContaining({
        where: 'tracks[0].rpcDriverName',
        message:
          '"rpcDriverName" is a legacy key that is never read. The config loads, and the key can be deleted',
      }),
    ])
  })

  it("checks a multi-way lane track's fromSequence as an adapter", () => {
    const config = baseConfig()
    Object.assign(config.tracks[0]!, {
      type: 'SyntenyTrack',
      adapter: { type: 'MafTabixAdapter', uri: 'multiz.maf.gz' },
      displays: [
        {
          type: 'MultiWaySyntenyDisplay',
          displayId: 'sample_bam-MultiWaySyntenyDisplay',
          laneTracks: [
            {
              name: 'GC',
              fromSequence: {
                type: 'GCContentAdapter',
                windowSize: 100,
                windowDelta: 50,
                stepSize: 100,
              },
            },
          ],
        },
      ],
    })
    const at = 'tracks[0].displays[0].laneTracks[0].fromSequence'
    expect(errorsOf(config).map(p => p.where)).toEqual([`${at}.stepSize`])
    expect(warningsOf(config).map(p => [p.where, p.message])).toEqual([
      [
        `${at}.windowSize`,
        '"windowSize" is a legacy key that a migration rewrites into "window" — the config loads, but check the settings inside it landed',
      ],
      [
        `${at}.windowDelta`,
        '"windowDelta" is a legacy key that a migration rewrites into "step" — the config loads, but check the settings inside it landed',
      ],
    ])
  })

  it("warns on a lane track's fromSequence adapter that computes nothing from the sequence", () => {
    const config = baseConfig()
    Object.assign(config.tracks[0]!, {
      type: 'SyntenyTrack',
      adapter: { type: 'MafTabixAdapter', uri: 'multiz.maf.gz' },
      displays: [
        {
          type: 'MultiWaySyntenyDisplay',
          displayId: 'sample_bam-MultiWaySyntenyDisplay',
          laneTracks: [
            { fromSequence: { type: 'BigWigAdapter', uri: 'gc.bw' } },
            { fromSequence: { type: 'BamAdapter', uri: 'reads.bam' } },
            { fromSequence: { type: 'MotifListAdapter' } },
          ],
        },
      ],
    })
    const at = 'tracks[0].displays[0].laneTracks'
    expect(
      warningsOf(config)
        .filter(p => p.where.startsWith(at))
        .map(p => [p.where, p.message]),
    ).toEqual(
      ['BigWigAdapter', 'BamAdapter'].map((type, i) => [
        `${at}[${i}].fromSequence.type`,
        `${type} lacks the capability "fromSequence" requires: "computesFromReference"`,
      ]),
    )
  })

  it('warns on a lane track or gene row that names no track, and a strip nothing can draw', () => {
    const config = baseConfig()
    Object.assign(config.tracks[0]!, {
      type: 'SyntenyTrack',
      adapter: { type: 'MafTabixAdapter', uri: 'multiz.maf.gz' },
      displays: [
        {
          type: 'MultiWaySyntenyDisplay',
          displayId: 'sample_bam-MultiWaySyntenyDisplay',
          laneGeneTracks: ['{assembly}_bam', '{assembly}_genes'],
          laneTracks: [
            { tracks: ['{assembly}_bam', 'sample_bam'] },
            { tracks: ['{assembly}-rmsk', 'repeats'] },
            { name: 'GC' },
            { tracks: ['sample_bam'], marks: [{ mark: 'text' }] },
            { height: 4 },
          ],
        },
      ],
    })
    const at = 'tracks[0].displays[0]'
    const named = () =>
      warningsOf(config)
        .filter(p => p.where.startsWith(at))
        .map(p => p.where.slice(at.length + 1))
    expect(named()).toEqual([
      'laneGeneTracks',
      'laneTracks[1].tracks',
      'laneTracks[1].tracks',
      'laneTracks[2].tracks',
      'laneTracks[3].marks[0].mark',
    ])
    Object.assign(config, {
      connections: [{ type: 'JB2TrackHubConnection', connectionId: 'hub' }],
    })
    expect(named()).toEqual([
      'laneTracks[2].tracks',
      'laneTracks[3].marks[0].mark',
    ])
  })

  it("warns on the v4 spellings of an assembly's alias and cytoband adapters", () => {
    const config = baseConfig()
    Object.assign(config.assemblies[0]!, {
      refNameAliases: {
        adapter: {
          type: 'NcbiSequenceReportAliasAdapter',
          uri: 'sequence_report.tsv',
          useUcscNameOverride: true,
        },
      },
      cytobands: {
        adapter: {
          type: 'CytobandAdapter',
          cytobandsLocation: { uri: 'c.txt' },
        },
      },
    })
    expect(errorsOf(config)).toEqual([])
    expect(warningsOf(config).map(p => p.where)).toEqual([
      'assemblies[0].refNameAliases.adapter.useUcscNameOverride',
      'assemblies[0].cytobands.adapter.cytobandsLocation',
    ])
  })

  it("checks each of a multi-pairwise synteny adapter's subadapters", () => {
    const config = baseConfig()
    Object.assign(config.tracks[0]!, {
      type: 'SyntenyTrack',
      adapter: {
        type: 'MultiPairwiseSyntenyAdapter',
        subadapters: [
          { type: 'PAFAdapter', uri: 'a.paf', assemblyNames: ['hg38', 'hg38'] },
          { type: 'PAFAdapter', uri: 'b.paf', assemblyName: ['hg38'] },
        ],
      },
    })
    expect(errorsOf(config).map(p => p.where)).toEqual([
      'tracks[0].adapter.subadapters[1].assemblyName',
    ])
  })

  it('names subadapters and bandChips for the words a v5 beta took', () => {
    const config = baseConfig()
    Object.assign(config, {
      configuration: { preferences: { showBandChips: false } },
    })
    Object.assign(config.tracks[0]!, {
      type: 'SyntenyTrack',
      adapter: { type: 'MultiPairwiseSyntenyAdapter', adapters: [] },
    })
    expect(errorsOf(config).map(p => p.message)).toEqual([
      expect.stringContaining('did you mean "bandChips"?'),
      expect.stringContaining('did you mean "subadapters"?'),
    ])
  })

  // A GC track needs nothing but its type now, which is the shape the warning
  // above is steering authors towards.
  it('warns on an alignments filter entry the display cannot apply, on a display and in displayDefaults', () => {
    const config = baseConfig()
    Object.assign(config.tracks[0]!, {
      displays: [
        {
          type: 'LinearAlignmentsDisplay',
          filter: [
            { field: 'mapQ', gte: 20 },
            { field: 'junction.reads', lt: 3 },
            { field: 'mapq', gte: 20 },
            { field: 'flags.DUP', equal: false },
            { field: 'tags.HP', equal: 1 },
          ],
        },
      ],
      displayDefaults: {
        filter: [{ field: 'junction.class', equal: 'splices' }],
      },
    })
    expect(
      warningsOf(config).map(p => `${p.rule} ${p.where}: ${p.message}`),
    ).toEqual([
      'alignments-filter tracks[0].displayDefaults.filter: junction.class takes equal or oneOf of splice, deletion, duplication, inversion, translocation, not {"field":"junction.class","equal":"splices"}',
      'alignments-filter tracks[0].displays[0].filter: no field "mapQ" on an alignment',
      'alignments-filter tracks[0].displays[0].filter: junction.reads takes a floor (gte or gt), not {"field":"junction.reads","lt":3}',
    ])
  })

  it('warns on an alignments layer filter entry the layer cannot apply, as the display does', () => {
    const config = baseConfig()
    Object.assign(config.tracks[0]!, {
      displays: [
        {
          type: 'LinearAlignmentsDisplay',
          pileup: { bases: { filter: [{ field: 'nope' }] } },
          coverage: {
            alleles: { filter: [{ field: 'fraction', gt: 0.2 }] },
            interbase: {
              filter: [
                { field: 'depth', lte: 4 },
                { field: 'fraction', gte: 30 },
              ],
            },
          },
        },
      ],
      displayDefaults: {
        pileup: {
          bases: { filter: [{ field: 'context', oneOf: ['CG', 'CPG'] }] },
        },
      },
    })
    expect(
      warningsOf(config).map(p => `${p.rule} ${p.where}: ${p.message}`),
    ).toEqual([
      'alignments-layer-filter tracks[0].displayDefaults.pileup.bases.filter: pileup.bases.filter: context takes any of CG, CHG, CHH, or none to take all three, not ["CG","CPG"]',
      'alignments-layer-filter tracks[0].displays[0].coverage.interbase.filter: coverage.interbase.filter: depth takes gte or gt, not {"field":"depth","lte":4}',
      'alignments-layer-filter tracks[0].displays[0].coverage.interbase.filter: coverage.interbase.filter: fraction runs from 0 to 1, not {"field":"fraction","gte":30}',
      'alignments-layer-filter tracks[0].displays[0].coverage.alleles.filter: coverage.alleles.filter: fraction takes gte, not {"field":"fraction","gt":0.2}',
      'alignments-layer-filter tracks[0].displays[0].pileup.bases.filter: pileup.bases.filter: no field "nope"; it takes probability, context, code',
    ])
  })

  it('warns on a MAF display coverage layer filter entry the layer cannot apply', () => {
    const config = baseConfig()
    Object.assign(config.tracks[0]!, {
      displays: [
        {
          type: 'LinearMafDisplay',
          coverage: { alleles: { filter: [{ field: 'depth', gte: 2 }] } },
        },
      ],
    })
    expect(
      warningsOf(config).map(p => `${p.rule} ${p.where}: ${p.message}`),
    ).toEqual([
      'alignments-layer-filter tracks[0].displays[0].coverage.alleles.filter: coverage.alleles.filter: no field "depth"; it takes fraction',
    ])
  })

  it("warns on a synteny display's coverage layer filter entry the layer cannot apply", () => {
    const config = baseConfig()
    Object.assign(config.tracks[0]!, {
      displays: [
        {
          type: 'LGVSyntenyDisplay',
          coverage: { alleles: { filter: [{ field: 'depth', gte: 2 }] } },
        },
      ],
    })
    expect(
      warningsOf(config).map(p => `${p.rule} ${p.where}: ${p.message}`),
    ).toEqual([
      'alignments-layer-filter tracks[0].displays[0].coverage.alleles.filter: coverage.alleles.filter: no field "depth"; it takes fraction',
    ])
  })

  it("warns on a synteny display's read filter entry, as the display does", () => {
    const config = baseConfig()
    Object.assign(config.tracks[0]!, {
      displays: [
        { type: 'LGVSyntenyDisplay', filter: [{ field: 'nope', equal: 1 }] },
      ],
    })
    expect(warningsOf(config).map(p => `${p.rule} ${p.where}`)).toEqual([
      'alignments-filter tracks[0].displays[0].filter',
    ])
  })

  it('accepts a GC content track with no sequenceAdapter at all', () => {
    const config = baseConfig()
    config.tracks[0]!.type = 'QuantitativeTrack'
    // @ts-expect-error the point of the test: this adapter needs no other key
    config.tracks[0]!.adapter = { type: 'GCContentAdapter' }
    expect(validateConfig(config).problems).toEqual([])
  })

  it('accepts a loose { trackId, uri } track, assembly implied by the one assembly', () => {
    const config = baseConfig()
    // @ts-expect-error the loose form declares neither type nor adapter
    config.tracks[0] = { trackId: 'sample_bam', uri: 'sample.bam' }
    expect(errorsOf(config)).toEqual([])
  })

  it('reports a loose track whose file no format claims, as JBrowse fails to load it', () => {
    const config = baseConfig()
    // @ts-expect-error the loose form declares neither type nor adapter
    config.tracks[0] = { trackId: 'sample_bam', uri: 'https://x/c.xyz?a=1' }
    expect(errorsOf(config)).toEqual([
      expect.objectContaining({
        where: 'tracks[0].uri',
        message: expect.stringContaining('"c.xyz"'),
      }),
    ])
    // @ts-expect-error as above
    config.tracks[0] = { trackId: 'sample_bam', uri: 'calls.vcf.idx' }
    expect(errorsOf(config).map(e => e.where)).toEqual(['tracks[0].uri'])
  })

  it('only warns about an unclaimed file when a declared plugin could guess it', () => {
    const config = { ...baseConfig(), plugins: [{ name: 'P', url: 'p.js' }] }
    // @ts-expect-error the loose form declares neither type nor adapter
    config.tracks[0] = { trackId: 'sample_bam', uri: 'calls.xyz' }
    expect(errorsOf(config)).toEqual([])
    expect(validateConfig(config).problems.map(p => p.where)).toContain(
      'tracks[0].uri',
    )
  })

  it('accepts a search index written as just a .ix uri, on a track and config-wide', () => {
    const config = {
      ...baseConfig(),
      tracks: [
        {
          ...baseConfig().tracks[0]!,
          textSearch: { adapter: { uri: 'trix/sample.ix' } },
        },
      ],
      aggregateTextSearchAdapters: [{ uri: 'trix/hg38.ix' }],
    }
    expect(errorsOf(config)).toEqual([])
  })

  it("checks a v4 track's textSearching search index", () => {
    const config = {
      ...baseConfig(),
      tracks: [
        {
          ...baseConfig().tracks[0]!,
          textSearching: { textSearchAdapter: { type: 'NoSuchAdapter' } },
        },
      ],
    }
    expect(validateConfig(config).problems.map(p => p.where)).toContain(
      'tracks[0].textSearch.adapter.type',
    )
  })

  it('reports an untyped search index whose uri is not a .ix', () => {
    const config = {
      ...baseConfig(),
      aggregateTextSearchAdapters: [{ uri: 'names.txt' }],
    }
    expect(errorsOf(config).map(e => e.where)).toEqual([
      'aggregateTextSearchAdapters[0].uri',
    ])
  })

  it('accepts a search index written as a bare .ix string, and reports one that is not', () => {
    const config = {
      ...baseConfig(),
      tracks: [
        {
          ...baseConfig().tracks[0]!,
          textSearch: { adapter: 'trix/sample.ix' },
        },
      ],
      aggregateTextSearchAdapters: ['trix/hg38.ix', 'names.txt'],
    }
    expect(errorsOf(config).map(e => e.where)).toEqual([
      'aggregateTextSearchAdapters[1]',
    ])
  })

  it('reports a track adapter naming no type', () => {
    const config = {
      ...baseConfig(),
      tracks: [{ ...baseConfig().tracks[0]!, adapter: { uri: 'x.bed' } }],
    }
    expect(errorsOf(config)).toEqual([
      expect.objectContaining({
        where: 'tracks[0].adapter',
        message: expect.stringContaining('missing "type"'),
      }),
    ])
  })

  it('a loose track still has to name its assembly among several', () => {
    const config = baseConfig()
    config.assemblies.push({ ...config.assemblies[0]!, name: 'hg19' })
    // @ts-expect-error the loose form declares neither type nor adapter
    config.tracks[0] = { trackId: 'sample_bam', uri: 'sample.bam' }
    expect(errorsOf(config).map(e => e.where)).toEqual([
      'tracks[0].assemblyNames',
    ])
  })

  it('resolves an assembly alias', () => {
    const config = baseConfig()
    config.tracks[0]!.assemblyNames = ['GRCh38']
    expect(errorsOf(config)).toEqual([])
  })

  it('reports a track naming an undefined assembly', () => {
    const config = baseConfig()
    config.tracks[0]!.assemblyNames = ['hg19']
    const [error] = errorsOf(config)
    expect(error?.where).toBe('tracks[0].assemblyNames')
    expect(error?.message).toContain('did you mean "hg38"')
  })

  it('reports a duplicate assembly name', () => {
    const config = baseConfig()
    config.assemblies.push(config.assemblies[0]!)
    expect(validateConfig(config).problems).toContainEqual(
      expect.objectContaining({
        level: 'error',
        where: 'assemblies[1].name',
        message: expect.stringContaining('duplicate assembly name "hg38"'),
      }),
    )
  })

  it('reports a duplicate trackId', () => {
    const config = baseConfig()
    config.tracks.push({ ...config.tracks[0]! })
    expect(errorsOf(config).map(e => e.where)).toEqual(['tracks[1].trackId'])
  })

  it('accepts a defaultSession naming a track by an alias', () => {
    const base = baseConfig()
    const config = {
      ...base,
      tracks: [{ ...base.tracks[0]!, aliases: ['old_bam'] }],
    }
    config.defaultSession.views[0]!.tracks = ['old_bam']
    expect(errorsOf(config)).toEqual([])
  })

  it('reports an alias that is a trackId or that two tracks claim', () => {
    const base = baseConfig()
    const config = {
      ...base,
      tracks: [
        { ...base.tracks[0]!, aliases: ['other_bam', 'old_bam'] },
        { ...base.tracks[0]!, trackId: 'other_bam', aliases: ['old_bam'] },
      ],
    }
    expect(errorsOf(config).map(e => e.where)).toEqual([
      'tracks[0].aliases[0]',
      'tracks[1].aliases[0]',
    ])
  })

  it('reports a defaultSession naming a track that does not exist', () => {
    const config = baseConfig()
    config.defaultSession.views[0]!.tracks = ['sample_bem']
    const [error] = errorsOf(config)
    expect(error?.where).toBe('defaultSession.views[0].tracks[0]')
    expect(error?.message).toContain('did you mean "sample_bam"')
  })

  // The settings under it are unwrapped and applied, so the keys inside get
  // the schema's check like the flat ones do — the nesting itself is only a
  // warning.
  describe('the booleans that moved into a part', () => {
    const problemsOf = (view: Record<string, unknown>) => {
      const config = baseConfig()
      config.defaultSession.views = [view]
      return validateConfig(config).problems
    }
    const respelled = Object.entries(configManifest.views).flatMap(
      ([type, entry]) =>
        Object.entries(entry.respelled ?? {}).map(
          ([key, { to }]) => [type, key, to] as const,
        ),
    )

    it.each(respelled)('%s.%s warns, and %s is clean', (type, key, to) => {
      for (const value of [true, false]) {
        const [problem, ...rest] = problemsOf({ type, [key]: value })
        expect(rest).toEqual([])
        expect(problem?.level).toBe('warning')
        expect(problem?.where).toBe(`defaultSession.views[0].${key}`)
        // the message holds JSON to paste, which has to be clean itself
        const written = JSON.parse(
          `{${problem!.message.split('delete it and write ')[1]!}}`,
        )
        expect(problem?.message).toContain(`"${to}"`)
        expect(problemsOf({ type, ...written })).toEqual([])
      }
    })

    it('says which way an inverted name reads', () => {
      const messages = (view: Record<string, unknown>) =>
        problemsOf(view).map(p => p.message)
      const type = 'LinearGenomeView'
      expect(messages({ type, hideHeader: true })[0]).toContain(
        'write "header": {"show":false}',
      )
      expect(messages({ type, hideHeader: false })[0]).toContain(
        'write "header": {"show":true}',
      )
      expect(messages({ type, showCenterLine: true })[0]).toContain(
        'write "centerLine": {"show":true}',
      )
    })

    it('advises the whole part, so pasting it loses no member', () => {
      const messages = (view: Record<string, unknown>) =>
        problemsOf({ type: 'LinearGenomeView', ...view }).map(p => p.message)
      const both = 'write "header": {"show":false,"overview":{"show":false}}'
      expect(messages({ hideHeader: true, hideHeaderOverview: true })).toEqual([
        expect.stringContaining(both),
        expect.stringContaining(both),
      ])
      expect(
        messages({ hideHeader: true, header: { overview: { show: false } } }),
      ).toEqual([
        expect.stringContaining(
          'write "header": {"overview":{"show":false},"show":false}',
        ),
      ])
    })

    it('says to delete an old key the new one overrides', () => {
      const [problem, ...rest] = problemsOf({
        type: 'LinearGenomeView',
        hideHeader: true,
        header: { show: true },
      })
      expect(rest).toEqual([])
      expect(problem?.message).toContain('does nothing: delete it')
    })

    it('leaves a value that is no boolean to the schema', () => {
      expect(
        problemsOf({ type: 'LinearGenomeView', hideHeader: 'true' }).map(
          p => p.level,
        ),
      ).toEqual(['error'])
    })

    it('warns in a stacked row written without a type', () => {
      const row = { assembly: 'hg38', loc: 'chr1', hideHeader: false }
      const where = (view: Record<string, unknown>) =>
        problemsOf(view).map(p =>
          p.where.replace('defaultSession.views[0].', ''),
        )
      for (const type of ['LinearSyntenyView', 'BreakpointSplitView']) {
        expect(where({ type, views: [row] })).toEqual(['views[0].hideHeader'])
        expect(where({ type, init: { views: [row] } })).toContain(
          'init.views[0].hideHeader',
        )
      }
      expect(where({ type: 'BreakpointSplitView', init: [row] })).toContain(
        'init[0].hideHeader',
      )
    })

    it('checks a stacked row written without a type as a linear genome view', () => {
      const row = { assembly: 'hg38', loc: 'chr1', centerLine: true, nope: 1 }
      for (const type of ['LinearSyntenyView', 'BreakpointSplitView']) {
        for (const view of [{ views: [row] }, { init: { views: [row] } }]) {
          const errors = problemsOf({ type, ...view })
            .filter(p => p.level === 'error')
            .map(p => p.where.replace(/.*views\[0\]\./, ''))
          expect(errors).toEqual(['centerLine', 'nope'])
        }
      }
    })

    it('says what to write for a part given a boolean, and whose an old key is', () => {
      const [part] = problemsOf({ type: 'LinearGenomeView', header: false })
      expect(part?.message).toContain('write {"show":false}')
      const [other] = problemsOf({ type: 'LinearGenomeView', showHeader: true })
      expect(other?.message).toContain('is a setting of BreakpointSplitView')
    })

    it("warns inside init and the SV inspector's panes", () => {
      const where = (view: Record<string, unknown>) =>
        problemsOf(view).map(p => [p.level, p.where])
      const at = 'defaultSession.views[0]'
      expect(
        where({ type: 'LinearGenomeView', init: { hideHeader: true } }),
      ).toContainEqual(['warning', `${at}.init.hideHeader`])
      expect(
        where({
          type: 'SvInspectorView',
          circularView: { type: 'CircularView', disableImportForm: true },
          spreadsheetView: {
            type: 'SpreadsheetView',
            hideVerticalResizeHandle: true,
          },
        }),
      ).toEqual([
        ['warning', `${at}.spreadsheetView.hideVerticalResizeHandle`],
        ['warning', `${at}.circularView.disableImportForm`],
      ])
    })

    it('still errors on an unknown key, a view level or a part deep', () => {
      const errors = (view: Record<string, unknown>) =>
        problemsOf({ type: 'LinearGenomeView', ...view })
          .filter(p => p.level === 'error')
          .map(p => p.where.replace('defaultSession.views[0].', ''))
      expect(errors({ hideHeaders: true })).toEqual(['hideHeaders'])
      expect(errors({ header: { shown: false } })).toEqual(['header.shown'])
      expect(errors({ header: { overview: { hide: true } } })).toEqual([
        'header.overview.hide',
      ])
      expect(errors({ centerLine: { shown: true } })).toEqual([
        'centerLine.shown',
      ])
    })
  })

  it('warns on the nested init form and descends into it', () => {
    const config = baseConfig()
    config.defaultSession.views = [
      { type: 'LinearGenomeView', init: { assembly: 'hg38', lo: 'chr1' } },
    ]
    expect(warningsOf(config).map(w => w.where)).toEqual([
      'defaultSession.views[0].init',
    ])
    expect(warningsOf(config)[0]?.message).toContain('deprecated')
    expect(errorsOf(config).map(e => e.where)).toEqual([
      'defaultSession.views[0].init.lo',
    ])
  })

  it('warns on a retired preset a migration still lifts', () => {
    const config = baseConfig()
    config.tracks[0] = {
      ...config.tracks[0]!,
      type: 'FeatureTrack',
      adapter: { type: 'Gff3TabixAdapter', uri: 'g.gff.gz' },
      // @ts-expect-error the old preset
      displays: [{ type: 'LinearBasicDisplay', displayMode: 'collapse' }],
    }
    expect(errorsOf(config)).toEqual([])
    expect(warningsOf(config)[0]?.message).toContain('legacy key')
  })

  it("warns on v4's renderers block, which the schema lifts to y", () => {
    const config = baseConfig()
    config.tracks[0] = {
      ...config.tracks[0]!,
      type: 'QuantitativeTrack',
      adapter: { type: 'BigWigAdapter', uri: 'coverage.bw' },
      // @ts-expect-error the v4 spelling
      displays: [
        {
          type: 'LinearWiggleDisplay',
          renderers: { XYPlotRenderer: { summaryScoreMode: 'avg' } },
        },
      ],
    }
    expect(errorsOf(config)).toEqual([])
    expect(warningsOf(config).map(w => w.where)).toEqual([
      'tracks[0].displays[0].renderers',
    ])
    expect(warningsOf(config)[0]?.message).toContain('legacy key')
  })

  it('names a v4 color callback on a quantitative track, which v5 leaves out', () => {
    const config = baseConfig()
    config.tracks[0] = {
      ...config.tracks[0]!,
      type: 'QuantitativeTrack',
      adapter: { type: 'BigWigAdapter', uri: 'coverage.bw' },
      // @ts-expect-error the v4 spelling
      displays: [
        {
          type: 'LinearWiggleDisplay',
          posColor: "jexl:get(feature,'score')>5?'red':'blue'",
          renderers: {
            XYPlotRenderer: {
              color: "jexl:get(feature,'score')>5?'red':'blue'",
            },
          },
        },
      ],
    }
    expect(errorsOf(config)).toEqual([])
    const named = warningsOf(config).filter(w =>
      w.message.includes('takes no color callback'),
    )
    expect(named.map(w => w.where)).toEqual([
      'tracks[0].displays[0].renderers.XYPlotRenderer.color',
      'tracks[0].displays[0].posColor',
    ])
  })

  it('warns on a legacy key in displayDefaults as on a display', () => {
    const config = baseConfig()
    config.tracks[0] = {
      ...config.tracks[0]!,
      type: 'QuantitativeTrack',
      adapter: { type: 'BigWigAdapter', uri: 'coverage.bw' },
      // @ts-expect-error the v4 spellings
      displayDefaults: {
        displayCrossHatches: true,
        scaleType: 'log',
        minimalTicks: true,
      },
    }
    expect(errorsOf(config)).toEqual([])
    const warnings = warningsOf(config)
    expect(warnings.map(w => w.where)).toEqual([
      'tracks[0].displayDefaults.displayCrossHatches',
      'tracks[0].displayDefaults.scaleType',
      'tracks[0].displayDefaults.minimalTicks',
    ])
    for (const { message } of warnings) {
      expect(message).toContain('legacy key')
    }
  })

  it('warns rather than errors on retired slots', () => {
    const config = baseConfig()
    config.tracks[0] = {
      ...config.tracks[0]!,
      // @ts-expect-error v4's read cloud settings
      displays: [
        {
          type: 'LinearAlignmentsDisplay',
          featureHeight: 3,
          hideMismatches: true,
        },
      ],
    }
    expect(errorsOf(config)).toEqual([])
    const warnings = warningsOf(config)
    expect(warnings.map(w => w.where).toSorted()).toEqual([
      'tracks[0].displays[0].featureHeight',
      'tracks[0].displays[0].hideMismatches',
    ])
    for (const { message } of warnings) {
      expect(message).toContain('legacy key')
    }
  })

  it('accepts a retired slot in displayDefaults', () => {
    const config = baseConfig()
    config.tracks[0] = {
      ...config.tracks[0]!,
      // @ts-expect-error v4's read cloud setting
      displayDefaults: { hideMismatches: true },
    }
    expect(errorsOf(config)).toEqual([])
  })

  // The same rewrites, from the validator's side: a warning naming the current
  // spelling, never an error, because the app loads every one of these.
  it('warns rather than errors on a retired-type rendering value', () => {
    const config = baseConfig()
    config.tracks[0] = {
      ...config.tracks[0]!,
      type: 'QuantitativeTrack',
      adapter: { type: 'BigWigAdapter', uri: 'x.bw' },
      // @ts-expect-error the retired type and its nine-name rendering
      displays: [
        { type: 'MultiLinearWiggleDisplay', defaultRendering: 'multirowxy' },
      ],
    }
    expect(errorsOf(config)).toEqual([])
    expect(warningsOf(config)[0]?.message).toContain(
      '"defaultRendering" is a legacy key',
    )
  })

  it('warns rather than errors on a legacy key a schema retires', () => {
    const config = baseConfig()
    config.tracks[0] = {
      ...config.tracks[0]!,
      // @ts-expect-error v4's colorBy, lifted onto `color`
      displays: [
        { type: 'LinearAlignmentsDisplay', colorBy: { type: 'strand' } },
      ],
    }
    expect(errorsOf(config)).toEqual([])
    expect(warningsOf(config)[0]?.where).toBe('tracks[0].displays[0].colorBy')
  })

  // test_data/volvox's config.json has a track on an assembly a
  // JB2TrackHubConnection supplies onto a *second* config file, added at
  // runtime — so no validator reading this one can resolve it, and leading with
  // `did you mean "volvox_del"?` called a working config a typo.
  it('names the connection possibility before the spelling guess', () => {
    const config = baseConfig()
    config.assemblies[0]!.aliases = ['volvox_del']
    config.tracks[0]!.assemblyNames = ['volvox_del2']
    const [error] = errorsOf(config)
    expect(error?.where).toBe('tracks[0].assemblyNames')
    expect(error?.message).toContain('a connection added at runtime can')
    expect(error?.message.indexOf('connection')).toBeLessThan(
      error!.message.indexOf('did you mean'),
    )
  })

  // Every jb2hubs config is this shape: its liftOver tracks name mates in other
  // hubs, which the Hubs plugin supplies when a view asks for one.
  it('warns on a mate assembly a declared plugin may supply', () => {
    const config = baseConfig()
    config.tracks[0]!.assemblyNames = ['hg38', 'mm39']
    expect(errorsOf(config)[0]?.message).toContain('"mm39" is not defined')

    const withPlugin = { ...config, plugins: [{ name: 'Hubs', url: 'h.js' }] }
    expect(errorsOf(withPlugin)).toEqual([])
    expect(warningsOf(withPlugin)[0]?.message).toContain(
      '"mm39" is not defined',
    )
  })

  it('still errors when a track names no assembly the config defines', () => {
    const config = { ...baseConfig(), plugins: [{ name: 'Hubs', url: 'h.js' }] }
    config.tracks[0]!.assemblyNames = ['hg83']
    expect(errorsOf(config)[0]?.where).toBe('tracks[0].assemblyNames')
  })

  // An unknown type is loud on load (MST throws), and is often a plugin's, so
  // it must never fail the run the way a silently-dropped slot does.
  it('warns rather than errors on an unrecognized type', () => {
    const config = baseConfig()
    config.tracks[0]!.adapter = { type: 'Gff3TabixAdaptor', uri: 'g.gff.gz' }
    expect(errorsOf(config)).toEqual([])
    const [warning] = warningsOf(config)
    expect(warning?.message).toContain('did you mean "Gff3TabixAdapter"')
  })

  it('checks a v4 adapter type against the adapter that answers to it', () => {
    const config = baseConfig()
    config.tracks[0] = {
      ...config.tracks[0]!,
      type: 'SyntenyTrack',
      assemblyNames: ['hg38', 'hg38'],
      adapter: {
        type: 'PairwiseIndexedPAFAdapter',
        uri: 'self.pif.gz',
        // @ts-expect-error a PIFAdapter slot
        assemblyNames: ['hg38', 'hg38'],
      },
    }
    expect(validateConfig(config).problems).toEqual([])
  })

  // `renderer` is lifted into current slots by LinearBasicDisplay, and silently
  // dropped by LinearWiggleDisplay. Same key, different verdict — which is why
  // the manifest records it per type rather than globally.
  it("reads a key a retired display type's migrate drops as never read", () => {
    const config = baseConfig()
    config.tracks[0] = {
      ...config.tracks[0]!,
      type: 'FeatureTrack',
      adapter: { type: 'BedTabixAdapter', uri: 'arcs.bed.gz' },
      // @ts-expect-error the v4 arc display's renderer
      displays: [
        {
          type: 'LinearArcDisplay',
          displayId: 'd',
          renderer: { type: 'ArcRenderer', height: 'jexl:100' },
        },
      ],
    }
    expect(errorsOf(config)).toEqual([])
    expect(warningsOf(config)).toEqual([
      expect.objectContaining({
        where: 'tracks[0].displays[0].renderer',
        message: expect.stringContaining('never read'),
      }),
    ])
  })

  // GMOD/jbrowse-components#5641: the retired LinearSNPCoverageDisplay drops
  // its bin-hover mouseover, which LinearAlignmentsDisplay itself lifts
  it('reads a key the display lifts as rewritten though a retired type drops it', () => {
    const config = baseConfig()
    config.tracks[0] = {
      ...config.tracks[0]!,
      // @ts-expect-error v4's mouseover
      displays: [
        {
          type: 'LinearAlignmentsDisplay',
          displayId: 'd',
          mouseover: "jexl:get(feature,'mate').name",
        },
      ],
    }
    expect(errorsOf(config)).toEqual([])
    expect(warningsOf(config)).toEqual([
      expect.objectContaining({
        where: 'tracks[0].displays[0].mouseover',
        message: expect.stringContaining('a migration rewrites'),
      }),
    ])
  })

  it('distinguishes a migrated legacy key from a dropped one', () => {
    const withBasic = baseConfig()
    withBasic.tracks[0] = {
      ...withBasic.tracks[0]!,
      type: 'FeatureTrack',
      adapter: { type: 'Gff3TabixAdapter', uri: 'g.gff.gz' },
      // @ts-expect-error legacy key
      displays: [
        {
          type: 'LinearBasicDisplay',
          displayId: 'd',
          renderer: { color1: 'red' },
        },
      ],
    }
    expect(errorsOf(withBasic)).toEqual([])
    expect(warningsOf(withBasic)[0]?.where).toBe(
      'tracks[0].displays[0].renderer',
    )

    const withWiggle = baseConfig()
    withWiggle.tracks[0] = {
      ...withWiggle.tracks[0]!,
      type: 'QuantitativeTrack',
      adapter: { type: 'BigWigAdapter', uri: 'x.bw' },
      // @ts-expect-error dropped, not migrated, on this display
      displays: [
        {
          type: 'LinearWiggleDisplay',
          displayId: 'd',
          renderer: { color: 'red' },
        },
      ],
    }
    expect(errorsOf(withWiggle).map(e => e.where)).toEqual([
      'tracks[0].displays[0].renderer',
    ])
  })

  // The filter slot sat on the shared base schema, so every linear display
  // published it and only three read it. A track declaring one on a display
  // that reads none validated, loaded, and filtered nothing.
  it('reports filter on a display that reads no filters', () => {
    const onWiggle = baseConfig()
    onWiggle.tracks[0] = {
      ...onWiggle.tracks[0]!,
      type: 'QuantitativeTrack',
      adapter: { type: 'BigWigAdapter', uri: 'x.bw' },
      // @ts-expect-error not a slot on this display
      displays: [
        {
          type: 'LinearWiggleDisplay',
          displayId: 'd',
          filter: ["jexl:get(feature,'score')>1"],
        },
      ],
    }
    expect(errorsOf(onWiggle).map(e => e.where)).toEqual([
      'tracks[0].displays[0].filter',
    ])

    const onBasic = (display: Record<string, unknown>) => {
      const config = baseConfig()
      config.tracks[0] = {
        ...config.tracks[0]!,
        type: 'FeatureTrack',
        adapter: { type: 'Gff3TabixAdapter', uri: 'g.gff.gz' },
        // @ts-expect-error the base config's track carries no displays
        displays: [{ type: 'LinearBasicDisplay', displayId: 'd', ...display }],
      }
      return config
    }
    expect(
      validateConfig(onBasic({ filter: ["jexl:get(feature,'type')=='gene'"] }))
        .problems,
    ).toEqual([])
    expect(
      validateConfig(
        onBasic({ jexlFilters: ["get(feature,'type')=='gene'"] }),
      ).problems.map(p => [p.level, p.where]),
    ).toEqual([['warning', 'tracks[0].displays[0].jexlFilters']])
    expect(
      errorsOf(onBasic({ filter: ["get(feature,'type')=='gene'"] })).map(
        e => e.where,
      ),
    ).toEqual(['tracks[0].displays[0].filter[0]'])
  })

  it('reports a per-base layer naming none of its four variables', () => {
    const withLayer = (color: unknown) => {
      const config = baseConfig()
      config.tracks[0] = {
        ...config.tracks[0]!,
        // @ts-expect-error the base config's track carries no displays
        displays: [
          {
            type: 'LinearAlignmentsDisplay',
            displayId: 'd',
            pileup: { bases: { show: true, encoding: { color } } },
          },
        ],
      }
      return config
    }
    const at = 'tracks[0].displays[0].pileup.bases.encoding.color'
    expect(validateConfig(withLayer('modifications')).problems).toEqual([])
    expect(
      errorsOf(withLayer({ field: 'methylation' })).map(e => e.where),
    ).toEqual([`${at}.field`])
    expect(errorsOf(withLayer('methylation')).map(e => e.where)).toEqual([at])
  })

  function sessionDisplay(display: Record<string, unknown>) {
    const config = baseConfig()
    config.defaultSession.views = [
      {
        type: 'LinearGenomeView',
        tracks: [
          {
            type: 'AlignmentsTrack',
            configuration: 'sample_bam',
            displays: [display],
          },
        ],
      },
    ]
    return config
  }

  // Which rules apply is the display's own default scale, read off its
  // schema's fieldPresets through the manifest.
  describe('a color object its display cannot paint as written', () => {
    const where = 'tracks[0].displays[0].encoding.color'
    const onTrack = (track: Record<string, unknown>) => {
      const config = baseConfig()
      return { ...config, tracks: [{ ...config.tracks[0], ...track }] }
    }
    const found = (track: Record<string, unknown>) =>
      warningsOf(onTrack(track)).map(p => `${p.rule} ${p.where}`)
    const display = (type: string, color: Record<string, unknown>) => ({
      displays: [{ type, encoding: { color } }],
    })

    it('reads an explicit scale', () => {
      expect(
        found(
          display('LinearAlignmentsDisplay', {
            field: 'tags.XS',
            scale: { type: 'linear', domainMin: 10, domainMax: 1 },
          }),
        ),
      ).toEqual([`domain-ends ${where}.scale.domainMax`])
    })

    it("reads Hi-C's count preset, which no config writes", () => {
      expect(
        found({
          type: 'HicTrack',
          adapter: { type: 'HicAdapter', uri: 'contacts.hic' },
          ...display('LinearHicDisplay', {
            scale: { domainMin: 10, domainMax: 1 },
          }),
        }),
      ).toEqual([`domain-ends ${where}.scale.domainMax`])
    })

    it("reads a field's default scale where none is written", () => {
      const cuts = { scale: { domain: ['2', '1'] } }
      expect(
        found(
          display('LinearAlignmentsDisplay', {
            field: 'mapq',
            ...cuts,
          }),
        ),
      ).toEqual([`threshold-cuts ${where}.scale.domain`])
      expect(
        found(
          display('LinearAlignmentsDisplay', { field: 'tags.HP', ...cuts }),
        ),
      ).toEqual([])
      expect(
        found(
          display('LGVSyntenyDisplay', {
            field: 'mapq',
            ...cuts,
          }),
        ),
      ).toEqual([`threshold-cuts ${where}.scale.domain`])
      expect(
        found({
          type: 'QuantitativeTrack',
          adapter: { type: 'BigWigAdapter', uri: 'x.bw' },
          ...display('LinearWiggleDisplay', cuts),
        }),
      ).toEqual([`threshold-cuts ${where}.scale.domain`])
    })

    // The pos/neg pair is score cut at the origin, so cuts written with no
    // field are that threshold's, as the display reads them; a written
    // constant keeps the object a constant.
    it('reads a bare wiggle color as the score threshold it paints', () => {
      const wiggle = (color: Record<string, unknown>) =>
        found({
          type: 'QuantitativeTrack',
          adapter: { type: 'BigWigAdapter', uri: 'x.bw' },
          ...display('LinearWiggleDisplay', color),
        })
      expect(wiggle({ scale: { domain: ['2', '1'] } })).toEqual([
        `threshold-cuts ${where}.scale.domain`,
      ])
      expect(wiggle({ value: 'red', scale: { domain: ['2', '1'] } })).toEqual(
        [],
      )
    })

    it('says a legend beside a constant is unread, naming name only where the color declares it', () => {
      const track = {
        type: 'FeatureTrack',
        adapter: { type: 'Gff3TabixAdapter', uri: 'x.gff3.gz' },
        ...display('LinearBasicDisplay', {
          value: 'red',
          legend: { title: 'Genes' },
        }),
      }
      expect(
        warningsOf(onTrack(track)).map(p => `${p.rule}: ${p.message}`),
      ).toEqual([
        'legend-beside-value: a constant value draws no key, so legend.title is unread; remove it',
      ])
    })

    it("checks a feature track's threshold color", () => {
      const track = {
        type: 'FeatureTrack',
        adapter: { type: 'Gff3TabixAdapter', uri: 'x.gff3.gz' },
        ...display('LinearBasicDisplay', {
          field: 'dif',
          scale: {
            type: 'threshold',
            domain: ['0.3', '-0.3'],
            range: ['blue', 'red'],
          },
        }),
      }
      expect(errorsOf(onTrack(track))).toEqual([])
      expect(found(track)).toEqual([
        `threshold-cuts ${where}.scale.domain`,
        `threshold-range ${where}.scale.range`,
      ])
    })

    it('flags a domain on a color that names no field', () => {
      const types = ['SYN', 'INV', 'TRANS']
      const bed = (type: string, color: Record<string, unknown>) =>
        found({
          type: 'FeatureTrack',
          adapter: { type: 'BedTabixAdapter', uri: 'x.bed.gz' },
          ...display(type, color),
        })
      for (const type of [
        'LinearMultiRowFeatureDisplay',
        'LinearBasicDisplay',
      ]) {
        expect(bed(type, { scale: { domain: types } })).toEqual([
          `scale-no-field ${where}.scale.domain`,
        ])
        expect(bed(type, { field: 'name', scale: { domain: types } })).toEqual(
          [],
        )
        expect(
          bed(type, { scale: { type: 'identity', domain: ['#cccccc'] } }),
        ).toEqual([])
      }
    })

    it('names the preset field a mistyped field is one edit from', () => {
      expect(
        found(display('LinearAlignmentsDisplay', { field: 'strnd' })),
      ).toEqual([`field-near-preset ${where}.field`])
      expect(
        found(display('LinearAlignmentsDisplay', { field: 'tags.HP' })),
      ).toEqual([])
      expect(
        found(display('LinearAlignmentsDisplay', { field: 'strand' })),
      ).toEqual([])
      expect(
        found({
          type: 'FeatureTrack',
          adapter: { type: 'BedTabixAdapter', uri: 'x.bed.gz' },
          ...display('LinearBasicDisplay', { field: 'svtyp' }),
        }),
      ).toEqual([`field-near-preset ${where}.field`])
    })

    it('takes a prefixed or capitalized preset name as a real attribute', () => {
      const markTrack = (field: string) =>
        found({
          type: 'FeatureTrack',
          adapter: { type: 'BedTabixAdapter', uri: 'x.bed.gz' },
          ...display('LinearBasicDisplay', { field }),
        })
      expect(markTrack('zscore')).toEqual([])
      expect(markTrack('Score')).toEqual([])
      for (const typo of ['scre', 'scores']) {
        expect(markTrack(typo)).toEqual([`field-near-preset ${where}.field`])
      }
    })

    it('takes a case variant of svType as the column of a file that derives none', () => {
      const svtypeOn = (adapter: Record<string, unknown>) =>
        found({
          type: 'FeatureTrack',
          adapter,
          ...display('LinearBasicDisplay', { field: 'svtype' }),
        })
      expect(svtypeOn({ type: 'BigBedAdapter', uri: 'gnomad_sv.bb' })).toEqual(
        [],
      )
      expect(svtypeOn({ type: 'VcfTabixAdapter', uri: 'sv.vcf.gz' })).toEqual([
        `field-near-preset ${where}.field`,
      ])
    })

    it('reads a displayDefaults type as the one display it reaches', () => {
      const typed = (type: string) =>
        onTrack({
          displayDefaults: {
            type,
            encoding: { color: { field: 'strnd' } },
          },
        })
      expect(errorsOf(typed('LinearAlignmentsDisplay'))).toEqual([])
      expect(
        warningsOf(typed('LinearAlignmentsDisplay')).map(
          p => `${p.rule} ${p.where}`,
        ),
      ).toEqual([
        'field-near-preset tracks[0].displayDefaults.encoding.color.field',
      ])
      expect(errorsOf(typed('LinearWiggleDisplay')).map(p => p.where)).toEqual([
        'tracks[0].displayDefaults.type',
      ])
    })

    it('checks displayDefaults against the display the track offers', () => {
      expect(
        found({
          displayDefaults: {
            encoding: {
              color: {
                field: 'mapq',
                scale: { domain: ['2', '1'] },
              },
            },
          },
        }),
      ).toEqual([
        'threshold-cuts tracks[0].displayDefaults.encoding.color.scale.domain',
      ])
    })

    it('takes the word of the display that holds a displayDefaults key', () => {
      const track = (
        type: string,
        adapter: { type: string; uri: string },
        displayDefaults: Record<string, unknown>,
      ) => {
        const config = baseConfig()
        const tracks = [
          { ...config.tracks[0]!, type, adapter, displayDefaults },
        ]
        return warningsOf({ ...config, tracks }).map(w => w.message)
      }
      const cuts = {
        encoding: {
          color: {
            scale: {
              type: 'threshold',
              domain: [0],
              range: ['red', 'blue'],
              names: ['lower', 'higher'],
            },
          },
        },
      }
      const bed = { type: 'BigBedAdapter', uri: 'genes.bb' }
      const bigWig = { type: 'BigWigAdapter', uri: 'ratio.bw' }
      const vcf = { type: 'VcfTabixAdapter', uri: 'calls.vcf.gz' }
      const density = { maxFeatureScreenDensity: 50 }
      expect(track('FeatureTrack', bed, density)).toEqual([])
      expect(track('QuantitativeTrack', bigWig, cuts)).toEqual([])
      expect(track('VariantTrack', vcf, density)).toEqual([
        expect.stringContaining(
          'a migration rewrites into "records.maxFeatureScreenDensity"',
        ),
      ])
      expect(track('QuantitativeTrack', bigWig, density)).toEqual([
        expect.stringContaining('never read'),
      ])
      expect(track('FeatureTrack', bed, cuts)).not.toEqual([])
    })

    it('leads with the display a track declares, as the app opens on it', () => {
      const jexl = { filter: ["jexl:get(feature,'score')>20"] }
      expect(found({ displayDefaults: jexl })).not.toEqual([])
      expect(
        found({
          displays: [{ type: 'LinearMarkDisplay' }],
          displayDefaults: jexl,
        }),
      ).toEqual([])
    })

    it('reads a filter on a row attribute beside rows another display takes', () => {
      expect(
        found({
          type: 'MultiQuantitativeTrack',
          adapter: { type: 'MultiWiggleAdapter', bigWigs: ['a.bw'] },
          displayDefaults: {
            rows: { color: { field: 'population' } },
            filter: [{ field: 'population', equal: 'EUR' }],
          },
        }),
      ).toHaveLength(1)
    })

    it('checks displayDefaults only against the displays its value reaches', () => {
      expect(
        found({
          type: 'FeatureTrack',
          adapter: { type: 'BigBedAdapter', uri: 'rmsk.bb' },
          displayDefaults: {
            encoding: {
              color: {
                field: 'class',
                scale: {
                  domain: ['LINE', 'SINE'],
                  range: ['#1b9e77', '#d95f02'],
                },
              },
            },
          },
        }),
      ).toEqual([])
    })

    it("checks a loose track's displayDefaults against the display its file implies", () => {
      const config = baseConfig()
      const { assemblyNames } = config.tracks[0]!
      expect(
        warningsOf({
          ...config,
          tracks: [
            {
              trackId: 'loose',
              uri: 'reads.bam',
              assemblyNames,
              displayDefaults: {
                encoding: {
                  color: {
                    field: 'mapq',
                    scale: { domain: ['2', '1'] },
                  },
                },
              },
            },
          ],
        }).map(p => `${p.rule} ${p.where}`),
      ).toEqual([
        'threshold-cuts tracks[0].displayDefaults.encoding.color.scale.domain',
      ])
    })

    it("checks a y scale's ends by the color ramp's rule, once on a mark display", () => {
      const encoding = {
        y: { scale: { domainMin: 10, domainMax: 1, fenceQuantile: 99 } },
      }
      const at = 'tracks[0].displays[0].encoding.y.scale'
      expect(
        found({
          type: 'QuantitativeTrack',
          adapter: { type: 'BigWigAdapter', uri: 'x.bw' },
          displays: [{ type: 'LinearWiggleDisplay', encoding }],
        }),
      ).toEqual([
        `domain-ends ${at}.domainMax`,
        `domain-quantile ${at}.fenceQuantile`,
      ])
      expect(
        found({
          type: 'FeatureTrack',
          adapter: { type: 'BedTabixAdapter', uri: 'x.bed.gz' },
          displays: [
            {
              type: 'LinearMarkDisplay',
              marks: [{ mark: 'bar', encoding: { y: 'score' } }],
              encoding,
            },
          ],
        }),
      ).toEqual([
        `domain-ends ${at}.domainMax`,
        `domain-quantile ${at}.fenceQuantile`,
      ])
      const coverage = 'tracks[0].displays[0].coverage.encoding.y.scale'
      expect(
        found({
          type: 'AlignmentsTrack',
          adapter: { type: 'BamAdapter', uri: 'x.bam' },
          displays: [
            {
              type: 'LinearAlignmentsDisplay',
              coverage: {
                encoding: {
                  y: {
                    scale: { domainMin: 10, domainMax: 1, fenceQuantile: 99 },
                  },
                },
              },
            },
          ],
        }),
      ).toEqual([
        `domain-ends ${coverage}.domainMax`,
        `domain-quantile ${coverage}.fenceQuantile`,
      ])
    })

    it('checks scale.names and scale.domainQuantile as the display does', () => {
      expect(
        found(
          display('LinearAlignmentsDisplay', {
            field: 'tags.XS',
            scale: { type: 'linear', domainQuantile: 99 },
          }),
        ),
      ).toEqual([`domain-quantile ${where}.scale.domainQuantile`])
      expect(
        found(
          display('LinearAlignmentsDisplay', {
            field: 'strand',
            scale: { names: ['+', '-', '?'] },
          }),
        ),
      ).toEqual([`names-domain ${where}.scale.names`])
      expect(
        found(
          display('LinearAlignmentsDisplay', {
            field: 'strand',
            scale: { names: ['+', '-'] },
          }),
        ),
      ).toEqual([])
      expect(
        found(
          display('LinearAlignmentsDisplay', {
            field: 'insertSizeAndOrientation',
            scale: { names: ['Short', 'Ok', 'Long'] },
          }),
        ),
      ).toEqual([])
    })

    it('reads no slot the color object does not declare', () => {
      expect(
        found({
          type: 'QuantitativeTrack',
          adapter: { type: 'BigWigAdapter', uri: 'x.bw' },
          ...display('LinearWiggleDisplay', {
            scale: { type: 'linear', domainMin: 10, domainMax: 1 },
          }),
        }),
      ).toEqual([])
    })
  })

  // Stale but working, so a warning — and scoped to the display type the
  // migration actually covers, since `colorBySetting` is lifted for the
  // alignments display and means nothing on a LinearBasicDisplay.
  it('warns rather than errors on a key a session migration still lifts', () => {
    const config = sessionDisplay({
      type: 'LinearAlignmentsDisplay',
      configuration: 'sample_bam-LinearAlignmentsDisplay',
      colorBySetting: { type: 'modifications' },
    })
    expect(errorsOf(config)).toEqual([])
    expect(warningsOf(config)[0]?.message).toContain('legacy display-instance')
  })

  // Each one opens in the app: the validator reads what the app's own lift or
  // drop does to it off the manifest.
  describe('a v4.3.0 spelling the app lifts or drops outside a retired map', () => {
    const at = (problems: { where: string; message: string }[]) =>
      problems.map(p => `${p.where}: ${p.message}`)

    it('says the meta file and track list v4 wrote into a search index are never read, and leaves the id text-index still writes for v4 hosts', () => {
      const config = {
        ...baseConfig(),
        aggregateTextSearchAdapters: [
          {
            type: 'TrixTextSearchAdapter',
            textSearchAdapterId: 'hg38-index',
            ixLocation: { uri: 'trix/hg38.ix' },
            ixxLocation: { uri: 'trix/hg38.ixx' },
            metaFilePath: { uri: 'trix/hg38_meta.json' },
            tracks: ['sample_bam'],
            assemblyNames: ['hg38'],
          },
        ],
      }
      expect(errorsOf(config)).toEqual([])
      expect(warningsOf(config).map(p => p.where)).toEqual([
        'aggregateTextSearchAdapters[0].metaFilePath',
        'aggregateTextSearchAdapters[0].tracks',
      ])
      for (const { message } of warningsOf(config)) {
        expect(message).toContain('never read')
      }
    })

    it("warns on the multi-sample display's minorAlleleFrequencyFilter, which its preprocessor lifts into filter", () => {
      const config = baseConfig()
      config.tracks[0] = {
        type: 'VariantTrack',
        trackId: 'cohort',
        name: 'Cohort',
        assemblyNames: ['hg38'],
        adapter: { type: 'VcfTabixAdapter', uri: 'cohort.vcf.gz' },
        // @ts-expect-error the base config's track carries no displays
        displays: [
          {
            type: 'MultiLinearVariantDisplay',
            displayId: 'cohort-multi',
            minorAlleleFrequencyFilter: 0.1,
          },
        ],
      }
      config.defaultSession.views = []
      expect(errorsOf(config)).toEqual([])
      expect(at(warningsOf(config))).toEqual([
        'tracks[0].displays[0].minorAlleleFrequencyFilter: "minorAlleleFrequencyFilter" is a legacy key that a migration rewrites into "filter" — the config loads, but check the settings inside it landed',
      ])
    })

    it("says a reference sequence track's GC content display is dropped whole", () => {
      const config = baseConfig()
      Object.assign(config.assemblies[0]!.sequence, {
        displays: [
          { type: 'LinearReferenceSequenceDisplay' },
          { type: 'LinearGCContentDisplay', windowSize: 10, windowDelta: 10 },
        ],
      })
      expect(errorsOf(config)).toEqual([])
      expect(at(warningsOf(config))).toEqual([
        'assemblies[0].sequence.displays[1].type: a ReferenceSequenceTrack drops its "LinearGCContentDisplay" display when the config loads, so the entry is never read. The config loads, and the entry can be deleted',
      ])
    })

    it("warns on a synteny view's built tracks written on the view, which it moves into levels", () => {
      const config = baseConfig()
      const built = {
        type: 'SyntenyTrack',
        configuration: 'aln',
        displays: [
          {
            type: 'LinearSyntenyDisplay',
            configuration: 'aln-LinearSyntenyDisplay',
          },
        ],
      }
      config.defaultSession.views = [
        { type: 'LinearSyntenyView', tracks: [built] },
        { type: 'LinearSyntenyView', levels: [{ tracks: [built] }] },
        { type: 'LinearGenomeView', tracks: [built] },
      ]
      expect(errorsOf(config)).toEqual([])
      expect(at(warningsOf(config))).toEqual([
        'defaultSession.views[0].tracks: built track snapshots on the view\'s own "tracks" are a legacy layout the view moves to "levels[0].tracks" — the session loads, but write them there',
      ])
    })
  })

  it('notes that plugin-registered types cannot be checked', () => {
    const config = { ...baseConfig(), plugins: [{ name: 'X', umdUrl: 'x.js' }] }
    expect(validateConfig(config).notes[0]).toContain('plugin(s)')
  })

  // demos/apollo3: a root configuration slot the plugin registers, and a track
  // it creates at runtime that the session opens
  describe('what only a plugin could supply', () => {
    const withPluginThings = () => {
      const config = baseConfig()
      return {
        ...config,
        configuration: { ApolloPlugin: { ontologies: [] } },
        defaultSession: {
          ...config.defaultSession,
          views: [
            {
              ...config.defaultSession.views[0],
              tracks: ['sample_bam', 'apollo_track_hg38'],
            },
          ],
        },
      }
    }

    it('is an error in a config declaring no plugin', () => {
      expect(errorsOf(withPluginThings()).map(e => e.where)).toEqual([
        'configuration.ApolloPlugin',
        'defaultSession.views[0].tracks[1]',
      ])
    })

    it('is a warning beside a declared plugin', () => {
      const config = {
        ...withPluginThings(),
        plugins: [{ name: 'Apollo', url: 'apollo.js' }],
      }
      expect(errorsOf(config)).toEqual([])
      expect(warningsOf(config).map(w => w.where)).toEqual([
        'configuration.ApolloPlugin',
        'defaultSession.views[0].tracks[1]',
      ])
    })

    it("takes a top-level key beside a declared plugin as that plugin's", () => {
      const msa = { datasets: [] }
      expect(errorsOf({ ...baseConfig(), msa }).map(e => e.where)).toEqual([
        'msa',
      ])
      const config = {
        ...baseConfig(),
        msa,
        plugins: [{ name: 'MsaView', esmUrl: 'msaview.js' }],
      }
      expect(errorsOf(config)).toEqual([])
      expect(warningsOf(config).map(w => w.where)).toEqual(['msa'])
    })

    it('still reports a misspelled top-level key beside a declared plugin', () => {
      const { assemblies, ...rest } = baseConfig()
      const config = {
        ...rest,
        assemblys: assemblies,
        plugins: [{ name: 'MsaView', esmUrl: 'msaview.js' }],
      }
      expect(warningsOf(config).map(w => w.where)).not.toContain('assemblys')
      expect(errorsOf(config).length).toBeGreaterThan(0)
    })

    it('still reports a configuration slot written at the top level', () => {
      const config = {
        ...baseConfig(),
        theme: { palette: {} },
        plugins: [{ name: 'MsaView', esmUrl: 'msaview.js' }],
      }
      expect(errorsOf(config).map(e => e.where)).toContain('theme')
      expect(warningsOf(config).map(w => w.where)).not.toContain('theme')
    })

    it('still checks the root slots core does declare', () => {
      const config = {
        ...withPluginThings(),
        configuration: { ApolloPlugin: {}, analytics: { enabled: 'yes' } },
        plugins: [{ name: 'Apollo', url: 'apollo.js' }],
      }
      expect(errorsOf(config).map(e => e.where)).toEqual([
        'configuration.analytics.enabled',
      ])
    })
  })

  describe('what a session declares for itself', () => {
    const sessionWith = (extra: Record<string, unknown>) => ({
      name: 'mine',
      sessionAssemblies: [
        {
          name: 'extra',
          sequence: {
            type: 'ReferenceSequenceTrack',
            trackId: 'extra-ref',
            adapter: { type: 'BgzipFastaAdapter', uri: 'extra.fa.gz' },
          },
        },
      ],
      sessionTracks: [
        {
          type: 'FeatureTrack',
          trackId: 'mine',
          name: 'Mine',
          assemblyNames: ['extra'],
          adapter: { type: 'Gff3TabixAdapter', uri: 'mine.gff3.gz' },
        },
      ],
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'extra',
          tracks: ['mine'],
        },
      ],
      ...extra,
    })

    it('registers its assemblies and tracks for its own views', () => {
      const config = { ...baseConfig(), defaultSession: sessionWith({}) }
      expect(errorsOf(config)).toEqual([])
    })

    it('registers its assemblies sequence tracks', () => {
      const config = {
        ...baseConfig(),
        defaultSession: sessionWith({
          views: [
            {
              type: 'LinearGenomeView',
              assembly: 'extra',
              tracks: ['mine', 'extra-ref'],
            },
          ],
        }),
      }
      expect(errorsOf(config)).toEqual([])
    })

    it('registers temporaryAssemblies and assembly aliases too', () => {
      const [assembly] = sessionWith({}).sessionAssemblies
      const config = {
        ...baseConfig(),
        defaultSession: sessionWith({
          sessionAssemblies: undefined,
          temporaryAssemblies: [{ ...assembly, aliases: ['alias'] }],
          views: [
            { type: 'LinearGenomeView', assembly: 'alias', tracks: ['mine'] },
          ],
        }),
      }
      expect(errorsOf(config)).toEqual([])
    })

    it('checks its tracks under the session', () => {
      const config = {
        ...baseConfig(),
        defaultSession: sessionWith({
          sessionTracks: [
            {
              type: 'FeatureTrack',
              trackId: 'mine',
              assemblyNames: ['nowhere'],
              adapter: { type: 'Gff3TabixAdapter', uri: 'mine.gff3.gz' },
            },
          ],
        }),
      }
      expect(errorsOf(config).map(e => e.where)).toEqual([
        'defaultSession.sessionTracks[0].assemblyNames',
      ])
    })

    it('asks a track written as its file for the assembly the app does not guess', () => {
      const config = {
        ...baseConfig(),
        tracks: [{ trackId: 'loose', uri: 'x.bam' }],
        defaultSession: {
          name: 's',
          sessionTracks: [{ trackId: 'mine', uri: 'y.bam' }],
        },
      }
      expect(errorsOf(config).map(e => e.where)).toEqual([
        'defaultSession.sessionTracks[0].assemblyNames',
      ])
    })

    it('knows its tracks by their aliases', () => {
      const session = sessionWith({
        views: [
          { type: 'LinearGenomeView', assembly: 'extra', tracks: ['old'] },
        ],
      })
      const [mine] = session.sessionTracks
      const config = {
        ...baseConfig(),
        defaultSession: {
          ...session,
          sessionTracks: [{ ...mine, aliases: ['old'] }],
        },
      }
      expect(errorsOf(config)).toEqual([])
    })

    it('takes a session track repeating a config trackId as an edit, and two of one id as a duplicate', () => {
      const base = baseConfig()
      const edited = { ...base.tracks[0], aliases: ['old'] }
      const { trackId } = edited
      const configWith = (sessionTracks: unknown[]) => ({
        ...base,
        tracks: [edited],
        defaultSession: {
          name: 's',
          sessionTracks,
          views: [{ type: 'LinearGenomeView', tracks: [trackId] }],
        },
      })
      expect(errorsOf(configWith([{ ...edited, name: 'Mine' }]))).toEqual([])
      expect(errorsOf(configWith([]))).toEqual([])
      expect(errorsOf(configWith([edited, edited])).map(e => e.where)).toEqual([
        'defaultSession.sessionTracks[1].trackId',
      ])
    })

    it('keeps one session from seeing the next one tracks', () => {
      const config = {
        ...baseConfig(),
        preConfiguredSessions: [
          sessionWith({}),
          { ...sessionWith({}), sessionTracks: [], sessionAssemblies: [] },
        ],
      }
      expect(errorsOf(config).map(e => e.where)).toEqual([
        'preConfiguredSessions[1].views[0].assembly',
        'preConfiguredSessions[1].views[0].tracks[0]',
      ])
    })
  })

  it('warns on a type named after an Object.prototype member rather than crashing', () => {
    const base = baseConfig()
    const config = {
      ...base,
      tracks: base.tracks.map(t => ({ ...t, type: 'constructor' })),
    }
    expect(
      warningsOf(config).some(w => w.message.includes('"constructor"')),
    ).toBe(true)
  })

  it('checks the displayDefaults keys of a track written as only a uri', () => {
    const track = (displayDefaults: Record<string, unknown>) => ({
      ...baseConfig(),
      tracks: [
        ...baseConfig().tracks,
        {
          trackId: 'v',
          uri: 'x.vcf.gz',
          assemblyNames: ['hg38'],
          displayDefaults,
        },
      ],
    })
    expect(errorsOf(track({ facet: 'population' }))).toEqual([])
    expect(errorsOf(track({ facett: 'population' }))).toMatchObject([
      {
        level: 'error',
        where: 'tracks[1].displayDefaults.facett',
        message:
          'no display of this track declares "facett" — did you mean "facet"?',
      },
    ])
  })

  it('reports a defaults key two displays read differently once per rule', () => {
    const config = {
      ...baseConfig(),
      tracks: [
        {
          type: 'FeatureTrack',
          trackId: 'genes',
          assemblyNames: ['hg38'],
          adapter: { type: 'BedTabixAdapter', uri: 'genes.bed.gz' },
          displayDefaults: {
            encoding: {
              color: {
                field: 'score',
                scale: { domain: [1], names: ['x', 'y', 'z'] },
              },
            },
          },
        },
      ],
    }
    expect(
      validateConfig(config)
        .problems.filter(p => p.rule === 'names-domain')
        .map(p => p.where),
    ).toEqual(['tracks[0].displayDefaults.encoding.color.scale.names'])
  })

  it('checks every preConfiguredSessions entry, under its own path', () => {
    const config = {
      ...baseConfig(),
      preConfiguredSessions: [
        baseConfig().defaultSession,
        {
          name: 'bad',
          views: [
            { type: 'LinearGenomeView', assembly: 'hg38', tracks: ['nope'] },
          ],
        },
      ],
    }
    expect(errorsOf(config).map(e => e.where)).toEqual([
      'preConfiguredSessions[1].views[0].tracks[0]',
    ])
  })

  it('checks the references of a synteny row written without a type', () => {
    const config = baseConfig()
    config.defaultSession.views = [
      {
        type: 'LinearSyntenyView',
        views: [{ assembly: 'hg19x', tracks: ['nope'] }],
      },
    ]
    expect(errorsOf(config).map(e => e.where)).toEqual([
      'defaultSession.views[0].views[0].assembly',
      'defaultSession.views[0].views[0].tracks[0]',
    ])
  })

  it('keeps the level and the position of a synteny track in its path', () => {
    const config = baseConfig()
    config.defaultSession.views = [
      {
        type: 'LinearSyntenyView',
        tracks: [['sample_bam'], ['sample_bam', 'nope']],
      },
    ]
    expect(errorsOf(config).map(e => e.where)).toEqual([
      'defaultSession.views[0].tracks[1][1]',
    ])
  })

  it('checks the types of internetAccounts', () => {
    const config = {
      ...baseConfig(),
      internetAccounts: [
        { type: 'NopeInternetAccount', internetAccountId: 'x' },
      ],
    }
    expect(warningsOf(config).map(w => w.where)).toEqual([
      'internetAccounts[0].type',
    ])
  })

  it('takes the sequence trackId an assembly writes over the derived one', () => {
    const config = baseConfig()
    config.defaultSession.views = [
      {
        type: 'LinearGenomeView',
        assembly: 'hg38',
        tracks: ['hg38-ref', 'hg38-ReferenceSequenceTrack'],
      },
    ]
    expect(errorsOf(config).map(e => e.where)).toEqual([
      'defaultSession.views[0].tracks[1]',
    ])
  })

  it('takes the derived sequence trackId when none is written', () => {
    const config = baseConfig()
    delete (config.assemblies[0]!.sequence as Record<string, unknown>).trackId
    config.defaultSession.views = [
      {
        type: 'LinearGenomeView',
        assembly: 'hg38',
        tracks: ['hg38-ReferenceSequenceTrack'],
      },
    ]
    expect(errorsOf(config)).toEqual([])
  })

  it('does not read a singular "assembly" as the assemblies', () => {
    const { assemblies, ...rest } = baseConfig()
    expect(
      errorsOf({ ...rest, assembly: assemblies[0] }).map(e => e.where),
    ).toContain('assemblies')
  })

  it('warns on a flag field tested by anything but a boolean equal', () => {
    const config = baseConfig()
    Object.assign(config.tracks[0]!, {
      displayDefaults: { filter: [{ field: 'flags.DUP', equal: 0 }] },
    })
    expect(warningsOf(config).map(p => p.message)).toEqual([
      'flags.DUP takes true or false, not {"field":"flags.DUP","equal":0}',
    ])
  })

  it('reports a config with no assemblies', () => {
    expect(errorsOf({ tracks: [] }).map(e => e.where)).toContain('assemblies')
  })

  it('reports a non-object config rather than throwing', () => {
    expect(errorsOf('not a config')).toHaveLength(1)
  })
})
