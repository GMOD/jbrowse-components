import { BootChunksPlugin } from '../../../config/webpack/config/bootChunksPlugin.ts'
import { genBuildInfo } from './genBuildInfo.ts'

import type { Configuration } from 'webpack'

// Every cold load fetches these. Declined: the linear genome view's chunks as
// well, which measured no faster (agent-docs/reference/EAGER_BUNDLE.md).
const bootChunkOrigins = [
  {
    issuer: 'jbrowse-web/src/earlyStart.ts',
    request: './components/Loader.tsx',
  },
  { issuer: 'jbrowse-web/src/makeWorkerInstance.ts' },
]

// Fetched when the config names a plugin. index.html preloads these as soon as
// the config arrives, before main.js has run far enough to ask for them. Only
// the loader map: the modules behind it are the ones the plugins' bundles read.
const pluginRegistryOrigins = [
  {
    issuer: 'jbrowse-web/src/sessionLoaderHelpers.ts',
    request: './reExportLoaders.generated.ts',
  },
]

export default function webpackConfig(config: Configuration) {
  genBuildInfo()
  return {
    ...config,
    // Declined: hashless chunk names, 12 KB gzipped off every page (the
    // id-to-hash map ships in main.js and the worker entry), since main
    // redeploys on every push and a returning user would refetch every chunk.
    optimization:
      config.mode === 'production'
        ? {
            ...config.optimization,
            // One set of used exports for the page and the RPC worker. Worked out
            // per realm, a module they use differently cannot be shared, and each
            // downloads its own copy: 159 KB gzipped on the empty volvox page.
            usedExports: 'global',
            splitChunks: {
              chunks: 'all',
              cacheGroups: {
                // Modules under the 20 KB minSize are otherwise copied into
                // every lazy chunk using them: the four-track page downloaded
                // MenuItem six times. Declined: the same for our own
                // packages, which made the empty page larger
                // (agent-docs/reference/EAGER_BUNDLE.md).
                ui: {
                  name: 'ui',
                  test: /[\\/]node_modules[\\/](@mui|react-dom|react-transition-group)[\\/]/,
                  minChunks: 14,
                  enforce: true,
                  priority: 20,
                },
              },
            },
          }
        : config.optimization,
    plugins: [
      ...(config.plugins ?? []),
      new BootChunksPlugin(bootChunkOrigins, {
        'plugin-registry-chunks': pluginRegistryOrigins,
      }),
    ],
  } satisfies Configuration
}
