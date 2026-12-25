import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { exportedNames, namedImports } from './docExportNames.ts'

const names = (text: string) =>
  namedImports(text).map(i => `${i.line} ${i.name} ${i.specifier}`)

test('reads the names a fence imports, renamed and type-only ones included', () => {
  expect(
    names(`text

import React, { useState } from 'react'
import Base, {
  type A,
  b as c, // why
} from '@jbrowse/core/x'
import type { D } from "@jbrowse/core/y"`),
  ).toEqual([
    '4 A @jbrowse/core/x',
    '4 b @jbrowse/core/x',
    '8 D @jbrowse/core/y',
  ])
})

test('reads the names prose says to import, and not where a name lives', () => {
  expect(names('Use `a` and `b` from `@jbrowse/core/util`.')).toEqual([
    '1 a @jbrowse/core/util',
    '1 b @jbrowse/core/util',
  ])
  expect(names('- **`a`**, from\n`@jbrowse/core/ui`')).toEqual([
    '1 a @jbrowse/core/ui',
  ])
  expect(names('the default export of `@jbrowse/core/x`')).toEqual([])
  expect(names('`a` in `@jbrowse/core/x`')).toEqual([])
})

test('collects exports through a star, and gives up on another package', () => {
  const dir = mkdtempSync(join(tmpdir(), 'names-'))
  try {
    writeFileSync(
      join(dir, 'index.ts'),
      `export * from './more'
export { a as b, type C } from './c'
export default function thing() {}`,
    )
    writeFileSync(
      join(dir, 'more.tsx'),
      `export interface D {}
export const e = 1
export const { f, g: h } = make()
const hidden = 2`,
    )
    writeFileSync(join(dir, 'whole.ts'), `export * from '@jbrowse/core/util'`)
    expect([...exportedNames(join(dir, 'index.ts'))!].sort()).toEqual([
      'C',
      'D',
      'b',
      'default',
      'e',
      'f',
      'h',
    ])
    expect(exportedNames(join(dir, 'whole.ts'))).toBeUndefined()
  } finally {
    rmSync(dir, { recursive: true })
  }
})
