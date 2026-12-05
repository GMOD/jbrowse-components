// The routing contract of BaseDisplay.applyDisplaySettings: slots apply, the
// `type` key and unknown keys report as unapplied instead of vanishing, state
// setters fire only behind the allowSetters opt-in, and a write that throws
// costs its own key rather than the rest of the bag — landing in `failed`,
// which is separate from `unapplied` because only `failed` means the caller
// got something wrong.
import { types } from '@jbrowse/mobx-state-tree'

import {
  ConfigurationSchema,
  readConfObject,
} from '../../configuration/index.ts'
import { BaseDisplay } from './BaseDisplayModel.tsx'

const valueScaleSchema = ConfigurationSchema(
  'TestValueScale',
  {
    type: { type: 'string', defaultValue: 'linear' },
    domainMin: { type: 'maybeNumber' },
    domainMax: { type: 'maybeNumber' },
  },
  { closed: true },
)

const facetSchema = ConfigurationSchema(
  'TestFacet',
  {
    field: { type: 'string', defaultValue: '' },
    domain: { type: 'stringArray', defaultValue: [] },
  },
  { shorthand: 'field', writes: 'whole', closed: true },
)

const configSchema = ConfigurationSchema(
  'TestDisplay',
  {
    height: { type: 'number', defaultValue: 100 },
    scales: ConfigurationSchema(
      'TestScales',
      { y: valueScaleSchema },
      { closed: true },
    ),
    facet: facetSchema,
    // a slot whose preProcess rejects a bad value, to exercise the throwing
    // SLOT path — the one showTrackGeneric notifies on
    label: {
      type: 'string',
      defaultValue: '',
      preProcess: (value: unknown) => {
        if (typeof value !== 'string') {
          throw new Error('label must be a string')
        }
        return value
      },
    },
  },
  { explicitIdentifier: 'displayId' },
)

const TestDisplay = types
  .compose(
    BaseDisplay,
    types.model({
      // the schema directly rather than ConfigurationReference: the reference
      // resolves through a containing track, which is machinery this contract
      // does not depend on
      configuration: configSchema,
      resolution: 1,
      layoutMode: 'stack',
    }),
  )
  .actions(self => ({
    setResolution(resolution: number) {
      self.resolution = Math.min(resolution, 10)
    },
    setExplosive() {
      throw new Error('boom')
    },
  }))

function makeDisplay() {
  return TestDisplay.create({
    type: 'TestDisplay',
    configuration: { displayId: 'd1' },
  })
}

test('a slot key applies to the config and reports as applied', () => {
  const display = makeDisplay()
  const report = display.applyDisplaySettings({ height: 55 })
  expect(readConfObject(display.configuration, 'height')).toBe(55)
  expect(report).toEqual({ applied: ['height'], unapplied: [], failed: [] })
})

test('type, unknown, and empty keys report as unapplied instead of vanishing', () => {
  const display = makeDisplay()
  const report = display.applyDisplaySettings({
    type: 'OtherDisplay',
    nonsense: 1,
    '': 2,
  })
  expect(report.applied).toEqual([])
  expect(report.unapplied).toEqual([
    { key: 'type', reason: 'display-type' },
    { key: 'nonsense', reason: 'no-slot' },
    { key: '', reason: 'no-slot' },
  ])
})

test('a key no slot takes names the slots it belongs in', () => {
  const display = makeDisplay()
  expect(
    display.applyDisplaySettings({ domainMin: 0, field: 'x', nonsense: 1 })
      .unapplied,
  ).toEqual([
    { key: 'domainMin', reason: 'no-slot', owners: ['scales.y.domainMin'] },
    { key: 'field', reason: 'no-slot', owners: ['facet.field'] },
    { key: 'nonsense', reason: 'no-slot' },
  ])
  const MisnamingDisplay = types.compose(
    BaseDisplay,
    types.model({
      configuration: ConfigurationSchema(
        'TestMisnamingDisplay',
        { facet: facetSchema },
        {
          explicitIdentifier: 'displayId',
          misnamed: { domain: 'facet.field' },
        },
      ),
    }),
  )
  expect(
    MisnamingDisplay.create({
      type: 'TestMisnamingDisplay',
      configuration: { displayId: 'd2' },
    }).applyDisplaySettings({ domain: ['a'] }).unapplied,
  ).toEqual([{ key: 'domain', reason: 'no-slot', owners: ['facet.field'] }])
})

// The reason, not a sentence: the two showTrackGeneric paths read this list and
// need `setter-only` apart from `no-slot` to word their own report, and a
// caller cannot recover a reason from prose without parsing it back out.
test('a key with an action and no slot is setter-only, not unknown', () => {
  const display = makeDisplay()
  const report = display.applyDisplaySettings({ resolution: 64, nonsense: 1 })
  expect(report.unapplied).toEqual([
    { key: 'resolution', reason: 'setter-only' },
    { key: 'nonsense', reason: 'no-slot' },
  ])
})

test('a state setter fires only behind allowSetters', () => {
  const display = makeDisplay()
  const declined = display.applyDisplaySettings({ resolution: 64 })
  expect(display.resolution).toBe(1)
  expect(declined.unapplied).toEqual([
    { key: 'resolution', reason: 'setter-only' },
  ])

  const report = display.applyDisplaySettings(
    { resolution: 64 },
    { allowSetters: true },
  )
  // the setter, not a raw write: the clamp proves it
  expect(display.resolution).toBe(10)
  expect(report.applied).toEqual(['resolution (via setter)'])
})

test('a throwing setter costs its key, not the rest of the bag', () => {
  const display = makeDisplay()
  const report = display.applyDisplaySettings(
    { explosive: true, height: 60 },
    { allowSetters: true },
  )
  expect(readConfObject(display.configuration, 'height')).toBe(60)
  expect(report.applied).toEqual(['height'])
  expect(report.unapplied).toEqual([])
  expect(report.failed).toHaveLength(1)
  expect(report.failed[0]!.key).toBe('explosive')
  expect(report.failed[0]!.error).toContain('boom')
})

test('a throwing SLOT lands in failed, separately from unapplied', () => {
  const display = makeDisplay()
  const report = display.applyDisplaySettings({
    label: 42,
    nonsense: 1,
    height: 70,
  })
  // the rest of the bag still applied
  expect(readConfObject(display.configuration, 'height')).toBe(70)
  expect(report.applied).toEqual(['height'])
  // a key that is simply not a slot is NOT a failure — showTrackGeneric sees
  // MST display props here on every correct call
  expect(report.unapplied).toEqual([{ key: 'nonsense', reason: 'no-slot' }])
  expect(report.failed).toHaveLength(1)
  expect(report.failed[0]!.key).toBe('label')
})

// A settings bag, a session spec and a share link all route here, and each one
// names the member it means. Replacing the node — which is what `setSubschema`
// does for the config editor, whose object is whole — reset every member the
// bag did not name, so `{ scales: { y: { domainMin: 5 } } }` cleared a log axis.
test('a partial sub-schema write merges rather than replacing the node', () => {
  const display = makeDisplay()
  display.applyDisplaySettings({ scales: { y: { type: 'log' } } })
  display.applyDisplaySettings({ scales: { y: { domainMin: 5 } } })
  expect(readConfObject(display.configuration, ['scales', 'y', 'type'])).toBe(
    'log',
  )
  expect(
    readConfObject(display.configuration, ['scales', 'y', 'domainMin']),
  ).toBe(5)
})

// A sub-schema that takes a bare string takes one written value, so an object
// handed to it is the whole channel: `{ field }` after `{ field, domain }` is a
// facet with no domain, and a merge would leave the old domain standing with no
// way to clear it.
test('a channel — a sub-schema with a shorthand — replaces whole', () => {
  const display = makeDisplay()
  display.applyDisplaySettings({ facet: { field: 'HP', domain: ['1', '2'] } })
  display.applyDisplaySettings({ facet: { field: 'HP' } })
  expect(readConfObject(display.configuration, ['facet', 'domain'])).toEqual([])
  display.applyDisplaySettings({ facet: 'strand' })
  expect(readConfObject(display.configuration, ['facet', 'field'])).toBe(
    'strand',
  )
})

// A session spec can pin an axis, so it has to be able to unpin one: `null`
// resets a namespace's member the way it resets a slot (ADR-146).
test('null resets a member at any depth of a namespace', () => {
  const display = makeDisplay()
  display.applyDisplaySettings({ scales: { y: { type: 'log', domainMin: 5 } } })
  const report = display.applyDisplaySettings({
    scales: { y: { domainMin: null } },
  })
  expect(report).toEqual({ applied: ['scales'], unapplied: [], failed: [] })
  expect(readConfObject(display.configuration, ['scales', 'y', 'type'])).toBe(
    'log',
  )
  expect(
    readConfObject(display.configuration, ['scales', 'y', 'domainMin']),
  ).toBeUndefined()

  display.applyDisplaySettings({ scales: { y: null } })
  expect(readConfObject(display.configuration, ['scales', 'y', 'type'])).toBe(
    'linear',
  )
})

// A display property with no action lands only through the snapshot a first
// show or a switch builds; on a built display, `no-slot` read as a misspelling
test('a display property with no action is display-prop, not unknown', () => {
  const display = makeDisplay()
  expect(
    display.applyDisplaySettings({ layoutMode: 'pack', nonsense: 1 }).unapplied,
  ).toEqual([
    { key: 'layoutMode', reason: 'display-prop' },
    { key: 'nonsense', reason: 'no-slot' },
  ])
  expect(display.layoutMode).toBe('stack')
})
