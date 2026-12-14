import { types } from '@jbrowse/mobx-state-tree'

import { storedToggle } from './viewPreferences.ts'

import type { Instance } from '@jbrowse/mobx-state-tree'

/**
 * #stateModel LinearGenomeViewTranslation
 * #category view
 * The linear genome view's `translation`: how coding features show their
 * translation. Each setting starts from this browser's last choice.
 *
 * #example
 * ```js
 * { type: 'LinearGenomeView', translation: { frame: true } }
 * ```
 */
export const translationModel = types.model('LinearGenomeViewTranslation', {
  /**
   * #property
   * color CDS segments by reading frame; off by default
   */
  frame: types.optional(types.boolean, () => storedToggle('lgv-colorByFrame')),
  /**
   * #property
   * draw translated codons on coding features once zoomed in far enough: an
   * alternating per-codon shading, and the amino acid letters on top of it at
   * base-level zoom; on by default. Independent of `frame`, which only
   * recolors the segments by frame.
   */
  aminoAcids: types.optional(types.boolean, () =>
    storedToggle('lgv-showAminoAcids'),
  ),
})

export interface LinearGenomeViewTranslation extends Instance<
  typeof translationModel
> {}
