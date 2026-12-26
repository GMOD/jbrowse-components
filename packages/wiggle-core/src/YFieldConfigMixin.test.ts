import { getConf, setConf } from '@jbrowse/core/configuration'

import type { YFieldConfigHost } from './YFieldConfigMixin.ts'
import type {
  ConfigurationSchemaForModel,
  ConfigurationSlotPath,
  HostChecksSlotNames,
} from '@jbrowse/core/configuration'

// Typecheck-only: an unused @ts-expect-error fails `pnpm typecheck`.
const yFieldPin: HostChecksSlotNames<YFieldConfigHost> = true

test('the host checks the slot names its mixin reads', () => {
  const field = {} as YFieldConfigHost
  const reads = () => [
    getConf(field, ['encoding', 'y', 'field']),
    // @ts-expect-error
    getConf(field, 'scoreFields'),
  ]
  const writes = () => {
    // @ts-expect-error
    setConf(field, 'scoreFields', 'score')
  }
  expect([yFieldPin, reads, writes]).toHaveLength(3)
})

type HostPath = ConfigurationSlotPath<
  ConfigurationSchemaForModel<YFieldConfigHost['configuration']>
>

test('a y scale path the host schema lacks fails the typecheck', () => {
  const paths = [
    ['encoding', 'y', 'scale', 'domainMin'] as const satisfies HostPath,
    // @ts-expect-error
    ['encoding', 'y', 'scale', 'domainMinn'] as const satisfies HostPath,
  ]
  expect(paths).toHaveLength(2)
})
