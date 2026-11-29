import { BaseAdapter } from '@jbrowse/core/data_adapters/BaseAdapter'

import { readAliasRows, splitHeader } from '../aliasUtils.ts'

import type { RefNameAliasAdapterConfig } from './configSchema.ts'
import type {
  BaseOptions,
  BaseRefNameAliasAdapter,
} from '@jbrowse/core/data_adapters/BaseAdapter'

export default class RefNameAliasAdapter
  extends BaseAdapter<RefNameAliasAdapterConfig>
  implements BaseRefNameAliasAdapter
{
  async getRefNameAliases(opts?: BaseOptions) {
    const rows = await readAliasRows(
      this.getConf('location'),
      this.pluginManager,
      opts,
    )
    const refColumn = this.getConf('refNameColumn')
    const refColumnHeaderName = this.getConf('refNameColumnHeaderName')

    const { header, dataRows } = splitHeader(rows)
    const headerCol =
      refColumnHeaderName && header
        ? header.indexOf(refColumnHeaderName)
        : refColumn
    if (headerCol === -1) {
      throw new Error(
        `refNameColumnHeaderName "${refColumnHeaderName}" not found in alias file header`,
      )
    }

    return dataRows.flatMap(cols => {
      // a blank refName column (short/ragged row, leading tab) would map every
      // alias to an empty canonical name in buildRefNameMaps; drop such rows
      const refName = cols[headerCol]?.trim()
      return refName ? [{ refName, aliases: cols.filter(f => !!f.trim()) }] : []
    })
  }
}
