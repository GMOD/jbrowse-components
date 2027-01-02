import { execFileSync } from 'node:child_process'
import path from 'node:path'

const root = path.resolve(__dirname, '../../..')

// The page and every RPC worker evaluate corePlugins, and the config validator
// is ajv, the config schema and the manifest, 130 KB gzipped that only the
// pasted JSON form reads.
test('no plugin reaches the config validator statically', () => {
  const closure = execFileSync(
    process.execPath,
    [
      'scripts/eager-import-closure.ts',
      'products/jbrowse-web/src/corePlugins.ts',
    ],
    { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 },
  )
  expect(closure).toContain('plugins/data-management/src/index.ts')
  expect(closure).not.toContain('packages/config-validator/')
})
