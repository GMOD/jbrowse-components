/** @jest-environment node */
import { sequenceAssembly } from '@jbrowse/display-test-utils'

import createViewState from './createViewState.ts'

jest.mock('./makeWorkerInstance', () => () => {})

test('an engine builds where there is no page', () => {
  expect(typeof document).toBe('undefined')
  const { session } = createViewState({
    config: { assemblies: [sequenceAssembly('volvox', { ctgA: 'acgt' })] },
  })
  expect(session.views).toHaveLength(0)
})
