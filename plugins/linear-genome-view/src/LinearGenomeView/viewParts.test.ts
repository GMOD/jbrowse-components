import PluginManager from '@jbrowse/core/PluginManager'
import { readConfObject } from '@jbrowse/core/configuration'
import { getSnapshot, types } from '@jbrowse/mobx-state-tree'

import { headerless } from './headerless.ts'
import { stateModelFactory } from './model.ts'

function open(snap: Record<string, unknown>) {
  const pm = new PluginManager([])
  pm.createPluggableElements()
  pm.configure()
  return types
    .model({
      rpcManager: types.frozen(),
      configuration: types.frozen(),
      view: stateModelFactory(pm),
    })
    .create({
      rpcManager: {},
      configuration: {},
      view: { type: 'LinearGenomeView', ...snap },
    }).view
}

type View = ReturnType<typeof open>

let warn: jest.SpyInstance

beforeEach(() => {
  localStorage.clear()
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  warn.mockRestore()
  localStorage.clear()
})

const PARTS = {
  'header.show': (v: View) => readConfObject(v.header, 'show'),
  'header.overview.show': (v: View) =>
    readConfObject(v.header, ['overview', 'show']),
  'emptyMessage.show': (v: View) => readConfObject(v.emptyMessage, 'show'),
  'centerLine.show': (v: View) => v.centerLine.show,
  'cytobands.show': (v: View) => v.cytobands.show,
  'trackOutlines.show': (v: View) => v.trackOutlines.show,
}
type Part = keyof typeof PARTS

const partsOf = (view: View) =>
  Object.fromEntries(Object.entries(PARTS).map(([k, read]) => [k, read(view)]))

const DEFAULTS = {
  'header.show': true,
  'header.overview.show': true,
  'emptyMessage.show': true,
  'centerLine.show': false,
  'cytobands.show': true,
  'trackOutlines.show': true,
}

const nest = (path: string, value: boolean) => {
  const [head = '', ...members] = path.split('.')
  return {
    [head]: members.reduceRight<unknown>((v, k) => ({ [k]: v }), value),
  }
}

// [old key, the value that moves the part off its default, part]
const OLD: [string, boolean, Part][] = [
  ['hideHeader', true, 'header.show'],
  ['hideHeaderOverview', true, 'header.overview.show'],
  ['hideNoTracksActive', true, 'emptyMessage.show'],
  ['showCenterLine', true, 'centerLine.show'],
  ['showCytobands', false, 'cytobands.show'],
  ['showCytobandsSetting', false, 'cytobands.show'],
  ['showTrackOutlines', false, 'trackOutlines.show'],
]

test('an unwritten view draws each part at its default', () => {
  expect(partsOf(open({}))).toEqual(DEFAULTS)
})

test.each(OLD)('%s: %s moves %s and nothing else', (key, value, part) => {
  const moved = { ...DEFAULTS, [part]: !DEFAULTS[part] }
  expect(partsOf(open({ [key]: value }))).toEqual(moved)
  expect(partsOf(open({ init: { [key]: value } }))).toEqual(moved)
  expect(partsOf(open({ [key]: !value }))).toEqual(DEFAULTS)
})

test.each(OLD)('%s: %s loses to a written %s', (key, value, part) => {
  expect(
    partsOf(open({ [key]: value, ...nest(part, DEFAULTS[part]) })),
  ).toEqual(DEFAULTS)
})

test('old keys raise no unknown key warning and save under the new names', () => {
  const view = open(Object.fromEntries(OLD.map(([k, v]) => [k, v])))
  expect(warn).not.toHaveBeenCalled()
  const snap = getSnapshot(view)
  for (const [key] of OLD) {
    expect(snap).not.toHaveProperty(key)
  }
  expect(snap).toMatchObject({
    header: { show: false, overview: { show: false } },
    emptyMessage: { show: false },
    cytobands: { show: false },
    trackOutlines: { show: false },
  })
  expect(partsOf(open(snap as Record<string, unknown>))).toEqual({
    ...partsOf(view),
    'centerLine.show': false,
  })
})

test.each([
  'header',
  'centerLine',
  'cytobands',
  'trackOutlines',
  'translation',
])('%s: null, and a null member, load at the default', part => {
  expect(partsOf(open({ [part]: null }))).toEqual(DEFAULTS)
  const member = part === 'translation' ? 'frame' : 'show'
  expect(partsOf(open({ [part]: { [member]: null } }))).toEqual(DEFAULTS)
})

test('an old header key joins a new overview written beside it', () => {
  expect(
    partsOf(open({ hideHeader: true, header: { overview: { show: false } } })),
  ).toEqual({
    ...DEFAULTS,
    'header.show': false,
    'header.overview.show': false,
  })
})

test('writing the overview leaves the header as it was', () => {
  expect(partsOf(open({ header: { overview: { show: false } } }))).toEqual({
    ...DEFAULTS,
    'header.overview.show': false,
  })
  const view = open({ header: { show: false } })
  view.setShowHeaderOverview(false)
  expect(view.showHeader).toBe(false)
  view.setShowHeader(true)
  expect(view.showHeaderOverview).toBe(false)
})

test('a stored choice seeds a part the snapshot leaves out, and loses to one it writes', () => {
  localStorage.setItem('lgv-showCenterLine', 'true')
  localStorage.setItem('lgv-showCytobands', 'false')
  localStorage.setItem('lgv-showTrackOutlines', 'false')
  expect(partsOf(open({ centerLine: {}, cytobands: {} }))).toEqual({
    ...DEFAULTS,
    'centerLine.show': true,
    'cytobands.show': false,
    'trackOutlines.show': false,
  })
  expect(
    partsOf(
      open({
        showCenterLine: false,
        showCytobandsSetting: true,
        trackOutlines: { show: true },
      }),
    ),
  ).toEqual(DEFAULTS)
})

test('the center line stays out of the snapshot and the other stored parts stay in', () => {
  const snap = getSnapshot(open({ centerLine: { show: true } }))
  expect(snap).not.toHaveProperty('centerLine')
  expect(snap).not.toHaveProperty('header')
  expect(snap).not.toHaveProperty('emptyMessage')
  expect(snap).toMatchObject({
    cytobands: { show: true },
    trackOutlines: { show: true },
  })
})

test('the names v4.3.0 plugins read and call reach the parts', () => {
  const view = open({})
  view.setHideHeader(true)
  view.setHideHeaderOverview(true)
  view.setHideNoTracksActive(true)
  view.setShowCenterLine(true)
  view.setShowCytobands(false)
  view.setShowTrackOutlines(false)
  expect(partsOf(view)).toEqual(
    Object.fromEntries(Object.entries(DEFAULTS).map(([k, v]) => [k, !v])),
  )
  expect(view.hideHeader).toBe(true)
  expect(view.hideHeaderOverview).toBe(true)
  expect(view.hideNoTracksActive).toBe(true)
  expect(view.showCenterLine).toBe(true)
  expect(view.showCytobands).toBe(false)
  expect(view.showTrackOutlines).toBe(false)
  expect(localStorage.getItem('lgv-showCenterLine')).toBe('true')
  expect(localStorage.getItem('lgv-showCytobands')).toBe('false')
  expect(localStorage.getItem('lgv-showTrackOutlines')).toBe('false')
})

test.each([
  ['nothing', {}, false, true],
  ['the overview', { header: { overview: { show: false } } }, false, false],
  ['the old overview', { hideHeaderOverview: true }, false, false],
  ['the header', { header: { show: true } }, true, true],
  ['the old header', { hideHeader: false }, true, true],
])(
  'a row built headerless whose spec writes %s',
  (_name, spec, show, overview) => {
    const parts = partsOf(open(headerless(spec)))
    expect(parts['header.show']).toBe(show)
    expect(parts['header.overview.show']).toBe(overview)
  },
)
