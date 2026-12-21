import { junctionData } from '../RenderAlignmentDataRPC/pileupData.fixture.ts'
import { mergeJunctions } from '../features/junctions/junctions.ts'
import { createTestAlignmentsDisplay } from './testUtils.ts'

const [junction] = mergeJunctions(
  [
    {
      refName: 'ctgA',
      data: junctionData([
        {
          start: 100,
          end: 900,
          count: 5,
          kind: 'splitInvLL',
          mapq0: [0, 5],
          readGap: { bp: -3, reads: 5 },
        },
      ]),
    },
  ],
  { minReads: 1 },
).values()

function openMenu() {
  const { display, openedWidgets } = createTestAlignmentsDisplay()
  display.openContextMenu({
    clientX: 0,
    clientY: 0,
    junction: { junction: junction!, groupKey: '' },
  })
  return { display, openedWidgets }
}

test('a right-clicked junction opens its details, and no read items', () => {
  const { display, openedWidgets } = openMenu()
  const items = display.contextMenuItems() as {
    label: string
    onClick: () => void
  }[]
  expect(items.map(i => i.label)).toEqual(['Open junction details'])
  items[0]!.onClick()
  expect(openedWidgets[0]!.featureData).toMatchObject({
    name: 'Split junction (inversion, LL-type)',
    'MAPQ 0 at ctgA:900': '5 of 5 reads',
  })
})

test('its reads stay lit while the menu is open', () => {
  const { display } = openMenu()
  expect(display.hoverState?.hoveredJunction).toMatchObject({
    groupKey: '',
    start: 100,
    end: 900,
    kind: 'splitInvLL',
  })
  // a mousemove behind the menu does not take the pin
  display.setHoverState({
    overCigarItem: false,
    featureIdUnderMouse: undefined,
    mouseoverExtraInformation: undefined,
  })
  expect(display.hoverState?.hoveredJunction).toBeDefined()
})
