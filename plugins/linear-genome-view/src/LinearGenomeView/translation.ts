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
  frame: types.optional(types.boolean, () => storedToggle('lgv-colorByFrame'), [
    undefined,
    null,
  ]),
  /**
   * #property
   * draw translated codons on coding features once zoomed in far enough: per-codon
   * shading, plus amino acid letters at base-level zoom; on by default.
   * Independent of `frame`.
   */
  aminoAcids: types.optional(
    types.boolean,
    () => storedToggle('lgv-showAminoAcids'),
    [undefined, null],
  ),
})

export interface LinearGenomeViewTranslation extends Instance<
  typeof translationModel
> {}
