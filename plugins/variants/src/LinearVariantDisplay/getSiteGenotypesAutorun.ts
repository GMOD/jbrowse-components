import { canonicalizeViewRefName } from '@jbrowse/core/util'
import { installFetch } from '@jbrowse/core/util/installFetch'
import { containingLgv } from '@jbrowse/plugin-linear-genome-view'

import { placeSites } from '../shared/siteGenotypes.ts'

import type { RowSite, SiteGenotypesRead } from '../shared/siteGenotypes.ts'
import type { PrerequisiteFetchHost } from '@jbrowse/core/util/installPrerequisiteFetch'
import type { StatusWindow } from '@jbrowse/core/util/progress'

/**
 * Reads the `rows.sites` records' genotypes, wherever they sit against the
 * view, unless the display holds them already: "Group rows by genotype here"
 * fills them from the payload on screen.
 */
export function getSiteGenotypesAutorun(
  self: PrerequisiteFetchHost & {
    statusWindow: StatusWindow
    rowSites: RowSite[]
    siteGenotypes: unknown
    setError: (error?: unknown) => void
    setSiteGenotypes: (
      read: SiteGenotypesRead,
      sites: RowSite[],
      adapterConfig: Record<string, unknown>,
    ) => void
  },
) {
  installFetch(self, {
    name: 'GetSiteGenotypes',
    delay: 1000,
    report: { statusWindow: self.statusWindow },
    gate: () =>
      !self.isMinimized &&
      self.siteGenotypes === undefined &&
      containingLgv(self).initialized,
    prepare: () => {
      // a failed read runs again, as `installPrerequisiteFetch`'s does
      void self.fetchGeneration
      return {
        adapterConfig: self.adapterConfig,
        rowSites: self.rowSites,
        placed: placeSites(
          self.rowSites,
          containingLgv(self).assemblyNames[0]!,
          refName => canonicalizeViewRefName(self, refName),
        ),
      }
    },
    run: async ({ adapterConfig, placed }, ctx) => {
      const { sites, regions, warnings } = placed
      const read =
        sites.length > 0
          ? await ctx.callRpc('MultiSampleVariantGetSiteGenotypes', {
              adapterConfig,
              sites,
              regions,
            })
          : { genotypes: {}, warnings: [] }
      return { ...read, warnings: [...warnings, ...read.warnings] }
    },
    commit: (read, { adapterConfig, rowSites }) => {
      self.setSiteGenotypes(read, rowSites, adapterConfig)
    },
    setError: error => {
      self.setError(error)
    },
  })
}
