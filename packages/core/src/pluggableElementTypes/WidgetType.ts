import PluggableElementBase from './PluggableElementBase.ts'

import type { AnyConfigurationSchemaType } from '../configuration/index.ts'
import type { IAnyModelType, IAnyStateTreeNode } from '@jbrowse/mobx-state-tree'
import type { ComponentType, LazyExoticComponent } from 'react'
import type React from 'react'

type WidgetComponentType = LazyExoticComponent<React.FC<any>> | React.FC<any>

type HeadingComponentType = ComponentType<{ model: IAnyStateTreeNode }>

/** The drawer's ? text, or the text for the widget it is open on */
type HelpText =
  | React.ReactNode
  | ((model: IAnyStateTreeNode) => React.ReactNode)

export default class WidgetType extends PluggableElementBase {
  heading?: string

  configSchema: AnyConfigurationSchemaType

  HeadingComponent?: HeadingComponentType

  ReactComponent: WidgetComponentType

  stateModel: IAnyModelType

  helpText?: HelpText

  /**
   * Closing the widget removes it from the session rather than hiding it, so
   * what it holds stops riding along in every saved and shared session (#3538)
   */
  discardOnClose: boolean

  /** The drawer header offers help, its ⋮ menu and close, no pop-out or minimize */
  minimalHeader: boolean

  constructor(stuff: {
    name: string
    heading?: string
    HeadingComponent?: HeadingComponentType
    configSchema: AnyConfigurationSchemaType
    stateModel: IAnyModelType
    ReactComponent: WidgetComponentType
    helpText?: HelpText
    discardOnClose?: boolean
    minimalHeader?: boolean
  }) {
    super(stuff)
    this.heading = stuff.heading
    this.HeadingComponent = stuff.HeadingComponent
    this.configSchema = stuff.configSchema
    this.stateModel = stuff.stateModel
    this.ReactComponent = stuff.ReactComponent
    this.helpText = stuff.helpText
    this.discardOnClose = stuff.discardOnClose ?? false
    this.minimalHeader = stuff.minimalHeader ?? false
  }
}
