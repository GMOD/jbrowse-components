import { isGpuContextLostError } from '../gpuContextLostError.ts'
import { pointMark } from '../marks/pointMark.ts'
import { spanMark } from '../marks/spanMark.ts'
import { WebGL2Hal } from './webgl2Hal.ts'

import type { PipelineDescriptor, TextureBinding } from './types.ts'

const TEXTURE0 = 0x84c0

// A WebGL2 context that links whatever it is handed, except a vertex source
// containing `broken`, and records what it built and bound.
function fakeContext() {
  const log = {
    compiles: [] as string[],
    programs: 0,
    deletedPrograms: 0,
    deletedTextures: 0,
    textures: [] as object[],
    drawn: [] as unknown[],
    units: [] as Map<number, unknown>[],
    lost: false,
    loseOnCompile: false,
  }
  let unit = 0
  let lastSource = ''
  const units = new Map<number, unknown>()
  const handles = new Map<object, string>()
  const gl: Record<string, unknown> = {
    TEXTURE0,
    INVALID_INDEX: 0xffffffff,
    NO_ERROR: 0,
    getParameter: () => 8192,
    getError: () => 0,
    isContextLost: () => log.lost,
    createShader: () => ({}),
    shaderSource: (shader: object, source: string) => {
      handles.set(shader, source)
      lastSource = source
    },
    compileShader: () => {
      log.compiles.push(lastSource)
      log.lost ||= log.loseOnCompile
    },
    getShaderParameter: (shader: object) =>
      log.lost ? null : !handles.get(shader)?.includes('broken'),
    getShaderInfoLog: () => (log.lost ? null : 'broken on purpose'),
    createProgram: () => {
      log.programs++
      return {}
    },
    getProgramParameter: () => (log.lost ? null : true),
    deleteProgram: () => {
      log.deletedPrograms++
    },
    getUniformBlockIndex: () => 0,
    getAttribLocation: () => 0,
    getUniformLocation: () => ({}),
    createVertexArray: () => ({}),
    createBuffer: () => ({}),
    createTexture: () => {
      const texture = {}
      log.textures.push(texture)
      return texture
    },
    deleteTexture: () => {
      log.deletedTextures++
    },
    activeTexture: (u: number) => {
      unit = u - TEXTURE0
    },
    bindTexture: (_target: unknown, texture: unknown) => {
      units.set(unit, texture)
    },
    drawArraysInstanced: () => {
      log.drawn.push(units.get(0))
      log.units.push(new Map(units))
    },
  }
  const noop = () => {}
  const context = new Proxy(gl, {
    get: (target, name: string) => (name in target ? target[name] : noop),
  })
  const canvas = {
    width: 100,
    height: 40,
    style: {},
    addEventListener: noop,
    removeEventListener: noop,
    getContext: (kind: string) => (kind === 'webgl2' ? context : null),
  } as unknown as HTMLCanvasElement
  return { canvas, log }
}

const RAMP: TextureBinding = {
  name: 'colorRamp',
  glTextureUnit: 0,
  glUniformName: 'u_colorRamp',
  filter: 'linear',
}

const ROW_TABLE: TextureBinding = {
  name: 'rowTable',
  glTextureUnit: 1,
  glUniformName: 'u_rowTable',
  filter: 'nearest',
}

const pass = (id: string, over: Partial<PipelineDescriptor> = {}) => ({
  ...spanMark.pass,
  id,
  ...over,
})

function drawEach(hal: WebGL2Hal, ids: string[]) {
  ids.forEach((id, key) => {
    hal.uploadBuffer(key, id, new ArrayBuffer(spanMark.pass.instanceStride), 1)
  })
  hal.beginFrame(0, 0, 0, 0)
  ids.forEach((id, key) => {
    hal.drawPass(id, key)
  })
  hal.endFrame()
}

test('passes that differ only in id link one program on a context', async () => {
  const { canvas, log } = fakeContext()
  const hal = await WebGL2Hal.create(canvas, [
    pass('span'),
    pass('span#0'),
    pass('span#1'),
    { ...pointMark.pass, id: 'point' },
  ])
  drawEach(hal, ['span', 'span#0', 'span#1'])
  expect(log.programs).toBe(1)
  drawEach(hal, ['point'])
  expect(log.programs).toBe(2)
  hal.dispose()
  expect(log.deletedPrograms).toBe(2)
})

test('each pass keeps its own texture over a shared program', async () => {
  const { canvas, log } = fakeContext()
  const hal = await WebGL2Hal.create(canvas, [
    pass('ring0', { textures: [RAMP] }),
    pass('ring1', { textures: [RAMP] }),
  ])
  const a = new Uint8Array(4).fill(1)
  const b = new Uint8Array(4).fill(2)
  hal.uploadTexture('ring0', a, 1, 1)
  hal.uploadTexture('ring1', b, 1, 1)
  drawEach(hal, ['ring0', 'ring1'])
  expect(log.programs).toBe(1)
  const [first, second] = log.drawn
  expect(first).toBeDefined()
  expect(second).toBeDefined()
  expect(second).not.toBe(first)
  hal.dispose()
  expect(log.deletedTextures).toBe(2)
})

test('a pass missing one of its textures draws nothing, even with the unit bound by another pass', async () => {
  const { canvas, log } = fakeContext()
  const both: Partial<PipelineDescriptor> = { textures: [RAMP, ROW_TABLE] }
  const hal = await WebGL2Hal.create(canvas, [
    pass('other', both),
    pass('point', both),
  ])
  const texel = new Uint8Array(4)
  hal.uploadTexture('other', texel, 1, 1, 'colorRamp')
  hal.uploadTexture('other', texel, 1, 1, 'rowTable')
  const othersTable = log.textures.at(-1)
  drawEach(hal, ['other'])
  expect(log.units.at(-1)?.get(1)).toBe(othersTable)

  hal.uploadTexture('point', texel, 1, 1, 'colorRamp')
  drawEach(hal, ['point'])
  expect(log.units).toHaveLength(1)

  hal.uploadTexture('point', texel, 1, 1, 'rowTable')
  const pointsTable = log.textures.at(-1)
  drawEach(hal, ['point'])
  expect(log.units).toHaveLength(2)
  expect(log.units.at(-1)?.get(1)).toBe(pointsTable)
})

test('a program that fails to link is compiled once and reported for each pass', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  const { canvas, log } = fakeContext()
  const stages = await spanMark.pass.source.glsl()
  const broken = {
    source: {
      ...spanMark.pass.source,
      glsl: () =>
        Promise.resolve({
          ...stages,
          GLSL_VERTEX: `${stages.GLSL_VERTEX}\n// broken`,
        }),
    },
  }
  const hal = await WebGL2Hal.create(canvas, [
    pass('span'),
    pass('bad0', broken),
    pass('bad1', broken),
  ])
  const reported: Error[] = []
  hal.setErrorHandler(e => {
    reported.push(e)
  })
  drawEach(hal, ['bad0', 'bad1', 'bad0'])
  expect(log.compiles.filter(s => s.includes('broken'))).toHaveLength(1)
  expect(reported.map(e => e.message)).toEqual([
    expect.stringContaining('"bad0"'),
    expect.stringContaining('"bad1"'),
  ])
  expect(reported.every(isGpuContextLostError)).toBe(true)
})

test('a HAL whose first pass cannot build constructs, and its draw reports a flagged error', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  const { canvas } = fakeContext()
  const stages = await spanMark.pass.source.glsl()
  const hal = await WebGL2Hal.create(canvas, [
    pass('bad', {
      source: {
        ...spanMark.pass.source,
        glsl: () =>
          Promise.resolve({
            ...stages,
            GLSL_VERTEX: `${stages.GLSL_VERTEX}\n// broken`,
          }),
      },
    }),
  ])
  const reported: Error[] = []
  hal.setErrorHandler(e => {
    reported.push(e)
  })
  drawEach(hal, ['bad'])
  expect(reported).toHaveLength(1)
  expect(reported.every(isGpuContextLostError)).toBe(true)
})

test.each(['before', 'during'])(
  'a context lost %s the first draw of a pass reports no shader error',
  async when => {
    const { canvas, log } = fakeContext()
    const hal = await WebGL2Hal.create(canvas, [pass('span')])
    const reported: Error[] = []
    hal.setErrorHandler(e => {
      reported.push(e)
    })
    log.lost = when === 'before'
    log.loseOnCompile = when === 'during'
    drawEach(hal, ['span'])
    expect(reported).toEqual([])
    expect(log.drawn).toEqual([])
  },
)
