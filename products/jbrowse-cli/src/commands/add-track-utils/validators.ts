import { isRecord } from '../../isRecord.ts'
import { isURL } from '../../types/common.ts'
import { parseCommaSeparatedString } from '../../utils.ts'

import type { Config, Track } from '../../base.ts'

export function parseJsonFlag(
  value: string,
  flagName: string,
): Record<string, unknown> {
  let parsed: unknown
  try {
    parsed = JSON.parse(value)
  } catch {
    throw new Error(`${flagName} is not valid JSON: ${value}`)
  }
  if (isRecord(parsed)) {
    return parsed
  }
  throw new Error(`${flagName} must be a JSON object`)
}

export const loadModes = ['copy', 'symlink', 'move', 'inPlace'] as const
export type LoadMode = (typeof loadModes)[number]

// a local source needs a --load mode. Any local file permits one, so a local
// index of a URL can be loaded, and without a mode its path is kept as given
export function validateLoad({
  load,
  sources,
  sidecars = [],
}: {
  load?: string
  sources: string[]
  sidecars?: (string | undefined)[]
}) {
  const isLocal = (file?: string) => !!file && !isURL(file)
  if (!load && sources.some(isLocal)) {
    throw new Error(
      `The --load flag should be used if a local file is used, example --load
        copy to copy the file into the config directory. Options for load are
        copy/move/symlink/inPlace (inPlace for no file operations)`,
    )
  }
  if (load && ![...sources, ...sidecars].some(isLocal)) {
    throw new Error(
      'The --load flag is used for local files only, but no local file was provided',
    )
  }
}

export function validateAdapterType(adapterType: string): void {
  if (adapterType === 'UNKNOWN') {
    throw new Error('Track type is not recognized')
  }
  if (adapterType === 'UNSUPPORTED') {
    throw new Error('Track type is not supported')
  }
}

export function validateAssemblies(
  configContents: Config,
  assemblyNames?: string,
): void {
  if (!configContents.assemblies?.length) {
    throw new Error('No assemblies found. Please add one before adding tracks')
  }
  if (configContents.assemblies.length > 1 && !assemblyNames) {
    throw new Error(
      'Too many assemblies, cannot default to one. Please specify the assembly with the --assemblyNames flag',
    )
  }
}

// warn (don't throw) when a --assemblyNames entry matches no assembly in the
// config: a typo or reversed query,target usually means this, but referencing an
// assembly to be added later is legitimate, so it stays a soft warning
export function warnUnknownAssemblyNames(
  configContents: Config,
  assemblyNames: string,
): void {
  const known = new Set(
    configContents.assemblies?.flatMap(a => [a.name, ...(a.aliases ?? [])]) ??
      [],
  )
  const missing = parseCommaSeparatedString(assemblyNames).filter(
    name => !known.has(name),
  )
  if (missing.length) {
    console.warn(
      `Warning: assembly name(s) not found in config: ${missing.join(', ')}. ` +
        `Available: ${[...known].join(', ')}. ` +
        'Check for a typo or reversed query,target order; the track will not display until a matching assembly exists.',
    )
  }
}

// a plugin's adapter on an extension the format table does not know: which slot
// takes the file is the plugin's to say
export function warnAdapterWithoutFile({ adapter }: Track) {
  if (isRecord(adapter) && Object.keys(adapter).join(',') === 'type') {
    console.warn(
      `Warning: ${adapter.type} is written with no file, since jbrowse does not know which of its settings takes one. ` +
        `Name it with --config, e.g. '{"adapter":{"fileLocation":{"uri":"file.ext"}}}'`,
    )
  }
}
