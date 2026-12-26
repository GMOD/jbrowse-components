import { readFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

export interface ViewJson {
  [key: string]: unknown
}

export interface LayoutPanel {
  id: string
  size: number
  activeTabId: string
  tabs: { id: string; viewIds: string[] }[]
}

export interface SessionJson {
  layout?: { children: LayoutPanel[] }
  useWorkspaces?: boolean
  activePanelId?: string
  views: ViewJson[]
  sessionTracks?: object[]
  highlights?: object[]
}

export function readSession(file: string): SessionJson {
  return JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'))
}

export function encodedSession(session: object) {
  return `encoded-${deflateSync(JSON.stringify(session)).toString('base64url')}`
}

export function savedSessionUrl(config: string, session: object) {
  return `?config=${config}&session=${encodedSession(session)}`
}
