// Builds the exemplar plugin the way the plugin template builds a runtime
// plugin: esbuild, with every specifier `ReExports/list.ts` names mapped to a
// `JBrowseExports` read. `pnpm check-plugin-porosity` reads its inputs, and
// jbrowse-web's runtime-plugin browser suite loads what it writes.
import path from 'node:path'

import esbuild from 'esbuild'

import reExportsList from '../packages/core/src/ReExports/list.ts'

export const ROOT = path.resolve(import.meta.dirname, '..')
const ENTRY = path.join(ROOT, 'example-plugins/score-example/src/index.ts')

const ownResolution = Symbol('ownResolution')

// What @fal-works/esbuild-plugin-global-externals does in the plugin template's
// esbuild.mjs: every served specifier becomes a `JBrowseExports` read. Unlike
// the template, it neither minifies nor reads `@jbrowse/mobx-state-tree` off
// the `mobx-state-tree` key.
//
// The exemplar's package says `"type": "module"`, which makes esbuild import
// each external in Node mode, ignoring the `__esModule` the host sets on a
// module served with named exports beside its default: the default import of
// RpcMethodType gets the namespace. A plugin built from the template declares
// no type, and a path a plugin resolves carries none, so every other import is
// resolved here too. Nor does such a path find a tsconfig, so the build names
// the repo's.
const globalExternals: esbuild.Plugin = {
  name: 'jbrowse-global-externals',
  setup(build) {
    const served = new Set(reExportsList)
    build.onResolve({ filter: /.*/ }, async args => {
      if (served.has(args.path)) {
        return { path: args.path, namespace: 'jbrowse-host' }
      } else if (args.pluginData === ownResolution) {
        return undefined
      } else {
        const resolved = await build.resolve(args.path, {
          kind: args.kind,
          importer: args.importer,
          resolveDir: args.resolveDir,
          pluginData: ownResolution,
        })
        return {
          path: resolved.path,
          errors: resolved.errors,
          sideEffects: resolved.sideEffects,
        }
      }
    })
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
    tsconfig: path.join(ROOT, 'tsconfig.json'),
    platform: 'browser',
    target: 'esnext',
    logLevel: 'error',
    plugins: [globalExternals],
  })
}
