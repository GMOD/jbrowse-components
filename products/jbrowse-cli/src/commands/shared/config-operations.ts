import { withConfigLock } from '../../configLock.ts'
import { debug, readConfigFile, writeJsonFile } from '../../utils.ts'

import type { Config } from '../../base.ts'

function findAndUpdateOrAdd<I extends string, T extends Record<I, string>>({
  items,
  newItem,
  idField,
  force,
  itemType,
  duplicateAdvice,
}: {
  items: T[]
  newItem: T
  idField: I
  force: boolean
  itemType: string
  duplicateAdvice?: string
}) {
  const newId = newItem[idField]
  const idx = items.findIndex(item => item[idField] === newId)

  if (idx !== -1) {
    debug(`Found existing ${itemType} ${newId} in configuration`)
    if (force) {
      debug(`Overwriting ${itemType} ${newId} in configuration`)
      const updatedItems = [...items]
      updatedItems[idx] = newItem
      return { updatedItems, wasOverwritten: true }
    } else {
      throw new Error(
        `Cannot add ${itemType} with ${idField} ${newId}, a ${itemType} with that ${idField} already exists${duplicateAdvice ? `. ${duplicateAdvice}` : ''}`,
      )
    }
  } else {
    return { updatedItems: [...items, newItem], wasOverwritten: false }
  }
}

// replaces the config at `target` with what `update` makes of it, reading it
// again so another command's save since this one started is kept
export async function updateConfigFile(
  target: string,
  update: (config: Config) => Config,
  read: (target: string) => Promise<Config> = readConfigFile,
) {
  await withConfigLock(target, async () => {
    await writeJsonFile(target, update(await read(target)))
  })
}

// adds `entry` to the config's `collection` (or replaces the one with its id
// under force) and says what happened. Once `config` is known to hold no
// duplicate, `withFiles` puts the entry's files in place around the save
export async function upsertConfigEntry<
  I extends string,
  T extends Record<I, string>,
>({
  config,
  target,
  collection,
  itemsOf,
  entry,
  idField,
  itemType,
  itemName,
  force = false,
  duplicateAdvice,
  withFiles = save => save(),
  read,
}: {
  config: Config
  target: string
  collection: 'tracks' | 'connections' | 'assemblies'
  itemsOf: (config: Config) => T[] | undefined
  entry: T
  idField: I
  itemType: string
  itemName: string
  force?: boolean
  duplicateAdvice?: string
  withFiles?: (save: () => Promise<void>) => Promise<void>
  read?: (target: string) => Promise<Config>
}) {
  const upsert = (current: Config) =>
    findAndUpdateOrAdd({
      items: itemsOf(current) ?? [],
      newItem: entry,
      idField,
      force,
      itemType,
      duplicateAdvice,
    })
  const { wasOverwritten } = upsert(config)
  await withFiles(() => {
    debug(`Writing configuration to file ${target}`)
    return updateConfigFile(
      target,
      current => ({ ...current, [collection]: upsert(current).updatedItems }),
      read,
    )
  })

  console.log(
    `${wasOverwritten ? 'Overwrote' : 'Added'} ${itemType} with name "${itemName}" and ${itemType}Id "${entry[idField]}" ${
      wasOverwritten ? 'in' : 'to'
    } ${target}`,
  )
}
