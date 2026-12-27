import { ExportFontFamilyContext } from '@jbrowse/core/svg/constants'
import { render } from '@testing-library/react'

import GroupLabelBox, { GroupLabelBoxes } from './GroupLabelBox.tsx'
import {
  GROUP_LABEL_FONT_SIZE,
  GROUP_LABEL_INSET_X,
  GROUP_LABEL_PADDING_X,
} from './groupLabelStyle.ts'

// A monospace face advances every glyph 0.6em, where the Helvetica table puts
// `i` at 0.22em: measured there, the pill ended inside its own name
test('an export in monospace sizes the pill to its name in that face', () => {
  const text = 'iiiiiiiiiiii'
  const { container } = render(
    <svg>
      <ExportFontFamilyContext value="monospace">
        <GroupLabelBox x={0} y={0} text={text} />
      </ExportFontFamilyContext>
    </svg>,
  )
  const pill = Number(container.querySelector('rect')!.getAttribute('width'))
  expect(pill).toBeGreaterThanOrEqual(
    text.length * 0.6 * GROUP_LABEL_FONT_SIZE + 2 * GROUP_LABEL_PADDING_X,
  )
})

test('every name box draws over every rule, a too-short section keeping its rule', () => {
  const { container } = render(
    <svg>
      <GroupLabelBoxes
        sections={['a', 'b', 'c'].map((key, i) => ({
          key,
          label: key,
          top: i * 5,
          height: 5,
        }))}
        view={{ offsetPx: 0 }}
        width={100}
        canvasHeight={100}
      />
    </svg>,
  )
  expect(
    [...container.querySelector('svg')!.children].map(el => el.tagName),
  ).toEqual(['line', 'line', 'g'])
})

// The exported axis ends at the genome's start, so a name at the view's own
// edge landed on its numbers.
test('a view scrolled before the genome start names its sections at the start', () => {
  const nameLeft = (offsetPx: number) => {
    const { container } = render(
      <svg>
        <GroupLabelBoxes
          sections={[{ key: 'a', label: 'a', top: 0, height: 50 }]}
          view={{ offsetPx }}
          width={500}
          canvasHeight={50}
        />
      </svg>,
    )
    return Number(container.querySelector('rect')!.getAttribute('x'))
  }
  expect(nameLeft(-120)).toBe(120 + GROUP_LABEL_INSET_X)
  expect(nameLeft(300)).toBe(GROUP_LABEL_INSET_X)
})
