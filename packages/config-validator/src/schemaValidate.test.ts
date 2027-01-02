/**
 * @jest-environment node
 */
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

import { isLooseTrackConfig } from '@jbrowse/add-track-core'
import { Ajv2020 } from 'ajv/dist/2020.js'

import { configManifest } from './configManifest.generated.ts'
import { configJsonSchema } from './configSchema.generated.ts'
import {
  configSchemaUrl,
  coreSchemaValidator,
  schemaProblems,
} from './schemaValidate.ts'

const { hasDeclaredShape } = coreSchemaValidator

const REPO_ROOT = path.resolve(__dirname, '../../..')

// A config with nothing wrong with it, cloned and broken per-test. Uses the
// `uri` shorthand deliberately: an adapter written that way never mentions the
// `bamLocation` slot it expands to, and reporting it would be the schema's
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
    ] as Record<string, unknown>[],
    tracks: [
      {
        type: 'AlignmentsTrack',
        trackId: 'sample_bam',
        name: 'Sample',
        assemblyNames: ['hg38'],
        adapter: { type: 'BamAdapter', uri: 'sample.bam' } as Record<
          string,
          unknown
        >,
        displays: [] as Record<string, unknown>[],
      } as Record<string, unknown>,
    ],
    defaultSession: {
      name: 'demo',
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

const whereOf = (config: unknown) => schemaProblems(config).map(p => p.where)

// A LinearMarkDisplay of these marks, beside the base config's own track.
function problemsOfMarks(marks: unknown[]) {
  const config = baseConfig()
  config.tracks.push({
    type: 'FeatureTrack',
    trackId: 'scores',
    assemblyNames: ['hg38'],
    adapter: { type: 'BedTabixAdapter', uri: 'scores.bed.gz' },
    displays: [{ type: 'LinearMarkDisplay', marks }],
  })
  return schemaProblems(config).map(p => ({
    where: p.where,
    message: p.message,
  }))
}

// every config under a directory: `config.json` and its `config_*.json`
// siblings, which the no-config landing page links among them, less the
// deliberately broken fixtures and a config whose plugins register types the
// schema never saw
function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      return walk(file)
    }
    if (!/^config(?!_broken)[^/]*\.json$/.test(entry.name)) {
      return []
    }
    const config: unknown = JSON.parse(readFileSync(file, 'utf8'))
    return typeof config === 'object' && config !== null && 'plugins' in config
      ? []
      : [file]
  })
}

describe('the schema', () => {
  it('is served at the URL the fences carry', () => {
    expect(configSchemaUrl).toBe(
      'https://jbrowse.org/jb2/schema/v5/config.json',
    )
    expect(configJsonSchema.$id).toBe(configSchemaUrl)
    expect(
      JSON.parse(
        readFileSync(
          path.join(REPO_ROOT, 'website/static/schema/v5/config.json'),
          'utf8',
        ),
      ),
    ).toEqual(configJsonSchema)
  })

  it('is a valid draft 2020-12 schema', () => {
    const ajv = new Ajv2020({ strict: true, strictRequired: false })
    ajv.addVocabulary([
      'x-requirement',
      'x-closed',
      'x-meaning',
      'errorMessage',
    ])
    expect(ajv.validateSchema(configJsonSchema)).toBe(true)
    expect(() => ajv.compile(configJsonSchema)).not.toThrow()
  })

  // A default the schema refuses means `jbrowse validate` rejects a config
  // that writes the slot's own default out, as `outlineColor: ""` once was.
  it('admits every default it states', () => {
    const ajv = new Ajv2020({ strict: false, validateSchema: false })
    ajv.addSchema(configJsonSchema)
    const id = configJsonSchema.$id as string
    const refused: string[] = []
    function walk(node: unknown, pointer: string) {
      if (typeof node !== 'object' || node === null) {
        return
      }
      if (!Array.isArray(node) && 'default' in node) {
        const validate = ajv.getSchema(`${id}#${pointer}`)!
        if (!validate(node.default)) {
          refused.push(`${pointer}: ${JSON.stringify(node.default)}`)
        }
      }
      for (const [key, value] of Object.entries(node)) {
        walk(
          value,
          `${pointer}/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`,
        )
      }
    }
    walk(configJsonSchema, '')
    expect(refused).toEqual([])
  })

  it('accepts a valid config', () => {
    expect(schemaProblems(baseConfig())).toEqual([])
  })

  // The whole reason the validator exists: MST drops undeclared keys without a
  // word, so this is the one class of error nothing else in the stack reports.
  it('reports a misspelt slot, with a suggestion off the schema', () => {
    const config = baseConfig()
    config.tracks[0]!.adapter = {
      type: 'BamAdapter',
      bamLocatoin: { uri: 'x' },
    }
    const [error] = schemaProblems(config)
    expect(error?.where).toBe('tracks[0].adapter.bamLocatoin')
    expect(error?.message).toContain('did you mean "bamLocation"')
  })

  it('suggests no legacy key for a misspelt slot', () => {
    const config = baseConfig()
    config.tracks[0]!.displays = [
      {
        type: 'LinearAlignmentsDisplay',
        featureHeigth: 3,
      },
    ]
    const [error] = schemaProblems(config)
    expect(error?.where).toContain('featureHeigth')
    expect(error?.message).not.toContain('"featureHeight"')
  })

  it('says a display warns and loads without an undeclared slot', () => {
    const config = baseConfig()
    config.tracks[0]!.displays = [
      { type: 'LinearAlignmentsDisplay', scoreField: 'score' },
    ]
    const [error] = schemaProblems(config)
    expect(error?.where).toBe('tracks[0].displays[0].scoreField')
    expect(error?.message).toMatch(
      /^unknown slot "scoreField" — LinearAlignmentsDisplay takes .*warns on the console and loads without it/,
    )
  })

  it('reports a wrong slot type', () => {
    const config = baseConfig()
    config.tracks[0]!.displays = [
      { type: 'LinearAlignmentsDisplay', height: 'tall' },
    ]
    const [error] = schemaProblems(config)
    expect(error?.where).toBe('tracks[0].displays[0].height')
    expect(error?.message).toMatch(
      /^expected a number, got "tall" — Starting height in pixels for the bands together/,
    )
  })

  it('reports a field name written where a color goes', () => {
    const config = baseConfig()
    config.tracks[0]!.displays = [
      {
        type: 'LinearBasicDisplay',
        utrs: { encoding: { color: { value: 'biotype' } } },
      },
    ]
    const [error] = schemaProblems(config)
    expect(error?.where).toBe('tracks[0].displays[0].utrs.encoding.color.value')
    expect(error?.message).toBe(
      'expected a CSS color (a name like "red", "#rrggbb", "rgb()" or "hsl()") or a "jexl:" expression, got "biotype"',
    )
  })

  it.each([
    'Red',
    '#ff000080',
    'rgba(255, 0, 0, 0.5)',
    'hsl(120,100%,50%)',
    'RGB(1,2,3)',
    'rgb(0 0 255 / 50%)',
    'rgb(none 0 255)',
    'hsl(1.5turn 50% 50% / .5)',
    'COLOR(Display-P3 1 0 0)',
    'color(srgb 1 0 0 / 0.5)',
    'oklch(0.7 0.1 -2e1)',
  ])('accepts the color %s', color => {
    const config = baseConfig()
    config.tracks[0]!.displays = [
      {
        type: 'LinearBasicDisplay',
        utrs: { encoding: { color: { value: color } } },
      },
    ]
    expect(schemaProblems(config)).toEqual([])
  })

  it.each(['', '255,0,0', ' 0 , 128 , 255 '])(
    'accepts the UTR color %j',
    color => {
      const config = baseConfig()
      config.tracks[0]!.displays = [
        {
          type: 'LinearBasicDisplay',
          utrs: { encoding: { color: { value: color } } },
        },
      ]
      expect(schemaProblems(config)).toEqual([])
    },
  )

  // each of these fails the slot's own check, so the track would not load
  it.each([
    'rgb()',
    'hsl(  )',
    '999,0,0',
    '256,0,0',
    ' ',
    'rgb(1)',
    'rgb(1,2)',
    'rgb(1,2,3,4,5,6)',
    'rgb(a,b,1)',
    'rgb(red,green,1)',
    'color(foo 1 2 3)',
    'color(srgb 1 2)',
    'foo(1,2,3)',
  ])('refuses the color %j', color => {
    const config = baseConfig()
    config.tracks[0]!.displays = [
      {
        type: 'LinearBasicDisplay',
        utrs: { encoding: { color: { value: color } } },
      },
    ]
    expect(schemaProblems(config).map(p => p.where)).toEqual([
      'tracks[0].displays[0].utrs.encoding.color.value',
    ])
  })

  // ADR-146: a config member's `null` is its reset, at any depth
  it('accepts null as a slot or sub-schema reset', () => {
    const config = baseConfig()
    config.tracks[0]!.displays = [
      {
        type: 'LinearBasicDisplay',
        utrs: { encoding: { color: { value: null } } },
        height: null,
      },
      { type: 'LinearAlignmentsDisplay', encoding: { color: null } },
      {
        type: 'LinearWiggleDisplay',
        encoding: { y: { scale: { domainMin: null } } },
      },
    ]
    expect(schemaProblems(config)).toEqual([])
  })

  it('checks a shorthand string as the slot it lifts into', () => {
    const config = baseConfig()
    config.tracks[0]!.displays = [
      {
        type: 'LinearAlignmentsDisplay',
        pileup: { bases: { show: true, encoding: { color: 'methylation' } } },
      },
    ]
    const [error] = schemaProblems(config)
    expect(error?.where).toBe(
      'tracks[0].displays[0].pileup.bases.encoding.color',
    )
    expect(error?.message).toBe(
      'expected one of "baseQuality", "base", "modifications", "bisulfite", got "methylation"',
    )
    config.tracks[0]!.displays = [
      {
        type: 'LinearAlignmentsDisplay',
        pileup: { bases: { show: true, encoding: { color: 'modifications' } } },
      },
    ]
    expect(schemaProblems(config)).toEqual([])
  })

  it('refuses a color written where a color channel takes its field, as the display does', () => {
    const config = baseConfig()
    const withColor = (color: unknown) => {
      config.tracks[0] = {
        ...config.tracks[0]!,
        type: 'FeatureTrack',
        adapter: { type: 'Gff3TabixAdapter', uri: 'g.gff.gz' },
        displays: [{ type: 'LinearBasicDisplay', encoding: { color } }],
      }
      return schemaProblems(config)
    }
    const message =
      'is a color, and a bare string is the field. To paint every feature it, write { "value": <the color> }'
    expect(withColor('red')).toMatchObject([
      {
        where: 'tracks[0].displays[0].encoding.color',
        message: `"red" ${message}`,
        level: 'error',
      },
    ])
    expect(withColor({ field: '255,0,0' })).toMatchObject([
      {
        where: 'tracks[0].displays[0].encoding.color.field',
        message: `"255,0,0" ${message}`,
        level: 'error',
      },
    ])
    expect(withColor('type')).toEqual([])
    expect(withColor({ value: 'red' })).toEqual([])
    expect(withColor("jexl:get(feature,'type')")).toEqual([])
  })

  it('refuses a jexl: callback where a slot declares no callback args', () => {
    const config = baseConfig()
    config.tracks[0]!.name = 'jexl:feature.name'
    config.tracks[0]!.displays = [
      { type: 'LinearAlignmentsDisplay', height: 'jexl:100 + 50' },
    ]
    const refusal = (value: string) =>
      `takes no "jexl:" callback, and ${JSON.stringify(value)} is one: a slot that takes a callback lists its callback args in the config docs`
    expect(schemaProblems(config)).toEqual([
      {
        level: 'error',
        where: 'tracks[0].name',
        message: refusal('jexl:feature.name'),
      },
      {
        level: 'error',
        where: 'tracks[0].displays[0].height',
        message: refusal('jexl:100 + 50'),
      },
    ])
  })

  it('accepts a jexl: expression in a featureField', () => {
    const config = baseConfig()
    config.tracks[0]!.displays = [
      {
        type: 'LinearAlignmentsDisplay',
        facet: { field: "jexl:get(feature,'template_length') > 500" },
      },
    ]
    expect(schemaProblems(config)).toEqual([])
  })

  it('accepts anything in a frozen slot', () => {
    const config = baseConfig()
    config.tracks[0]!.metadata = 'a string where an object is usual'
    expect(schemaProblems(config)).toEqual([])
  })

  it('accepts a retired preset and refuses a bad value in its successor', () => {
    const config = baseConfig()
    config.tracks[0] = {
      ...config.tracks[0]!,
      type: 'FeatureTrack',
      adapter: { type: 'Gff3TabixAdapter', uri: 'g.gff.gz' },
      displays: [{ type: 'LinearBasicDisplay', displayMode: 'collapse' }],
    }
    expect(schemaProblems(config)).toEqual([])
    config.tracks[0].displays = [
      { type: 'LinearBasicDisplay', compactness: 'sometimes' },
    ]
    expect(whereOf(config)).toEqual(['tracks[0].displays[0].compactness'])
  })

  // Configs the app loads and rewrites, which the schema has to admit too: a
  // retired type's `migrate` never runs as the schema's preprocessor, so its
  // `values` declare what the probe cannot find.
  it('accepts a rendering value the retired multi-wiggle fold rewrites', () => {
    const config = baseConfig()
    config.tracks[0] = {
      ...config.tracks[0]!,
      type: 'MultiQuantitativeTrack',
      adapter: { type: 'MultiWiggleAdapter', bigWigs: ['a.bw', 'b.bw'] },
      displays: [
        { type: 'MultiLinearWiggleDisplay', defaultRendering: 'multirowxy' },
      ],
    }
    expect(schemaProblems(config)).toEqual([])
  })

  it("accepts a legacy key a display's schema retires", () => {
    const alignments = baseConfig()
    alignments.tracks[0]!.displays = [
      { type: 'LinearAlignmentsDisplay', colorBy: { type: 'strand' } },
    ]
    expect(schemaProblems(alignments)).toEqual([])
  })

  it('accepts the margin a v4 session carries', () => {
    const config = baseConfig()
    Object.assign(config.defaultSession, { margin: 0 })
    expect(schemaProblems(config)).toEqual([])
  })

  it('accepts the useWorkspaces a v4 session carries', () => {
    const config = baseConfig()
    Object.assign(config.defaultSession, { useWorkspaces: false })
    expect(schemaProblems(config)).toEqual([])
  })

  it('accepts the sequenceAdapter a pre-v4 CRAM config carries', () => {
    const config = baseConfig()
    config.tracks[0]!.adapter = {
      type: 'CramAdapter',
      uri: 'sample.cram',
      sequenceAdapter: { type: 'IndexedFastaAdapter', uri: 'hg38.fa' },
    }
    expect(schemaProblems(config)).toEqual([])
  })

  it('says a sequenceAdapter on an adapter that never took one comes from the assembly', () => {
    const config = baseConfig()
    config.tracks[0]!.adapter = {
      type: 'BigWigAdapter',
      uri: 'sample.bw',
      sequenceAdapter: { type: 'IndexedFastaAdapter', uri: 'hg38.fa' },
    }
    const [error] = schemaProblems(config)
    expect(error?.where).toBe('tracks[0].adapter.sequenceAdapter')
    expect(error?.message).toContain('takes the sequence from the assembly')
    expect(error?.message).not.toContain('did you mean')
  })

  it('says nothing about a _comment key', () => {
    const config = baseConfig()
    config.tracks[0]!._comment_assemblyNames = 'hg19 was here'
    expect(schemaProblems(config)).toEqual([])
  })

  it('accepts the uri shorthand and its csi modifier', () => {
    const config = baseConfig()
    config.tracks[0]!.adapter = { type: 'BamAdapter', uri: 'x.bam', csi: true }
    expect(schemaProblems(config)).toEqual([])
  })

  it('accepts a loose { trackId, uri } track and checks the keys beside it', () => {
    const config = baseConfig()
    config.tracks[0] = { trackId: 'sample_bam', uri: 'sample.bam' }
    expect(schemaProblems(config)).toEqual([])
    config.tracks[0] = {
      type: 'AlignmentsTrack',
      trackId: 'sample_bam',
      uri: 'sample.bam',
      index: 'sample.bam.csi',
      assemblyNames: ['hg38'],
      catgory: ['x'],
    }
    expect(whereOf(config)).toEqual(['tracks[0].catgory'])
  })

  it('requires an adapter or a uri on a typed track', () => {
    const config = baseConfig()
    delete config.tracks[0]!.adapter
    const [error] = schemaProblems(config)
    expect(error?.where).toBe('tracks[0]')
    expect(error?.message).toContain('"adapter"')
    expect(error?.message).toContain('"uri"')
  })

  it('recurses into an adapter sub-schema', () => {
    const config = baseConfig()
    config.tracks[0]!.adapter = {
      type: 'BamAdapter',
      uri: 'sample.bam',
      index: { locatoin: { uri: 'sample.bam.bai' } },
    }
    expect(whereOf(config)).toEqual(['tracks[0].adapter.index.locatoin'])
  })

  it('recurses into each entry of an array of sub-schemas', () => {
    const config = baseConfig()
    config.tracks.push({
      type: 'FeatureTrack',
      trackId: 'scores',
      assemblyNames: ['hg38'],
      adapter: { type: 'BedTabixAdapter', uri: 'scores.bed.gz' },
      displays: [
        {
          type: 'LinearMarkDisplay',
          marks: [
            { mark: 'bar', encoding: { y: 'score' } },
            { mark: 'point', encoding: { y: 'score', colour: 'red' } },
          ],
        },
      ],
    })
    expect(whereOf(config)).toEqual([
      'tracks[1].displays[0].marks[1].encoding.colour',
    ])
  })

  it('leaves a bar naming no y to the rule list, which reads its steps', () => {
    expect(
      problemsOfMarks([{ mark: 'bar', encoding: { x: 'start' } }]),
    ).toEqual([])
    const config = baseConfig()
    config.tracks[0]!.displayDefaults = { marks: [{ mark: 'bar' }] }
    expect(schemaProblems(config)).toEqual([])
  })

  it('tells a wrong key or type from an unmet requirement', () => {
    const pointer = '/$defs/LinearMarkDisplaySlots/properties/marks'
    expect(hasDeclaredShape([{ mark: 'bar' }], pointer)).toBe(true)
    expect(hasDeclaredShape([{ mark: 'bar', transform: 'x' }], pointer)).toBe(
      false,
    )
    expect(hasDeclaredShape([{ mark: 'bar', colour: 'red' }], pointer)).toBe(
      false,
    )
  })

  it('admits the file spellings a schema lifts', () => {
    expect(
      problemsOfMarks([
        {
          mark: 'bar',
          encoding: { y: 'depth', color: { value: 'red' } },
          transform: [{ type: 'coverage', as: 'depth' }],
        },
        {
          mark: 'rect',
          encoding: {
            color: {
              field: 'score',
              scale: {
                type: 'threshold',
                domain: [0, 10],
                range: ['white', 'red', 'black'],
              },
            },
          },
        },
      ]),
    ).toEqual([])
  })

  it('takes a y-less span, and a y naming a field', () => {
    expect(
      problemsOfMarks([{ mark: 'rect', encoding: { row: 'name' } }]),
    ).toEqual([])
    expect(problemsOfMarks([{ mark: 'rect' }])).toEqual([])
    expect(
      problemsOfMarks([{ mark: 'bar', encoding: { y: 'score' } }]),
    ).toEqual([])
    expect(
      problemsOfMarks([{ mark: 'point', encoding: { y: 'score' } }]),
    ).toEqual([])
  })

  it('checks displayDefaults against the track displays, not the track', () => {
    const config = baseConfig()
    config.tracks[0]!.displayDefaults = { height: 300 }
    expect(schemaProblems(config)).toEqual([])
    config.tracks[0]!.displayDefaults = { heigth: 300 }
    const [error] = schemaProblems(config)
    expect(error?.where).toBe('tracks[0].displayDefaults.heigth')
    expect(error?.message).toContain('did you mean "height"')
  })

  it("names a display's y scale by its config name, not its def's", () => {
    const config = baseConfig()
    config.tracks[0] = {
      type: 'QuantitativeTrack',
      trackId: 'signal',
      assemblyNames: ['hg38'],
      adapter: { type: 'BigWigAdapter', uri: 'signal.bw' },
      displays: [
        {
          type: 'LinearWiggleDisplay',
          encoding: { y: { scale: { domainMx: 5 } } },
        },
      ],
    }
    const [error] = schemaProblems(config)
    expect(error?.where).toBe('tracks[0].displays[0].encoding.y.scale.domainMx')
    expect(error?.message).toContain('YScale takes')
  })

  it('opens a track textSearch.adapter', () => {
    const config = baseConfig()
    config.tracks[0]!.textSearch = {
      adapter: {
        type: 'TrixTextSearchAdapter',
        ixLocaton: { uri: 'a.ix' },
      },
    }
    const [error] = schemaProblems(config)
    expect(error?.where).toBe('tracks[0].textSearch.adapter.ixLocaton')
    expect(error?.message).toContain('did you mean "ixLocation"')
  })

  it('accepts the uri shorthand a text search adapter expands', () => {
    const config = baseConfig()
    config.tracks[0]!.textSearch = {
      adapter: {
        type: 'TrixTextSearchAdapter',
        uri: 'trix/mytrack.ix',
        assemblyNames: ['hg38'],
      },
    }
    expect(schemaProblems(config)).toEqual([])
  })

  it('requires the id of a connection and an internet account', () => {
    const config = {
      ...baseConfig(),
      connections: [{ type: 'UCSCTrackHubConnection', uri: 'hub.txt' }],
      internetAccounts: [{ type: 'HTTPBasicInternetAccount', name: 'a' }],
    }
    const problems = schemaProblems(config)
    expect(problems.map(p => [p.where, p.level])).toEqual([
      ['internetAccounts[0]', 'error'],
      ['connections[0]', 'error'],
    ])
    expect(problems[0]!.message).toContain('internetAccountId')
    expect(problems[1]!.message).toContain('connectionId')
  })

  it.each([
    ['UCSCTrackHubConnection', 'https://x.org/hub.txt'],
    ['JB2TrackHubConnection', 'config.json'],
    ['JBrowse1Connection', 'https://x.org/data/'],
  ])('accepts the uri shorthand on a %s', (type, uri) => {
    const config = {
      ...baseConfig(),
      connections: [
        { type, connectionId: 'c', uri, baseUri: 'https://x.org/' },
      ],
    }
    expect(schemaProblems(config)).toEqual([])
  })

  it('opens aggregateTextSearchAdapters and connections', () => {
    const config = {
      ...baseConfig(),
      aggregateTextSearchAdapters: [
        {
          type: 'TrixTextSearchAdapter',
          ixxFilePth: { uri: 'a.ixx' },
        },
      ],
      connections: [
        {
          type: 'UCSCTrackHubConnection',
          connectionId: 'c',
          hubTxtLocaton: { uri: 'hub.txt' },
        },
      ],
    }
    expect(whereOf(config)).toEqual([
      'aggregateTextSearchAdapters[0].ixxFilePth',
      'connections[0].hubTxtLocaton',
    ])
  })

  it('checks a legacy type name against the type that absorbed it', () => {
    const config = baseConfig()
    config.tracks[0]!.displays = [
      { type: 'LinearPileupDisplay', encoding: { color: { field: 'strand' } } },
    ]
    expect(schemaProblems(config)).toEqual([])
    config.tracks[0]!.displays = [{ type: 'LinearPileupDisplay', bogus: 1 }]
    expect(whereOf(config)).toEqual(['tracks[0].displays[0].bogus'])
  })

  it("accepts any key on a display the track drops, and only that track's", () => {
    const config = baseConfig()
    const gc = { type: 'LinearGCContentDisplay', windowSize: 10 }
    const sequence = config.assemblies[0]!.sequence as Record<string, unknown>
    sequence.displays = [gc]
    expect(schemaProblems(config)).toEqual([])
    sequence.displays = []
    config.tracks[0]!.displays = [gc]
    expect(whereOf(config)).toEqual(['tracks[0].displays[0].windowSize'])
  })

  // An unknown type is loud on load (MST throws), and is often a plugin's, so
  // the schema lets it through with its keys unchecked.
  it('passes a type the core plugins do not register', () => {
    const config = baseConfig()
    config.tracks[0]!.adapter = { type: 'MyPluginAdapter', anything: 1 }
    expect(schemaProblems(config)).toEqual([])
  })

  it('reads a track category written as one string', () => {
    const config = baseConfig()
    Object.assign(config.tracks[0]!, { category: 'Genes' })
    expect(schemaProblems(config)).toEqual([])
  })

  it('reads an assembly written short', () => {
    const config = baseConfig()
    config.assemblies = [
      { name: 'hg38', uri: 'hg38.fa.gz', refNameAliases: { uri: 'aliases' } },
    ]
    expect(schemaProblems(config)).toEqual([])
    config.assemblies = [
      {
        name: 'hg38',
        uri: 'hg38.fa.gz',
        refNameAliases: 'aliases.txt',
        cytobands: 'cytoBand.txt',
        category: 'Human',
      },
    ]
    expect(schemaProblems(config)).toEqual([])
    config.assemblies = [{ name: 'hg38' }]
    expect(schemaProblems(config)[0]?.message).toContain('"sequence"')
  })

  // A display node inside a session is built by the display's STATE MODEL, so
  // the accepted keys are its MST props — not its config slots, which is the
  // trap: a slot name here reads as obviously right and is dropped in silence.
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

  it('reports a config slot written on a session display node', () => {
    const [error] = schemaProblems(
      sessionDisplay({
        type: 'LinearAlignmentsDisplay',
        configuration: 'sample_bam-LinearAlignmentsDisplay',
        facet: 'strand',
      }),
    )
    expect(error?.where).toBe(
      'defaultSession.views[0].tracks[0].displays[0].facet',
    )
    expect(error?.message).toContain('config slot, not a display property')
  })

  it('accepts a real display prop on a session display node', () => {
    expect(
      schemaProblems(
        sessionDisplay({
          type: 'LinearAlignmentsDisplay',
          configuration: 'sample_bam-LinearAlignmentsDisplay',
          heightPreConfig: 250,
        }),
      ),
    ).toEqual([])
  })

  it('suggests no legacy display prop for a misspelled session key', () => {
    const [error] = schemaProblems(
      sessionDisplay({ type: 'LinearAlignmentsDisplay', heightPreConfg: 1 }),
    )
    expect(error?.message).toContain('unknown display property')
    expect(error?.message).not.toContain('heightPreConfig')
    const [slot] = schemaProblems(
      sessionDisplay({ type: 'LinearBasicDisplay', transcriptTypez: [] }),
    )
    expect(slot?.message).not.toContain('transcriptTypes')
  })

  it('accepts a session display key a migration still lifts', () => {
    expect(
      schemaProblems(
        sessionDisplay({ type: 'LinearAlignmentsDisplay', colorBy: {} }),
      ),
    ).toEqual([])
    expect(
      whereOf(sessionDisplay({ type: 'LinearWiggleDisplay', colorBy: {} })),
    ).toEqual(['defaultSession.views[0].tracks[0].displays[0].colorBy'])
  })

  // v4.3.0 held colorBy, alpha and minAlignmentLength on each synteny display,
  // and links the genomes portal handed out hold colorBy on the view
  it('accepts the synteny settings an older session spells another way', () => {
    const config = baseConfig()
    config.defaultSession.views = [
      {
        type: 'LinearSyntenyView',
        colorBy: 'query',
        levels: [
          {
            tracks: [
              {
                type: 'SyntenyTrack',
                configuration: 'aln',
                displays: [
                  {
                    type: 'LinearSyntenyDisplay',
                    configuration: 'aln-LinearSyntenyDisplay',
                    colorBy: 'strand',
                    alpha: 0.6,
                    minAlignmentLength: 500,
                  },
                ],
              },
            ],
          },
        ],
      },
      { type: 'DotplotView', colorBy: 'strand' },
    ]
    expect(whereOf(config)).toEqual([])
  })

  it('checks displays inside a session sub-view', () => {
    const config = baseConfig()
    config.defaultSession.views = [
      {
        type: 'LinearSyntenyView',
        views: [
          {
            type: 'LinearGenomeView',
            tracks: [
              {
                type: 'AlignmentsTrack',
                configuration: 'sample_bam',
                displays: [
                  { type: 'LinearAlignmentsDisplay', facet: 'strand' },
                ],
              },
            ],
          },
        ],
      },
    ]
    expect(whereOf(config)).toEqual([
      'defaultSession.views[0].views[0].tracks[0].displays[0].facet',
    ])
  })

  describe('a session view', () => {
    it('reports a misspelled launch key, with a suggestion', () => {
      const config = baseConfig()
      const view = config.defaultSession.views[0]!
      delete view.assembly
      view.asembly = 'hg38'
      const [error] = schemaProblems(config)
      expect(error?.where).toBe('defaultSession.views[0].asembly')
      expect(error?.message).toContain('did you mean "assembly"')
    })

    it('accepts a launch key and a declared property side by side', () => {
      const config = baseConfig()
      config.defaultSession.views[0]!.cytobands = { show: false }
      expect(schemaProblems(config)).toEqual([])
    })

    it('names the view types a misplaced key belongs to', () => {
      const config = baseConfig()
      config.defaultSession.views = [{ type: 'DotplotView', assembly: 'hg38' }]
      const [error] = schemaProblems(config)
      expect(error?.where).toBe('defaultSession.views[0].assembly')
      expect(error?.message).toContain('is a setting of LinearGenomeView')
      expect(error?.message).toContain('not of DotplotView')
    })

    it('checks the keys under a deprecated init', () => {
      const config = baseConfig()
      config.defaultSession.views = [
        { type: 'LinearGenomeView', init: { assembly: 'hg38', lo: 'chr1' } },
      ]
      expect(whereOf(config)).toEqual(['defaultSession.views[0].init.lo'])
    })

    it('types an inline track entry by the display it opens', () => {
      const config = baseConfig()
      config.defaultSession.views[0]!.tracks = [
        { trackId: 'sample_bam', color: { field: 'strand' }, height: 300 },
      ]
      expect(schemaProblems(config)).toEqual([])
      config.defaultSession.views[0]!.tracks = [
        { trackId: 'sample_bam', type: 'LinearAlignmentsDisplay', hieght: 1 },
      ]
      const [error] = schemaProblems(config)
      expect(error?.where).toBe('defaultSession.views[0].tracks[0].hieght')
      expect(error?.message).toContain('did you mean "height"')
    })

    it('takes the synteny levels form and the circular assembly list', () => {
      const config = baseConfig()
      config.defaultSession.views = [
        {
          type: 'LinearSyntenyView',
          views: [{ assembly: 'hg38' }, { assembly: 'hg38' }],
          tracks: [['sample_bam']],
          levelHeights: [110],
        },
        {
          type: 'CircularView',
          assembly: ['hg38', 'hg38'],
          tracks: ['sample_bam'],
        },
      ]
      expect(schemaProblems(config)).toEqual([])
    })

    // a v4.3.0 session's flat synteny layout, which the view lifts into its
    // first level
    it('reports a bad key inside a built track on a synteny view, not the track', () => {
      const config = baseConfig()
      config.defaultSession.views = [
        {
          type: 'LinearSyntenyView',
          tracks: [
            {
              type: 'SyntenyTrack',
              configuration: 'aln',
              displays: [
                {
                  type: 'LinearSyntenyDisplay',
                  configuration: 'aln-LinearSyntenyDisplay',
                  height: 100,
                },
              ],
            },
          ],
        },
      ]
      expect(whereOf(config)).toEqual([
        'defaultSession.views[0].tracks[0].displays[0].height',
      ])
    })

    it.each([
      [
        { heigth: 200 },
        'heigth',
        'no display declares "heigth" — did you mean "height"?',
      ],
      [
        { coverag: {} },
        'coverag',
        'no display declares "coverag" — did you mean "coverage"?',
      ],
      [{ height: '200' }, 'height', 'expected a number, got "200"'],
      [{ legend: true }, 'legend', 'write {"show":true}'],
    ])(
      'names the key at fault in a track entry with no type: %j',
      (keys, key, message) => {
        const config = baseConfig()
        expect(
          schemaProblems({
            ...config,
            defaultSession: {
              views: [
                {
                  type: 'LinearGenomeView',
                  tracks: [{ trackId: 'sample_bam', ...keys }],
                },
              ],
            },
          }),
        ).toMatchObject([
          {
            level: 'error',
            where: `defaultSession.views[0].tracks[0].${key}`,
            message: expect.stringContaining(message),
          },
        ])
      },
    )

    it.each([
      ['LinearGenomeView', { heigth: 1, colr: 5 }],
      ['DotplotView', { heigth: 1, colr: 5, opacty: 1 }],
      ['DotplotView', { height: 100, color: 'red' }],
    ])(
      'names every bad key in a %s track entry with no type: %j',
      (type, keys) => {
        const problems = schemaProblems({
          ...baseConfig(),
          defaultSession: {
            views: [{ type, tracks: [{ trackId: 'sample_bam', ...keys }] }],
          },
        })
        expect(problems.map(p => p.where).sort()).toEqual(
          Object.keys(keys)
            .map(key => `defaultSession.views[0].tracks[0].${key}`)
            .sort(),
        )
      },
    )

    it.each([
      [
        'the shape a session spec takes',
        {
          direction: 'horizontal',
          children: [
            { views: [0], size: 70 },
            { direction: 'tabs', children: [{ views: ['pinned'] }] },
          ],
        },
        [],
      ],
      [
        'the tree a saved session holds',
        {
          id: 'b',
          direction: 'row',
          children: [{ id: 'p', size: 1, tabs: [{ id: 't', viewIds: ['v'] }] }],
        },
        [],
      ],
      [
        'a direction neither has',
        { direction: 'sideways', children: [{ views: [0] }] },
        [
          {
            level: 'error',
            where: 'defaultSession.layout.direction',
            message:
              'expected one of "horizontal", "vertical", "tabs", got "sideways"',
          },
        ],
      ],
    ])('checks a session layout: %s', (_, layout, problems) => {
      const config = baseConfig()
      expect(
        schemaProblems({
          ...config,
          defaultSession: { ...config.defaultSession, layout },
        }),
      ).toMatchObject(problems)
    })

    it('says nothing about the keys of a view type it does not know', () => {
      const config = baseConfig()
      config.defaultSession.views = [{ type: 'GraphGenomeView', gfa: 'x.gfa' }]
      expect(schemaProblems(config)).toEqual([])
    })
  })

  it('validates a view spec on its own', () => {
    expect(
      schemaProblems(
        { type: 'LinearGenomeView', assembly: 'hg38', tracks: ['x'] },
        '/$defs/View',
      ),
    ).toEqual([])
    expect(
      schemaProblems(
        { type: 'LinearGenomeView', asembly: 'hg38' },
        '/$defs/View',
      ).map(p => p.where),
    ).toEqual(['asembly'])
  })
})

describe('the schema against the tree', () => {
  it.each([
    ...walk(path.join(REPO_ROOT, 'test_data')),
    ...walk(path.join(REPO_ROOT, 'demos')),
  ])('accepts %s', file => {
    expect(schemaProblems(JSON.parse(readFileSync(file, 'utf8')))).toEqual([])
  })

  // Every whole config, track and assembly a guide shows. A fence that fails
  // here is either a doc bug or a schema hole, and check-config-blocks.ts
  // reports the same set with the CLI's cross-reference checks on top.
  const fenced: [string, unknown][] = []
  for (const dir of ['website/docs/config_guides', 'website/docs']) {
    for (const entry of readdirSync(path.join(REPO_ROOT, dir))) {
      if (!entry.endsWith('.md')) {
        continue
      }
      const text = readFileSync(path.join(REPO_ROOT, dir, entry), 'utf8')
      for (const [, body] of text.matchAll(/```json[^\n]*\n([\s\S]*?)```/g)) {
        let parsed: unknown
        try {
          parsed = JSON.parse(body!)
        } catch {
          continue
        }
        if (typeof parsed !== 'object' || parsed === null) {
          continue
        }
        const obj = parsed as Record<string, unknown>
        const wrapped = Array.isArray(obj.assemblies)
          ? obj
          : obj.trackId && (obj.adapter || isLooseTrackConfig(obj))
            ? { assemblies: [], tracks: [obj] }
            : obj.name && (obj.sequence ?? obj.uri)
              ? { assemblies: [obj] }
              : undefined
        if (wrapped) {
          fenced.push([
            `${dir}/${entry}#${String(obj.trackId ?? obj.name ?? 'config')}`,
            wrapped,
          ])
        }
      }
    }
  }
  it.each(fenced)('accepts the fence %s', (_, config) => {
    expect(schemaProblems(config)).toEqual([])
  })
})

// The manifest and the schema are two walks of the same live objects, so a
// type or a slot one of them has and the other lacks is a generator bug.
describe('the schema and the manifest agree', () => {
  const defs = configJsonSchema.$defs as Record<string, Record<string, unknown>>
  const groups = {
    adapters: configManifest.adapters,
    tracks: configManifest.tracks,
    displays: configManifest.displays,
    textSearchAdapters: configManifest.textSearchAdapters,
    connections: configManifest.connections,
    internetAccounts: configManifest.internetAccounts,
  }

  it('name every config type once each', () => {
    const manifestTypes = Object.values(groups).flatMap(g => Object.keys(g))
    const schemaTypes = Object.keys(defs)
      .filter(name => name.endsWith('Slots'))
      .map(name => name.replace(/Slots$/, ''))
    expect(schemaTypes.sort()).toEqual([...manifestTypes].sort())
    for (const name of manifestTypes) {
      expect(defs[name]).toBeDefined()
    }
  })

  it.each(
    Object.entries(groups).flatMap(([group, types]) =>
      Object.entries(types).map(
        ([name, entry]) => [group, name, entry] as const,
      ),
    ),
  )('%s %s declares the same keys', (group, name, entry) => {
    const slots = new Set([
      ...entry.slots.map(s => s.name),
      ...(entry.shorthandKeys ?? []),
      ...(entry.legacyKeys ?? []),
    ])
    slots.delete('type')
    if (group === 'tracks') {
      slots.add('uri')
      slots.add('index')
      slots.add('csi')
      slots.add('displayDefaults')
    }
    const properties = {
      ...(defs[`${name}Slots`]!.properties as Record<string, unknown>),
      ...(defs[name]!.properties as Record<string, unknown>),
    }
    delete properties.type
    expect(Object.keys(properties).sort()).toEqual([...slots].sort())
  })

  it.each(Object.entries(configManifest.views))(
    'view %s declares the same keys',
    (name, entry) => {
      const keys = new Set([
        ...entry.stateModelProps,
        ...entry.launchKeys,
        ...(entry.passThrough ?? []),
        ...Object.keys(entry.respelled ?? {}),
      ])
      keys.delete('type')
      const properties = defs[`${name}Keys`]!.properties as Record<
        string,
        unknown
      >
      expect(Object.keys(properties).sort()).toEqual([...keys].sort())
    },
  )

  it.each(Object.entries(configManifest.displays))(
    'display %s declares the same state props',
    (name, entry) => {
      const props = new Set([
        ...(entry.stateModelProps ?? []),
        ...(configManifest.migratedDisplayKeys['*'] ?? []),
        ...(configManifest.migratedDisplayKeys[name] ?? []),
      ])
      const properties = {
        ...(defs[`${name}State`]!.properties as Record<string, unknown>),
        ...(defs[`${name}Snapshot`]!.properties as Record<string, unknown>),
      }
      expect(Object.keys(properties).sort()).toEqual([...props].sort())
    },
  )
})

// `required: ['name']` rejected every definition whose format carries its own
// name, and the schema knew nothing of the store ref — the form a config at a
// permanent url is meant to use, and the only one jb2hubs can emit.
describe('a plugin definition', () => {
  const withPlugins = (plugins: unknown[]) => ({ ...baseConfig(), plugins })

  it.each([
    ['a bare store ref', { storePlugin: 'MsaView' }],
    // a generator emits both while hosts that resolve refs are rolling out
    [
      'a ref beside the url it falls back to',
      { storePlugin: 'GWAS', name: 'GWAS', umdUrl: 'https://x/g.umd.js' },
    ],
    [
      'an ESM url, which carries its own name',
      { esmUrl: 'https://x/p.esm.js' },
    ],
    ['an ESM file beside the config', { esmLoc: { uri: 'p.esm.js' } }],
    [
      'a UMD build with the store integrity hash',
      { name: 'GWAS', umdUrl: 'https://x/g.umd.js', integrity: 'sha384-abc' },
    ],
    [
      'a store ref whose fallback url has a hash with an option',
      {
        storePlugin: 'GWAS',
        name: 'GWAS',
        url: 'https://x/g.umd.js',
        integrity: 'sha384-abc?ct=text/javascript',
      },
    ],
    ['the legacy url spelling', { name: 'GDC', url: 'https://x/gdc.js' }],
  ])('is accepted: %s', (_label, plugin) => {
    expect(whereOf(withPlugins([plugin]))).toEqual([])
  })

  it.each([
    // the UMD loader looks the bundle up on globalThis by name, so this one
    // shape does need it
    ['a UMD url with no name', { umdUrl: 'https://x/g.umd.js' }],
    ['a name with no build', { name: 'GWAS' }],
    ['nothing at all', {}],
    // PluginLoader reads .uri and .baseUri and nothing else
    [
      'a loc naming a local path',
      { name: 'X', umdLoc: { localPath: '/p.js' } },
    ],
    // retired in v5; PluginLoader names UMD or ESM as the successor
    ['a cjsUrl', { cjsUrl: 'https://x/p.cjs.js' }],
    // reported at plugins[0], or deeper where the schema can say which key
  ])('is refused: %s', (_label, plugin) => {
    const where = whereOf(withPlugins([plugin]))
    expect(where.length).toBeGreaterThan(0)
    expect(where.every(w => w.startsWith('plugins[0]'))).toBe(true)
  })

  it.each([
    [
      'no prefix',
      { umdUrl: 'https://x/g.js', integrity: 'oqVuAfXR' },
      /"oqVuAfXR" is not .* a missing prefix is the likely mistake/,
    ],
    [
      'an empty hash',
      { umdLoc: { uri: 'g.js' }, integrity: '' },
      /"" is not a hash/,
    ],
    [
      'a hash on an esmUrl',
      { esmUrl: 'https://x/g.js', integrity: 'sha384-abc' },
      /ES module plugin cannot have/,
    ],
    [
      'a hash on an esmLoc',
      { esmLoc: { uri: 'g.js' }, integrity: 'sha384-abc' },
      /ES module plugin cannot have/,
    ],
    [
      'a malformed hash on an esmUrl',
      { esmUrl: 'https://x/g.js', integrity: 'abc' },
      /ES module plugin cannot have/,
    ],
    [
      'a hash on a store ref with no url',
      { storePlugin: 'GWAS', integrity: 'sha384-abc' },
      /covers only the fallback url/,
    ],
    [
      'a malformed hash on a store ref with no url',
      { storePlugin: 'GWAS', integrity: 'abc' },
      /covers only the fallback url/,
    ],
  ])('reports one problem for %s', (_label, plugin, message) => {
    expect(schemaProblems(withPlugins([{ name: 'GWAS', ...plugin }]))).toEqual([
      expect.objectContaining({
        where: 'plugins[0].integrity',
        message: expect.stringMatching(message),
      }),
    ])
  })
})
