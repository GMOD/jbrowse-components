import { join } from 'node:path'

import { externalManifest, workspacePackages } from './workspaceImports.ts'

// A peer a dependency asks for must be provided by the package that depends on
// it, or forwarded as a peer of its own. pnpm resolves it from the workspace
// root either way, so nothing in tree notices; Yarn PnP resolves a peer only
// through the parent, so `@jbrowse/core`'s `react-dom` import fails for a
// consumer of any plugin that did not forward it. A forwarded workspace peer
// keeps the dependency's range, so none advertises a React it cannot run on.

// `__dirname`, not `import.meta.dirname`: jest compiles this to CJS.
const repoRoot = join(__dirname, '..')

test('every peer a dependency asks for is provided or forwarded', () => {
  const ws = new Map(
    workspacePackages(repoRoot)
      .filter(p => p.manifest.name)
      .map(p => [p.manifest.name, p]),
  )
  const report: string[] = []
  for (const [name, { dir, manifest: m }] of ws) {
    // A private app is the consumer: its devDependencies are installed.
    const provided = new Set([
      ...Object.keys(m.dependencies ?? {}),
      ...Object.keys(m.peerDependencies ?? {}),
      ...(m.private ? Object.keys(m.devDependencies ?? {}) : []),
    ])
    for (const dep of Object.keys(m.dependencies ?? {})) {
      const inWorkspace = ws.get(dep)?.manifest
      const dm = inWorkspace ?? externalManifest(dir, dep)
      for (const [peer, range] of Object.entries(dm.peerDependencies ?? {})) {
        if (dm.peerDependenciesMeta?.[peer]?.optional) {
          continue
        }
        const own = m.peerDependencies?.[peer]
        if (!provided.has(peer)) {
          report.push(
            `${name} depends on ${dep}, which peers ${peer}@${range}, and neither provides nor forwards it`,
          )
        } else if (inWorkspace && own !== undefined && own !== range) {
          report.push(
            `${name} peers ${peer}@${own}, but its dependency ${dep} peers ${peer}@${range}`,
          )
        }
      }
    }
  }
  expect(report).toEqual([])
})
