import { getConf } from '@jbrowse/core/configuration'

import { isArrayRecord } from '../syntenyMate.ts'

import type { ConfigSlotSelf, configSlotViews } from './configSlotViews.ts'
import type { ribbonColorScales } from './legend.ts'
import type { Feature } from '@jbrowse/core/util'

export function adapterShapeViews(self: {
  adapterCapabilities: readonly string[]
}) {
  return {
    /** #getter */
    get adapterPairsOnAnchor(): boolean {
      return self.adapterCapabilities.includes('lanePairsOnAnchor')
    },
  }
}

export interface RibbonKeyHost extends Pick<
  ReturnType<typeof configSlotViews>,
  'ribbonColor' | 'ribbonColorDomain' | 'ribbonPaint' | 'hideUnlabelled'
> {
  configuration: ConfigSlotSelf['configuration']
  adapterPairsOnAnchor: boolean
  againstAnchor: string | undefined
  features: readonly Feature[]
}

export function ribbonKeyViews(self: RibbonKeyHost) {
  return {
    /**
     * #getter
     * what the ribbon key says of the ribbons, whatever draws them: the
     * display and the tables add only how strongly they paint
     */
    get ribbonKeyOptions() {
      const color = ['ribbons', 'encoding', 'color'] as const
      return {
        domain: self.ribbonColorDomain,
        hideUnlabelled: self.hideUnlabelled,
        slotColor: self.ribbonColor,
        names: getConf(self, [...color, 'scale', 'names']),
        title: getConf(self, [...color, 'legend', 'title']),
        descending: getConf(self, [...color, 'legend', 'descending']),
        paint: self.ribbonPaint,
        against: self.againstAnchor,
        repeats: self.features.some(isArrayRecord),
        graphNodes: self.adapterPairsOnAnchor,
      } satisfies Parameters<typeof ribbonColorScales>[2]
    },
  }
}
