// The docs of each past major, at its last release. The version menu on every
// docs page lists these, newest first, and scripts/build-docs-archive.ts builds them.
export const archivedDocs = [
  { major: 'v4', tag: 'v4.3.1' },
  { major: 'v3', tag: 'v3.7.0' },
  { major: 'v2', tag: 'v2.18.0' },
]

// Outside /jb2, whose deploy deletes anything the current site does not carry
export function archivePath(major: string) {
  return `/archive/jb2/${major}`
}
