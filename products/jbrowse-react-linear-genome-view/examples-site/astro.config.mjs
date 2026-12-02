import react from '@astrojs/react'
import { defineConfig } from 'astro/config'

import { examplesSiteConfig } from '../../examples-site-shared/astroConfig.mjs'

export default defineConfig(
  examplesSiteConfig(import.meta.url, {
    base: '/storybook/lgv',
    integrations: [react()],
    redirects: {
      'external-navigate': 'view-controls',
      'text-search': 'search-by-name',
      'error-handler': 'one-linear-genome-view',
      'outside-styling': 'dark-theme',
      'view-prop': 'one-linear-genome-view',
      'use-create-view-state': 'track-list',
      'drawer-widget': 'fixed-height',
      'view-spelled-out': 'highlight-regions',
      'aggregate-text-search': 'search-by-name',
      'per-track-text-search': 'search-by-name',
      'observe-visible': 'observe-session',
      'observe-selection': 'observe-session',
      'alignments-display': 'methylation-by-haplotype',
      'custom-theme': 'dark-theme',
      'disable-add-track': 'fixed-height',
      'feature-highlights': 'highlight-regions',
      'group-by-tag': 'methylation-by-haplotype',
      'gtf-track': 'track-shorthand',
      'wiggle-track': 'track-shorthand',
      'show-track': 'track-list',
    },
  }),
)
