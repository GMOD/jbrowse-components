import '@testing-library/jest-dom'

import { createTestSession } from '@jbrowse/web/testUtils'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import { parseBedBuffer } from '../importAdapters/BedImport.ts'
import SpreadsheetTable from './SpreadsheetTable.tsx'

import type { SpreadsheetViewModel } from '../SpreadsheetViewModel.ts'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

const volvox = {
  name: 'volvox',
  sequence: {
    type: 'ReferenceSequenceTrack',
    trackId: 'volvox_refseq',
    adapter: {
      type: 'FromConfigSequenceAdapter',
      features: ['ctgA', 'ctgB'].map(refName => ({
        refName,
        uniqueId: refName,
        start: 0,
        end: 10_000,
        seq: 'a'.repeat(10_000),
      })),
    },
  },
}

const breakend = (
  name: string,
  start: number,
  ALT: string,
  SCORE: number,
  refName = 'ctgA',
) => ({
  feature: {
    uniqueId: name,
    name,
    refName,
    start,
    end: start + 1,
    ALT: [ALT],
  },
  cellData: { ID: name, SCORE },
})

// a pixel here is a base or two, so where a window lands is not exact
const toTen = (bp: number) => Math.round(bp / 10) * 10

async function setup() {
  const session = createTestSession()
  session.addAssemblyConf(volvox)
  session.addSessionTrackConf({
    type: 'FeatureTrack',
    trackId: 'reads',
    name: 'reads',
    assemblyNames: ['volvox'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  const view = (await session.launchView('SpreadsheetView', {
    drilldownTracks: ['reads'],
  })) as SpreadsheetViewModel
  view.setWidth(800)
  await session.assemblyManager.waitForAssembly('volvox')
  view.displaySpreadsheet({
    assemblyName: 'volvox',
    columns: [{ name: 'ID' }, { name: 'SCORE' }],
    rowSet: {
      rows: [
        breakend('a', 1000, 'N[ctgB:2001[', 1),
        breakend('b', 3000, 'N[ctgB:4001[', 4),
        breakend('c', 5000, 'N[ctgB:6001[', 2),
        breakend('virus', 7000, 'N[HPV16:3000[', 3),
        breakend('decoy', 9000, 'N[ctgB:9001[', 5, 'hs37d5'),
      ],
    },
  })
  const sheet = view.spreadsheet!
  render(<SpreadsheetTable model={sheet} />)
  const lgv = () =>
    session.views.find(v => v.type === 'LinearGenomeView') as
      | LinearGenomeViewModel
      | undefined
  const shows = async (name: string, ...loci: string[]) => {
    await waitFor(() => {
      expect(
        lgv()!.visibleRegions.map(
          r => `${r.refName}:${toTen(r.start)}-${toTen(r.end)}`,
        ),
      ).toEqual(loci)
    })
    expect(sheet.rows![sheet.selectedRowId!]!.cellData.ID).toBe(name)
  }
  return { session, sheet, lgv, shows, user: userEvent.setup() }
}

test('a row click opens both ends, and the arrow keys step on in table order', async () => {
  const { sheet, lgv, shows, user } = await setup()
  sheet.setSort('SCORE', true)
  await user.click(await screen.findByText('a'))
  lgv()!.setWidth(800)
  await shows('a', 'ctgA:500-1500', 'ctgB:1500-2500')
  // the rest of each contig is a zoom away
  expect(lgv()!.displayedRegions).toMatchObject([{ start: 0 }, { end: 10_000 }])

  await user.keyboard('{ArrowDown}')
  await shows('c', 'ctgA:4500-5500', 'ctgB:5500-6500')
  await user.keyboard('{ArrowUp}{ArrowUp}')
  await shows('a', 'ctgA:500-1500', 'ctgB:1500-2500')
  await user.keyboard('{Control>}{ArrowDown}{/Control}')
  await shows('a', 'ctgA:500-1500', 'ctgB:1500-2500')
})

test('a number column groups real numbers, sorts by value, and shows an identifier as the file spells it', async () => {
  const { session } = await setup()
  const view = (await session.launchView(
    'SpreadsheetView',
    {},
  )) as SpreadsheetViewModel
  view.displaySpreadsheet({
    assemblyName: 'volvox',
    ...parseBedBuffer(
      new TextEncoder().encode(
        [
          '#chrom\tstart\tend\tname\tscore\tstrand\tid',
          'ctgA\t1\t2\tblank\t0\t+\t\tx',
          'ctgA\t1\t2\tcount\t0\t+\t1234567\tx',
          'ctgA\t1\t2\tpvalue\t0\t+\t1.50e-8\tx',
          'ctgA\t1\t2\tbarcode\t0\t+\t0012\tx',
          'ctgA\t1\t2\tclone\t0\t+\t2310009E13\tx',
        ].join('\n'),
      ),
    ),
  })
  const sheet = view.spreadsheet!
  sheet.setSort('id', true)
  expect(sheet.sortedRows.map(r => r.cellData.id)).toEqual([
    '1.50e-8',
    '0012',
    '1234567',
    '2310009E13',
    '',
  ])
  expect(sheet.csvText()).toContain('0012')
  render(<SpreadsheetTable model={sheet} />)
  for (const text of ['1,234,567', '1.50e-8', '0012', '2310009E13']) {
    expect(await screen.findByText(text)).toBeInTheDocument()
  }
})

test('steps taken while the view opens leave it on the selected row', async () => {
  const { session, lgv, shows, user } = await setup()
  await user.click(await screen.findByText('a'))
  await user.keyboard('{ArrowDown}{ArrowDown}')
  lgv()!.setWidth(800)
  await shows('c', 'ctgA:4500-5500', 'ctgB:5500-6500')
  expect(session.views).toHaveLength(2)
})

test('closing the view while it opens does not stop the next row', async () => {
  const { session, lgv, shows, user } = await setup()
  await user.click(await screen.findByText('a'))
  session.removeView(lgv()!)
  await user.keyboard('{ArrowDown}')
  lgv()!.setWidth(800)
  await shows('b', 'ctgA:2500-3500', 'ctgB:3500-4500')
})

test('a mate on no contig of the assembly leaves the row its own end', async () => {
  const { lgv, shows, user } = await setup()
  await user.click(await screen.findByText('virus'))
  lgv()!.setWidth(800)
  await shows('virus', 'ctgA:6500-7500')
})

test('a row on no contig of the assembly says so once and opens nothing', async () => {
  const { session, lgv, user } = await setup()
  const logged = jest.spyOn(console, 'error').mockImplementation(() => {})
  await user.click(await screen.findByText('decoy'))
  expect(session.snackbarMessages.map(m => m.message)).toEqual([
    'Error: hs37d5 is not in volvox',
  ])
  expect(lgv()).toBeUndefined()
  logged.mockRestore()
})

test("a step keeps the reader's name for the view, and reopens tracks it lost", async () => {
  const { lgv, shows, user } = await setup()
  await user.click(await screen.findByText('a'))
  lgv()!.setWidth(800)
  await shows('a', 'ctgA:500-1500', 'ctgB:1500-2500')
  expect(lgv()!.displayName).toBeUndefined()
  lgv()!.setDisplayName('my tumor view')
  lgv()!.hideTrack('reads')
  await user.keyboard('{ArrowDown}')
  await shows('b', 'ctgA:2500-3500', 'ctgB:3500-4500')
  expect(lgv()!.displayName).toBe('my tumor view')
  await waitFor(() => {
    expect(lgv()!.tracks).toHaveLength(1)
  })
})

test('a mate link opens the mate alone and selects its row', async () => {
  const { lgv, shows, user } = await setup()
  await user.click(screen.getByText('ctgB:4,001'))
  lgv()!.setWidth(800)
  await shows('b', 'ctgB:3500-4500')
})

test('the row menu opens over the row without moving the view', async () => {
  const { lgv, shows, user } = await setup()
  await user.click(screen.getAllByTestId('spreadsheet-row-menu')[0]!)
  const item = await screen.findByText('Open in linear genome view')
  fireEvent.keyDown(item, { key: 'ArrowDown' })
  expect(lgv()).toBeUndefined()
  await user.click(item)
  lgv()!.setWidth(800)
  await shows('a', 'ctgA:500-1500', 'ctgB:1500-2500')
})
