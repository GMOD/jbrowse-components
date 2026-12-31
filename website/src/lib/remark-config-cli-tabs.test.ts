import { CODE_BASE, RELEASED_CODE_BASE } from './code-base.ts'
import { defaultConfigs } from './default-configs.ts'
import { configCliTabs } from './remark-config-cli-tabs.ts'

import type { Root } from 'mdast'

const TRACK = {
  type: 'VariantTrack',
  trackId: 'sv_calls',
  name: 'SV calls',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'VcfTabixAdapter',
    uri: 'https://example.com/sv.vcf.gz',
  },
}

function flatten(node: unknown): string {
  const n = node as { value?: string; url?: string; children?: unknown[] }
  const inner = n.value ?? (n.children ?? []).map(flatten).join('')
  return n.url ? `[${inner}](${n.url})` : inner
}

function render(meta: string, config: unknown = TRACK) {
  const tree: Root = {
    type: 'root',
    children: [
      { type: 'code', lang: 'json', meta, value: JSON.stringify(config) },
    ],
  }
  const messages: string[] = []
  configCliTabs(tree, message => messages.push(message))
  const html = tree.children.map(flatten).join('\n')
  return {
    html,
    messages,
    kinds: [...html.matchAll(/data-tab-kind="(\w+)"/g)].map(m => m[1]),
    hrefs: [...html.matchAll(/href="([^"]+)"/g)].map(m =>
      m[1]!.replaceAll('&amp;', '&'),
    ),
  }
}

test('a track the page restates replaces the one it added', () => {
  const fence = (track: unknown) => ({
    type: 'code' as const,
    lang: 'json',
    meta: 'addtrack',
    value: JSON.stringify(track),
  })
  const displays = { ...TRACK, displays: [{ type: 'LinearVariantDisplay' }] }
  const tree: Root = {
    type: 'root',
    children: [fence(TRACK), fence(TRACK), fence(displays)],
  }
  configCliTabs(tree, () => {})
  const commands = tree.children.flatMap(n =>
    n.type === 'code' && n.lang === 'bash' ? [n.value] : [],
  )
  expect(commands.map(c => / --(force|update)$/.exec(c)?.[1])).toEqual([
    undefined,
    'force',
    'update',
  ])
})

test('each tab input carries its kind', () => {
  expect(render('addtrack').kinds).toEqual(['config', 'cli', 'desktop'])
  expect(
    render('addassembly', {
      name: 'hg38',
      uri: 'https://example.com/hg38.fa.gz',
    }).kinds,
  ).toEqual(['config', 'cli', 'desktop'])
  expect(
    render('session config=test_data/volvox/config.json', {
      defaultSession: {
        views: [
          { type: 'LinearGenomeView', assembly: 'volvox', tracks: ['a'] },
        ],
      },
    }).kinds,
  ).toEqual(['live', 'config', 'cli'])
})

test('a session fence with a link opens on it, and one without on its JSON', () => {
  const session = {
    defaultSession: {
      views: [{ type: 'LinearGenomeView', assembly: 'volvox', tracks: ['a'] }],
    },
  }
  expect(
    render('session config=test_data/volvox/config.json', session).html,
  ).toMatch(/data-tab-kind="live" checked/)
  expect(render('session', session).html).toMatch(
    /data-tab-kind="config" checked/,
  )
})

test('a fold cuts a block of over 20 lines and keeps all of it in the page', () => {
  const widget = (value: string, fold: boolean) => {
    const tree: Root = {
      type: 'root',
      children: [{ type: 'code', lang: 'json', meta: 'addtrack', value }],
    }
    configCliTabs(tree, () => {}, { fold })
    return tree.children.map(flatten).join('\n')
  }
  const long = JSON.stringify(
    { ...TRACK, metadata: Array.from({ length: 20 }, (_, i) => i) },
    null,
    2,
  )
  const lines = long.split('\n').length
  expect(widget(long, true)).toContain(`Show all ${lines} lines`)
  expect(widget(long, true)).toContain(long)
  expect(widget(long, false)).not.toContain('code-fold')
  expect(widget(JSON.stringify(TRACK, null, 2), true)).not.toContain(
    'code-fold',
  )
})

test('the Config file tab says where the JSON goes', () => {
  const { html } = render('addtrack')
  const panel = html.slice(0, html.indexOf('data-tab-kind="cli"'))
  expect(panel).toContain(
    'Goes in the tracks array of config.json. See [Tracks](/docs/config_guides/tracks/).',
  )
})

function cliPanel(html: string) {
  const start = html.indexOf('data-tab-kind="cli"')
  return html.slice(start, html.indexOf('data-tab-kind=', start + 1))
}

const CLI_GUIDE = 'See [JBrowse web quick start](/docs/quickstart_web/).'

test('each CLI tab says which config.json the command edits', () => {
  expect(cliPanel(render('addtrack').html)).toContain(
    `Edits config.json in the current folder. ${CLI_GUIDE}`,
  )
  expect(
    cliPanel(
      render('addassembly', {
        name: 'hg38',
        uri: 'https://example.com/hg38.fa.gz',
      }).html,
    ),
  ).toContain(
    `Edits config.json in the current folder, creating it if there is none. ${CLI_GUIDE}`,
  )
  expect(
    cliPanel(
      render('session', {
        defaultSession: {
          views: [
            { type: 'LinearGenomeView', assembly: 'volvox', tracks: ['a'] },
          ],
        },
      }).html,
    ),
  ).toContain(
    `Replaces any defaultSession in config.json in the current folder. ${CLI_GUIDE}`,
  )
})

test('config= on an addtrack fence opens the track as a session track', () => {
  const { kinds, hrefs, messages } = render(
    'addtrack config=test_data/volvox/config.json loc=chr1:1-100',
  )
  expect(messages).toEqual([])
  expect(kinds).toEqual([
    'config',
    'cli',
    'desktop',
    'live',
    'notebook',
    'embed',
    'img',
  ])
  const web = hrefs.find(h => h.startsWith(CODE_BASE))!
  const params = new URL(web).searchParams
  expect(params.get('config')).toBe('test_data/volvox/config.json')
  expect(params.get('sessionName')).toBe('JBrowse docs: SV calls')
  expect(JSON.parse(params.get('session')!.slice('spec-'.length))).toEqual({
    sessionTracks: [TRACK],
    views: [
      {
        type: 'LinearGenomeView',
        assembly: 'hg38',
        loc: 'chr1:1-100',
        tracks: ['sv_calls'],
      },
    ],
  })
  const desktop = hrefs.find(h => h.startsWith('jbrowse://'))!
  expect(new URL(desktop).searchParams.get('url')).toBe(web)
})

test('assembly= opens the view on another of the track assemblies', () => {
  const pair = { ...TRACK, assemblyNames: ['mm39', 'hg38'] }
  const { hrefs, messages } = render(
    'addtrack assembly=hg38 loc=chr1:1-100',
    pair,
  )
  expect(messages).toEqual([])
  const { searchParams } = new URL(hrefs.find(h => h.startsWith(CODE_BASE))!)
  expect(searchParams.get('config')).toBe(defaultConfigs.hg38)
  expect(
    JSON.parse(searchParams.get('session')!.slice('spec-'.length)),
  ).toMatchObject({ views: [{ assembly: 'hg38' }] })
})

test('assembly= outside assemblyNames warns and gets no link', () => {
  const { kinds, messages } = render('addtrack assembly=mm39 loc=chr1:1-100')
  expect(kinds).toEqual(['config', 'cli', 'desktop'])
  expect(messages).toEqual([
    "addtrack block carries assembly=mm39, which is not in the track's assemblyNames",
  ])
})

function configParam(html: string) {
  const web = [...html.matchAll(/href="([^"]+)"/g)]
    .map(m => m[1]!.replaceAll('&amp;', '&'))
    .find(h => h.startsWith(CODE_BASE))
  return web && new URL(web).searchParams.get('config')
}

test('loc= alone opens the default config of the first assembly', () => {
  const { kinds, html, messages } = render('addtrack loc=chr1:1-100')
  expect(messages).toEqual([])
  expect(kinds).toEqual([
    'config',
    'cli',
    'desktop',
    'live',
    'notebook',
    'embed',
    'img',
  ])
  expect(configParam(html)).toBe(defaultConfigs.hg38)
  expect(
    configParam(
      render('addtrack loc=chr1:1-100', {
        ...TRACK,
        assemblyNames: ['mm39', 'hg38'],
      }).html,
    ),
  ).toBe(defaultConfigs.mm39)
})

test('an explicit config= wins over the default config', () => {
  const { html } = render('addtrack config=test_data/volvox/config.json loc=chr1:1-100')
  expect(configParam(html)).toBe('test_data/volvox/config.json')
})

test('loc= on an assembly with no default config warns and gets no live tab', () => {
  const { kinds, messages } = render('addtrack loc=chr1:1-100', {
    ...TRACK,
    assemblyNames: ['myGenome'],
  })
  expect(kinds).toEqual(['config', 'cli', 'desktop'])
  expect(messages).toEqual([
    expect.stringContaining('assembly "myGenome" has no default config'),
  ])
})

test('a fence with neither config= nor loc= gets no live tab and no warning', () => {
  const { kinds, messages } = render('addtrack')
  expect(kinds).toEqual(['config', 'cli', 'desktop'])
  expect(messages).toEqual([])
})

test('a default config is refused for a fence naming a relative file', () => {
  const { kinds, messages } = render('addtrack loc=chr1:1-100', {
    ...TRACK,
    adapter: { type: 'VcfTabixAdapter', uri: 'sv.vcf.gz' },
  })
  expect(kinds).toEqual(['config', 'cli', 'desktop'])
  expect(messages).toEqual([
    expect.stringContaining('names a file by a non-URL path (sv.vcf.gz)'),
  ])
})

test('without loc= the live view opens on the whole genome', () => {
  const web = render('addtrack config=test_data/volvox/config.json').hrefs.find(
    h => h.startsWith(CODE_BASE),
  )!
  const spec = JSON.parse(
    new URL(web).searchParams.get('session')!.slice('spec-'.length),
  ) as { views: Record<string, unknown>[] }
  expect(spec.views[0]).not.toHaveProperty('loc')
})

test('config= on a fence naming a relative file is refused and gets no live tab', () => {
  const { kinds, messages } = render('addtrack config=test_data/x/config.json', {
    ...TRACK,
    adapter: { type: 'VcfTabixAdapter', uri: 'sv.vcf.gz' },
  })
  expect(kinds).toEqual(['config', 'cli', 'desktop'])
  expect(messages).toEqual([
    expect.stringContaining('names a file by a non-URL path (sv.vcf.gz)'),
  ])
})

test('a fence nested in a list item still renders', () => {
  const tree: Root = {
    type: 'root',
    children: [
      {
        type: 'list',
        children: [
          {
            type: 'listItem',
            children: [
              {
                type: 'code',
                lang: 'json',
                meta: 'addtrack',
                value: JSON.stringify(TRACK),
              },
            ],
          },
        ],
      },
    ],
  }
  configCliTabs(tree, () => {})
  expect(flatten(tree)).toContain('data-tab-kind="desktop"')
})

test('the track and assembly app tabs share one label', () => {
  expect(render('addtrack').html).toContain('>In the app</label>')
  expect(
    render('addassembly', {
      name: 'hg38',
      uri: 'https://example.com/hg38.fa.gz',
    }).html,
  ).toContain('>In the app</label>')
})

test('a whole-track shorthand fence gets the add-track tab and its synteny note', () => {
  const { html } = render('addtrack', {
    trackId: 'grape_peach',
    uri: 'https://example.com/grape_peach.paf',
    assemblyNames: ['peach', 'grape'],
  })
  expect(html).toContain('>CLI</label>')
  expect(html).toContain('jbrowse add-track ')
  expect(html).toContain('--name grape_peach.paf')
  expect(html).toContain('For the synteny view')
})

test('a track a session on the page opens keeps its pasted config in the app tab', () => {
  const track = { trackId: 'reads', name: 'Reads', assemblyNames: ['hg38'], uri: 'https://example.com/reads.bam' }
  const page = (session?: unknown): Root => ({
    type: 'root',
    children: [
      { type: 'code', lang: 'json', meta: 'addtrack', value: JSON.stringify(track) },
      ...(session
        ? [{ type: 'code' as const, lang: 'json', meta: 'session', value: JSON.stringify(session) }]
        : []),
    ],
  })
  const app = (tree: Root) => {
    configCliTabs(tree, () => {})
    return tree.children.map(flatten).join('\n')
  }
  expect(app(page())).toContain('Main file')
  const chained = app(
    page({
      defaultSession: {
        name: 'x',
        views: [{ type: 'LinearGenomeView', assembly: 'hg38', tracks: ['reads'] }],
      },
    }),
  )
  expect(chained).not.toContain('Main file')
  expect(chained).toContain('Add track from pasted JSON')
})

const SPEC = {
  views: [
    {
      type: 'LinearGenomeView',
      assembly: 'volvox',
      loc: 'ctgA:1-100',
      tracks: ['volvox_sv'],
    },
  ],
}

test('a live fence renders the spec as a tab beside its web and Desktop links', () => {
  const { kinds, hrefs, html } = render(
    'live config=test_data/volvox/config.json',
    SPEC,
  )
  expect(kinds.slice(0, 2)).toEqual(['config', 'live'])
  expect(html).toContain('>Session spec</label>')
  const web = hrefs.find(h => h.startsWith(CODE_BASE))!
  const params = new URL(web).searchParams
  expect(params.get('config')).toBe('test_data/volvox/config.json')
  expect(JSON.parse(params.get('session')!.slice('spec-'.length))).toEqual(SPEC)
  const desktop = hrefs.find(h => h.startsWith('jbrowse://'))!
  expect(new URL(desktop).searchParams.get('url')).toBe(web)
})

test('a live fence on the released build is retargeted at CODE_BASE', () => {
  const web = (meta: string) =>
    render(meta, SPEC).hrefs.find(h => h.includes('session=spec-'))!
  expect(web(`live base=${RELEASED_CODE_BASE}`).startsWith(CODE_BASE)).toBe(
    true,
  )
  expect(web('live').startsWith(CODE_BASE)).toBe(true)
  expect(
    web('live base=https://example.com/jb2/').startsWith(
      'https://example.com/jb2/?',
    ),
  ).toBe(true)
})

test('a fence opening a spec session gains the recipe tabs it lacks, and no Agent tab', () => {
  const { kinds, html } = render(
    'live config=test_data/volvox/config.json',
    SPEC,
  )
  expect(kinds).toEqual([
    'config',
    'live',
    'desktop',
    'notebook',
    'embed',
    'img',
  ])
  expect(html).toContain('from jbrowse_anywidget import')
})

test('an addtrack fence gains no notebook tab when its track needs a plugin', () => {
  const { kinds } = render('addtrack loc=chr1:1-100', {
    ...TRACK,
    type: 'SomePluginTrack',
  })
  expect(kinds).toEqual(['config', 'cli', 'desktop', 'live'])
})

test('an addtrack fence with no live link gains no recipe tabs', () => {
  expect(render('addtrack').kinds).not.toContain('notebook')
})

test("a session fence's live tab carries a Desktop link for its json- session", () => {
  const { hrefs } = render('session config=test_data/volvox/config.json', {
    defaultSession: {
      views: [{ type: 'LinearGenomeView', assembly: 'volvox', tracks: ['a'] }],
    },
  })
  const web = hrefs.find(h => h.startsWith(CODE_BASE))!
  expect(new URL(web).searchParams.get('session')).toMatch(/^json-/)
  const desktop = hrefs.find(h => h.startsWith('jbrowse://'))!
  expect(new URL(desktop).searchParams.get('url')).toBe(web)
})

test('genome= on an addassembly fence leads with the checked Hosted tab', () => {
  const hg38 = { name: 'hg38', uri: 'https://example.com/hg38.fa.gz' }
  const { html, kinds } = render('addassembly genome=hg38', hg38)
  expect(kinds).toEqual(['hosted', 'config', 'cli', 'desktop'])
  expect(html).toMatch(/data-tab-kind="hosted" checked/)
  const hosted = html.slice(0, html.indexOf('data-tab-kind="config"'))
  expect(hosted).toContain('click hg38 on the start screen')
  expect(hosted).toContain('jbrowse-desktop --genome hg38')
  expect(hosted).toContain(
    '[hg38 on genomes.jbrowse.org](https://genomes.jbrowse.org/ucsc/hg38/)',
  )
  expect(hosted).toContain('jbrowse add-assembly --genome hg38')
  expect(html.slice(html.indexOf('data-tab-kind="desktop"'))).toContain(
    'is one of the genomes JBrowse Desktop hosts',
  )
})

test('a hosted genome off the start screen is picked from Browse hosted genomes', () => {
  const { html } = render('addassembly genome=mm39', {
    name: 'mm39',
    uri: 'https://example.com/mm39.fa.gz',
  })
  expect(html).toContain(
    'click Browse hosted genomes on the start screen and pick mm39',
  )
})
