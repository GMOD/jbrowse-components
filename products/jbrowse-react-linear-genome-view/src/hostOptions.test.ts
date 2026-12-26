import { readConfObject } from '@jbrowse/core/configuration'
import { sequenceAssembly } from '@jbrowse/display-test-utils'

import createViewState from './createViewState.ts'

jest.mock('./makeWorkerInstance', () => () => {})

const assembly = sequenceAssembly('volvox', { ctgA: 'acgt' })

test("configuration.formatDetails reaches the embed's session", () => {
  const { session } = createViewState({
    assembly,
    configuration: { formatDetails: { show: false } },
  })
  expect(readConfObject(session.configuration, ['formatDetails', 'show'])).toBe(
    false,
  )
})

test('an option nothing reads is named, and a known one is not', () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  createViewState({
    assembly,
    tracks: [],
    plugins: [],
    height: '400px',
    location: 'ctgA:1-2',
  })
  expect(warn).not.toHaveBeenCalled()

  const v4 = { assembly, onChange: () => {}, trakcs: [], unset: undefined }
  createViewState(v4)
  expect(warn).toHaveBeenCalledTimes(1)
  expect(warn.mock.lastCall?.[0]).toContain('onChange, trakcs')
  warn.mockRestore()
})
