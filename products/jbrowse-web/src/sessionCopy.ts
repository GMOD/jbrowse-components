import type { Snap } from './types.ts'

const COPY = ' (copy)'

export const FROM_ANOTHER_CONFIG = 'may have been saved with another config'

/** Added to a copy's notice where the original is lost with this tab's slot */
export const ORIGINAL_NOT_SAVED = '. The original could not be saved.'

export const SAVED_ELSEWHERE = 'has since been saved from another tab'

/** A session opened beside the saved one it came from, named as its copy */
export function namedAsCopy<T extends Snap>(snap: T) {
  const { name } = snap
  return typeof name === 'string' && !name.endsWith(COPY)
    ? { ...snap, name: `${name}${COPY}` }
    : snap
}

export function copyNotice(why: string) {
  return `That session ${why}, so a copy was opened here`
}
