import type { MenuItem } from '../ui/MenuTypes.ts'
import type { CanonicalTranscripts } from '../util/isoformRank.ts'
import type { SimpleFeatureSerialized } from '../util/simpleFeature.ts'
import type {
  SequenceFeatureDetailsModel,
  SequenceHoverTarget,
} from './SequenceFeatureDetails/model.ts'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'
import type React from 'react'

// What the feature-details panels read off the widget they are drawn in. A duck
// type rather than `BaseFeatureWidgetModel`: every widget composing the base
// model overrides the `type` literal, which makes the composed instance
// non-assignable to the base, while each still carries these.
export interface FeatureDetailsModel
  extends IStateTreeNode, SequenceHoverTarget {
  maxDepth: number | undefined
  sequenceFeatureDetails: SequenceFeatureDetailsModel
  view: { assemblyNames?: string[] } | undefined
  /** the genome of `view` the widget's track is on, its first where absent */
  viewAssemblyName?: string
  canonicalTranscripts?: CanonicalTranscripts
}

// recursive to allow tagging nested data attributes
export interface Descriptors {
  [key: string]: React.ReactNode | Descriptors
}

/** What a row shows for a value: an element as given, anything else as a value. */
export type FeatureFormatter = (
  value: unknown,
  key: string,
  index?: number,
) => unknown

/** What moves the view onto a feature, or undefined when it cannot. */
export type FeatureLocator = (
  feature: SimpleFeatureSerialized,
) => (() => void) | undefined

/** What moves the view onto a 1-based span of the feature's sequence. */
export type LocateSpan = (span: {
  start: number
  end: number
}) => (() => void) | undefined

/** Menu items for one attribute's value, offered from a button on its row. */
export type FieldActions = (path: string[], value: unknown) => MenuItem[]

export interface BaseProps extends BaseCardProps {
  feature: SimpleFeatureSerialized
  formatter?: FeatureFormatter
  descriptions?: Descriptors
  fieldActions?: FieldActions
  locate?: FeatureLocator
}

export interface BaseCardProps {
  title?: string
  defaultExpanded?: boolean
  children?: React.ReactNode
}

export type MaybeSerializedFeat = SimpleFeatureSerialized | undefined
