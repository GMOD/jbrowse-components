import {
  ConfigurationSchema,
  readConfObject,
} from '@jbrowse/core/configuration'
import { encodingOptions } from '@jbrowse/display-kit/colorConfigSchema'

import type { Instance } from '@jbrowse/mobx-state-tree'

/**
 * #config SyntenyIndels
 * #category view
 * The linear synteny and dotplot views' `indels` part, and the multi-way
 * synteny display's `ribbons.indels`: the insertions and deletions inside each
 * alignment, read from its CIGAR. `show: false` draws each alignment as one
 * block or one straight segment. An opacity of 0 leaves each indel a gap; any
 * other number is a switch, not a strength, and paints it in its operation's
 * color as opaque as its alignment. Unset, the synteny view leaves gaps, the
 * dotplot draws each indel's line and the multi-way display goes by its source
 * ([](/docs/config/multiwayribbons)).
 *
 * #example
 * ```js
 * { type: 'LinearSyntenyView', indels: { show: false } }
 * ```
 * ```js
 * { type: 'LinearSyntenyView', indels: { encoding: { opacity: 1 } } }
 * ```
 */
export const syntenyIndelsConfigSchema = ConfigurationSchema(
  'SyntenyIndels',
  {
    /**
     * #slot
     */
    show: {
      type: 'boolean',
      defaultValue: true,
      description:
        'draw the indels inside each alignment; off draws each alignment as one block',
    },
    /**
     * #slot encoding
     * The part's channels: `encoding.opacity`.
     */
    encoding: ConfigurationSchema(
      'SyntenyIndelsEncoding',
      {
        /**
         * #slot encoding.opacity
         * `0` leaves each indel a gap and any other number paints it in its
         * operation's color, as opaque as its alignment. Unset, the synteny view leaves gaps, the dotplot
         * draws each indel's line and the multi-way display goes by its source.
         */
        opacity: ConfigurationSchema(
          'SyntenyIndelsOpacity',
          {
            /**
             * #slot
             */
            value: {
              type: 'maybeNumber',
              description:
                "0 leaves each indel a gap and any other number paints it in its operation's color, as opaque as its alignment; unset, the synteny view leaves gaps, the dotplot draws each indel's line and the multi-way display goes by its source",
            },
          },
          { shorthand: 'value', writes: 'whole', closed: true },
        ),
      },
      encodingOptions,
    ),
  },
  { closed: true },
)

/** How an `indels` part draws: not at all, as gaps, or in their op colors. */
export type IndelsDrawing = 'off' | 'matches' | 'full'

/**
 * The drawing an `indels` part's settings resolve to, where an unset opacity
 * draws as the view's `unsetDrawing`.
 */
export function indelsDrawingOf(
  indels: Instance<typeof syntenyIndelsConfigSchema>,
  unsetDrawing: 'matches' | 'full',
): IndelsDrawing {
  const opacity: number | undefined = readConfObject(indels, [
    'encoding',
    'opacity',
    'value',
  ])
  return !readConfObject(indels, 'show')
    ? 'off'
    : opacity === undefined
      ? unsetDrawing
      : opacity === 0
        ? 'matches'
        : 'full'
}

/** An `indels` part as a view snapshot writes it. */
export interface IndelsArg {
  show?: boolean
  encoding?: { opacity?: number | { value?: number } }
}

/** The `indels` snapshot that draws `drawing`. */
export function indelsOfDrawing(drawing: IndelsDrawing) {
  return drawing === 'off'
    ? { show: false }
    : drawing === 'matches'
      ? { encoding: { opacity: { value: 0 } } }
      : { encoding: { opacity: { value: 1 } } }
}
