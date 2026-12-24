import { createJBrowseTheme } from '@jbrowse/core/ui'
import { ThemeProvider } from '@mui/material'
import { fireEvent, render } from '@testing-library/react'

import ConsensusSettingsPanel from './ConsensusSettingsPanel.tsx'
import { useConsensusSettings } from './useConsensusSettings.ts'

function Panel() {
  const settings = useConsensusSettings()
  return (
    <ThemeProvider theme={createJBrowseTheme()}>
      <ConsensusSettingsPanel settings={settings} />
      <span data-testid="depth">{settings.minDepth}</span>
    </ThemeProvider>
  )
}

test('the read depth can be cleared and retyped', () => {
  const { getByDisplayValue, getByTestId } = render(<Panel />)
  const input = getByDisplayValue('1') as HTMLInputElement
  const type = (value: string) => {
    fireEvent.change(input, { target: { value } })
  }
  type('')
  expect(input.value).toBe('')
  expect(getByTestId('depth').textContent).toBe('1')
  type('5')
  expect(input.value).toBe('5')
  expect(getByTestId('depth').textContent).toBe('5')
  type('0')
  expect(getByTestId('depth').textContent).toBe('1')
})
