import {
  assertJsSkipsResolve,
  collectSkips,
  undecidedFunctions,
} from './jsSkips.ts'

import type { ShaderScan } from './jsSkips.ts'
import type { WgslFn } from './wgslToJs.ts'

const fn = (name: string, params: string[] = ['f32'], ret = 'f32') =>
  ({
    name,
    params: params.map((type, i) => ({ name: `p${i}`, type })),
    returnType: ret,
    body: [],
  }) as WgslFn

const scan = (shader: string, inSubset: WgslFn[] = []): ShaderScan => ({
  shader,
  inSubset,
})

describe('the exported set is tree-wide', () => {
  // A decision authored in a module is inlined into every importer's WGSL, so
  // it appears in many scans while being named in one directive. Reading
  // exports per shader listed every module-authored export as a candidate.
  const scans = [
    scan('packages/x/a.slang', [fn('snapBoxHeightPx_0')]),
    scan('packages/x/b.slang', [fn('snapBoxHeightPx_4')]),
  ]

  test('a module export is not a candidate in its importers', () => {
    expect(
      undecidedFunctions(scans, new Set(['snapBoxHeightPx']), new Map()).size,
    ).toBe(0)
  })

  test('…and is one candidate when nothing exports it', () => {
    expect([...undecidedFunctions(scans, new Set(), new Map())]).toEqual([
      [
        'snapBoxHeightPx',
        new Set(['packages/x/a.slang', 'packages/x/b.slang']),
      ],
    ])
  })
})

describe('js-skip resolution', () => {
  const skips = (entries: [string, string, string][]) =>
    collectSkips(
      entries.map(([shader, name, reason]) => ({
        shader,
        skips: [{ name, reason }],
      })),
    )

  test('a skip for a liftable, unexported function is fine', () => {
    const s = skips([['a.slang', 'quadLocal', 'no vertices on a canvas']])
    expect(() => {
      assertJsSkipsResolve([scan('a.slang', [fn('quadLocal_0')])], new Set(), s)
    }).not.toThrow()
  })

  test('refuses a skip naming a function nothing can lift', () => {
    // The function was renamed or deleted and the decline outlived it, which
    // is silent without the check.
    const s = skips([['a.slang', 'renamedAway', 'obsolete reason']])
    expect(() => {
      assertJsSkipsResolve([scan('a.slang', [fn('other_0')])], new Set(), s)
    }).toThrow(/js-skip names 'renamedAway'/)
  })

  test('refuses a function that is both skipped and exported', () => {
    const s = skips([['a.slang', 'f', 'declined']])
    expect(() => {
      assertJsSkipsResolve([scan('a.slang', [fn('f_0')])], new Set(['f']), s)
    }).toThrow(/both \/\/! js-skip and \/\/! js-export/)
  })

  test('refuses the same function declined by two shaders', () => {
    expect(() => {
      skips([
        ['a.slang', 'f', 'one reason'],
        ['b.slang', 'f', 'a different reason'],
      ])
    }).toThrow(/declined twice, by a\.slang and b\.slang/)
  })
})
