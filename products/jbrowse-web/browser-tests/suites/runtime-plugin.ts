import fs from 'node:fs'
import path from 'node:path'

import reExportsList from '@jbrowse/core/ReExports/list'

import { reExportKeysRead } from '../../../../packages/core/src/ReExports/reExportKeysRead.ts'
import { buildScoreExamplePlugin } from '../../../../scripts/buildScoreExamplePlugin.ts'
import { findDisplayPainted, navigateWithSessionSpec } from '../helpers.ts'
import { snapshotConfig } from '../snapshot.ts'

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

async function workersPublishedKeys(page: Page) {
  const perWorker = await Promise.all(
    page.workers().map(worker =>
      worker
        .evaluate(() => {
          const libs: unknown = Reflect.get(globalThis, 'JBrowseExports')
          return typeof libs === 'object' && libs !== null
            ? Object.keys(libs)
            : undefined
        })
        .catch(() => undefined),
    ),
  )
  return perWorker.flatMap(keys => (keys ? [new Set(keys)] : []))
}

function assertPublished(
  where: string,
  published: Set<string>,
  expected: ReadonlySet<string>,
) {
  const extra = [...published].filter(key => !expected.has(key))
  const missing = [...expected].filter(key => !published.has(key))
  if (extra.length > 0 || missing.length > 0) {
    throw new Error(
      `${where} published ${published.size} keys, ${expected.size} expected: extra ${JSON.stringify(extra.slice(0, 10))}, missing ${JSON.stringify(missing.slice(0, 10))}`,
    )
  }
}

async function assertWorkersPublished(
  page: Page,
  expected: ReadonlySet<string>,
) {
  // skipped on webgpu: its Firefox's BiDi worker realms are untried here
  if (snapshotConfig.backend !== 'webgpu') {
    const workers = await workersPublishedKeys(page)
    if (workers.length === 0) {
      throw new Error(
        'no worker of the page holds a JBrowseExports, though the plugin ran its RPC method in one',
      )
    }
    for (const [i, keys] of workers.entries()) {
      assertPublished(`worker ${i}`, keys, expected)
    }
  }
}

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
      name: 'a UMD plugin draws, and the page and its worker publish only the keys its bundle reads',
      fn: async page => {
        const published = await publishedKeysOnceReady(page, 'umd_config.json')
        const read = reExportKeysRead(fs.readFileSync(umdBundle, 'utf8'))
        if (!read) {
          throw new Error(`the registry scan cannot read ${umdBundle}`)
        }
        assertPublished('the page', published, read)
        await assertWorkersPublished(page, read)
      },
    },
    {
      name: 'an ESM plugin draws, and the page and its worker publish the whole registry',
      fn: async page => {
        const published = await publishedKeysOnceReady(page, 'esm_config.json')
        const whole = new Set(reExportsList)
        assertPublished('the page', published, whole)
        await assertWorkersPublished(page, whole)
      },
    },
  ],
}

export default suite
