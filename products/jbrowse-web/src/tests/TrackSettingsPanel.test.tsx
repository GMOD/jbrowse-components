import '@testing-library/jest-dom'

import { getEditableTrackConfigById } from '@jbrowse/core/util/types'
import { getSnapshot } from '@jbrowse/mobx-state-tree'
import { act, fireEvent, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { createView, doBeforeEach, volvoxConfigWithTracks } from './util.tsx'

const delay = { timeout: 30000 }
const VCF = 'volvox_filtered_vcf'

beforeEach(() => {
  doBeforeEach()
})

async function setup(id = VCF, patch: Record<string, unknown> = {}) {
  const config = volvoxConfigWithTracks([id])
  const ret = await createView(
    {
      ...config,
      tracks: config.tracks.map((t: object) => ({ ...t, ...patch })),
    },
    false,
  )
  const { view, session } = ret
  view.setNewView(0.05, 5000)
  const conf = () => getEditableTrackConfigById(session, id) as any
  const openPanel = async () => {
    act(() => {
      session.editConfiguration({ trackId: id })
    })
    return within(await ret.findByTestId('configEditor', {}, delay))
  }
  const delta = () => session.trackConfigDeltas[id] as any
  return { ...ret, conf, openPanel, delta }
}

function type(field: HTMLElement, value: string) {
  fireEvent.change(field, { target: { value } })
}

test('the panel and an unapplied file follow an undo', async () => {
  const { rootModel, openPanel, delta } = await setup()
  const { history } = rootModel as any
  const panel = await openPanel()
  type(panel.getByLabelText('Name'), 'Wrong name')
  await waitFor(() => {
    expect(history.canUndo).toBe(true)
    expect(delta()?.name).toBe('Wrong name')
  }, delay)
  type(panel.getAllByTestId('urlInput')[0]!, 'other.vcf.gz')
  act(() => {
    history.undo()
  })
  expect(panel.getByLabelText('Name')).toHaveValue('volvox filtered vcf')
  type(panel.getByLabelText('Description'), 'typed after undo')
  fireEvent.click(panel.getByText('Apply'))
  await waitFor(() => {
    expect(delta()).toMatchObject({
      description: 'typed after undo',
      adapter: { vcfGzLocation: { uri: 'other.vcf.gz' } },
    })
    expect(delta().name).toBeUndefined()
  }, delay)
}, 60000)

test('an added file takes the focus, and Enter applies it', async () => {
  const { conf, openPanel } = await setup()
  const panel = await openPanel()
  const user = userEvent.setup()
  await user.click(panel.getByText('Samples table'))
  expect(panel.getAllByTestId('urlInput').at(-1)).toHaveFocus()
  await user.paste('samples.tsv')
  await user.keyboard('{Enter}')
  expect(conf().adapter.samplesTsvLocation.uri).toBe('samples.tsv')
  expect(panel.queryByText('Apply')).toBeNull()
}, 60000)

test('a category is picked from the ones in use', async () => {
  const { conf, openPanel, findByRole } = await setup()
  const panel = await openPanel()
  const category = panel.getByLabelText('Category')
  fireEvent.mouseDown(category)
  expect(await findByRole('option', { name: 'Variants' })).toBeInTheDocument()
  type(category, 'Alignments > RNA-seq')
  fireEvent.keyDown(category, { key: 'Enter' })
  expect(getSnapshot<any>(conf()).category).toEqual(['Alignments', 'RNA-seq'])
}, 60000)

test('an index file of the other kind changes the index type', async () => {
  const { conf, openPanel } = await setup('volvox_bam', {
    adapter: {
      type: 'BamAdapter',
      bamLocation: { uri: 'volvox-sorted.bam' },
      index: {
        indexType: 'CSI',
        location: { uri: 'volvox-sorted.bam.csi' },
      },
    },
  })
  const panel = await openPanel()
  const swap = (uri: string) => {
    type(panel.getAllByTestId('urlInput')[1]!, uri)
    fireEvent.click(panel.getByText('Apply'))
    return conf().adapter.index.indexType
  }
  expect(swap('volvox-sorted.bam.bai')).toBe('BAI')
  expect(swap('volvox-sorted.bam.csi')).toBe('CSI')
}, 60000)

const MCSCAN = {
  type: 'SyntenyTrack',
  assemblyNames: ['volvox', 'volvox2'],
  adapter: {
    type: 'MCScanBlocksAdapter',
    uri: 'x.blocks',
    genomeColumns: [
      { assemblyName: 'volvox', bedLocation: 'a.bed' },
      { assemblyName: 'volvox2', bedLocation: 'b.bed' },
    ],
  },
}

test("an MCScan track lists each genome's BED", async () => {
  const { openPanel, conf } = await setup(VCF, MCSCAN)
  const panel = await openPanel()
  expect(panel.getByText('MCScan blocks file')).toBeInTheDocument()
  expect(panel.getByText('BED file (volvox2)')).toBeInTheDocument()
  // the adapter's reference page has no anchor for a column's slot
  expect(panel.queryByText('What goes in this file')).toBeNull()
  type(panel.getAllByTestId('urlInput')[2]!, 'c.bed')
  fireEvent.click(panel.getByText('Apply'))
  expect(conf().adapter.genomeColumns[1].bedLocation.uri).toBe('c.bed')
}, 60000)

test('a multi-bigWig track opens the same panel, its bigWigs in view', async () => {
  const { openPanel } = await setup(VCF, {
    type: 'MultiQuantitativeTrack',
    adapter: { type: 'MultiWiggleAdapter', bigWigs: ['a.bw', 'b.bw'] },
  })
  const panel = await openPanel()
  expect(panel.getByLabelText('Name')).toBeInTheDocument()
  expect(panel.getByText('bigWigs')).toBeInTheDocument()
}, 60000)
