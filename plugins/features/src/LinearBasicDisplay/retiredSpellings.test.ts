import PluginManager from '@jbrowse/core/PluginManager'
import { readConfObject } from '@jbrowse/core/configuration'
import { preprocessTrackConfigSnapshot } from '@jbrowse/core/pluggableElementTypes/models'
import { types } from '@jbrowse/mobx-state-tree'
import LinearGenomeViewPlugin from '@jbrowse/plugin-linear-genome-view'

import FeaturesPlugin from '../index.ts'

// This display's whole migration is its config schema's `preProcessSnapshot`,
// with no second registration on the DisplayType. A track holds its displays in
// `types.array(pluginManager.pluggableConfigSchemaType('display'))`, a bare
// union with no dispatcher, and the pair below is what says a member's
// preprocessor runs while the union works out which display an entry is: a
// legacy value the preprocessor rewrites loads, and one nothing rewrites is
// still refused by the slot's enumeration.
function pluginManager() {
  const pm = new PluginManager([
    new LinearGenomeViewPlugin(),
    new FeaturesPlugin(),
  ])
  pm.createPluggableElements()
  pm.configure()
  return pm
}

const base = { type: 'LinearBasicDisplay', displayId: 'd' }

test('a retired preset survives the display union as the slots it became', () => {
  const displays = types.array(
    pluginManager().pluggableConfigSchemaType('display'),
  )
  const [removed, collapsed, compact] = displays.create([
    { ...base, displayMode: 'reducedRepresentation' },
    { ...base, displayId: 'e', displayMode: 'collapsed' },
    { ...base, displayId: 'f', displayMode: 'superCompact' },
  ])
  expect(readConfObject(removed!, 'compactness')).toBe('normal')
  expect(readConfObject(collapsed!, 'collapsed')).toBe(true)
  expect(readConfObject(compact!, 'compactness')).toBe('superCompact')
  expect(readConfObject(compact!, 'collapsed')).toBe(false)
  expect(() => displays.create([{ ...base, compactness: 'notAMode' }])).toThrow(
    /compactness/,
  )
  expect(() => displays.create([{ ...base, displayMode: 'huge' }])).toThrow(
    /compactness/,
  )
})

test('a retired color key becomes the slot that replaced it', () => {
  const conf = pluginManager()
    .getDisplayType('LinearBasicDisplay')
    .configSchema.create({ ...base, color1: 'red' })
  expect(readConfObject(conf, ['encoding', 'color', 'value'])).toBe('red')
})

// A v4 name the entry spells is the entry's own setting, so it has to beat a
// current name the shorthand carries — which it can do only by already being
// the current name when the two merge. `basicRetired` is declared for that
// reason, and these are the inputs that say so.
function entryAgainstShorthand(
  entry: Record<string, unknown>,
  displayDefaults: Record<string, unknown>,
) {
  const out = preprocessTrackConfigSnapshot(pluginManager(), {
    type: 'FeatureTrack',
    trackId: 't',
    name: 't',
    assemblyNames: ['volvox'],
    adapter: { type: 'BedTabixAdapter', uri: 'x.bed.gz' },
    displays: [{ ...base, displayId: 't-LinearBasicDisplay', ...entry }],
    displayDefaults,
  })
  return (out.displays as Record<string, unknown>[]).find(
    d => d.type === 'LinearBasicDisplay',
  )
}

test('a retired color on the entry beats the shorthand’s current one', () => {
  expect(
    entryAgainstShorthand(
      { color1: 'red' },
      { encoding: { color: { value: 'blue' } } },
    ),
  ).toMatchObject({ encoding: { color: { value: 'red' } } })
})
