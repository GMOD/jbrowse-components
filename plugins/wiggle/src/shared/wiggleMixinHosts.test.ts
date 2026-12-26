import { getConf, setConf } from '@jbrowse/core/configuration'

import type { WiggleConfigModel } from './wiggleConfigSchemaFields.ts'
import type { HostChecksSlotNames } from '@jbrowse/core/configuration'
import type { YFieldConfigHost } from '@jbrowse/wiggle-core'

// A host widened to `AnyConfigurationModel` switches the slot-name check off
// with no symptom, so the host names its own field table.
type WiggleCommonHost = { configuration: WiggleConfigModel }

const wiggleCommonPin: HostChecksSlotNames<WiggleCommonHost> = true

test('the wiggle config host checks the slot names the display reads', () => {
  const common = {} as WiggleCommonHost
  const reads = () => [
    // @ts-expect-error
    getConf(common, 'posColor'),
  ]
  const writes = () => {
    // @ts-expect-error
    setConf(common, 'posColor', 'red')
  }
  expect([wiggleCommonPin, reads, writes]).toHaveLength(3)
})

// `HostChecksSlotNames` asks whether names are checked, not whether every
// composer declares them, so reaching one of wiggle's own slots through the
// mixin's host is a compile error rather than a silent `undefined`.
test('the y field host cannot reach a slot only wiggle declares', () => {
  const common = {} as WiggleCommonHost
  const score = {} as YFieldConfigHost
  const reads = () => [
    getConf(common, 'origin'),
    // @ts-expect-error
    getConf(score, 'origin'),
  ]
  expect([reads]).toHaveLength(1)
})
