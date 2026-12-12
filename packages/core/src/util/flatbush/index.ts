// adapted from https://github.com/mourner/flatbush (ISC) by Colin Diesh
//
// JBrowse-local adaptations:
// - TypeScript type annotations
// - detached-ArrayBuffer check in `from` with a helpful error message (worker
//   transferables leave buffers detached)

type TypedArrayConstructor =
  | Int8ArrayConstructor
  | Uint8ArrayConstructor
  | Uint8ClampedArrayConstructor
  | Int16ArrayConstructor
  | Uint16ArrayConstructor
  | Int32ArrayConstructor
  | Uint32ArrayConstructor
  | Float32ArrayConstructor
  | Float64ArrayConstructor

type TypedArray =
  | Int8Array
  | Uint8Array
  | Uint8ClampedArray
  | Int16Array
  | Uint16Array
  | Int32Array
  | Uint32Array
  | Float32Array
  | Float64Array

type IndexArray = Uint16Array | Uint32Array

type FilterFn = (
  index: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
) => unknown

const ARRAY_TYPES: TypedArrayConstructor[] = [
  Int8Array,
  Uint8Array,
  Uint8ClampedArray,
  Int16Array,
  Uint16Array,
  Int32Array,
  Uint32Array,
  Float32Array,
  Float64Array,
]
const VERSION = 3 // serialized format version

// Small sorts use 2048 keys, 2048 ids and 1024 counts. Large sorts use all 5120
// slots for counts.
const RADIX_THRESHOLD = 2048
let radixScratch: Uint32Array<ArrayBuffer> | undefined
let smallCounts: Uint32Array | undefined

// Binary min-heap of node and item ids by squared distance.
class Heap {
  ids = new Uint32Array(64)
  dists = new Float64Array(64)
  size = 0

  push(id: number, dist: number) {
    let pos = this.size++
    if (pos === this.ids.length) {
      const capacity = pos * 2
      const ids = new Uint32Array(capacity)
      const dists = new Float64Array(capacity)
      ids.set(this.ids)
      dists.set(this.dists)
      this.ids = ids
      this.dists = dists
    }
    const ids = this.ids
    const dists = this.dists
    while (pos > 0) {
      const parent = (pos - 1) >> 1
      const d = dists[parent]!
      if (dist >= d) {
        break
      }
      ids[pos] = ids[parent]!
      dists[pos] = d
      pos = parent
    }
    ids[pos] = id
    dists[pos] = dist
  }

  pop() {
    const ids = this.ids
    const dists = this.dists
    const last = --this.size
    if (last === 0) {
      return
    }
    const id = ids[last]!
    const dist = dists[last]!
    const half = last >> 1
    let pos = 0
    while (pos < half) {
      const left = (pos << 1) + 1
      // With no right child, dists[left + 1] is dist itself, so picking it stops the sift.
      const child = left + +(dists[left + 1]! < dists[left]!)
      if (dists[child]! >= dist) {
        break
      }
      ids[pos] = ids[child]!
      dists[pos] = dists[child]!
      pos = child
    }
    ids[pos] = id
    dists[pos] = dist
  }
}

export default class Flatbush {
  numItems: number
  nodeSize: number
  byteOffset: number
  ArrayType: TypedArrayConstructor
  IndexArrayType: Uint16ArrayConstructor | Uint32ArrayConstructor
  data: ArrayBuffer
  minX: number
  minY: number
  maxX: number
  maxY: number
  private _levelBounds: number[]
  private _boxes: TypedArray
  private _indices: IndexArray
  private _pos: number
  private _heap: Heap | null

  /**
   * Recreate a Flatbush index from raw `ArrayBuffer` data.
   */
  static from(data: ArrayBuffer, byteOffset = 0): Flatbush {
    if (byteOffset % 8 !== 0) {
      throw new Error('byteOffset must be 8-byte aligned.')
    }

    // Check for detached ArrayBuffer (happens if buffer was transferred)
    if (data.byteLength === 0) {
      throw new Error(
        'Flatbush data buffer is detached (byteLength=0). ' +
          'This usually means the buffer was transferred and is no longer usable.',
      )
    }

    const [magic, versionAndType] = new Uint8Array(data, byteOffset + 0, 2)
    if (magic !== 0xfb) {
      throw new Error('Data does not appear to be in a Flatbush format.')
    }
    const version = versionAndType! >> 4
    if (version !== VERSION) {
      throw new Error(`Got v${version} data when expected v${VERSION}.`)
    }
    const ArrayType = ARRAY_TYPES[versionAndType! & 0x0f]
    if (!ArrayType) {
      throw new Error('Unrecognized array type.')
    }
    const [nodeSize] = new Uint16Array(data, byteOffset + 2, 1)
    const [numItems] = new Uint32Array(data, byteOffset + 4, 1)

    return new Flatbush(
      numItems!,
      nodeSize,
      ArrayType,
      undefined,
      data,
      byteOffset,
    )
  }

  /**
   * Create a Flatbush index that will hold a given number of items.
   */
  constructor(
    numItems: number,
    nodeSize = 16,
    ArrayType: TypedArrayConstructor = Float64Array,
    ArrayBufferType: ArrayBufferConstructor = ArrayBuffer,
    data?: ArrayBuffer,
    byteOffset = 0,
  ) {
    if (!Number.isInteger(+numItems) || numItems <= 0) {
      throw new Error(`Unexpected numItems value: ${numItems}.`)
    }

    const arrayTypeIndex = ARRAY_TYPES.indexOf(ArrayType)
    if (arrayTypeIndex < 0) {
      throw new Error(`Unexpected typed array class: ${ArrayType.name}.`)
    }

    this.numItems = +numItems
    this.nodeSize = Math.min(Math.max(Math.floor(nodeSize) || 2, 2), 65535)
    this.byteOffset = byteOffset

    // calculate the total number of nodes in the R-tree to allocate space for
    // and the index of each tree level (used in search later)
    let n = this.numItems
    let numNodes = n
    this._levelBounds = [n * 4]
    do {
      n = Math.ceil(n / this.nodeSize)
      numNodes += n
      this._levelBounds.push(numNodes * 4)
    } while (n !== 1)

    this.ArrayType = ArrayType
    this.IndexArrayType = numNodes < 16384 ? Uint16Array : Uint32Array

    const nodesByteSize = numNodes * 4 * ArrayType.BYTES_PER_ELEMENT

    this.data =
      data ??
      new ArrayBufferType(
        8 + nodesByteSize + numNodes * this.IndexArrayType.BYTES_PER_ELEMENT,
      )
    this._boxes = new ArrayType(this.data, byteOffset + 8, numNodes * 4)
    this._indices = new this.IndexArrayType(
      this.data,
      byteOffset + 8 + nodesByteSize,
      numNodes,
    )

    this._pos = 0
    this.minX = Infinity
    this.minY = Infinity
    this.maxX = -Infinity
    this.maxY = -Infinity
    this._heap = null

    if (data) {
      this._readRoot()
    } else {
      new Uint8Array(this.data, 0, 2).set([
        0xfb,
        (VERSION << 4) + arrayTypeIndex,
      ])
      new Uint16Array(this.data, 2, 1)[0] = this.nodeSize
      new Uint32Array(this.data, 4, 1)[0] = this.numItems
    }
  }

  /**
   * Shrink the index to the number of rectangles actually added, when fewer
   * than `numItems`. Reallocates a smaller buffer and copies the data over.
   * Must be called before `finish()`.
   */
  trim(): void {
    const numAdded = this._pos >> 2
    if (numAdded >= this.numItems) {
      return
    }

    const trimmed = new Flatbush(numAdded, this.nodeSize, this.ArrayType)
    trimmed._boxes.set(this._boxes.subarray(0, numAdded * 4))

    // adopt the smaller storage; _pos, bbox and the heap are already correct on `this`
    this.numItems = numAdded
    this.data = trimmed.data
    this._boxes = trimmed._boxes
    this._indices = trimmed._indices
    this._levelBounds = trimmed._levelBounds
    this.IndexArrayType = trimmed.IndexArrayType
    this.byteOffset = 0
  }

  /**
   * Add a given rectangle to the index.
   * @returns A zero-based, incremental number that represents the newly added rectangle.
   */
  add(minX: number, minY: number, maxX = minX, maxY = minY): number {
    const pos = this._pos
    const boxes = this._boxes
    boxes[pos] = minX
    boxes[pos + 1] = minY
    boxes[pos + 2] = maxX
    boxes[pos + 3] = maxY
    this._pos = pos + 4

    if (minX < this.minX) {
      this.minX = minX
    }
    if (minY < this.minY) {
      this.minY = minY
    }
    if (maxX > this.maxX) {
      this.maxX = maxX
    }
    if (maxY > this.maxY) {
      this.maxY = maxY
    }

    return pos >> 2
  }

  /** Perform indexing of the added rectangles. */
  finish(): void {
    if (this._pos >> 2 !== this.numItems) {
      throw new Error(
        `Added ${this._pos >> 2} items when expected ${this.numItems}.`,
      )
    }
    const boxes = this._boxes
    const numItems = this.numItems
    const minX = this.minX
    const minY = this.minY
    const nodeSize = this.nodeSize
    const indices = this._indices
    const levelBounds = this._levelBounds

    if (numItems <= nodeSize) {
      // A single node keeps insertion order. Otherwise the radix sort generates the ids.
      for (let i = 0; i < numItems; i++) {
        indices[i] = i
      }
    } else {
      const width = this.maxX - minX || 1
      const height = this.maxY - minY || 1
      radixScratch ??= new Uint32Array(5120)
      const hilbertValues =
        numItems < RADIX_THRESHOLD
          ? radixScratch
          : new Uint32Array(numItems * 2)
      const hilbertMax = (1 << 16) - 1
      const sx = hilbertMax / width
      const sy = hilbertMax / height

      // map item centers into Hilbert coordinate space and calculate Hilbert values
      for (let i = 0, pos = 0; i < numItems; i++) {
        const itemMinX = boxes[pos++]!
        const itemMinY = boxes[pos++]!
        const itemMaxX = boxes[pos++]!
        const itemMaxY = boxes[pos++]!
        const x = (sx * ((itemMinX + itemMaxX) / 2 - minX)) | 0
        const y = (sy * ((itemMinY + itemMaxY) / 2 - minY)) | 0
        hilbertValues[i] = hilbert(x, y)
      }

      if (numItems < RADIX_THRESHOLD) {
        smallCounts ??= radixScratch.subarray(2 * RADIX_THRESHOLD)
        radixSort4(hilbertValues, indices, numItems, smallCounts)
      } else {
        radixSort3(hilbertValues, indices, numItems, radixScratch)
      }

      // Reuse the sort buffer to reorder boxes one coordinate at a time.
      const col = new this.ArrayType(hilbertValues.buffer, 0, numItems)
      for (let c = 0; c < 4; c++) {
        for (let i = 0, k = c; i < numItems; i++, k += 4) {
          col[i] = boxes[k]!
        }
        for (let i = 0, k = c; i < numItems; i++, k += 4) {
          boxes[k] = col[indices[i]!]!
        }
      }
    }

    // generate nodes at each tree level, bottom-up
    let pos = numItems * 4
    for (let i = 0, readPos = 0; i < levelBounds.length - 1; i++) {
      const end = levelBounds[i]!

      // generate a parent node for each block of consecutive <nodeSize> nodes
      while (readPos < end) {
        const nodeIndex = readPos

        // calculate bbox for the new node
        let nodeMinX = boxes[readPos++]!
        let nodeMinY = boxes[readPos++]!
        let nodeMaxX = boxes[readPos++]!
        let nodeMaxY = boxes[readPos++]!
        for (let j = 1; j < nodeSize && readPos < end; j++) {
          nodeMinX = Math.min(nodeMinX, boxes[readPos++]!)
          nodeMinY = Math.min(nodeMinY, boxes[readPos++]!)
          nodeMaxX = Math.max(nodeMaxX, boxes[readPos++]!)
          nodeMaxY = Math.max(nodeMaxY, boxes[readPos++]!)
        }

        // add the new node to the tree data
        indices[pos >> 2] = nodeIndex
        boxes[pos++] = nodeMinX
        boxes[pos++] = nodeMinY
        boxes[pos++] = nodeMaxX
        boxes[pos++] = nodeMaxY
      }
    }

    this._readRoot()
  }

  /**
   * Search the index by a bounding box.
   * @param filterFn An optional function that is called on every found item; if supplied, only items for which this function returns a truthy value will be included in the results array.
   * @returns An array of indices of items intersecting or touching the given bounding box.
   */
  search(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    filterFn?: FilterFn,
  ): number[] {
    if (this._pos !== this._boxes.length) {
      throw new Error('Data not yet indexed - call index.finish().')
    }
    const boxes = this._boxes
    const levelBounds = this._levelBounds
    const indices = this._indices
    const nodeSize = this.nodeSize

    const q = [boxes.length - 4, levelBounds.length - 1] // stack of (node offset, level) pairs
    const results: number[] = []

    while (q.length > 0) {
      const level = q.pop()!
      const nodeIndex = q.pop()!
      if (nodeIndex & 1) {
        this._collectContained(nodeIndex - 1, level, results, filterFn)
        continue
      }

      const end = Math.min(nodeIndex + nodeSize * 4, levelBounds[level]!)
      const isNode = level !== 0
      for (let pos = nodeIndex; pos < end; pos += 4) {
        // Combine the four rejection tests into one branch.
        const x0 = boxes[pos]!
        const y0 = boxes[pos + 1]!
        const x1 = boxes[pos + 2]!
        const y1 = boxes[pos + 3]!
        if (+(maxX < x0) | +(maxY < y0) | +(minX > x1) | +(minY > y1)) {
          continue
        }

        const index = indices[pos >> 2]! | 0

        if (isNode) {
          // Node offsets are multiples of four, so bit 0 can flag full containment.
          const c = +(minX <= x0 && minY <= y0 && maxX >= x1 && maxY >= y1)
          q.push(index | c, level - 1)
        } else if (filterFn === undefined || filterFn(index, x0, y0, x1, y1)) {
          results.push(index) // leaf item
        }
      }
    }

    return results
  }

  /**
   * Collect all leaves of a subtree that's fully inside the query, skipping intersection tests.
   * Because the tree is packed bottom-up, those leaves occupy one contiguous block of the leaf
   * level, so we skip traversal entirely: descend to the first leaf, then sweep the flat range.
   */
  private _collectContained(
    nodeIndex: number,
    level: number,
    results: number[],
    filterFn: FilterFn | undefined,
  ): void {
    const boxes = this._boxes
    const indices = this._indices
    const nodeSize = this.nodeSize
    let pos = nodeIndex
    let span = nodeSize * 4
    for (let l = level; l > 0; l--) {
      pos = indices[pos >> 2]!
      span *= nodeSize
    }
    // Only the last subtree at each level can be partially filled.
    const leafEnd = Math.min(pos + span, this.numItems * 4)
    if (filterFn === undefined) {
      for (; pos < leafEnd; pos += 4) {
        results.push(indices[pos >> 2]! | 0)
      }
    } else {
      for (; pos < leafEnd; pos += 4) {
        const index = indices[pos >> 2]! | 0
        if (
          filterFn(
            index,
            boxes[pos]!,
            boxes[pos + 1]!,
            boxes[pos + 2]!,
            boxes[pos + 3]!,
          )
        ) {
          results.push(index)
        }
      }
    }
  }

  /**
   * Check whether any item intersects or touches a bounding box, stopping at the first match.
   * @param filterFn An optional function that is called on found items; if supplied, only items for which this function returns a truthy value count as a match.
   */
  collides(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    filterFn?: FilterFn,
  ): boolean {
    if (this._pos !== this._boxes.length) {
      throw new Error('Data not yet indexed - call index.finish().')
    }
    const boxes = this._boxes
    const levelBounds = this._levelBounds
    const indices = this._indices
    const nodeSize = this.nodeSize
    const q = [boxes.length - 4, levelBounds.length - 1] // stack of (node offset, level) pairs

    while (q.length > 0) {
      const level = q.pop()!
      const nodeIndex = q.pop()!
      const end = Math.min(nodeIndex + nodeSize * 4, levelBounds[level]!)
      const isNode = level !== 0
      for (let pos = nodeIndex; pos < end; pos += 4) {
        const x0 = boxes[pos]!
        const y0 = boxes[pos + 1]!
        const x1 = boxes[pos + 2]!
        const y1 = boxes[pos + 3]!
        if (+(maxX < x0) | +(maxY < y0) | +(minX > x1) | +(minY > y1)) {
          continue
        }
        const index = indices[pos >> 2]! | 0
        if (isNode) {
          // a node fully inside the query has at least one item inside it too
          if (
            filterFn === undefined &&
            minX <= x0 &&
            minY <= y0 &&
            maxX >= x1 &&
            maxY >= y1
          ) {
            return true
          }
          q.push(index, level - 1)
        } else if (filterFn === undefined || filterFn(index, x0, y0, x1, y1)) {
          return true
        }
      }
    }
    return false
  }

  /**
   * Search items in order of distance from the given point.
   * @param filterFn An optional function for filtering the results.
   * @returns An array of indices of items found.
   */
  neighbors(
    x: number,
    y: number,
    maxResults = Infinity,
    maxDistance = Infinity,
    filterFn?: (index: number) => unknown,
  ): number[] {
    if (this._pos !== this._boxes.length) {
      throw new Error('Data not yet indexed - call index.finish().')
    }
    if (maxResults === 0 || Number.isNaN(x) || Number.isNaN(y)) {
      return []
    }
    const boxes = this._boxes
    const levelBounds = this._levelBounds
    const indices = this._indices
    const nodeSize4 = this.nodeSize * 4
    const results: number[] = []

    // For a single nearest neighbor, keep the best leaf outside the queue and use its
    // distance to prune the search. Only tree nodes need to go through the heap.
    const trackNearest = maxResults === 1
    let bound = maxDistance * maxDistance
    let nearest = -1

    // Clear the cache so nested neighbors() calls get their own heap.
    const heap = this._heap ?? new Heap()
    this._heap = null
    heap.size = 0

    // Node offsets are multiples of four, so only leaf ids need encoding (low bit set).
    heap.push(boxes.length - 4, 0)

    while (heap.size > 0) {
      // No queued subtree can improve on the best leaf already found.
      if (trackNearest && nearest !== -1 && heap.dists[0]! >= bound) {
        break
      }
      const top = heap.ids[0]!
      heap.pop()

      // if the closest queued entry is a leaf, it's the next result in distance order
      if (top & 1) {
        results.push(top >>> 1)
        if (results.length === maxResults) {
          break
        }
        continue
      }

      let level = 0
      while (top >= levelBounds[level]!) {
        level++
      }
      const end = Math.min(top + nodeSize4, levelBounds[level]!)

      for (let pos = top; pos < end; pos += 4) {
        const minX = boxes[pos]!
        const minY = boxes[pos + 1]!
        const maxX = boxes[pos + 2]!
        const maxY = boxes[pos + 3]!
        const dx = Math.max(0, minX - x, x - maxX)
        const dy = Math.max(0, minY - y, y - maxY)
        const dist = dx * dx + dy * dy
        if (dist > bound) {
          continue
        }

        const childIndex = indices[pos >> 2]! | 0
        if (level === 0) {
          if (filterFn === undefined || filterFn(childIndex)) {
            if (trackNearest) {
              nearest = childIndex
              bound = dist
            } else {
              heap.push((childIndex << 1) | 1, dist) // leaf item (odd id)
            }
          }
        } else {
          heap.push(childIndex, dist) // node (even id)
        }
      }
    }

    if (nearest !== -1) {
      results.push(nearest)
    }
    this._heap = heap
    return results
  }

  private _readRoot() {
    const boxes = this._boxes
    const pos = boxes.length - 4
    const minX = boxes[pos]!
    const minY = boxes[pos + 1]!
    const maxX = boxes[pos + 2]!
    const maxY = boxes[pos + 3]!
    // Math.min/max propagate NaN from any item to the root.
    if (
      Number.isNaN(minX) ||
      Number.isNaN(minY) ||
      Number.isNaN(maxX) ||
      Number.isNaN(maxY)
    ) {
      throw new Error('Data has items with NaN coordinates.')
    }
    this._pos = boxes.length
    this.minX = minX
    this.minY = minY
    this.maxX = maxX
    this.maxY = maxY
  }
}

/**
 * Four 8-bit radix passes keep histogram setup cheap for small inputs.
 */
function radixSort4(
  values: Uint32Array,
  indices: IndexArray,
  n: number,
  counts: Uint32Array,
) {
  counts.fill(0)
  for (let i = 0; i < n; i++) {
    const k = values[i]!
    counts[k & 255]!++
    counts[256 + ((k >>> 8) & 255)]!++
    counts[512 + ((k >>> 16) & 255)]!++
    counts[768 + (k >>> 24)]!++
  }
  // Passes 1 and 3 write ids starting at values[n].
  for (let i = 0, a = n, b = 0, c = n, d = 0; i < 256; i++) {
    const x = counts[i]!
    const y = counts[256 + i]!
    const z = counts[512 + i]!
    const w = counts[768 + i]!
    counts[i] = a
    counts[256 + i] = b
    counts[512 + i] = c
    counts[768 + i] = d
    a += x
    b += y
    c += z
    d += w
  }
  for (let i = 0; i < n; i++) {
    values[counts[values[i]! & 255]!++] = i
  }
  for (let i = 0; i < n; i++) {
    const id = values[n + i]!
    indices[counts[256 + ((values[id]! >>> 8) & 255)]!++] = id
  }
  for (let i = 0; i < n; i++) {
    const id = indices[i]!
    values[counts[512 + ((values[id]! >>> 16) & 255)]!++] = id
  }
  for (let i = 0; i < n; i++) {
    const id = values[n + i]!
    indices[counts[768 + (values[id]! >>> 24)]!++] = id
  }
}

/**
 * Three radix passes of 11, 11 and 10 bits save a pass over large inputs.
 */
function radixSort3(
  values: Uint32Array,
  indices: IndexArray,
  n: number,
  counts: Uint32Array,
) {
  counts.fill(0)
  for (let i = 0; i < n; i++) {
    const k = values[i]!
    counts[k & 2047]!++
    counts[2048 + ((k >>> 11) & 2047)]!++
    counts[4096 + (k >>> 22)]!++
  }
  // Pass 2 writes ids starting at values[n].
  for (let i = 0, lo = 0, mid = n, hi = 0; i < 2048; i++) {
    const c = counts[i]!
    counts[i] = lo
    lo += c
    const d = counts[2048 + i]!
    counts[2048 + i] = mid
    mid += d
    if (i < 1024) {
      const e = counts[4096 + i]!
      counts[4096 + i] = hi
      hi += e
    }
  }
  for (let i = 0; i < n; i++) {
    indices[counts[values[i]! & 2047]!++] = i
  }
  for (let i = 0; i < n; i++) {
    const id = indices[i]!
    values[counts[2048 + ((values[id]! >>> 11) & 2047)]!++] = id
  }
  for (let i = 0; i < n; i++) {
    const id = values[n + i]!
    indices[counts[4096 + (values[id]! >>> 22)]!++] = id
  }
}

// Process four Hilbert curve levels at a time. Each table entry maps the current
// orientation and four bits of each coordinate to the next orientation and a byte of distance.
const SWAP = 1 << 8
const FLIP = 1 << 9
const hilbertTable = new Uint16Array(1024)
for (let i = 0; i < hilbertTable.length; i++) {
  let state = i & (SWAP | FLIP)
  let value = 0
  for (let bit = 3; bit >= 0; bit--) {
    let x = (i >> (bit + 4)) & 1
    let y = (i >> bit) & 1
    if (state & SWAP) {
      ;[x, y] = [y, x]
    }
    if (state & FLIP) {
      x ^= 1
      y ^= 1
    }
    value = (value << 2) | (x << 1) | (x ^ y)
    // The first and last quadrants change the orientation of the subcurve.
    if (!y) {
      state ^= x ? SWAP | FLIP : SWAP
    }
  }
  hilbertTable[i] = state | value
}

function hilbert(x: number, y: number) {
  let value = 0
  let entry = 0
  for (let shift = 12; shift >= 0; shift -= 4) {
    const xy = (((x >> shift) & 15) << 4) | ((y >> shift) & 15)
    entry = hilbertTable[(entry & (SWAP | FLIP)) | xy]!
    value = (value << 8) | (entry & 255)
  }
  return value >>> 0
}
