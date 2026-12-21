import type { wiggleDataConfigSchema } from './wiggleDataConfigSchema.ts'
import type { wiggleEncodingConfigSchema } from './wiggleEncodingConfigSchema.ts'
import type { wiggleMarkConfigSchema } from './wiggleMarkConfigSchema.ts'
import type { ConfigModelForFields } from '@jbrowse/core/configuration'

export const wiggleConfigSchemaFields = {
  origin: {
    type: 'number',
    defaultValue: 0,
    description:
      'The value bars grow from and a line drops to across a gap; a threshold color scale with no `domain` cut splits its two colors there',
    plot: true,
  },
  minBarHeight: {
    type: 'number',
    defaultValue: 1,
    description:
      'Shortest a bar in an xyplot may draw, in px, grown away from the origin so a bin scoring 0 still paints instead of reading as a hole. 0 restores zero-height bars; ignored while sources share one row',
    advanced: true,
  },
} as const

/** A wiggle display's configuration, whose slot names `getConf` checks. */
export type WiggleConfigModel = ConfigModelForFields<
  typeof wiggleConfigSchemaFields & {
    mark: typeof wiggleMarkConfigSchema
    encoding: typeof wiggleEncodingConfigSchema
    data: typeof wiggleDataConfigSchema
  }
>
