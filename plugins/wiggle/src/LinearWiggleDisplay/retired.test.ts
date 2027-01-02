import PluginManager from '@jbrowse/core/PluginManager'
import { readConfObject } from '@jbrowse/core/configuration'
import { migrateRetiredDisplays } from '@jbrowse/core/pluggableElementTypes/models'

import configSchema from './configSchema.ts'
import registerLinearWiggleDisplay from './index.ts'
import { foldMultiWiggleRendering, retiredState } from './retired.ts'

test.each([
  ['multirowxy', 'xyplot', 'source'],
  ['multirowdensity', 'density', 'source'],
  ['multirowline', 'line', 'source'],
  ['multiline', 'line', ''],
  ['xyplot', 'xyplot', ''],
])('the multi display’s %s is %s with rows %j', (old, plot, rows) => {
  expect(foldMultiWiggleRendering({ defaultRendering: old })).toEqual({
    defaultRendering: plot,
    rows,
  })
})

test('the layout joins an arrangement already lifted', () => {
  expect(
    foldMultiWiggleRendering({
      defaultRendering: 'multirowxy',
      rows: { sort: ['b', 'a'] },
    }),
  ).toEqual({
    defaultRendering: 'xyplot',
    rows: { sort: ['b', 'a'], field: 'source' },
  })
})

test.each(['multirowxy', 'multiline', 'multirowdensity'])(
  'folding a folded %s entry changes nothing',
  rendering => {
    const once = foldMultiWiggleRendering({ defaultRendering: rendering })
    expect(foldMultiWiggleRendering(once)).toEqual(once)
  },
)

test('an entry with no rendering is left alone', () => {
  const entry = { height: 300 }
  expect(foldMultiWiggleRendering(entry)).toBe(entry)
})

test.each([
  ['avg', 'score', 'none'],
  ['max', 'maxScore', 'none'],
  ['whiskers', 'score', 'min-max'],
])(
  'a v4 session’s summaryScoreMode %s is y %s, extent %s',
  (mode, field, extent) => {
    expect(retiredState.lift({ summaryScoreMode: mode })).toMatchObject({
      encoding: { y: { field } },
      mark: { extent },
    })
    expect(retiredState.keys).toContain('summaryScoreMode')
  },
)

test('a v4 session’s plot and summary mode load as one mark', () => {
  const lifted = retiredState.lift({
    rendererTypeNameState: 'linecenter',
    summaryScoreMode: 'whiskers',
  })
  const conf = configSchema.create({
    type: 'LinearWiggleDisplay',
    displayId: 'test',
    ...lifted,
  })
  expect(readConfObject(conf, ['mark', 'type'])).toBe('line')
  expect(readConfObject(conf, ['mark', 'interpolate'])).toBe('linear')
  expect(readConfObject(conf, ['mark', 'extent'])).toBe('min-max')
})

test('a v4 session’s resolution is data.resolution', () => {
  expect(retiredState.lift({ resolution: 5 })).toMatchObject({
    data: { resolution: 5 },
  })
  expect(retiredState.lift({ resolution: 5 })).not.toHaveProperty('resolution')
})

// v4's showTrack copied a config entry's keys onto the display it opened
describe('v4 display state written in a config entry', () => {
  function load(entry: Record<string, unknown>) {
    const pm = new PluginManager()
    registerLinearWiggleDisplay(pm)
    pm.createPluggableElements()
    const { displays } = migrateRetiredDisplays(pm, {
      trackId: 't',
      displays: [entry],
    })
    return configSchema.create({ displayId: 'd', ...displays![0] })
  }

  test('posColor and negColor are the ends of a density plot’s ramp', () => {
    const conf = load({
      type: 'LinearWiggleDisplay',
      defaultRendering: 'density',
      height: 20,
      posColor: 'black',
      negColor: 'white',
    })
    expect(readConfObject(conf, ['mark', 'type'])).toBe('rect')
    expect(readConfObject(conf, 'height')).toBe(20)
    expect(
      readConfObject(conf, ['encoding', 'color', 'scale', 'range']),
    ).toEqual(['white', 'black'])
  })

  test('a current slot beside the old key wins', () => {
    const conf = load({
      type: 'LinearWiggleDisplay',
      color: 'red',
      encoding: { color: { value: 'green' } },
    })
    expect(readConfObject(conf, ['encoding', 'color', 'value'])).toBe('green')
  })

  test('a retired multi display keeps its rendering and its layout', () => {
    const conf = load({
      type: 'MultiLinearWiggleDisplay',
      defaultRendering: 'multirowxy',
      layout: [{ name: 'b' }, { name: 'a' }],
    })
    expect(readConfObject(conf, ['rows', 'field'])).toBe('source')
    expect(readConfObject(conf, ['rows', 'sort'])).toEqual(['b', 'a'])
  })

  test('a multi display with its sidebar hidden draws no score axes or key, and keeps its row labels', () => {
    const conf = load({
      type: 'MultiLinearWiggleDisplay',
      defaultRendering: 'multirowxy',
      showSidebar: false,
    })
    expect(readConfObject(conf, ['rows', 'field'])).toBe('source')
    expect(readConfObject(conf, ['rows', 'axis', 'labels'])).toBe(true)
    expect(readConfObject(conf, ['encoding', 'y', 'axis', 'show'])).toBe(false)
    expect(readConfObject(conf, ['legend', 'show'])).toBe(false)
  })

  test('a v4 color callback is left out, naming the track and the setting', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    const callback = "jexl:get(feature,'score')>5?'red':'blue'"
    const conf = load({
      type: 'LinearWiggleDisplay',
      posColor: callback,
      renderers: {
        XYPlotRenderer: { color: callback, summaryScoreMode: 'max' },
      },
    })
    expect(readConfObject(conf, ['encoding', 'color', 'value'])).toBe(
      readConfObject(load({ type: 'LinearWiggleDisplay' }), [
        'encoding',
        'color',
        'value',
      ]),
    )
    expect(readConfObject(conf, ['encoding', 'y', 'field'])).toBe('maxScore')
    expect(warn.mock.calls.flat()).toEqual([
      expect.stringMatching(
        /Track "t": renderers.XYPlotRenderer.color is a callback/,
      ),
      expect.stringMatching(/Track "t": posColor is a callback/),
    ])
    warn.mockRestore()
    expect(() =>
      load({
        type: 'LinearWiggleDisplay',
        encoding: { color: { value: callback } },
      }),
    ).toThrow(/takes no jexl: callback/)
  })

  test('an entry with none of them is left alone', () => {
    const pm = new PluginManager()
    registerLinearWiggleDisplay(pm)
    pm.createPluggableElements()
    const snap = {
      trackId: 't',
      displays: [{ type: 'LinearWiggleDisplay', height: 20 }],
    }
    expect(migrateRetiredDisplays(pm, snap)).toBe(snap)
  })
})
