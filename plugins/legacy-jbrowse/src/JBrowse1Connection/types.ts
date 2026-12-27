export interface ProtoTrack {
  [key: string]: unknown
  baseUrl?: string
  category?: string
  config?: ProtoTrack
  features?: Feature[]
  key?: string
  label?: string
  metadata?: Metadata
  storeClass?: string
  type?: string
  urlTemplate?: string
  baiUrlTemplate?: string
  craiUrlTemplate?: string
  tbiUrlTemplate?: string
  csiUrlTemplate?: string
  faiUrlTemplate?: string
  gziUrlTemplate?: string
}

export interface Track extends ProtoTrack {
  label: string
}

export interface Metadata {
  category?: string
  description?: string
  Description?: string
}

export interface Feature {
  [key: string]: unknown
  seq_id: string
  start: number
  end: number
  name?: string
}

export type Include = string | { url: string }

export interface Config {
  [key: string]: unknown
  baseUrl?: string
  dataRoot?: string
  include?: Include | Include[]
  tracks?: Track | Track[] | Record<string, Track | ProtoTrack>
}
