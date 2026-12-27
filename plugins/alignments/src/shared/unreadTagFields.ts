import { unreadFields } from '@jbrowse/core/util/fieldPredicate'
import { isMissing } from '@jbrowse/core/util/groupKeys'
import { getTag } from '@jbrowse/modifications-utils'

import { fieldTag } from './filterFields.ts'

import type { Feature } from '@jbrowse/core/util'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'

/**
 * The tags `filter` tests that no read of the region carries, where it left
 * none. The adapters drop reads as they parse them, so the region is read again
 * without its tag entries, off the chunks the first read left cached. Empty
 * where a read passed, undefined where the region holds no read to ask.
 */
export async function unreadTagFields(
  filter: FieldPredicate[] | undefined,
  kept: number,
  fetchReads: (filter: FieldPredicate[]) => Promise<Feature[]>,
) {
  if (kept > 0) {
    return []
  }
  const onTag = (p: FieldPredicate) => fieldTag(p.field) !== undefined
  const tagEntries = (filter ?? []).filter(onTag)
  if (unreadFields(tagEntries, () => false).length === 0) {
    return undefined
  }
  const reads = await fetchReads(filter!.filter(p => !onTag(p)))
  return reads.length === 0
    ? undefined
    : unreadFields(tagEntries, field => {
        const tag = fieldTag(field)!
        return reads.some(read => !isMissing(getTag(read, tag)))
      })
}
