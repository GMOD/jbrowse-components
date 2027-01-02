// What is wrong with a claim before any data is read. Anything this checker
// does not know is refused rather than ignored: an `only` spelled `onli` is an
// assertion nobody checked, and the verdict on the rest would read as its.

import { isJexl } from '../../packages/core/src/util/jexlStrings.ts'
import { GENOTYPE } from './fieldTests.ts'

import type {
  Claim,
  ClaimScope,
  ContrastClaim,
  ContrastGroup,
  PresenceClaim,
  Quantity,
  RowsSpec,
} from './claim.ts'

/** What a member has to be, in words and as a test, and whether it may be left out. */
type Check = [want: string, ok: (value: unknown) => boolean, optional?: true]
type Shape<T> = Record<keyof T, Check>

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}
const isText = (v: unknown) => typeof v === 'string' && v !== ''
const isTexts = (v: unknown) => Array.isArray(v) && v.every(isText)
const isCount = (v: unknown) => Number.isInteger(v) && Number(v) > 0

function isPattern(v: unknown) {
  try {
    return typeof v === 'string' && Boolean(new RegExp(v))
  } catch {
    return false
  }
}

const TEXT: Check = ['text', isText]
const FIELD: Check = [
  'the name of a field and no expression',
  v => isText(v) && !isJexl(v),
]
const NAMES: Check = ['a list of names', isTexts]
function optional([want, ok]: Check): Check {
  return [want, ok, true]
}
const ANY: Check = ['given', v => v !== null]
const MEMBERS: Check = [
  'a list of rows, or a match that is a regular expression',
  v =>
    Array.isArray(v)
      ? v.length > 0 && isTexts(v)
      : isRecord(v) &&
        Object.keys(v).join(',') === 'match' &&
        isPattern(v.match),
]
const CUTOFF: Check = [
  'a number above 0, since a value is held against it by a ratio',
  v => Number.isFinite(v) && Number(v) > 0,
]
const ASKED: Check = [
  'the name of a field that is no expression and no genotype, which copies reads',
  v => FIELD[1](v) && !String(v).split('.').includes('GT'),
]
const TESTS: Record<string, Record<string, Check>> = {
  atLeast: { field: ASKED, atLeast: CUTOFF },
  atMost: { field: ASKED, atMost: CUTOFF },
  is: {
    field: ASKED,
    is: [
      'a list of values, each text that is no genotype or a whole number',
      v =>
        Array.isArray(v) &&
        v.length > 0 &&
        v.every(
          x =>
            Number.isInteger(x) ||
            (isText(x) && !(GENOTYPE.test(x) && /[/|]/.test(x))),
        ),
    ],
    anywhere: ['true', v => v === true, true],
  },
  copies: { copies: ['a whole number, 1 or more', isCount] },
}

const BASE = {
  id: TEXT,
  says: TEXT,
  type: TEXT,
  scope: ANY,
  where: ['a list of tests', Array.isArray, true],
} satisfies Record<string, Check>
const PRESENCE: Shape<PresenceClaim> = {
  ...BASE,
  holds: ANY,
  present: NAMES,
  absent: NAMES,
  only: optional(NAMES),
}
const CONTRAST: Shape<ContrastClaim> = {
  ...BASE,
  value: ANY,
  groups: [
    'two groups',
    v => Array.isArray(v) && v.length === 2 && v.every(isRecord),
  ],
  direction: ['greater or less', v => v === 'greater' || v === 'less', true],
}
const SCOPE: Shape<ClaimScope> = {
  assembly: TEXT,
  loc: TEXT,
  trackId: TEXT,
  rows: ANY,
}
const ROWS: Shape<RowsSpec> = {
  field: FIELD,
  flatten: optional(FIELD),
  members: ['groups by name', isRecord, true],
  covers: optional(MEMBERS),
}
const GROUP: Shape<ContrastGroup> = {
  name: TEXT,
  band: [
    'a low and a high end, in order, one of which may be null',
    v => {
      const [low, high, ...rest] = Array.isArray(v) ? (v as unknown[]) : []
      const ends = [low, high].filter(end => end !== null)
      return (
        rest.length === 0 &&
        ends.length > 0 &&
        ends.every(end => Number.isFinite(end)) &&
        (ends.length < 2 || Number(low) <= Number(high))
      )
    },
    true,
  ],
}
const QUANTITY: Shape<Quantity> = {
  op: ['mean, min or max', v => v === 'mean' || v === 'min' || v === 'max'],
  field: FIELD,
  weight: optional(FIELD),
}

function shapeProblems(
  what: string,
  value: unknown,
  shape: Record<string, Check>,
) {
  return isRecord(value)
    ? [
        ...Object.entries(shape).flatMap(([key, [want, ok, optional]]) =>
          (optional && value[key] === undefined) || ok(value[key])
            ? []
            : [
                `${what} needs ${key} to be ${want}, not ${JSON.stringify(value[key])}`,
              ],
        ),
        ...Object.keys(value)
          .filter(key => !Object.hasOwn(shape, key))
          .map(
            key => `${what} has a member this checker does not know, ${key}`,
          ),
      ]
    : [`${what} is ${JSON.stringify(value)}, and not an object`]
}

function testProblems(what: string, test: unknown, kinds: readonly string[]) {
  const asked = isRecord(test) ? kinds.filter(k => Object.hasOwn(test, k)) : []
  return asked.length === 1
    ? shapeProblems(what, test, TESTS[asked[0]!]!)
    : [
        `${what} is ${JSON.stringify(test)}, where it has to be one test: ${kinds.map(k => `{ ${Object.keys(TESTS[k]!).join(', ')} }`).join(', ')}`,
      ]
}

const FIELD_TESTS = ['atLeast', 'atMost', 'is']

/** Every way `claim` cannot be read as one, empty for a claim that can. */
export function claimProblems(claim: Claim): string[] {
  const type: string = isRecord(claim) ? claim.type : ''
  const isPresence = type === 'presence'
  const shape =
    isPresence || type === 'contrast'
      ? shapeProblems('the claim', claim, isPresence ? PRESENCE : CONTRAST)
      : [
          `the claim's type is ${JSON.stringify(type)}, where it is presence or contrast`,
        ]
  const scope = shape.length
    ? shape
    : shapeProblems('the scope', claim.scope, SCOPE)
  const rows = scope.length
    ? scope
    : shapeProblems('the row spec', claim.scope.rows, ROWS)
  // the rest reads members the shapes above have to hold
  return rows.length > 0
    ? rows
    : [
        ...Object.entries(claim.scope.rows.members ?? {}).flatMap(
          ([name, spec]) =>
            shapeProblems(
              'a group of rows',
              { [name]: spec },
              { [name]: MEMBERS },
            ),
        ),
        ...(claim.where ?? []).flatMap(test => [
          ...testProblems('a test of where', test, FIELD_TESTS),
          ...(isRecord(test) && Object.hasOwn(test, 'anywhere')
            ? ['where asks each feature by itself, so it takes no anywhere']
            : []),
        ]),
        ...(claim.type === 'presence'
          ? [
              ...testProblems('holds', claim.holds, [...FIELD_TESTS, 'copies']),
              ...([claim.present, claim.absent, claim.only ?? []].flat()
                .length === 0
                ? ['the claim names no row as carrying or lacking it']
                : []),
            ]
          : [
              ...shapeProblems('the value', claim.value, QUANTITY),
              ...(claim.where?.some(test => test.field === claim.value.field)
                ? [
                    `where picks features by ${claim.value.field}, the value the claim is about`,
                  ]
                : []),
              ...claim.groups.flatMap(g => shapeProblems('a group', g, GROUP)),
              ...((claim.direction ?? claim.groups.find(g => g.band))
                ? []
                : [
                    'the claim gives neither a band for a group nor an order between them',
                  ]),
            ]),
      ]
}
