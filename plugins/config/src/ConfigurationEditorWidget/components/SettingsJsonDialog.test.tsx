import PluginManager from '@jbrowse/core/PluginManager'
import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { createJBrowseTheme } from '@jbrowse/core/ui'
import { ThemeProvider } from '@mui/material'
import { fireEvent, render, screen } from '@testing-library/react'

import SettingsJsonDialog from './SettingsJsonDialog.tsx'

const pluginManager = new PluginManager([]).createPluggableElements()
pluginManager.configure()

const ConnectionSchema = ConfigurationSchema(
  'TestConnection',
  { name: { type: 'string', defaultValue: '' } },
  { explicitIdentifier: 'connectionId', explicitlyTyped: true },
)

function renderDialog() {
  const target = ConnectionSchema.create(
    { connectionId: 'first', name: 'x' },
    { pluginManager },
  )
  render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <SettingsJsonDialog target={target} handleClose={() => {}} />
    </ThemeProvider>,
  )
  return screen.getByTestId('settingsJson')
}

function draft(connectionId: string, name: string) {
  return JSON.stringify({ type: 'TestConnection', connectionId, name })
}

test('a changed connectionId is refused with a message under the field', async () => {
  fireEvent.change(renderDialog(), {
    target: { value: draft('second', 'x') },
  })
  expect(await screen.findByText(/connectionId must stay "first"/)).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Apply' })).toHaveProperty(
    'disabled',
    true,
  )
})

test('an unchanged connectionId can be applied', async () => {
  fireEvent.change(renderDialog(), {
    target: { value: draft('first', 'y') },
  })
  await screen.findByDisplayValue(/"y"/)
  expect(screen.queryByText(/must stay/)).toBeNull()
})

test('the reference link opens the schema page', () => {
  renderDialog()
  expect(
    screen.getByRole('link', { name: 'Config reference' }).getAttribute('href'),
  ).toBe('https://jbrowse.org/jb2/docs/config/testconnection/')
})
