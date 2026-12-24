import createJexlInstance from '@jbrowse/core/util/jexl'

import {
  isCompactness,
  readConfigValueSafe,
  workerColorOf,
} from './renderConfig.ts'

import type { DisplayConfig } from './renderConfig.ts'

const jexl = createJexlInstance()

function mockFeature(data: Record<string, unknown> = {}) {
  return {
    get: (key: string) => data[key],
    id: () => 'test-id',
    parent: () => undefined,
  } as any
}

// These probe the reader's value resolution, not the shape of DisplayConfig, so
// the fixtures are deliberately partial.
const cfg = (o: Record<string, unknown>) => o as unknown as DisplayConfig

const anyFeature = mockFeature()

// A fallback nothing could resolve to, so every case below pins whether the
// read produced a value or gave up.
const NONE = Symbol('none')

function read(
  config: DisplayConfig,
  key: string | string[],
  feature = anyFeature,
) {
  return readConfigValueSafe<unknown>(config, key, feature, jexl, NONE)
}

describe('readConfigValueSafe', () => {
  it('returns value when present', () => {
    expect(read(cfg({ color: 'red' }), 'color')).toBe('red')
  })

  it('takes the fallback when the key is missing', () => {
    expect(read(cfg({}), 'color')).toBe(NONE)
  })

  it('evaluates JEXL expression per-feature', () => {
    const config = cfg({
      color: "jexl:get(feature,'type')=='SNV'?'green':'purple'",
    })
    expect(read(config, 'color', mockFeature({ type: 'SNV' }))).toBe('green')
    expect(read(config, 'color', mockFeature({ type: 'insertion' }))).toBe(
      'purple',
    )
  })

  it('resolves nested keys', () => {
    expect(read(cfg({ labels: { name: 'myGene' } }), ['labels', 'name'])).toBe(
      'myGene',
    )
  })
})

describe('isCompactness', () => {
  it('accepts the three modes and rejects anything else', () => {
    expect(isCompactness('normal')).toBe(true)
    expect(isCompactness('compact')).toBe(true)
    expect(isCompactness('superCompact')).toBe(true)
    expect(isCompactness('super-compact')).toBe(false)
    expect(isCompactness(undefined)).toBe(false)
    expect(isCompactness('')).toBe(false)
  })
})

describe('workerColorOf', () => {
  it('turns itemRgbOn on only under an identity scale', () => {
    expect(workerColorOf({ scale: { type: 'identity' } })).toEqual({
      value: undefined,
      field: '',
      itemRgbOn: true,
    })
    expect(workerColorOf({ scale: { type: 'ordinal' }, field: 'x' })).toEqual({
      value: undefined,
      field: 'x',
    })
    expect(workerColorOf({})).toEqual({ value: undefined, field: '' })
  })

  it('names the identity field only under identity and a written field, which paints over a value', () => {
    const identity = { type: 'identity' }
    expect(workerColorOf({ field: 'color', scale: identity })).toEqual({
      value: undefined,
      field: 'color',
      itemRgbOn: true,
      identityField: 'color',
    })
    expect(
      workerColorOf({ field: 'color', value: 'red', scale: identity }),
    ).toMatchObject({ identityField: 'color', value: undefined })
    expect(workerColorOf({ value: 'red', scale: identity })).not.toHaveProperty(
      'identityField',
    )
    expect(workerColorOf({ field: 'color' })).not.toHaveProperty(
      'identityField',
    )
  })
})
