import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { getEnv } from '@jbrowse/core/util'
import { getSnapshot } from '@jbrowse/mobx-state-tree'
import { createTestSession } from '@jbrowse/web/testUtils'

import { schemaProblems } from '../../../../../products/jbrowse-cli/src/commands/validate/schemaValidate.ts'

import type { RExportTrack } from './rScript.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

export const VOLVOX = path.resolve(__dirname, '../../../../../test_data/volvox')
const BASE_URI = `${pathToFileURL(VOLVOX).href}/`
const adapterSchema =
  getEnv(createTestSession()).pluginManager.pluggableConfigSchemaType('adapter')

type Conf = Record<string, unknown> & { adapter: Record<string, unknown> }

export function configTracks(file = 'config.json') {
  const config = JSON.parse(readFileSync(path.join(VOLVOX, file), 'utf8')) as {
    tracks: (Conf & { trackId: string; name?: string; displays?: Conf[] })[]
  }
  return new Map(config.tracks.map(t => [t.trackId, t]))
}

function located(adapter: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...adapter }
  for (const [k, v] of Object.entries(adapter)) {
    if (k === 'uri' && typeof v === 'string') {
      out.uri = new URL(v, BASE_URI).href
    } else if (Array.isArray(v)) {
      out[k] = v.map(e =>
        e && typeof e === 'object' ? located(e as Record<string, unknown>) : e,
      )
    } else if (v && typeof v === 'object') {
      out[k] =
        'uri' in v || 'localPath' in v
          ? { ...v, baseUri: BASE_URI }
          : located(v as Record<string, unknown>)
    }
  }
  return out
}

function asLoaded(adapter: Record<string, unknown>) {
  return getSnapshot(adapterSchema.create(adapter)) as Record<string, unknown>
}

export function track(
  trackId: string,
  displayType: string,
  display: Record<string, unknown> = {},
  source = configTracks(),
): RExportTrack {
  const problems = schemaProblems(
    { type: displayType, ...display },
    `/$defs/${displayType}`,
  )
  if (problems.length > 0) {
    throw new Error(
      `${trackId} as ${displayType}: ${problems.map(p => `${p.where}: ${p.message}`).join('; ')}`,
    )
  }
  const t = source.get(trackId)!
  return {
    trackId,
    trackName: t.name ?? trackId,
    displayType,
    adapter: asLoaded(located(t.adapter)),
    display,
  }
}

export function volvoxAssembly() {
  const config = JSON.parse(
    readFileSync(path.join(VOLVOX, 'config.json'), 'utf8'),
  ) as { assemblies: Record<string, unknown>[] }
  return located(config.assemblies[0]!)
}

/**
 * skips R suites without ggjbrowse, except under `REQUIRE_R=1` as in the R CI job
 */
export function hasR() {
  try {
    execFileSync('Rscript', ['-e', 'library(ggjbrowse)'], { stdio: 'ignore' })
    return true
  } catch (e) {
    if (process.env.REQUIRE_R === '1') {
      throw new Error(
        `REQUIRE_R is set but R with ggjbrowse is unavailable: ${e}`,
        {
          cause: e,
        },
      )
    }
    return false
  }
}

export interface RCase {
  name: string
  script: string
  probe: string
}

export function runCases(cases: readonly RCase[]) {
  const dir = mkdtempSync(path.join(tmpdir(), 'rexport-cases-'))
  const lines = ['pdf(NULL)']
  for (const c of cases) {
    const file = path.join(dir, `${c.name}.R`)
    writeFileSync(file, c.script)
    lines.push(
      `cat("@@", ${JSON.stringify(c.name)}, "\\t", tryCatch({
  e <- new.env(); suppressMessages(source(${JSON.stringify(file)}, local = e))
  paste(capture.output(print(with(e, ${c.probe}))), collapse = " ")
}, error = function(err) paste("ERROR:", conditionMessage(err))), "\\n", sep = "")`,
    )
  }
  const runner = path.join(dir, 'run.R')
  writeFileSync(runner, lines.join('\n'))
  const out = execFileSync('Rscript', [runner], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    maxBuffer: 1 << 26,
  })
  const results = new Map<string, string>()
  for (const line of out.split('\n')) {
    const at = line.indexOf('@@')
    if (at >= 0) {
      const [name, ...rest] = line.slice(at + 2).split('\t')
      results.set(name!, rest.join('\t').trim())
    }
  }
  return results
}
