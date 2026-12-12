import Flatbush from './index.ts'

describe('Flatbush', () => {
  describe('from', () => {
    it('throws error for detached ArrayBuffer', () => {
      const detachedBuffer = new ArrayBuffer(0)
      expect(() => Flatbush.from(detachedBuffer)).toThrow(
        'Flatbush data buffer is detached (byteLength=0)',
      )
    })

    it('throws error for non-Flatbush data', () => {
      const buffer = new ArrayBuffer(100)
      expect(() => Flatbush.from(buffer)).toThrow(
        'Data does not appear to be in a Flatbush format',
      )
    })

    it('can roundtrip a simple index', () => {
      // Create a simple flatbush index
      const index = new Flatbush(3)
      index.add(0, 0, 10, 10)
      index.add(20, 20, 30, 30)
      index.add(40, 40, 50, 50)
      index.finish()

      // Reconstruct from the data buffer
      const reconstructed = Flatbush.from(index.data)
      expect(reconstructed.numItems).toBe(3)

      // Search should work
      const results = reconstructed.search(5, 5, 15, 15)
      expect(results).toHaveLength(1)
      expect(results[0]).toBe(0)
    })
  })

  describe('against brute force', () => {
    function lcg(seed: number) {
      let state = seed
      return () => {
        state = (state * 1664525 + 1013904223) % 4294967296
        return state / 4294967296
      }
    }

    function build(n: number) {
      const rand = lcg(n)
      const boxes = Array.from({ length: n }, () => {
        const x = rand() * 1000
        const y = rand() * 1000
        return [x, y, x + rand() * 20, y + rand() * 20] as const
      })
      const index = new Flatbush(n)
      for (const [x0, y0, x1, y1] of boxes) {
        index.add(x0, y0, x1, y1)
      }
      index.finish()
      return { boxes, index }
    }

    // sizes straddle the single-node, small radix and large radix paths
    it.each([5, 16, 17, 300, 2047, 2048, 5000])(
      'search and collides agree for %i items',
      n => {
        const { boxes, index } = build(n)
        const [qx0, qy0, qx1, qy1] = [200, 300, 450, 520]
        const expected = boxes
          .flatMap(([x0, y0, x1, y1], i) =>
            x1 >= qx0 && x0 <= qx1 && y1 >= qy0 && y0 <= qy1 ? [i] : [],
          )
          .sort((a, b) => a - b)
        expect(index.search(qx0, qy0, qx1, qy1).sort((a, b) => a - b)).toEqual(
          expected,
        )
        expect(index.collides(qx0, qy0, qx1, qy1)).toBe(expected.length > 0)
        expect(index.collides(2000, 2000, 3000, 3000)).toBe(false)
      },
    )

    it('survives a roundtrip through data', () => {
      const { index } = build(3000)
      const copy = Flatbush.from(index.data)
      expect(copy.search(0, 0, 500, 500).sort((a, b) => a - b)).toEqual(
        index.search(0, 0, 500, 500).sort((a, b) => a - b),
      )
    })
  })

  describe('trim', () => {
    it('indexes only the added items', () => {
      const index = new Flatbush(100)
      index.add(0, 0, 1, 1)
      index.add(5, 5, 6, 6)
      index.trim()
      index.finish()
      expect(index.numItems).toBe(2)
      expect(index.search(4, 4, 7, 7)).toEqual([1])
    })
  })

  describe('NaN coordinates', () => {
    it('throws at finish', () => {
      const index = new Flatbush(2)
      index.add(0, 0, 1, 1)
      index.add(Number.NaN, 0, 1, 1)
      expect(() => {
        index.finish()
      }).toThrow('NaN')
    })
  })

  describe('neighbors', () => {
    it('returns nearest items in order, also when nested', () => {
      const index = new Flatbush(40)
      for (let i = 0; i < 40; i++) {
        index.add(i * 10, 0)
      }
      index.finish()
      expect(index.neighbors(31, 0, 3)).toEqual([3, 4, 2])
      expect(index.neighbors(31, 0, 1)).toEqual([3])
      const nested = index.neighbors(31, 0, 3, Infinity, i => {
        expect(index.neighbors(0, 0, 1)).toEqual([0])
        return i !== 3
      })
      expect(nested).toEqual([4, 2, 5])
    })
  })
})
