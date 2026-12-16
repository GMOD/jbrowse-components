// Shared by every product's examples-site through a symlink at
// src/exampleModel.ts, so it has no relative imports.

export type ExampleGroup =
  | 'Getting started'
  | 'Tracks'
  | 'Navigation and search'
  | 'Sessions'
  | 'Theming'
  | 'Integration'
  | 'Plugins and accounts'
  | 'Real-world demos'
  | 'View types'
  | 'Data sources'
  | 'Loading and errors'
  | 'Custom plots'
  | 'Several regions and genomes'

// One live demo at one URL: src/pages/<slug>.astro mounts
// src/examples/<PascalCase slug>.tsx, and src/docs/<slug>.md is its optional
// prose.
export interface ExamplePage {
  slug: string
  title: string
  description: string
  group: ExampleGroup
  // skipped by scripts/smoke.mjs and the demo-heights generator: the page ships
  // and works in a real browser, but crashes CI's software WebGL
  skipSmoke?: boolean
}
