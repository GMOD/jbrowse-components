import { types } from '@jbrowse/mobx-state-tree'

import { storedToggle } from './viewPreferences.ts'

export const translationModel = types.model('LinearGenomeViewTranslation', {
  frame: types.optional(types.boolean, () => storedToggle('lgv-colorByFrame')),
  aminoAcids: types.optional(types.boolean, () =>
    storedToggle('lgv-showAminoAcids'),
  ),
})
