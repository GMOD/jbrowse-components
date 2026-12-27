import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import BamAdapter from '../BamAdapter/BamAdapter.ts'
import configSchema from '../BamAdapter/configSchema.ts'
import { unreadTagFields } from './unreadTagFields.ts'

import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'

const localPath = (name: string) => ({
  localPath: require.resolve(`../../test_data/${name}`),
  locationType: 'LocalPathLocation' as const,
})

// volvox-sorted.bam's reads carry MD and NM, and no HP
async function unread(filter: FieldPredicate[], start = 0, end = 2000) {
  const adapter = new BamAdapter(
    configSchema.create({
      bamLocation: localPath('volvox-sorted.bam'),
      index: { location: localPath('volvox-sorted.bam.bai') },
    }),
  )
  const fetchReads = jest.fn((filter: FieldPredicate[]) =>
    firstValueFrom(
      adapter
        .getFeatures(
          { assemblyName: 'volvox', refName: 'ctgA', start, end },
          { filter },
        )
        .pipe(toArray()),
    ),
  )
  const kept = (await fetchReads(filter)).length
  fetchReads.mockClear()
  const fields = await unreadTagFields(filter, kept, fetchReads)
  return { kept, fields, rereads: fetchReads.mock.calls.length }
}

test('a tag no read carries is named, by value or by presence', async () => {
  for (const entry of [{ equal: '1' }, { valid: true }]) {
    expect(await unread([{ field: 'tags.HP', ...entry }])).toEqual({
      kept: 0,
      fields: ['tags.HP'],
      rereads: 1,
    })
  }
})

test('of two tags, only the one no read carries is named', async () => {
  const { fields } = await unread([
    { field: 'tags.NM', valid: true },
    { field: 'tags.HP', equal: '1' },
  ])
  expect(fields).toEqual(['tags.HP'])
})

test('a value no read has, on a tag they carry, names nothing', async () => {
  expect(await unread([{ field: 'tags.NM', equal: '999' }])).toEqual({
    kept: 0,
    fields: [],
    rereads: 1,
  })
})

test('a filter that keeps a read, or tests no tag, reads the region once', async () => {
  const kept = await unread([{ field: 'tags.NM', valid: true }])
  expect(kept.kept).toBeGreaterThan(0)
  expect(kept).toMatchObject({ fields: [], rereads: 0 })
  expect(await unread([{ field: 'flags.UNMAP', equal: true }])).toEqual({
    kept: 0,
    fields: undefined,
    rereads: 0,
  })
})

test('a region with no reads has none to ask', async () => {
  const { fields } = await unread(
    [{ field: 'tags.HP', equal: '1' }],
    49_990,
    49_991,
  )
  expect(fields).toBeUndefined()
})
