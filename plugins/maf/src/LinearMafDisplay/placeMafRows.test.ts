import { testWireRegionData } from '../LinearMafGetAlignmentDataRpc/mafWire.fixture.ts'
import { placeMafRegionData } from './placeMafRows.ts'

import type { MafWireRegionData } from '../LinearMafRenderer/mafRenderingBackendTypes.ts'

// Packed by the real `MafWirePacker`, so these cases cover the round trip —
// pack then place — rather than only the placing half. `coverage` rides through
// untouched, so it is stubbed rather than built.
function wireData(rows: string[], empties: string[] = []): MafWireRegionData {
  return testWireRegionData(
    [
      {
        startBp: 10,
        refSeq: 'ACGT',
        rows: rows.map(sampleId => ({
          sampleId,
          seq: 'ACGT',
          srcRefName: sampleId,
        })),
        empties: empties.map(sampleId => ({
          sampleId,
          status: 'C' as const,
          srcRefName: 'chr1',
          srcStart: 0,
          size: 4,
          strand: 1,
          srcSize: 100,
        })),
      },
    ],
    { coverage: undefined as unknown as MafWireRegionData['coverage'] },
  )
}

// The worker emits in file order; the display's order alone decides a row's
// position, and the block lists its rows in that order because the painters
// draw them in list order and the hit test answers the highest index where
// sub-pixel rows overlap.
test('places rows at their index in the drawn row list, in that order', () => {
  const { blocks } = placeMafRegionData(
    wireData(['hg38', 'mm10', 'rn6']),
    new Map([
      ['rn6', 0],
      ['hg38', 1],
      ['mm10', 2],
    ]),
  )
  expect(blocks[0]!.rows.map(r => [r.srcRefName, r.rowIndex])).toEqual([
    ['rn6', 0],
    ['hg38', 1],
    ['mm10', 2],
  ])
})

test('places e-line rows the same way', () => {
  const { blocks } = placeMafRegionData(
    wireData([], ['mm10', 'hg38']),
    new Map([
      ['hg38', 0],
      ['mm10', 1],
    ]),
  )
  expect(blocks[0]!.empties.map(e => e.rowIndex)).toEqual([0, 1])
})

// The case the RPC's row order used to get wrong: a session arrives with a
// saved layout (a share link, a screenshot spec) naming a genome that this
// region has no alignment for. Under positional identity the reply's rows were
// numbered against a list the display did not draw, so every row below the
// missing one rendered under another row's name.
test('a genome the display is not drawing is dropped, not shifted', () => {
  const { blocks } = placeMafRegionData(
    wireData(['hg38', 'rn6', 'mm10']),
    // rn6 is in the file but not in `drawnRows`
    new Map([
      ['hg38', 0],
      ['mm10', 1],
    ]),
  )
  expect(blocks[0]!.rows.map(r => [r.srcRefName, r.rowIndex])).toEqual([
    ['hg38', 0],
    ['mm10', 1],
  ])
})

test('views the arena rather than copying out of it', () => {
  // Placement runs on every reorder, so it rebuilds row objects only — the
  // per-species sequence is the whole payload and must not be duplicated. With
  // the columnar wire that means every sequence field is a `subarray` of the
  // one arena, which `.buffer` identity is the only way to assert: a copy would
  // compare equal by content and pass a value check.
  const wire = wireData(['hg38'])
  const { blocks } = placeMafRegionData(wire, new Map([['hg38', 0]]))
  const { rows, refSeqBytes } = blocks[0]!
  expect(rows[0]!.alignmentBytes.buffer).toBe(wire.arena.buffer)
  expect(refSeqBytes.buffer).toBe(wire.arena.buffer)
  // ...and viewing the right window of it, not just any window
  expect(new TextDecoder().decode(rows[0]!.alignmentBytes)).toBe('ACGT')
  expect(new TextDecoder().decode(refSeqBytes)).toBe('ACGT')
})
