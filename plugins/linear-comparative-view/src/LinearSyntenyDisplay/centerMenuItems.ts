import { getSession, isAbortException } from '@jbrowse/core/util'

import { centerItems } from '../SyntenyFeatureDetail/centerOnFeature.ts'
import { BLOCK_PARTS, canResolveBlock, centerOnBlock } from './centerOnBlock.ts'
import { syntenyWidgetFeature } from './syntenyWidgetFeature.ts'

import type { FeatPos, LinearSyntenyDisplayModel } from './model.ts'
import type { MenuItem } from '@jbrowse/core/ui'
import type { SimpleFeatureSerialized } from '@jbrowse/core/util'

/**
 * A right-clicked ribbon's centering: one "Center view on" submenu, narrowest
 * target first, or a plain row where there is only the one target.
 */
export function centerMenuItems({
  model,
  feature,
  stretch,
}: {
  model: LinearSyntenyDisplayModel
  feature: FeatPos
  stretch: SimpleFeatureSerialized | undefined
}): MenuItem[] {
  const session = getSession(model)
  const items = centerItems({
    session,
    view: model.view,
    level: model.level,
    feat: syntenyWidgetFeature(feature),
    stretch,
  })
  return canResolveBlock(feature)
    ? [
        {
          label: 'Center view on',
          subMenu: [
            ...items.map(({ target, onClick }) => ({ label: target, onClick })),
            ...BLOCK_PARTS.map(({ part, label, helpText }) => ({
              label,
              helpText,
              onClick: () => {
                centerOnBlock({ model, feat: feature, part }).catch(
                  (e: unknown) => {
                    if (!isAbortException(e)) {
                      session.notifyError(`${e}`, e)
                    }
                  },
                )
              },
            })),
          ],
        },
      ]
    : items.map(({ label, onClick }) => ({ label, onClick }))
}
