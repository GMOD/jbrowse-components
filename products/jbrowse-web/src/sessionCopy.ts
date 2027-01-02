export { namedAsCopy } from '@jbrowse/product-core'

export const FROM_ANOTHER_CONFIG = 'may have been saved with another config'

/** Added to a copy's notice where the original is lost with this tab's slot */
export const ORIGINAL_NOT_SAVED = '. The original could not be saved.'

export const SAVED_ELSEWHERE = 'has since been saved from another tab'

export function copyNotice(why: string) {
  return `That session ${why}, so a copy was opened here`
}
