import '@testing-library/jest-dom'

import { render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import FeatureMenu from './FeatureMenu.tsx'

import type { SimpleFeatureSerialized } from '@jbrowse/core/util'
import type { BreakpointSplitViewHost } from '@jbrowse/sv-core'

jest.mock('@jbrowse/sv-core', () => ({
  ...jest.requireActual('@jbrowse/sv-core'),
  hasBreakpointSplitView: () => true,
}))

const session = {
  assemblyManager: {
    get: () => ({
      initialized: true,
      isValidRefName: (refName: string) => refName.startsWith('chr'),
    }),
  },
} as unknown as BreakpointSplitViewHost

async function menuLabels(feature: SimpleFeatureSerialized) {
  const user = userEvent.setup()
  render(
    <FeatureMenu
      spreadsheetViewId="sheet"
      assemblyName="hg38"
      session={session}
      feature={feature}
      trackIds={[]}
      svEventFor={() => undefined}
      onOpenLinear={() => {}}
    />,
  )
  await user.click(screen.getByRole('button'))
  await screen.findByText('Open in linear genome view')
  return screen.getAllByRole('menuitem').map(m => m.textContent)
}

test('a breakend row offers its breakends', async () => {
  expect(
    await menuLabels({
      uniqueId: 'a',
      refName: 'chr1',
      start: 100,
      end: 101,
      ALT: ['C]chr5:900]'],
    }),
  ).toContain('Show both breakends')
})

test('a breakend row whose mate is on a contig the assembly lacks offers no breakends', async () => {
  expect(
    await menuLabels({
      uniqueId: 'a',
      refName: 'chr1',
      start: 100,
      end: 101,
      ALT: ['C]hs37d5:900]'],
    }),
  ).toEqual(['Open in linear genome view'])
})

test('a plain interval row offers no breakends', async () => {
  expect(
    await menuLabels({ uniqueId: 'b', refName: 'chr1', start: 5, end: 9 }),
  ).toEqual(['Open in linear genome view'])
})
