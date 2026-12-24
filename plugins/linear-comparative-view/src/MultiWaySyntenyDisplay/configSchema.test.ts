import {
  applyConfSettings,
  getConfigurationSchemaMetadata,
  readConfObject,
} from '@jbrowse/core/configuration'
import { owningSlots } from '@jbrowse/core/util/unknownSnapshotKeys'
import { FEATURE_NAME_FIELD } from '@jbrowse/plugin-features'

import { configSchemaFactory } from './configSchema.ts'

const schema = configSchemaFactory()

function make(snapshot: Record<string, unknown> = {}) {
  return schema.create({
    type: 'MultiWaySyntenyDisplay',
    displayId: 'labels',
    ...snapshot,
  })
}

test('publishes no byte gate slot, which it never reads', () => {
  const { definition } = getConfigurationSchemaMetadata(schema)!
  expect(definition).not.toHaveProperty('fetchSizeLimit')
  expect(definition).not.toHaveProperty('forceLoad')
  expect(make().displayId).toBe('labels')
  expect(readConfObject(make(), 'height')).toBe(240)
})

test('gene labels read the name, else the ID, and show by default', () => {
  const config = make()
  expect(readConfObject(config, ['labels', 'name', 'field'])).toBe(
    FEATURE_NAME_FIELD,
  )
  expect(readConfObject(config, ['labels', 'name', 'show'])).toBe(true)
})

test('the lanes take rows.tree, a newick, and an axis with no labels slot', () => {
  const loaded = make({ rows: { tree: '(b,a);' } })
  expect(readConfObject(loaded, ['rows', 'tree', 'newick'])).toBe('(b,a);')
  expect(
    applyConfSettings(make(), { rows: { axis: { labels: false } } }).failed,
  ).toEqual([expect.objectContaining({ key: 'rows' })])
})

test('the lanes take rows.colors, a color by assembly name', () => {
  const config = make({ rows: { colors: { volvox: 'red' } } })
  expect(readConfObject(config, ['rows', 'colors'])).toEqual({ volvox: 'red' })
  expect(
    applyConfSettings(make(), { rows: { colors: { volvox_random: '#00f' } } })
      .failed,
  ).toEqual([])
})

test('a lane list written as lanes points at rows.sort and rows.kept', () => {
  expect(owningSlots(getConfigurationSchemaMetadata(schema), 'lanes')).toEqual([
    'rows.sort',
    'rows.kept',
  ])
})
