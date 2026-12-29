import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { git } from './sourceSnapshot.ts'

// The short hash goes into the bundle for the About dialog. Crash reports add it
// to the version of any build but a release, which GitHub builds from a tag.
export function genBuildInfo() {
  const hash = git(['rev-parse', '--short', 'HEAD'], import.meta.dirname)
  const isRelease = process.env.GITHUB_REF_TYPE === 'tag'
  writeFileSync(
    resolve(import.meta.dirname, '../src/buildInfo.ts'),
    `export const gitCommit: string | undefined = ${hash ? `'${hash}'` : 'undefined'}
export const isRelease: boolean = ${isRelease}
`,
  )
}

if (import.meta.url === `file://${process.argv[1]}`) {
  genBuildInfo()
}
