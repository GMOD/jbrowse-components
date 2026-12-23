import { getMembers } from '@jbrowse/mobx-state-tree'

import { fileLocationLabel } from './fileLocationLabel.ts'
import { isConfigurationModel } from './schemaTypes.ts'
import {
  getSlotDefinition,
  isConfigurationSlot,
  makeSlotFacade,
} from './slotFacade.ts'

import type { SlotFacade } from './slotFacade.ts'
import type { AnyConfigurationModel } from './types.ts'

export interface FileLocationSlot {
  path: string[]
  /** what a user calls the file, such as "VCF file" */
  label: string
  slot: SlotFacade
}

function configOrUndefined(thing: unknown) {
  return isConfigurationModel(thing) ? thing : undefined
}

/**
 * The file location slots of a config and of each sub-schema under it (a
 * BAM's `bamLocation` and its `index`'s `location`, each genome's BED of an
 * MCScan table), each as the facade the settings form edits it through, with
 * its path of member names.
 * A location held inside a frozen slot, such as a wrapped adapter's, is not
 * a slot and is not listed. `base` is the node a reset returns to, as
 * `makeSlotFacade` takes it.
 */
export function fileLocationSlots(
  node: AnyConfigurationModel,
  base?: AnyConfigurationModel,
  path: string[] = [],
): FileLocationSlot[] {
  return Object.keys(getMembers(node).properties).flatMap(name => {
    const member: unknown = node[name]
    const baseMember: unknown = base?.[name]
    const baseItems: unknown[] = Array.isArray(baseMember) ? baseMember : []
    return Array.isArray(member)
      ? member.flatMap((item: unknown, i) =>
          isConfigurationModel(item)
            ? fileLocationSlots(item, configOrUndefined(baseItems[i]), [
                ...path,
                name,
                `${i}`,
              ])
            : [],
        )
      : isConfigurationModel(member)
        ? fileLocationSlots(member, configOrUndefined(baseMember), [
            ...path,
            name,
          ])
        : isConfigurationSlot(node, name) &&
            (getSlotDefinition(node, name).type === 'fileLocation' ||
              getSlotDefinition(node, name).type === 'maybeFileLocation')
          ? [
              {
                path: [...path, name],
                label: fileLocationLabel([...path, name], node.assemblyName),
                slot: makeSlotFacade(node, name, base),
              },
            ]
          : []
  })
}
