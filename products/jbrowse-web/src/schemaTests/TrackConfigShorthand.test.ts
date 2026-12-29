import PluginManager from '@jbrowse/core/PluginManager'
import { readConfObject } from '@jbrowse/core/configuration'
import { getSnapshot } from '@jbrowse/mobx-state-tree'

import configSnapshot from '../../test_data/volvox/config.json' with { type: 'json' }
import corePlugins from '../corePlugins.ts'

import type { AnyConfigurationModel } from '@jbrowse/core/configuration'

// Exercises the `displayDefaults: {...}` track-config shorthand
// (expandTrackConfigShorthand) end to end with the full set of jbrowse-web
// plugins, using the example tracks in test_data/volvox/config.json. Confirms
// settings route to the right display configs by slot name after
// preProcessSnapshot runs during hydration.
function makePluginManager() {
  return new PluginManager(corePlugins.map(P => new P()))
    .createPluggableElements()
    .configure()
}

function hydrateTrack(trackId: string) {
  const pluginManager = makePluginManager()
  const snap = configSnapshot.tracks.find(t => t.trackId === trackId)
  if (!snap) {
    throw new Error(`track ${trackId} not found in volvox config`)
  }
  const { configSchema } = pluginManager.getTrackType(snap.type)
  return configSchema.create(snap, {
    pluginManager,
  }) as AnyConfigurationModel & {
    displays: AnyConfigurationModel[]
  }
}

function display(conf: { displays: AnyConfigurationModel[] }, type: string) {
  const found = conf.displays.find(d => readConfObject(d, 'type') === type)
  if (!found) {
    throw new Error(`display ${type} not found`)
  }
  return found
}

const VALUE = ['encoding', 'color', 'value']

test('displayDefaults shorthand color lands on the LinearBasicDisplay', () => {
  // the object form (displayDefaults: {...}) was expanded to the array form
  // during hydration; the color routed to the display that defines a `color` slot
  const conf = hydrateTrack('gff3tabix_genes_shorthand_color')
  expect(readConfObject(display(conf, 'LinearBasicDisplay'), VALUE)).toBe(
    '#6a3d9a',
  )
})

test('one track-wide color reaches every variant display', () => {
  const conf = hydrateTrack('volvox_filtered_vcf_shorthand')
  // the variant display's cell color is a color object too, so a
  // track-wide color paints its alt cells
  for (const type of ['LinearVariantDisplay', 'ChordVariantDisplay']) {
    expect(readConfObject(display(conf, type), VALUE)).toBe('#1f78b4')
  }
})

function hydrate(type: string, displayDefaults: Record<string, unknown>) {
  const pluginManager = makePluginManager()
  return pluginManager.getTrackType(type).configSchema.create(
    {
      trackId: 'routed',
      type,
      assemblyNames: ['volvox'],
      adapter:
        type === 'VariantTrack'
          ? { type: 'VcfAdapter', uri: 'volvox.filtered.vcf' }
          : type === 'AlignmentsTrack'
            ? { type: 'BamAdapter', uri: 'volvox-sorted.bam' }
            : { type: 'Gff3Adapter', uri: 'volvox.gff3' },
      displayDefaults,
    },
    { pluginManager },
  ) as AnyConfigurationModel & { displays: AnyConfigurationModel[] }
}

function colorOf(conf: { displays: AnyConfigurationModel[] }, type: string) {
  return getSnapshot(display(conf, type).encoding.color)
}

// Every variant display reads a field of its color, so one track-wide setting
// colors the records, the genotype cells and the chords alike.
test('a variant color field reaches every variant display', () => {
  const conf = hydrate('VariantTrack', {
    encoding: { color: { field: 'svType' } },
  })
  for (const type of ['LinearVariantDisplay', 'ChordVariantDisplay']) {
    expect(colorOf(conf, type)).toEqual({ field: 'svType' })
  }
})

// `r2` is a field the GWAS adapter joins, so `{ field: 'r2' }` is a field
// like any other to the routing and reaches the feature display, where it
// paints a field the features lack (ADR-135).
test.each(['type', 'r2'])(
  'a color field %s reaches the displays whose color is an object',
  field => {
    const conf = hydrate('FeatureTrack', { encoding: { color: { field } } })
    expect(colorOf(conf, 'LinearBasicDisplay')).toEqual({ field })
  },
)

test('the flat scale string inside the channel fails the load, naming the object to write', () => {
  expect(() =>
    hydrate('FeatureTrack', { encoding: { color: { scale: 'ordinal' } } }),
  ).toThrow('write encoding.color.scale: { "type": "ordinal" }')
})

test('a misspelt member of a channel is named, and the track draws the rest', () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const conf = hydrate('FeatureTrack', {
    encoding: { color: { field: 'type', scheem: 'tableau' } },
  })
  const said = warn.mock.calls.map(args => String(args[0]))
  warn.mockRestore()
  expect(colorOf(conf, 'LinearBasicDisplay')).toEqual({ field: 'type' })
  expect(said).toContainEqual(expect.stringMatching(/does not declare scheem/))
})

describe('a value the display a track opens on refuses', () => {
  const said = (type: string, displayDefaults: Record<string, unknown>) => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      hydrate(type, displayDefaults)
      // the preprocessor runs again when the union picks the track's schema
      return [...new Set(warn.mock.calls.map(args => String(args[0])))]
    } finally {
      warn.mockRestore()
    }
  }

  test('is named where only a display behind it takes the value', () => {
    expect(
      said('AlignmentsTrack', { filter: ["jexl:get(feature,'score')>20"] }),
    ).toEqual([
      expect.stringMatching(
        /displayDefaults\.filter reaches only LinearMarkDisplay, not LinearAlignmentsDisplay, which the track opens on \(.*this filter computes none/,
      ),
    ])
  })

  // the chord display draws in the circular view and paints no ramp
  test('says nothing of a display in another view', () => {
    expect(
      said('VariantTrack', {
        encoding: { color: { field: 'score', scale: { type: 'linear' } } },
      }),
    ).toEqual([])
  })
})
