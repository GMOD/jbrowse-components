import fs from 'node:fs'
import path from 'node:path'

import reExportsList from '@jbrowse/core/ReExports/list'

import { reExportKeysRead } from '../../../../packages/core/src/ReExports/reExportKeysRead.ts'
import { buildScoreExamplePlugin } from '../../../../scripts/buildScoreExamplePlugin.ts'
import { findDisplayPainted, navigateWithSessionSpec } from '../helpers.ts'

import type { TestSuite } from '../types.ts'
import type { Page } from 'puppeteer'

const buildDir = path.resolve(
  import.meta.dirname,
  '../../test_data/runtime_plugin/build',
)
const umdBundle = path.join(buildDir, 'score-example.umd.js')
const esmBundle = path.join(buildDir, 'score-example.esm.js')

async function publishedKeysOnceReady(page: Page, config: string) {
  await navigateWithSessionSpec(
    page,
    {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'volvox',
          loc: 'ctgA:1-1000',
          tracks: ['volvox_scores'],
        },
      ],
    },
    `test_data/runtime_plugin/${config}`,
  )
  // drawn is also true once a fetch has failed, and the phase says which: the
  // fetch is the plugin's GetScoreData in the RPC worker, so `ready` means the
  // worker loaded the bundle too
  const display = await findDisplayPainted(page, 'score-display', 60000)
  const phase = await display.evaluate(el =>
    el instanceof HTMLElement ? el.dataset.displayPhase : undefined,
  )
  if (phase !== 'ready') {
    throw new Error(
      `the score display finished in phase ${phase}, not ready: its fetch, the plugin's GetScoreData in the RPC worker, failed`,
    )
  }
  return new Set(
    await page.evaluate(() => {
      const libs: unknown = Reflect.get(window, 'JBrowseExports')
      return typeof libs === 'object' && libs !== null ? Object.keys(libs) : []
    }),
  )
}

const packageOf = (key: string) => key.split('/').slice(0, 2).join('/')

const suite: TestSuite = {
  name: 'Runtime Plugin',
  setup: async () => {
    await buildScoreExamplePlugin({
      format: 'iife',
      globalName: 'JBrowsePluginScoreExample',
      outfile: umdBundle,
    })
    await buildScoreExamplePlugin({ format: 'esm', outfile: esmBundle })
  },
  tests: [
    {
      name: 'a UMD plugin draws, and the page publishes only the keys its bundle reads',
      fn: async page => {
        const published = await publishedKeysOnceReady(page, 'umd_config.json')
        const read = reExportKeysRead(fs.readFileSync(umdBundle, 'utf8'))
        if (!read) {
          throw new Error(`the registry scan cannot read ${umdBundle}`)
        }
        const extra = [...published].filter(key => !read.has(key))
        const missing = [...read].filter(key => !published.has(key))
        if (extra.length > 0 || missing.length > 0) {
          throw new Error(
            `the page published ${published.size} keys for a bundle reading ${read.size}: extra ${JSON.stringify(extra)}, missing ${JSON.stringify(missing)}`,
          )
        }
      },
    },
    {
      name: 'an ESM plugin draws, and the page publishes the whole registry',
      fn: async page => {
        const published = await publishedKeysOnceReady(page, 'esm_config.json')
        const servedPackages = new Set([...published].map(packageOf))
        const missing = reExportsList.filter(
          key => servedPackages.has(packageOf(key)) && !published.has(key),
        )
        if (missing.length > 0) {
          throw new Error(
            `the page published ${published.size} keys, missing ${missing.length} of the packages it serves: ${missing.slice(0, 10).join(', ')}`,
          )
        }
      },
    },
  ],
}

export default suite
