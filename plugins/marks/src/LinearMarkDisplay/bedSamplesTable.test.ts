import { BedTabixAdapter, bedTabixConfigSchema } from '@jbrowse/plugin-bed'
import { waitFor } from '@testing-library/react'
import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import { REGION, createTestEnvironment, workerResult } from './testEnv.ts'

function local(path: string) {
  return { localPath: require.resolve(path), locationType: 'LocalPathLocation' }
}

const LINES = local('./test_data/lines.tsv')

function bedAdapter(samplesTsvLocation: { localPath: string }) {
  return new BedTabixAdapter(
    bedTabixConfigSchema.create({
      bedGzLocation: local('./test_data/depth.bed.gz'),
      index: { location: local('./test_data/depth.bed.gz.tbi') },
      samplesTsvLocation: {
        ...samplesTsvLocation,
        locationType: 'LocalPathLocation',
      },
    }),
  )
}

// The worker's two answers from a real BED and its samples table, fed to a
// display drawing one row per `rows.field`.
async function displayOver(
  rows: Record<string, unknown>,
  samplesTsvLocation: { localPath: string },
) {
  const adapter = bedAdapter(samplesTsvLocation)
  const feats = await firstValueFrom(
    adapter.getFeatures(REGION).pipe(toArray()),
  )
  const env = createTestEnvironment({
    marks: [{ mark: 'rect', encoding: { color: { field: 'cn' } } }],
    rows,
  })
  env.mockRpcCall.mockImplementation((_sessionId: string, method: string) =>
    method === 'MarkGetRowSources'
      ? adapter.listRowSources()
      : new Promise(() => {}),
  )
  const { display } = env.createDisplay()
  display.setRpcData(0, workerResult(display, feats), REGION)
  await waitFor(() => {
    expect(display.rowListingSettled).toBe(true)
  })
  return display
}

test("a BED's samples table gives the rows the features name a column per attribute, and adds none", async () => {
  const display = await displayOver(
    { field: 'sample', annotations: ['type', 'copies'] },
    LINES,
  )
  expect(display.drawnRows.map(row => row.name)).toEqual([
    'Jack',
    'Peking',
    'Wm82',
  ])
  expect(
    display.rowAnnotationColors.map(column => [...column.keys()].sort()),
  ).toEqual([
    ['Jack', 'Peking'],
    ['Jack', 'Peking'],
  ])
  expect(display.rowColumnLabels).toEqual(['Type', 'Copies'])
})

test('a samples table naming none of the rows draws no column, and says so', async () => {
  const display = await displayOver(
    { field: 'name', annotations: ['type'] },
    LINES,
  )
  expect(display.drawnRows.map(row => row.name)).toEqual([
    'f1',
    'f2',
    'f3',
    'f4',
  ])
  expect(display.rowAnnotationColors).toEqual([])
  expect(display.cornerNotices).toContain(
    'rows.annotations: no row carries "type", so it draws no column',
  )
})

test('a samples table that does not load is named in the corner', async () => {
  const logged = jest.spyOn(console, 'error').mockImplementation(() => {})
  const display = await displayOver(
    { field: 'sample', annotations: ['type'] },
    { localPath: `${__dirname}/test_data/missing.tsv` },
  )
  expect(display.drawnRows.map(row => row.name)).toEqual([
    'Jack',
    'Peking',
    'Wm82',
  ])
  expect(
    display.cornerNotices.some(notice =>
      notice.startsWith("Could not list the adapter's rows"),
    ),
  ).toBe(true)
  expect(String(logged.mock.calls[0]?.[0])).toContain('ENOENT')
  logged.mockRestore()
})
