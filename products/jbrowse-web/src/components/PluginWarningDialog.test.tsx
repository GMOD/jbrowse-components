import { fireEvent, render } from '@testing-library/react'

import PluginWarningDialog from './PluginWarningDialog.tsx'

const custom = { name: 'Custom', url: 'https://example.com/custom.js' }

test.each([
  ['own', 'Continue without them'],
  ['session', 'Open the default session'],
  ['config', 'Open without this config'],
  ['reload', 'Continue without them'],
] as const)('the %s prompt says what cancelling does', (kind, label) => {
  const onCancel = jest.fn()
  const { getByRole } = render(
    <PluginWarningDialog
      kind={kind}
      reason={[custom]}
      storeUnreachable={false}
      onConfirm={() => {}}
      onCancel={onCancel}
    />,
  )
  fireEvent.click(getByRole('button', { name: label }))
  expect(onCancel).toHaveBeenCalled()
})

test('each listed plugin shows its url before its name, duplicates included', () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {})
  const { getAllByText } = render(
    <PluginWarningDialog
      kind="session"
      reason={[custom, custom]}
      storeUnreachable={false}
      onConfirm={() => {}}
      onCancel={() => {}}
    />,
  )
  expect(
    getAllByText('https://example.com/custom.js (UMD plugin Custom)'),
  ).toHaveLength(2)
  expect(consoleError).not.toHaveBeenCalled()
  consoleError.mockRestore()
})
