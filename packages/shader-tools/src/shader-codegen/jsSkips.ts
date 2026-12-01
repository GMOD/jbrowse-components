// Which liftable shader functions are exported to JS, and which a `//! js-skip`
// declined. A function that is neither owes a decision; a full `pnpm
// gen:shaders` prints those.

import { demangle } from './slangcMangling.ts'

import type { JsSkip } from './parseDirectives.ts'
import type { WgslFn } from './wgslToJs.ts'

/** What a scan reads of a function: no body, so it caches as JSON. */
export type WgslSignature = Pick<WgslFn, 'name' | 'params' | 'returnType'>

export interface ShaderScan {
  /** Repo-relative path of the `.slang`. */
  shader: string
  /** Every function in its compiled WGSL the emitter could read. */
  inSubset: WgslSignature[]
}

/** One `//! js-skip`, and which `.slang` declared it. */
export interface ResolvedSkip extends JsSkip {
  shader: string
}

/**
 * Skips are collected from EVERY `.slang`, not from the scans, and that is
 * load-bearing: a module file never reaches the compile path that produces a
 * scan (it has no entry points to compile), so gathering them there would make
 * a skip on `hpmath.slang` or `alignmentsUniforms.slang` do nothing at all —
 * silently, since the function would simply keep appearing as a candidate. The
 * modules are where most of the shared decisions are authored, so that is
 * exactly where the skips belong.
 */
export function collectSkips(
  files: readonly { shader: string; skips: readonly JsSkip[] }[],
) {
  const out = new Map<string, ResolvedSkip>()
  for (const file of files) {
    for (const skip of file.skips) {
      const prior = out.get(skip.name)
      if (prior) {
        throw new Error(
          `//! js-skip: '${skip.name}' is declined twice, by ${prior.shader} ` +
            `and ${file.shader}. One function, one decision — otherwise the ` +
            `reason kept is whichever the file walk reached last.`,
        )
      }
      out.set(skip.name, { ...skip, shader: file.shader })
    }
  }
  return out
}

/**
 * The exported set is tree-wide, not per-shader, and that is not a
 * simplification — it is the only correct reading. A decision authored in a
 * module and exported from it (`snapBoxHeightPx` in hpmath, the LD estimators
 * in ldUniforms) is inlined into the WGSL of every shader that imports it, so
 * it appears in a dozen scans while being named in one directive. Attributing
 * exports per shader listed all fourteen of them as unexported candidates.
 */
export type ExportedNames = ReadonlySet<string>

/**
 * Fail the build on a `//! js-skip` that no longer describes reality: naming a
 * function the emitter cannot see (renamed, deleted, or never in the subset),
 * or one that is exported after all.
 *
 * Without this a skip is just a comment, and a comment about why something is
 * not generated is exactly the kind that stops being true silently — which is
 * the whole failure mode this file exists to close.
 */
export function assertJsSkipsResolve(
  scans: readonly ShaderScan[],
  exported: ExportedNames,
  skips: ReadonlyMap<string, ResolvedSkip>,
) {
  const liftable = new Set(
    scans.flatMap(s => s.inSubset.map(f => demangle(f.name))),
  )
  const problems: string[] = []
  for (const skip of skips.values()) {
    if (exported.has(skip.name)) {
      problems.push(
        `${skip.shader}: '${skip.name}' is both //! js-skip and //! js-export`,
      )
    } else if (!liftable.has(skip.name)) {
      problems.push(
        `${skip.shader}: //! js-skip names '${skip.name}', which is not a ` +
          `function the emitter can read in any compiled shader — it was ` +
          `renamed or removed, or it is outside the subset, where nothing can ` +
          `be exported and no skip is needed`,
      )
    }
  }
  if (problems.length > 0) {
    throw new Error(
      `//! js-skip is out of date:\n${problems.map(p => `  ${p}`).join('\n')}`,
    )
  }
}

/** Liftable functions nothing exports and nothing declined, name to shaders. */
export function undecidedFunctions(
  scans: readonly ShaderScan[],
  exported: ExportedNames,
  skips: ReadonlyMap<string, ResolvedSkip>,
) {
  const out = new Map<string, Set<string>>()
  for (const scan of scans) {
    for (const fn of scan.inSubset) {
      const name = demangle(fn.name)
      if (!exported.has(name) && !skips.has(name)) {
        out.set(name, (out.get(name) ?? new Set<string>()).add(scan.shader))
      }
    }
  }
  return out
}
