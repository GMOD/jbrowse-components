import { assembleLocString } from './locString.ts'
import { toLocale } from './numericUtils.ts'

import type { Assembly } from '../assemblyManager/assembly.ts'
import type { ParsedLocString } from './locString.ts'
import type { Region } from './types/data.ts'

/**
 * Clamp a span to the extents of the contig it names, resolving the refName to
 * canonical on the way. Returns undefined when the clamp leaves nothing — the
 * span lies wholly off the end of the contig.
 *
 * **The undefined is the point.** A one-sided clamp is the shape this keeps
 * getting written as, and it inverts: a span past the contig end comes back with
 * its end below its start, which every consumer that SUMS region lengths then
 * subtracts. That is silent, and it happens for real, on a GFF3 or a BAM
 * annotated against a longer assembly than the FASTA in use — which JBrowse
 * otherwise just draws past the end of. Two callers wrote the one-sided version
 * and only one of them ever guarded it.
 *
 * `start` is floored at 0 even when the contig extents are unknown (`regions`
 * still loading, or a refName this assembly doesn't have), because interbase has
 * no coordinate below 0 whatever the contig turns out to be. Only the high end
 * needs a length to clamp against, so without one it is left alone — and with no
 * high bound there is nothing to invert, so such a span always comes back.
 */
export function clampToContig(
  assembly: Assembly,
  region: { refName: string; start: number; end: number },
): Region | undefined {
  const refName = assembly.getCanonicalRefName2(region.refName)
  const bounds = assembly.getRegionForRefName(refName)
  const start = Math.max(bounds?.start ?? 0, region.start)
  const end = bounds ? Math.min(bounds.end, region.end) : region.end
  return end > start
    ? { ...region, assemblyName: assembly.name, refName, start, end }
    : undefined
}

/**
 * `clampToContig` for a refName that may not be on the assembly at all, which
 * is the shape a location nobody requested arrives in — a BAM's `nextRef`, an
 * SA record's contig (REFNAME_NAMESPACES.md). `clampToContig` alone passes an
 * unknown name through with nothing to clamp against, so it cannot tell "past
 * the end of a contig we have" from "a contig we do not have", and both callers
 * need that apart to say which happened.
 */
export function clampToListedContig(
  assembly: Assembly,
  region: { refName: string; start: number; end: number },
) {
  const refName = assembly.getCanonicalRefName2(region.refName)
  const onAssembly = assembly.getRegionForRefName(refName) !== undefined
  return {
    refName,
    onAssembly,
    region: onAssembly
      ? clampToContig(assembly, { ...region, refName })
      : undefined,
  }
}

/**
 * Whether a location starts past the end of `sequence`, the assembly's region
 * for its refName. One base past the last is not past it: VCF puts a telomeric
 * breakend there.
 */
export function startsPastSequence(
  { start }: { start?: number },
  sequence: { end: number },
) {
  return start !== undefined && start > sequence.end
}

/**
 * Throws for a location that starts past the end of its sequence: clamping one
 * shows the sequence's last few bases as if they were what was asked for. An
 * end that merely overshoots is the caller's to clamp.
 */
export function assertStartsOnSequence(
  { refName, start, end }: ParsedLocString,
  sequence: Region,
) {
  if (startsPastSequence({ start }, sequence)) {
    throw new Error(
      `${assembleLocString({ refName, start, end })} is past the end of ${refName}, which ends at ${toLocale(sequence.end)} bp in ${sequence.assemblyName}`,
    )
  }
}
