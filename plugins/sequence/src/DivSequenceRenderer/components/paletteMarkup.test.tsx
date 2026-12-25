import { createJBrowseTheme } from '@jbrowse/core/ui'
import SimpleFeature from '@jbrowse/core/util/simpleFeature'
import { ThemeProvider } from '@mui/material'
import { render } from '@testing-library/react'

import DivSequenceRendering from './DivSequenceRendering.tsx'

const color = '#000"/><image href="x:"/><rect fill="none'
const shade = { main: color, light: '#fff', dark: '#000', contrastText: '#000' }
const frames = [null, shade, shade, shade, shade, shade, shade]

const palettes: [string, Record<string, unknown>][] = [
  ['startCodon', { startCodon: color }],
  ['stopCodon', { stopCodon: color }],
  ['frames', { frames }],
  ['framesCDS', { framesCDS: frames }],
  ['bases', { bases: { A: shade } }],
]

test.each(palettes)(
  "a config's palette.%s adds no element to the sequence",
  (_, palette) => {
    const seq = 'ATGCTAAGCA'.repeat(3)
    const span = { refName: 'c1', start: 0, end: seq.length }
    const { container } = render(
      <ThemeProvider theme={createJBrowseTheme({ palette })}>
        <DivSequenceRendering
          regions={[{ ...span, assemblyName: 'a' }]}
          features={
            new Map([
              ['c1', new SimpleFeature({ ...span, uniqueId: 'c1', seq })],
            ])
          }
          colorByCDS={palette.framesCDS !== undefined}
          bpPerPx={0.5}
          rowHeight={15}
          sequenceHeight={120}
          config={{} as never}
        />
      </ThemeProvider>,
    )
    expect(container.querySelector('rect')).toBeTruthy()
    expect(container.querySelector('image')).toBeNull()
  },
)
