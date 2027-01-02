import { createJBrowseTheme } from '@jbrowse/core/ui'
import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'
import { ThemeProvider } from '@mui/material'
import { act, render } from '@testing-library/react'
import { when } from 'mobx'

import Overlay from './components/Overlay.tsx'

import type { BreakpointViewModel } from './model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

// a read split between the two rows, 500 bp in each
function splitRead(name: string, start: number) {
  const common = { name, strand: 1, score: 60, MAPQ: 60 }
  return [
    {
      ...common,
      uniqueId: `${name}-primary`,
      refName: 'ctgA',
      start,
      end: start + 500,
      flags: 0,
      CIGAR: '500M500S',
      tags: { SA: `ctgB,${start + 1},+,500S500M,60,0;` },
    },
    {
      ...common,
      uniqueId: `${name}-supp`,
      refName: 'ctgB',
      start,
      end: start + 500,
      flags: 2048,
      CIGAR: '500H500M',
      tags: { SA: `ctgA,${start + 1},+,500M500S,60,0;` },
    },
  ]
}

// `one` is the split first read of a pair its aligner called concordant
const properPair = { pair_orientation: 'F1R2', template_length: 1100 }

interface HoverableDisplay {
  setUnit: (unit: 'read' | 'chain') => void
  svgReady: boolean
  setHoverState: (state: {
    overCigarItem: boolean
    featureIdUnderMouse: string | undefined
    mouseoverExtraInformation: undefined
    hoveredConnectorReadIds?: readonly string[]
  }) => void
}

test('a read hovered in one panel lights its spline and its segment in each panel, and fades the others', async () => {
  const session = createTestSession()
  session.addAssemblyConf(
    sequenceAssembly('volvox', { ctgA: 100_000, ctgB: 100_000 }),
  )
  session.addSessionTrackConf({
    trackId: 'reads',
    type: 'AlignmentsTrack',
    name: 'reads',
    assemblyNames: ['volvox'],
    adapter: {
      type: 'FromConfigAdapter',
      features: [
        ...splitRead('one', 2000).map(f => ({
          ...f,
          ...properPair,
          flags: f.flags | 99,
        })),
        {
          ...properPair,
          uniqueId: 'one-mate',
          name: 'one',
          refName: 'ctgA',
          start: 2600,
          end: 3100,
          strand: -1,
          flags: 147,
          score: 60,
          MAPQ: 60,
          CIGAR: '500M',
        },
        ...splitRead('two', 4000),
        {
          uniqueId: 'plain',
          name: 'plain',
          refName: 'ctgA',
          start: 6000,
          end: 6500,
          strand: 1,
          flags: 0,
          score: 60,
          MAPQ: 60,
          CIGAR: '500M',
        },
      ],
    },
  })
  const view = (await session.launchView('BreakpointSplitView', {
    views: [
      { assembly: 'volvox', loc: 'ctgA:1-10000', tracks: ['reads'] },
      { assembly: 'volvox', loc: 'ctgB:1-10000', tracks: ['reads'] },
    ],
  })) as unknown as BreakpointViewModel
  view.setWidth(800)
  await when(() => view.drawnConnectionsByTrack.get('reads')?.length === 2, {
    timeout: 20000,
  })

  const draw = (yOffsetsOverride?: number[]) => (
    <ThemeProvider theme={createJBrowseTheme()}>
      <svg>
        <Overlay
          model={view}
          trackId="reads"
          yOffsetsOverride={yOffsetsOverride}
        />
      </svg>
    </ThemeProvider>
  )
  const { container, rerender } = render(draw())
  const splines = () =>
    [...container.querySelectorAll('path[data-testid="r1"]')]
      .map(
        p => `${p.getAttribute('stroke-width')} ${p.getAttribute('opacity')}`,
      )
      .toSorted()
  const boxes = () =>
    container.querySelectorAll('[data-testid="chain-highlight"]').length
  const display = (level: number) =>
    view.views[level]!.getTrack('reads')!
      .displays[0] as unknown as HoverableDisplay
  const hover = (level: number, id?: string, connectorEnds?: string[]) => {
    act(() => {
      display(level).setHoverState({
        overCigarItem: false,
        featureIdUnderMouse: id,
        mouseoverExtraInformation: undefined,
        hoveredConnectorReadIds: connectorEnds,
      })
    })
  }
  const atRest = ['1.5 null', '1.5 null']
  expect(splines()).toEqual(atRest)

  hover(0, 'one-primary')
  expect(splines()).toEqual(['1.5 0.3', '5 null'])
  expect(boxes()).toBe(2)

  // an export draws no hover
  rerender(draw([0, 300]))
  expect(splines()).toEqual(atRest)
  expect(boxes()).toBe(0)
  rerender(draw())

  // a read with no spline leaves the others alone
  hover(0, 'plain')
  expect(splines()).toEqual(atRest)
  expect(boxes()).toBe(0)

  hover(0)
  hover(1, 'two-supp')
  expect(splines()).toEqual(['1.5 0.3', '5 null'])
  hover(1)
  expect(splines()).toEqual(atRest)

  // the panel's own connector between two of a read's pieces
  hover(0, undefined, ['two-primary', 'elsewhere'])
  expect(splines()).toEqual(['1.5 0.3', '5 null'])
  hover(0)
  expect(splines()).toEqual(atRest)

  // a mate with no spline of its own, alone and then as part of a linked chain
  hover(0, 'one-mate')
  expect(splines()).toEqual(atRest)
  hover(0)
  act(() => {
    display(0).setUnit('chain')
  })
  await act(() =>
    when(
      () =>
        display(0).svgReady &&
        view.drawnConnectionsByTrack.get('reads')?.length === 2,
      { timeout: 20000 },
    ),
  )
  hover(0, 'one-mate')
  expect(splines()).toEqual(['1.5 0.3', '5 null'])
}, 60000)
