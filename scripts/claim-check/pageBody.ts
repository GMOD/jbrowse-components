// The run_javascript body that checks one claim in the page, as
// `scripts/agent-evals` graders are: `jb.getFeatures` pulls the claim's own
// window and the verdict comes back whole, so a caption is checked in the
// session that drew it.
//
// `check.ts` is bundled into the body rather than reimplemented in it. Its
// imports from core are type-only, so the bundle carries no second copy of the
// grammar: `runTransforms` and the jexl instance come off `jb` at run time.

import path from 'node:path'
import { fileURLToPath } from 'node:url'

import esbuild from 'esbuild'

import type { Claim } from './claim.ts'

const here = path.dirname(fileURLToPath(import.meta.url))

export async function claimCheckBundle() {
  const built = await esbuild.build({
    entryPoints: [path.join(here, 'check.ts')],
    bundle: true,
    format: 'iife',
    globalName: 'claimCheck',
    platform: 'browser',
    target: 'es2022',
    write: false,
  })
  return built.outputFiles[0]!.text
}

export function claimCheckBody(
  claim: Claim,
  bundle: string,
  byteLimit = 80_000_000,
) {
  return `
${bundle}
const claim = ${JSON.stringify(claim)}
await jb.ensureRequire()
const grammar = {
  runTransforms: jb.require('@jbrowse/core/util/featureTransforms').runTransforms,
  jexl: jb.pluginManager.jexl,
}
let observation
try {
  observation = {
    loc: claim.scope.loc,
    features: await jb.getFeatures({
      trackId: claim.scope.trackId,
      loc: claim.scope.loc,
      assembly: claim.scope.assembly,
      byteLimit: ${byteLimit},
    }),
  }
} catch (e) {
  observation = {
    loc: claim.scope.loc,
    features: [],
    refused: 'the read of ' + claim.scope.trackId + ' over ' + claim.scope.loc + ' refused: ' + String(e && e.message || e),
  }
}
return { id: claim.id, ...claimCheck.checkClaim(claim, observation, grammar) }
`
}
