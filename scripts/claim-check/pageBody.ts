// The run_javascript body that checks one claim in the page, as
// `scripts/agent-evals` graders are: `jb.getFeatures` pulls the claim's own
// window and the verdict comes back whole, so a caption is checked in the
// session that drew it.
//
// `check.ts` is bundled into the body rather than reimplemented in it, with the
// core helpers that read a field or parse an expression. The grammar is not:
// `runTransforms` and the jexl instance come off `jb` at run time.
//
// No byteLimit. The track's own `fetchSizeLimit` is the gate its display drew
// under, and a claim checked past that gate is not a claim about the figure.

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

// What `locToRegion` does inside jbApi.ts, which does not export it and does
// not hand the region back from jb.getFeatures. The copy is here rather than in
// check.ts so the one region the claim is judged against is the one the
// assembly resolved, aliases and all.
const RESOLVE_REGION = `
async function resolveRegion(claim, features) {
  const { parseLocString } = jb.require('@jbrowse/core/util')
  const asm = await jb.session.assemblyManager.waitForAssembly(claim.scope.assembly)
  if (!asm) {
    throw new Error('no assembly named ' + claim.scope.assembly)
  }
  const parsed = parseLocString(claim.scope.loc, r => asm.isValidRefName(r))
  const refName = asm.getCanonicalRefName(parsed.refName) ?? parsed.refName
  const bounds = asm.regions?.find(r => r.refName === refName)
  const start = parsed.start ?? bounds?.start
  const end = parsed.end ?? bounds?.end
  // Every spelling of this one sequence. A feature comes back under the FILE's
  // refName — the RPC renames the region it sends, not the features it answers
  // — so hg38's canonical 15 meets the file's chr15 and Col-0's Chr1 meets
  // 6909_Chr1. The alias table is a Map, and a spelling it does not hold is
  // taken off the features themselves, each one put through the assembly's own
  // canonicalizer so a different sequence cannot join the set.
  const aliased = asm.namesByCanonicalRefName?.get(refName) ?? [refName]
  const answered = [...new Set(features.map(f => f.get('refName')))].filter(
    r => typeof r === 'string' && (asm.getCanonicalRefName(r) ?? r) === refName,
  )
  const refNames = [...new Set([refName, ...aliased, ...answered])]
  if (start === undefined || end === undefined) {
    throw new Error(claim.scope.loc + ' names no region of ' + asm.name)
  }
  return { refName, refNames, start, end, assemblyName: asm.name, resolved: true }
}`

export function claimCheckBody(claim: Claim, bundle: string) {
  return `
${bundle}
${RESOLVE_REGION}
const claim = ${JSON.stringify(claim)}
await jb.ensureRequire()
const grammar = {
  runTransforms: jb.require('@jbrowse/core/util/featureTransforms').runTransforms,
  jexl: jb.pluginManager.jexl,
}
let observation
try {
  const features = await jb.getFeatures({
    trackId: claim.scope.trackId,
    loc: claim.scope.loc,
    assembly: claim.scope.assembly,
  })
  observation = {
    loc: claim.scope.loc,
    region: await resolveRegion(claim, features),
    features,
  }
} catch (e) {
  observation = {
    loc: claim.scope.loc,
    features: [],
    refused: 'the read of ' + claim.scope.trackId + ' over ' + claim.scope.loc + ' failed: ' + String(e && e.message || e),
  }
}
return { id: claim.id, ...claimCheck.checkClaim(claim, observation, grammar) }
`
}
