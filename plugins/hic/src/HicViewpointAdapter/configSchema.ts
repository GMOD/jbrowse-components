import {
  ConfigurationSchema,
  expandUriShorthand,
} from '@jbrowse/core/configuration'
import { types } from '@jbrowse/mobx-state-tree'

import type { Instance } from '@jbrowse/mobx-state-tree'

export function normalizeSnapshot(snap: Record<string, unknown>) {
  return expandUriShorthand(snap, 'hicLocation')
}

/**
 * #config HicViewpointAdapter
 * #category adapter
 * #trackType QuantitativeTrack
 * #fileFormat hic | .hic contacts of one locus | A virtual 4C signal, read from the matrix
 * Reads one locus's row of a `.hic` matrix as a signal, a virtual 4C: each
 * bin's score is its contacts with the `viewpoint`. A `MultiQuantitativeTrack`
 * of two puts two conditions on one axis.
 *
 * #example
 * The contacts of the _MYC_ promoter, in 10 kb bins:
 * ```js
 * {
 *   type: 'HicViewpointAdapter',
 *   uri: 'https://example.com/map.hic',
 *   viewpoint: 'chr8:127,730,001-127,740,000',
 *   binSize: 10000,
 * }
 * ```
 */
const HicViewpointAdapter = ConfigurationSchema(
  'HicViewpointAdapter',
  {
    /**
     * #slot
     * location of the `.hic` contact matrix, the one a `HicTrack` draws
     */
    hicLocation: {
      type: 'fileLocation',
      defaultValue: {
        uri: '/path/to/my.hic',
        locationType: 'UriLocation',
      },
    },
    /**
     * #slot
     * the locus whose contacts are read, such as
     * `chr8:127,730,001-127,740,000`, with the chromosome spelled as the file
     * spells it (`8` in many). Every bin it touches counts whole, and several
     * add up. A normalization that masks the locus leaves the track empty
     */
    viewpoint: {
      type: 'string',
      defaultValue: '',
    },
    /**
     * #slot
     * the matrix normalization (KR, SCALE, VC, VC_SQRT, NONE). One the file
     * lacks falls back to one it has, and a chromosome it did not balance to
     * raw counts; each feature's `normalization` says which it got
     */
    normalization: {
      type: 'string',
      defaultValue: 'KR',
    },
    /**
     * #slot
     * one of the file's binsizes, in bp. Unset follows the zoom, and a wider
     * bin holds more contacts, so set it to compare two files or to pin the y
     * axis
     */
    binSize: {
      type: 'maybeNumber',
    },
    /**
     * #slot
     * `contacts`, the matrix's counts, or `contactsPerBillion`, those scaled
     * to a library of a billion contacts, so two files sequenced to different
     * depths share an axis
     */
    unit: {
      type: 'stringEnum',
      model: types.enumeration('HicViewpointUnit', [
        'contacts',
        'contactsPerBillion',
      ]),
      defaultValue: 'contacts',
    },
  },
  {
    explicitlyTyped: true,
    closed: true,
    /**
     * #preProcessSnapshot
     * `uri` stands for `hicLocation`, as on `HicAdapter`.
     */
    preProcessSnapshot: normalizeSnapshot,
  },
)

export interface HicViewpointAdapterConfig extends Instance<
  typeof HicViewpointAdapter
> {}

export default HicViewpointAdapter
