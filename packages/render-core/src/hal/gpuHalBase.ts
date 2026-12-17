import { OomReporter } from './oomReporter.ts'
import { RegionRegistry } from './regionRegistry.ts'

import type {
  PipelineDescriptor,
  TextureBinding,
  TextureSource,
} from './types.ts'

/**
 * The device ceilings the shared upload shells refuse past. WebGPU asks the
 * device, WebGL2 has no such parameter for buffers and carries its own constant
 * (see `MAX_VERTEX_BUFFER_BYTES`), and `MockHal` has none at all.
 */
export interface HalLimits {
  maxBufferBytes: number
  maxTextureDimensionPx: number
}

/**
 * The half of a HAL that is not per-backend: the descriptor map, the
 * `(region, pass)` buffer registry and the upload/delete semantics over it, the
 * over-limit refusals and their wording, and the once-only `dispose` guard.
 *
 * `packages/render-core/CLAUDE.md` states HAL parity as a rule ("a behavior
 * change to one HAL lands in the other and in `MockHal`"); this class is the
 * structural half of it. What stays in the leaves is what genuinely differs —
 * the frame bracket, uniform ring vs UBO, scissor Y-flip, MSAA, lazy vs eager
 * pipeline build, and WebGPU's deferred destroy, which the `destroyBuffer` hook
 * keeps WebGPU's alone.
 *
 * A backend's `Buf` carries its own leaf handle plus the instance `count` its
 * draw reads.
 */
export abstract class GpuHalBase<Buf extends { count: number }> {
  protected descriptors: Map<string, PipelineDescriptor>
  protected regions: RegionRegistry<Buf>
  protected oom: OomReporter
  readonly uniformByteSize: number

  // Guards dispose() against double invocation (pagehide + React cleanup can
  // both fire).
  protected disposed = false

  constructor(descriptors: PipelineDescriptor[], halName: string) {
    this.descriptors = new Map(descriptors.map(d => [d.id, d]))
    this.uniformByteSize = Math.max(
      0,
      ...descriptors.map(d => d.uniformByteSize),
    )
    this.oom = new OomReporter(halName)
    this.regions = new RegionRegistry<Buf>(buf => {
      this.destroyBuffer(buf)
    })
  }

  protected abstract limits(): HalLimits

  protected abstract createBuffer(
    data: ArrayBuffer | ArrayBufferView,
    count: number,
  ): Buf

  protected abstract destroyBuffer(buf: Buf): void

  /**
   * Replace the texture bound to `passId`, releasing whatever was there. Only
   * reached for a pass that declares a binding, and only within
   * `maxTextureDimensionPx`.
   */
  protected abstract createTexture(
    passId: string,
    binding: TextureBinding,
    data: TextureSource,
    width: number,
    height: number,
  ): void

  /** Release this HAL's own GPU objects. Runs exactly once, from `dispose`. */
  protected abstract releaseResources(): void

  setErrorHandler(handler: (error: Error) => void) {
    this.oom.setHandler(handler)
  }

  uploadBuffer(
    regionKey: number,
    passId: string,
    data: ArrayBuffer | ArrayBufferView,
    count: number,
  ) {
    // The prior buffer goes before the count is looked at, which is what makes
    // an empty upload the release rather than a no-op. One buffer per
    // (regionKey, passId) per upload, no pooling: declined on measurement
    // (probe-buffer-churn.ts), since a pan allocates at the fetch cadence, a pan
    // inside loaded blocks allocates none, and create time is 0.004% of the
    // gesture. A display uploading every frame would reopen it.
    this.regions.deleteBuffer(regionKey, passId)
    if (count > 0) {
      const { maxBufferBytes } = this.limits()
      if (data.byteLength > maxBufferBytes) {
        this.oom.report(
          `This region has too much data to render on this GPU — zoom in. (vertex buffer ${data.byteLength} bytes exceeds the ${maxBufferBytes}-byte limit)`,
        )
      } else {
        this.regions.set(regionKey, passId, this.createBuffer(data, count))
      }
    }
  }

  deleteRegion(regionKey: number) {
    this.regions.deleteRegion(regionKey)
  }

  uploadTexture(
    passId: string,
    data: TextureSource,
    width: number,
    height: number,
    sampler?: string,
  ) {
    const binding = this.textureBinding(passId, sampler)
    const { maxTextureDimensionPx } = this.limits()
    if (width > maxTextureDimensionPx || height > maxTextureDimensionPx) {
      this.oom.report(
        `This region is too large to render on this GPU — zoom in. (texture ${width}×${height} exceeds max texture size ${maxTextureDimensionPx})`,
      )
    } else {
      this.createTexture(passId, binding, data, width, height)
    }
  }

  protected textureBinding(passId: string, sampler?: string) {
    const textures = this.descriptors.get(passId)?.textures ?? []
    const binding =
      sampler === undefined
        ? textures.length === 1
          ? textures[0]
          : undefined
        : textures.find(t => t.name === sampler)
    if (!binding) {
      const names = textures.map(t => `'${t.name}'`).join(', ')
      const has = names ? `samples ${names}` : 'samples no texture'
      throw new Error(
        sampler === undefined
          ? `uploadTexture: pass '${passId}' ${has}; name the sampler this texture is for`
          : `uploadTexture: pass '${passId}' has no sampler '${sampler}'; it ${has}`,
      )
    }
    return binding
  }

  dispose() {
    if (!this.disposed) {
      this.disposed = true
      this.releaseResources()
      this.oom.detach()
    }
  }
}
