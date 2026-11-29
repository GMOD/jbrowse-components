// Builds the exemplar plugin the way the plugin template builds a runtime
// plugin: esbuild, with every specifier `ReExports/list.ts` names mapped to a
// `JBrowseExports` read. `pnpm check-plugin-porosity` reads its inputs, and
// jbrowse-web's runtime-plugin browser suite loads what it writes.
import path from 'node:path'

import esbuild from 'esbuild'

import reExportsList from '../packages/core/src/ReExports/list.ts'

export const ROOT = path.resolve(import.meta.dirname, '..')
const ENTRY = path.join(ROOT, 'example-plugins/score-example/src/index.ts')

// What @fal-works/esbuild-plugin-global-externals does, in the one shape every
// published plugin's esbuild.mjs uses it in.
const globalExternals: esbuild.Plugin = {
  name: 'jbrowse-global-externals',
  setup(build) {
    const served = new Set(reExportsList)
    build.onResolve({ filter: /.*/ }, args =>
      served.has(args.path)
        ? { path: args.path, namespace: 'jbrowse-host' }
        : undefined,
    )
    build.onLoad({ filter: /.*/, namespace: 'jbrowse-host' }, args => ({
      contents: `module.exports = JBrowseExports[${JSON.stringify(args.path)}]`,
      loader: 'js',
    }))
  },
}

/**
 * `globalName` is the IIFE's global, `JBrowsePlugin<name>` for a UMD
 * definition named `<name>`. Without an `outfile` nothing is written.
 */
export function buildScoreExamplePlugin({
  format,
  globalName,
  outfile,
}: {
  format: esbuild.Format
  globalName?: string
  outfile?: string
}) {
  return esbuild.build({
    entryPoints: [ENTRY],
    bundle: true,
    write: outfile !== undefined,
    outfile,
    metafile: true,
    format,
    globalName,
    platform: 'browser',
    target: 'esnext',
    logLevel: 'error',
    plugins: [globalExternals],
  })
}
