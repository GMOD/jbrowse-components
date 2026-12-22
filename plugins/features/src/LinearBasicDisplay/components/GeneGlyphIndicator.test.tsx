import { createJBrowseTheme } from '@jbrowse/core/ui'
import { trackControlTestId } from '@jbrowse/display-ui'
import { containingLgv } from '@jbrowse/plugin-linear-genome-view'
import { ThemeProvider } from '@mui/material'
import { render } from '@testing-library/react'

import GeneGlyphIndicator from './GeneGlyphIndicator.tsx'

import type { LinearFeatureBaseDisplayModel } from '../baseModel.ts'

jest.mock('@jbrowse/plugin-linear-genome-view', () => ({
  containingLgv: jest.fn(),
}))

function noticeText(isTopLevelView: boolean) {
  jest
    .mocked(containingLgv)
    .mockReturnValue({ isTopLevelView } as ReturnType<typeof containingLgv>)
  const model = {
    geneGlyphNotice: {
      collapsed: true,
      dismissed: false,
      mode: 'representative',
      picks: { byTag: { 'MANE Select': 2 }, byLength: 0 },
      setMode: jest.fn(),
      dismiss: jest.fn(),
    },
  } as unknown as LinearFeatureBaseDisplayModel
  const { getByTestId } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <GeneGlyphIndicator model={model} />
    </ThemeProvider>,
  )
  return getByTestId(trackControlTestId('isoform')).textContent
}

test('a view of its own names the rule on a chip', () => {
  expect(noticeText(true)).toBe('MANE Select')
})

test('a row of a stacked view shows the icon alone', () => {
  expect(noticeText(false)).toBe('')
})
