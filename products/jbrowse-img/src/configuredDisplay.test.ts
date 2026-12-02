/**
 * @jest-environment <rootDir>/config/jest/jsdom.cjs
 *
 * jsdom and the fetch shim for the reasons renderSessionInit.test.ts gives.
 */
/**
 * What `--track <id> <modifiers>` draws and says for a track whose config
 * already sets its display up: the modifiers arrive the way `main.ts` hands
 * them over, as the entries `parseArgv` makes of the command line.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { parseArgv } from '@jbrowse/launch-args'
import { enableStaticRendering } from 'mobx-react'

import { renderRegion } from './renderRegion.ts'

enableStaticRendering(true)

global.fetch = (async (input: RequestInfo | URL) => {
  const url = String(input)
  const payload = url.slice(url.indexOf(',') + 1)
  const buf = Buffer.from(
    url.includes(';base64,') ? payload : decodeURIComponent(payload),
    url.includes(';base64,') ? 'base64' : 'utf8',
  )
  return {
    arrayBuffer: async () =>
      buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
  }
}) as unknown as typeof fetch

const volvox = path.join(__dirname, '..', 'data', 'volvox')
const loc = 'ctgA:1-25000'

function configWith(display: Record<string, unknown>) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jb2export-configured-'))
  const file = path.join(dir, 'config.json')
  fs.writeFileSync(
    file,
    JSON.stringify({
      assemblies: [
        {
          name: 'volvox',
          sequence: {
            type: 'ReferenceSequenceTrack',
            trackId: 'volvox_refseq',
            adapter: {
              type: 'TwoBitAdapter',
              twoBitLocation: { localPath: path.join(volvox, 'volvox.2bit') },
            },
          },
        },
      ],
      tracks: [
        {
          type: 'FeatureTrack',
          trackId: 'genes',
          assemblyNames: ['volvox'],
          adapter: {
            type: 'BedTabixAdapter',
            bedGzLocation: {
              localPath: path.join(volvox, 'volvox-bed12.bed.gz'),
            },
            index: {
              location: {
                localPath: path.join(volvox, 'volvox-bed12.bed.gz.tbi'),
              },
            },
          },
          displays: [{ displayId: 'genes-display', ...display }],
        },
      ],
    }),
  )
  return file
}

function exportTrack(config: string, modifiers: string[] = [], locs = [loc]) {
  const argv = parseArgv([
    '--config',
    config,
    ...locs.flatMap(l => ['--loc', l]),
    '--track',
    'genes',
    ...modifiers,
  ])
  return renderRegion({
    config,
    loc: locs[0],
    argv,
    mode: locs.length > 1 ? 'breakpoint' : 'linear',
    showTracks: argv.filter(([key]) => key === 'track'),
    noRasterize: true,
    width: 800,
  })
}

const basic = { type: 'LinearBasicDisplay' }
const byName = { field: 'name', scale: { domain: ['EDEN.1', 'EDEN.2'] } }
const byStrand = { field: 'strand', sort: ['1'] }

describe('a path write into a setting the config already writes', () => {
  test('changes that member and keeps the rest, as the config saying it would', async () => {
    const written = await exportTrack(
      configWith({ ...basic, encoding: { color: byName }, facet: byStrand }),
      ['encoding.color.scale.domain=EDEN.2,EDEN.1', 'facet.sort=-1,1'],
    )
    const stated = await exportTrack(
      configWith({
        ...basic,
        encoding: {
          color: { ...byName, scale: { domain: ['EDEN.2', 'EDEN.1'] } },
        },
        facet: { ...byStrand, sort: ['-1', '1'] },
      }),
    )
    expect(written).toBe(stated)
  }, 60000)

  test('reaches every panel of a breakpoint view the same way', async () => {
    const panels = ['ctgA:1-12000', 'ctgA:15000-25000']
    const written = await exportTrack(
      configWith({ ...basic, encoding: { color: byName }, facet: byStrand }),
      ['encoding.color.scale.domain=EDEN.2,EDEN.1', 'facet.sort=-1,1'],
      panels,
    )
    const stated = await exportTrack(
      configWith({
        ...basic,
        encoding: {
          color: { ...byName, scale: { domain: ['EDEN.2', 'EDEN.1'] } },
        },
        facet: { ...byStrand, sort: ['-1', '1'] },
      }),
      [],
      panels,
    )
    expect(written).toBe(stated)
  }, 60000)

  test('lands on a named modifier the same way in either order', async () => {
    const config = configWith(basic)
    const pathFirst = await exportTrack(config, [
      'encoding.color.scale.domain=EDEN.2,EDEN.1',
      'color:red',
    ])
    const namedFirst = await exportTrack(config, [
      'color:red',
      'encoding.color.scale.domain=EDEN.2,EDEN.1',
    ])
    expect(pathFirst).toBe(namedFirst)
    expect(pathFirst).toContain('fill="rgb(255,0,0)"')
  }, 60000)
})

// `facet=` writes the one object the feature, variant and alignments displays
// share, so it draws the same labelled sections a config asking for the facet
// draws.
describe('facet= on a feature track', () => {
  // The section label is what a dropped write would cost, so it is asserted as
  // well as the equality: an ignored `facet=` renders an unstacked track, which
  // carries no chip at all.
  test('stacks the same sections the config stating the facet does', async () => {
    const written = await exportTrack(configWith(basic), ['facet=strand'])
    const stated = await exportTrack(configWith({ ...basic, facet: 'strand' }))
    expect(written).toBe(stated)
    expect(written).toContain('Forward strand')
  }, 60000)
})

describe('a mark display the rule list finds a problem in', () => {
  const marks = (...list: Record<string, unknown>[]) =>
    configWith({ type: 'LinearMarkDisplay', marks: list })

  test.each([
    ['a bar naming no y', marks({ mark: 'bar', encoding: {} })],
    [
      'a y its aggregate does not write',
      marks({
        mark: 'bar',
        transform: [
          { type: 'bin', step: 'auto' },
          {
            type: 'aggregate',
            groupby: ['start', 'end'],
            ops: [{ op: 'count' }],
          },
        ],
        encoding: { y: 'score' },
      }),
    ],
  ])(
    'fails on an error, %s, naming the track and the slot',
    async (_, config) => {
      await expect(exportTrack(config)).rejects.toThrow(
        /track "genes" mark 0 encoding\.y: /,
      )
    },
    60000,
  )

  test('puts an error ahead of the render failure it causes', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {})
    await expect(
      exportTrack(
        marks({
          mark: 'bar',
          transform: [{ type: 'filter', expr: 'score>5' }],
          encoding: { y: 'score' },
        }),
      ),
    ).rejects.toThrow(/track "genes" mark 0 transform\.0\.expr: /)
    error.mockRestore()
  }, 60000)

  test("names the display's own step under no mark", async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {})
    await expect(
      exportTrack(
        configWith({
          type: 'LinearMarkDisplay',
          transform: [{ type: 'filter', expr: 'score>5' }],
          marks: [{ mark: 'bar', encoding: { y: 'score' } }],
        }),
      ),
    ).rejects.toThrow(/track "genes" transform\.0\.expr: /)
    error.mockRestore()
  }, 60000)

  test('says a warning and draws', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    const svg = await exportTrack(
      marks({ mark: 'rect', encoding: { y: 'score' } }),
    )
    expect(svg).toContain('<svg')
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(/^Warning: track "genes" mark 0 encoding\.y: /),
    )
    warn.mockRestore()
  }, 60000)
})

describe('a jexl: value in a path write', () => {
  const nameIs = "jexl:get(feature,'name')=='EDEN.1'"

  test('keeps the commas of its own call, and a trailing comma makes a list of one', async () => {
    const written = await exportTrack(configWith(basic), [`filter=${nameIs},`])
    const stated = await exportTrack(configWith({ ...basic, filter: [nameIs] }))
    expect(written).toBe(stated)
    expect(written).not.toContain('EDEN.2')
  }, 60000)

  test('writes one expression into a member', async () => {
    const callback = "jexl:get(feature,'start')>=0?'red':'blue'"
    const written = await exportTrack(configWith(basic), [
      `encoding.color.value=${callback}`,
    ])
    const stated = await exportTrack(
      configWith({ ...basic, encoding: { color: { value: callback } } }),
    )
    expect(written).toBe(stated)
    expect(written).toContain('fill="rgb(255,0,0)"')
  }, 60000)
})

describe('a jexl: color field', () => {
  test('exports the track', async () => {
    const svg = await exportTrack(
      configWith({
        ...basic,
        encoding: {
          color: {
            field: "jexl:get(feature,'name')",
            scale: { domain: ['EDEN.1'] },
          },
        },
      }),
    )
    expect(svg).toContain('<svg')
    expect(svg).toContain('EDEN.1')
  }, 60000)
})

describe('a mark declared in paths', () => {
  const marksConfig = (...list: Record<string, unknown>[]) =>
    configWith({ type: 'LinearMarkDisplay', marks: list })

  test('draws what the same list stated as JSON draws', async () => {
    const written = await exportTrack(configWith(basic), [
      'display:marks',
      'marks.0.mark=bar',
      'marks.0.encoding.y=score',
      'marks.0.encoding.color.field=strand',
      'marks.1.mark=point',
      'marks.1.encoding.y=score',
      'marks.1.encoding.color.value=purple',
    ])
    const stated = await exportTrack(
      marksConfig(
        { mark: 'bar', encoding: { y: 'score', color: { field: 'strand' } } },
        { mark: 'point', encoding: { y: 'score', color: { value: 'purple' } } },
      ),
    )
    expect(written).toBe(stated)
    expect(written).toContain('<svg')
  }, 60000)

  test('reaches a transform step and a second mark', async () => {
    const written = await exportTrack(configWith(basic), [
      'display:marks',
      'marks.0.mark=bar',
      'marks.0.transform.0.type=bin',
      'marks.0.transform.0.step=5000',
      'marks.0.transform.1.type=aggregate',
      'marks.0.transform.1.groupby=start,end',
      'marks.0.transform.1.ops.0.op=count',
      'marks.0.encoding.y=count',
      'marks.1.mark=point',
      'marks.1.encoding.y=score',
      'marks.1.encoding.shape.value=diamond',
    ])
    const stated = await exportTrack(
      marksConfig(
        {
          mark: 'bar',
          transform: [
            { type: 'bin', step: 5000 },
            {
              type: 'aggregate',
              groupby: ['start', 'end'],
              ops: [{ op: 'count' }],
            },
          ],
          encoding: { y: 'count' },
        },
        {
          mark: 'point',
          encoding: { y: 'score', shape: { value: 'diamond' } },
        },
      ),
    )
    expect(written).toBe(stated)
  }, 60000)

  test('a JSON modifier states the list the config would', async () => {
    const list = [
      { mark: 'bar', encoding: { y: 'score' } },
      { mark: 'point', encoding: { y: 'score', color: { value: 'purple' } } },
    ]
    const written = await exportTrack(configWith(basic), [
      'display:marks',
      JSON.stringify({ marks: list }),
    ])
    expect(written).toBe(await exportTrack(marksConfig(...list)))
  }, 60000)

  test('a path repaints one mark of a list the config declares', async () => {
    const bar = { mark: 'bar', encoding: { y: 'score' } }
    const point = (color: string) => ({
      mark: 'point',
      encoding: { y: 'score', color: { value: color } },
    })
    const declared = marksConfig(bar, point('purple'))
    const repainted = await exportTrack(declared, [
      'marks.1.encoding.color.value=red',
    ])
    expect(repainted).toBe(await exportTrack(marksConfig(bar, point('red'))))
    expect(repainted).not.toBe(await exportTrack(declared))
  }, 60000)

  // the display's own rule list, reached through a path rather than JSON
  test('a mark the rule list refuses fails the export', async () => {
    await expect(
      exportTrack(configWith(basic), ['display:marks', 'marks.0.mark=bar']),
    ).rejects.toThrow(/mark 0 encoding\.y: /)
  }, 60000)

  // A `y` the data does not carry draws an axis with nothing under it. The app
  // says so in a corner indicator, which nobody can open on a PNG, so the
  // picture of an empty plot got written with the field name nowhere in it.
  test('a y the data does not carry fails the run rather than writing an empty plot', async () => {
    await expect(
      exportTrack(configWith(basic), [
        'display:marks',
        'marks.0.mark=bar',
        'marks.0.encoding.y=nosuchfield',
      ]),
    ).rejects.toThrow(/plotted none of its \d+ features.*nosuchfield/s)
  }, 60000)

  // Fetching nothing is a different answer, and an ordinary one.
  test('a region with no features is not a failure', async () => {
    const svg = await exportTrack(
      configWith(basic),
      ['display:marks', 'marks.0.mark=bar', 'marks.0.encoding.y=score'],
      ['ctgA:24,000-25,000'],
    )
    expect(svg).toContain('<svg')
  }, 60000)
})

// `name:` and `index:` set up a track opened from a file; a config's own track
// has neither to set, so the run says so, as Desktop lists them unapplied
test("name: and index: on a config's track are reported and draw the same", async () => {
  const config = configWith(basic)
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined)
  const renamed = await exportTrack(config, ['name:Renamed', 'index:g.tbi'])
  const warnings = warn.mock.calls.map(([line]) => `${line}`)
  warn.mockRestore()
  expect(warnings).toContainEqual(
    expect.stringContaining('name:Renamed, index:g.tbi on --track "genes"'),
  )
  expect(renamed).toBe(await exportTrack(config))
}, 60000)

// as in jb2capture and Desktop, the app's default id for the sequence track
// names it whatever trackId the config gives it
test('--track ReferenceSequenceTrack opens a sequence track the config gives its own id', async () => {
  const config = configWith(basic)
  const exportSequence = (trackId: string) =>
    renderRegion({
      config,
      loc: 'ctgA:1-200',
      showTracks: [['track', [trackId]]],
      noRasterize: true,
      width: 800,
    })
  const svg = await exportSequence('volvox_refseq')
  expect(await exportSequence('ReferenceSequenceTrack')).toBe(svg)
  expect(await exportSequence('volvox-ReferenceSequenceTrack')).toBe(svg)
}, 60000)
