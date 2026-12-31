import { getConf } from '@jbrowse/core/configuration'
import { indelsDrawingOf } from '@jbrowse/synteny-core'

import { isArrayRecord } from '../syntenyMate.ts'
import { headerReadsAgainstAnchor } from './sourceShape.ts'

import type { ConfigSlotSelf, configSlotViews } from './configSlotViews.ts'
import type { ribbonColorScales } from './legend.ts'
import type { Feature } from '@jbrowse/core/util'
import type { IndelsDrawing } from '@jbrowse/synteny-core'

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
  adapterHeader: unknown
  adapterPairsOnAnchor: boolean
  againstAnchor: string | undefined
  features: readonly Feature[]
}

export function ribbonKeyViews(self: RibbonKeyHost) {
  return {
    /**
     * #getter
     * how `ribbons.indels` draws: unset, painted (`full`) for a source whose
     * header sets `lanesReadAgainstAnchor` and as gaps (`matches`) for others
     */
    get ribbonIndels(): IndelsDrawing {
      return indelsDrawingOf(
        self.configuration.ribbons.indels,
        headerReadsAgainstAnchor(self.adapterHeader) ? 'full' : 'matches',
      )
    },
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
