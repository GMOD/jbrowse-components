import { setConf } from '@jbrowse/core/configuration'
import { createJBrowseTheme } from '@jbrowse/core/ui'
import { SimpleFeature } from '@jbrowse/core/util'
import { ThemeProvider } from '@mui/material'
import { act, render, screen } from '@testing-library/react'
import { when } from 'mobx'
import { renderToString } from 'react-dom/server'

import { createDisplayWithSession } from '../testEnv.ts'
import LaneGeneLabels from './LaneGeneLabels.tsx'

import type { MultiWaySyntenyDisplayModel } from '../model.ts'

type Gene = [name: string, start: number, end: number]

const ANCHOR_GENES: Gene[] = [
  ['SPANS', 20, 400],
  ['NESTED', 90, 140],
  ['CLEAR', 500, 600],
]
const LANE_GENES: Gene[] = [
  ['LOC107967266', 10, 14],
  ['TNNI2', 65, 90],
  ['TNNT3', 300, 420],
]

const laneGenes = (refName: string, genes: Gene[]) =>
  genes.map(
    ([name, start, end]) =>
      new SimpleFeature({
        uniqueId: name,
        name,
        refName,
        start,
        end,
        strand: 1,
        type: 'gene',
      }),
  )

const pair = new SimpleFeature({
  uniqueId: 'pair',
  refName: 'ctgA',
  start: 0,
  end: 1000,
  strand: 1,
  mate: {
    assemblyName: 'volvox_random',
    refName: 'ctgB',
    start: 0,
    end: 1000,
  },
})

async function displayWithGenes() {
  const { display } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', 'volvox_random'],
    geneTracks: [
      { trackId: 'volvox_genes', assemblyNames: ['volvox'] },
      { trackId: 'random_genes', assemblyNames: ['volvox_random'] },
    ],
    rpc: async (name, args) => {
      const [region] = (args.regions ?? []) as { assemblyName: string }[]
      return name === 'MultiWayGetFeatures'
        ? [pair]
        : name === 'MultiWayGetLaneGenes'
          ? region!.assemblyName === 'volvox'
            ? laneGenes('ctgA', ANCHOR_GENES)
            : laneGenes('ctgB', LANE_GENES)
          : []
    },
  })
  await when(
    () =>
      display.laneGenes.held.get('volvox')?.genes.length === 3 &&
      display.laneGenes.held.get('volvox_random')?.genes.length === 3,
    { timeout: 5000 },
  )
  return display
}

function showTree(display: MultiWaySyntenyDisplayModel) {
  act(() => {
    setConf(display, ['rows', 'tree', 'newick'], '(volvox,volvox_random);')
  })
  expect(display.treeGutterPx).toBe(80)
}

function drawnLefts() {
  return Object.fromEntries(
    screen
      .queryAllByTestId('multiway-gene-label')
      .map(label => [
        label.textContent,
        Math.round(Number(/\* ([-\d.]+)%/.exec(label.style.left)![1])),
      ]),
  )
}

test('a gene name slides right of the tree where its gene holds it, and drops where the panel would cut it', async () => {
  const display = await displayWithGenes()
  render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <LaneGeneLabels model={display} />
    </ThemeProvider>,
  )
  const bare = drawnLefts()
  expect(bare).toMatchObject({ SPANS: 20, TNNI2: 65, TNNT3: 300, CLEAR: 500 })

  showTree(display)
  const beside = drawnLefts()
  expect(Object.keys(beside).sort()).toEqual([
    'CLEAR',
    'NESTED',
    'SPANS',
    'TNNT3',
  ])
  expect(beside).toMatchObject({ NESTED: 90, TNNT3: 300, CLEAR: 500 })
  const nested = display
    .laneGeneLabels(undefined, new Set(), display.treeGutterPx)
    .find(label => label.text === 'NESTED')!
  expect(beside.SPANS).toBeGreaterThan(nested.left + nested.width)

  act(() => {
    display.lgv.horizontalScroll(30)
    display.lgv.settleCoarseBlocks()
  })
  const panned = drawnLefts()
  expect(Object.keys(panned).sort()).toEqual(['CLEAR', 'SPANS', 'TNNT3'])
  expect(panned).toMatchObject({ SPANS: 84, TNNT3: 270, CLEAR: 470 })
  act(() => {
    display.lgv.horizontalScroll(-30)
    display.lgv.settleCoarseBlocks()
  })

  act(() => {
    display.setShowTree(false)
  })
  expect(drawnLefts()).toEqual(bare)
})

test('the export, whose tree stands left of the plot, keeps the names it draws with no tree', async () => {
  const display = await displayWithGenes()
  const names = new Set([...ANCHOR_GENES, ...LANE_GENES].map(([name]) => name))
  const exportedNames = async () => {
    const html = renderToString(<svg>{await display.renderSvg()}</svg>)
    return [...html.matchAll(/<text x="([^"]+)"[^>]*>([^<]+)<\/text>/g)]
      .map(([, x, text]) => ({ text, x: Math.round(Number(x)) }))
      .filter(({ text }) => names.has(text!))
  }
  const bare = await exportedNames()
  expect(bare).toContainEqual({ text: 'SPANS', x: 20 })
  expect(bare).toContainEqual({ text: 'TNNI2', x: 65 })
  showTree(display)
  expect(await exportedNames()).toEqual(bare)
})
