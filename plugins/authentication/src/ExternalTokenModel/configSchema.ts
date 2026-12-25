import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { BaseInternetAccountConfig } from '@jbrowse/core/pluggableElementTypes/models'

import type { Instance } from '@jbrowse/mobx-state-tree'

/**
 * #config ExternalTokenInternetAccount
 * Sends a token that the user pastes in, or that an embedding portal supplies,
 * with every request to a matching domain.
 *
 * #example
 * For a token the user pastes in, or that an embedding portal hands over.
 * JBrowse does not obtain the token itself — it prompts for one, then sends it
 * on every request to a matching domain.
 * ```js
 * {
 *   type: 'ExternalTokenInternetAccount',
 *   internetAccountId: 'portalToken',
 *   name: 'Data portal token',
 *   domains: ['api.myportal.org'],
 * }
 * ```
 */

const ExternalTokenConfigSchema = ConfigurationSchema(
  'ExternalTokenInternetAccount',
  {},
  {
    /**
     * #baseConfiguration
     */
    baseConfiguration: BaseInternetAccountConfig,
    explicitlyTyped: true,
    closed: true,
    retired: { validateWithHEAD: () => ({}) },
  },
)

export type ExternalTokenInternetAccountConfigModel =
  typeof ExternalTokenConfigSchema

export type ExternalTokenInternetAccountConfig =
  Instance<ExternalTokenInternetAccountConfigModel>
export default ExternalTokenConfigSchema
