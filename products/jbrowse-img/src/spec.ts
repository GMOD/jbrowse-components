import { jsonInput, mergeSettings } from '@jbrowse/launch-args'

import { viewTypeModes } from './modes.ts'

import type { ViewMode } from './modes.ts'
import type { SpecConfig } from './types.ts'

// A web session-spec view (see urlparams.md)
export interface ViewSpec {
  type: string
  [key: string]: unknown
}

export interface ParsedSpec extends SpecConfig {
  view: ViewSpec
}

const SPEC_KEYS = ['views', 'sessionAssemblies', 'sessionTracks']

// neither changes an image of one view
const UNDRAWN_KEYS = new Set(['layout', 'sessionName'])

const WHOLE_SESSION = 'jb2capture --spec takes a whole session'

// Takes a bare view, or a session spec holding one view as a `&session=spec-`
// URL has it
export function parseSpec(spec: string): ParsedSpec {
  const obj = JSON.parse(jsonInput('--spec', spec).text) as Record<
    string,
    unknown
  > &
    SpecConfig
  if (typeof obj.type === 'string') {
    return { view: { ...obj, type: obj.type } }
  }
  const views = Array.isArray(obj.views) ? (obj.views as ViewSpec[]) : []
  const [view] = views
  if (typeof view?.type !== 'string') {
    throw new Error(
      '--spec JSON must be a view object (or a { views: [...] } wrapper) with a "type" field',
    )
  }
  if (views.length > 1) {
    throw new Error(
      `--spec has ${views.length} views and jb2export draws one; ${WHOLE_SESSION}`,
    )
  }
  const unread = Object.keys(obj).filter(
    key => !SPEC_KEYS.includes(key) && !UNDRAWN_KEYS.has(key),
  )
  if (unread.length) {
    throw new Error(
      `--spec has ${unread.map(key => `"${key}"`).join(', ')} beside its views, which jb2export does not read; it takes ${SPEC_KEYS.join(', ')}, and ${WHOLE_SESSION}`,
    )
  }
  const { sessionAssemblies, sessionTracks } = obj
  return { view, sessionAssemblies, sessionTracks }
}

export function specMode(spec: ViewSpec): ViewMode {
  const mode = viewTypeModes.get(spec.type)
  if (!mode) {
    throw new Error(
      `unsupported view type in --spec: ${spec.type} (supported: ${[...viewTypeModes.keys()].join(', ')})`,
    )
  }
  return mode
}

export function viewSettingsFromSpec({
  type,
  ...settings
}: ViewSpec): Record<string, unknown> {
  return settings
}

// Merged member by member, so `--view mark.interpolate=bump` keeps a spec's
// other `mark` members.
export function withViewSettings<T extends object>(
  settings: T,
  view: Record<string, unknown> = {},
): T {
  return mergeSettings(
    structuredClone(settings) as Record<string, unknown>,
    view,
  ) as T
}
