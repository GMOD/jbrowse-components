import {
  assembleLocStringRaw,
  assembleLocStringShort,
  parseLocString,
  parseLocStringOneBased,
  splitLocStrings,
} from './locString.ts'

import type { ParsedLocString } from './locString.ts'

describe('parseLocString', () => {
  const cases: [string, ParsedLocString][] = [
    ['chr1:1..200', { start: 0, end: 200, refName: 'chr1' }],
    [
      'chr1:1,000,000..2,000,000',
      { start: 999999, end: 2000000, refName: 'chr1' },
    ],
    ['chr1:1-200', { start: 0, end: 200, refName: 'chr1' }],
    [
      '{hg19}chr1:1-200',
      {
        assemblyName: 'hg19',
        start: 0,
        end: 200,
        refName: 'chr1',
      },
    ],
    [
      '{hg19}chr1:1..200',
      {
        assemblyName: 'hg19',
        start: 0,
        end: 200,
        refName: 'chr1',
      },
    ],
    [
      '{hg19}chr1:1',
      {
        assemblyName: 'hg19',
        start: 0,
        end: 1,
        refName: 'chr1',
      },
    ],
    ['chr1:1', { start: 0, end: 1, refName: 'chr1' }],
    // a typed 0 is the first base too
    ['chr1:0-1000', { start: 0, end: 1000, refName: 'chr1' }],
    ['chr1:0..', { start: 0, refName: 'chr1' }],
    ['chr1:-1', { start: -2, end: -1, refName: 'chr1' }],
    ['chr1:-100..-1', { start: -101, end: -1, refName: 'chr1' }],
    [
      'chr1:-100--1', // weird but valid
      { start: -101, end: -1, refName: 'chr1' },
    ],
    ['chr2:1000-', { refName: 'chr2', start: 999 }],
    ['chr2:1,000-', { refName: 'chr2', start: 999 }],
    // metric unit suffixes, resolved to whole bp during the parse
    ['chr1:34M-35M', { start: 33_999_999, end: 35_000_000, refName: 'chr1' }],
    [
      'chr1:34Mb..35Mb',
      { start: 33_999_999, end: 35_000_000, refName: 'chr1' },
    ],
    ['chr1:1kb-2kb', { start: 999, end: 2000, refName: 'chr1' }],
    ['chr1:1Kbp-2Kbp', { start: 999, end: 2000, refName: 'chr1' }],
    ['chr1:1000bp-2000bp', { start: 999, end: 2000, refName: 'chr1' }],
    ['chr1:1.5M-2M', { start: 1_499_999, end: 2_000_000, refName: 'chr1' }],
    // mixed spellings across the two ends of the range
    ['chr1:1000-2kb', { start: 999, end: 2000, refName: 'chr1' }],
    ['chr1:1,000-2Kb', { start: 999, end: 2000, refName: 'chr1' }],
    // one unit written after the end applies to both ends
    [
      'chr1:162.10-162.32Mb',
      { start: 162_099_999, end: 162_320_000, refName: 'chr1' },
    ],
    [
      'chr1:162.10-162.32 Mb',
      { start: 162_099_999, end: 162_320_000, refName: 'chr1' },
    ],
    ['chr1:1-2kb', { start: 999, end: 2000, refName: 'chr1' }],
    ['chr1:1.5..2M', { start: 1_499_999, end: 2_000_000, refName: 'chr1' }],
    // a single suffixed position, and an open-ended suffixed start
    ['chr1:5k', { start: 4999, end: 5000, refName: 'chr1' }],
    ['chr2:1M-', { refName: 'chr2', start: 999_999 }],
    ['chr2:1M..', { refName: 'chr2', start: 999_999 }],
    ['chr1', { refName: 'chr1' }],
    ['{hg19}chr1', { assemblyName: 'hg19', refName: 'chr1' }],
  ]

  // test unreversed
  for (const [input, output] of cases) {
    test(input, () => {
      expect(
        parseLocString(input, refName => ['chr1', 'chr2'].includes(refName)),
      ).toEqual({ ...output, reversed: false })
    })
  }

  // test reversed
  for (const [input, output] of cases) {
    test(`${input}[rev]`, () => {
      expect(
        parseLocString(`${input}[rev]`, refName =>
          ['chr1', 'chr2'].includes(refName),
        ),
      ).toEqual({ ...output, reversed: true })
    })
  }

  test('test empty assemblyName', () => {
    const location = '{}chr1:1..100'
    expect(() => {
      parseLocString(
        location,
        refName => refName === 'chr1' || refName === 'chr2',
      )
    }).toThrow(`no assembly name was provided in location "${location}"`)
  })

  test('test empty location string', () => {
    expect(() => {
      parseLocString('', refName => refName === 'chr1')
    }).toThrow('no location string provided, could not parse')
  })

  test('a bare decimal coordinate is an error, not a truncation', () => {
    expect(() => {
      parseLocString('chr1:1.5-2.5', refName => refName === 'chr1')
    }).toThrow('could not parse range "1.5-2.5" on location "chr1:1.5-2.5"')
  })

  test('a refName with dots takes a shared unit', () => {
    expect(
      parseLocString('CM090065.1:162.10-162.32 Mb', r => r === 'CM090065.1'),
    ).toEqual({
      refName: 'CM090065.1',
      start: 162_099_999,
      end: 162_320_000,
      reversed: false,
    })
  })

  test('a bare decimal start is still an error when its unit reading is no range', () => {
    expect(() => {
      parseLocString('chr1:5.5-2kb', refName => refName === 'chr1')
    }).toThrow('could not parse range')
  })

  test('an unrecognized unit suffix is an error', () => {
    expect(() => {
      parseLocString('chr1:1T-2T', refName => refName === 'chr1')
    }).toThrow('could not parse range')
  })

  test('a suffix on a colon-containing refName does not shift the split', () => {
    const isValid = (refName: string) => ['chr1:test', 'chr1'].includes(refName)
    const result = parseLocString('chr1:test:1M..2M', isValid)
    expect(result.refName).toBe('chr1:test')
    expect(result.start).toBe(999_999)
    expect(result.end).toBe(2_000_000)
  })

  test('assembleLocString never emits the shorthand it accepts', () => {
    const parsed = parseLocString('chr1:34M-35M', refName => refName === 'chr1')
    expect(assembleLocStringRaw(parsed)).toBe('chr1:34000000..35000000')
  })

  test('test unknown reference sequence', () => {
    expect(() => {
      parseLocString('chr3', refName => refName === 'chr1')
    }).toThrow('Unknown feature or sequence "chr3"')
  })
})

describe('parseLocString regex security tests', () => {
  const validRefName = (refName: string) => refName === 'chr1'

  test('handles strings with many nested braces efficiently', () => {
    const start = Date.now()
    expect(() => {
      parseLocString('{{{{{chr1', validRefName)
    }).toThrow()
    const duration = Date.now() - start
    expect(duration).toBeLessThan(100)
  })

  test('handles very long assembly names efficiently', () => {
    const longAssembly = 'a'.repeat(10000)
    const start = Date.now()
    const result = parseLocString(`{${longAssembly}}chr1:1..100`, validRefName)
    const duration = Date.now() - start
    expect(duration).toBeLessThan(100)
    expect(result.assemblyName).toBe(longAssembly)
  })

  test('handles malformed braces without catastrophic backtracking', () => {
    const testCases = [
      '{',
      '{{',
      '{{{',
      '{a{b{c',
      '{{{{{{{{{{',
      '{'.repeat(1000),
      '{a'.repeat(1000),
    ]

    for (const testCase of testCases) {
      const start = Date.now()
      expect(() => {
        parseLocString(testCase, validRefName)
      }).toThrow()
      const duration = Date.now() - start
      expect(duration).toBeLessThan(100)
    }
  })

  test('handles strings that would cause backtracking in old regex', () => {
    const problematicStrings = [
      '{aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      `{${'a'.repeat(100)}${'b'.repeat(100)}`,
      '{{{{{{{{{{aaaaaaaaaa',
    ]

    for (const str of problematicStrings) {
      const start = Date.now()
      expect(() => {
        parseLocString(str, validRefName)
      }).toThrow()
      const duration = Date.now() - start
      expect(duration).toBeLessThan(100)
    }
  })

  test('coordinate parsing stays linear on unmatchable input', () => {
    // the unit-suffix alternation gives the coordinate regex a second way to
    // match each number, so a long coordinate-shaped string that ultimately
    // fails has more to backtrack through than it used to
    const testCases = [
      `chr1:${'1'.repeat(20000)}x`,
      `chr1:${'1'.repeat(10000)}-${'1'.repeat(10000)}x`,
      `chr1:${'1-'.repeat(10000)}x`,
      `chr1:${'1.'.repeat(10000)}x`,
      `chr1:${'1M-'.repeat(6000)}x`,
    ]

    for (const testCase of testCases) {
      const start = Date.now()
      expect(() => {
        parseLocString(testCase, validRefName)
      }).toThrow()
      expect(Date.now() - start).toBeLessThan(100)
    }
  })

  test('correctly parses assembly names with special characters', () => {
    const testCases = [
      ['{hg-19}chr1', 'hg-19'],
      ['{hg_19}chr1', 'hg_19'],
      ['{hg.19}chr1', 'hg.19'],
      ['{GRCh38.p13}chr1', 'GRCh38.p13'],
    ] as const

    for (const [input, expectedAssembly] of testCases) {
      const result = parseLocString(input, validRefName)
      expect(result.assemblyName).toBe(expectedAssembly)
      expect(result.refName).toBe('chr1')
    }
  })

  test('rejects assembly names containing closing braces', () => {
    expect(() => {
      parseLocString('{hg}19}chr1', validRefName)
    }).toThrow()
  })

  test('handles edge case with empty assembly name and location', () => {
    expect(() => {
      parseLocString('{}', validRefName)
    }).toThrow()
  })

  test('performance test with realistic inputs', () => {
    const inputs = [
      '{hg38}chr1:1000000..2000000',
      '{GRCh38.p13}chr22:15000000..16000000',
      'chr1:1..100',
      '{assembly_v2.1}scaffold_12345:500..1500',
    ]

    const start = Date.now()
    for (let i = 0; i < 1000; i++) {
      for (const input of inputs) {
        try {
          parseLocString(input, () => true)
        } catch {
          // ignore errors for this perf test
        }
      }
    }
    const duration = Date.now() - start
    expect(duration).toBeLessThan(1000)
  })
})

describe('parseLocStringOneBased', () => {
  test('returns 1-based coordinates', () => {
    const result = parseLocStringOneBased('chr1:1..100', refName =>
      ['chr1'].includes(refName),
    )
    expect(result.start).toBe(1)
    expect(result.end).toBe(100)
  })

  test('handles single position as 1-based', () => {
    const result = parseLocStringOneBased('chr1:50', refName =>
      ['chr1'].includes(refName),
    )
    expect(result.start).toBe(50)
    expect(result.end).toBe(50)
  })

  test('handles reversed flag', () => {
    const result = parseLocStringOneBased('chr1:1..100[rev]', refName =>
      ['chr1'].includes(refName),
    )
    expect(result.reversed).toBe(true)
    expect(result.start).toBe(1)
    expect(result.end).toBe(100)
  })

  test('reads [rev] followed by trailing whitespace', () => {
    const result = parseLocStringOneBased('chr1:1..100[rev] ', refName =>
      ['chr1'].includes(refName),
    )
    expect(result.reversed).toBe(true)
    expect(result.end).toBe(100)
  })
})

describe('assembleLocStringRaw zero-length region', () => {
  test('prints a non-inverted form that parses back', () => {
    const str = assembleLocStringRaw({ refName: 'chr1', start: 5, end: 5 })
    expect(str).toBe('chr1:6')
    const parsed = parseLocString(str, r => r === 'chr1')
    expect(parsed.start).toBe(5)
    expect(parsed.end).toBe(6)
  })
})

describe('parseLocString - edge cases and functional behavior changes', () => {
  const validRefName = (refName: string) => ['chr1', 'chr2'].includes(refName)

  test('assembly names with closing braces are now rejected (behavior change)', () => {
    // Old regex: /({(.+)})?(.+)/ would match {hg}19}chr1
    // New regex: /^(?:\{([^}]+)\})?(.+)/ rejects it
    expect(() => {
      parseLocString('{hg}19}chr1', validRefName)
    }).toThrow()
  })

  test('handles unclosed braces - should fail to match or throw', () => {
    expect(() => {
      parseLocString('{hg19chr1', validRefName)
    }).toThrow()
  })

  test('multiple opening braces - first brace starts assembly name', () => {
    // {{hg19}chr1 -> assembly name is "{hg19", location is "chr1"
    // This is technically valid syntax, though unusual
    const result = parseLocString('{{hg19}chr1', validRefName)
    expect(result.assemblyName).toBe('{hg19')
    expect(result.refName).toBe('chr1')
  })

  test('correctly handles nested-looking structures', () => {
    expect(() => {
      parseLocString('{hg{nested}}chr1', validRefName)
    }).toThrow()
  })

  test('empty braces at start', () => {
    expect(() => {
      parseLocString('{}chr1', validRefName)
    }).toThrow('no assembly name was provided in location "{}chr1"')
  })

  test('whitespace handling remains the same', () => {
    const result = parseLocString('chr1 :1..100', validRefName)
    expect(result.refName).toBe('chr1')
    expect(result.start).toBe(0)
    expect(result.end).toBe(100)
  })

  test('very long valid assembly names work correctly', () => {
    const longName = 'a'.repeat(1000)
    const result = parseLocString(`{${longName}}chr1`, validRefName)
    expect(result.assemblyName).toBe(longName)
    expect(result.refName).toBe('chr1')
  })

  test('assembly names with all allowed special chars', () => {
    const specialChars = ['-', '_', '.', '0', '9', 'A', 'z']
    for (const char of specialChars) {
      const assemblyName = `hg${char}19`
      const result = parseLocString(`{${assemblyName}}chr1`, validRefName)
      expect(result.assemblyName).toBe(assemblyName)
    }
  })

  test('location part can still contain anything after assembly', () => {
    // The (.+) at the end is still greedy, should match entire location
    const result = parseLocString('{hg19}chr1:1..100', validRefName)
    expect(result.assemblyName).toBe('hg19')
    expect(result.refName).toBe('chr1')
    expect(result.start).toBe(0)
    expect(result.end).toBe(100)
  })

  test('handles colons in refName as documented in SAM spec', () => {
    const validRefNameWithColon = (refName: string) =>
      ['chr1:test', 'chr1'].includes(refName)
    const result = parseLocString('chr1:test:100..200', validRefNameWithColon)
    expect(result.refName).toBe('chr1:test')
    expect(result.start).toBe(99)
    expect(result.end).toBe(200)
  })

  test('handles commas in refName', () => {
    const validRefNameWithComma = (refName: string) =>
      ['chr1,2', 'chr1'].includes(refName)
    const result = parseLocString('chr1,2:100..200', validRefNameWithComma)
    expect(result.refName).toBe('chr1,2')
    expect(result.start).toBe(99)
    expect(result.end).toBe(200)
  })

  test('anchored regex requires match from start', () => {
    // Old regex had no anchor, new one has ^
    // Both should work the same since we're using .exec() on the full string
    const result = parseLocString('chr1:1..100', validRefName)
    expect(result.refName).toBe('chr1')
  })
})

describe('splitLocStrings', () => {
  test.each([
    ['chr1:1-100 chr2:1-100', ['chr1:1-100', 'chr2:1-100']],
    ['CM090065.1:162.10-162.32 Mb', ['CM090065.1:162.10-162.32Mb']],
    ['chr1:1-2 kbp chr2:5 Mb', ['chr1:1-2kbp', 'chr2:5Mb']],
    // a lone "M" is a sequence name, not a unit
    ['chr1:1-100 M', ['chr1:1-100', 'M']],
    // a unit after a non-coordinate is left alone
    ['chr1 Mb', ['chr1', 'Mb']],
    ['  chr1  ', ['chr1']],
  ])('%s', (input, output) => {
    expect(splitLocStrings(input)).toEqual(output)
  })
})

describe('assembleLocStringShort', () => {
  it('shortens a wide range to Mbp and keeps a narrow one exact', () => {
    expect(
      assembleLocStringShort({
        refName: 'chr13',
        start: 110100480,
        end: 114364328,
      }),
    ).toBe('chr13:110.1-114.4 Mbp')
    expect(
      assembleLocStringShort({ refName: 'chr1', start: 99, end: 200 }),
    ).toBe('chr1:100-200')
    expect(assembleLocStringShort({ refName: 'chr1' })).toBe('chr1')
  })
})

test('a space in an assembly prefix is part of the name', () => {
  expect(
    splitLocStrings('{Homo sapiens}chr1:1 - 5 {Mus musculus}chr2 chr3'),
  ).toEqual(['{Homo sapiens}chr1:1', '-', '5', '{Mus musculus}chr2', 'chr3'])
  expect(
    parseLocString('{Homo sapiens}chr1: 1 - 5', ref => ref === 'chr1'),
  ).toMatchObject({ assemblyName: 'Homo sapiens' })
})
