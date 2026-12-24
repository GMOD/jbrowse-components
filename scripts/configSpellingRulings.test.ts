/**
 * @jest-environment node
 */
import { configJsonSchema } from '../products/jbrowse-cli/src/commands/validate/configSchema.generated.ts'
import { RULINGS, SWITCH_NAME_RULINGS } from './configSpellingRulings.ts'
import { divergentShapes, rulingProblems } from './configSpellingShapes.ts'
import { switchNames } from './switchNames.ts'

const holdersOf = (slot: string) =>
  [...(divergentShapes(configJsonSchema).get(slot)?.values() ?? [])].flat()

test('every differing path names its ruling and its variants, and no ruling outlives its difference', () => {
  expect(rulingProblems(configJsonSchema, RULINGS)).toEqual([])
})

test('a path with no ruling, a changed variant and a stale ruling are each a problem', () => {
  const { tooltip, mark, ...rest } = RULINGS
  const problems = rulingProblems(configJsonSchema, {
    ...rest,
    mark: {
      ...mark!,
      shapes: [
        'depth',
        'height',
        'gone',
        'type',
        'interpolate',
        'extent interpolate type',
      ],
    },
    nowhere: { shapes: ['a', 'b'], why: '' },
  })
  expect(problems.map(problem => problem.split('\n')[0])).toEqual([
    expect.stringContaining('mark changed shape since its why was written'),
    expect.stringContaining(`tooltip differs with no ruling`),
    'nowhere no longer differs; delete its ruling',
  ])
  expect(tooltip?.shapes).toHaveLength(3)
})

test('variant order does not matter', () => {
  expect(
    rulingProblems(configJsonSchema, {
      ...RULINGS,
      tooltip: {
        ...RULINGS.tooltip!,
        shapes: [...RULINGS.tooltip!.shapes].reverse(),
      },
    }),
  ).toEqual([])
})

test("a channel under a part compares with the display's own", () => {
  expect(holdersOf('encoding.color.scale')).toEqual(
    expect.arrayContaining([
      'MultiWaySynteny',
      'MultiWaySynteny `ribbons`',
      'LinearMark `marks[]`',
    ]),
  )
})

test("a part's facet, mark and placement compare with the display's own", () => {
  expect(holdersOf('facet')).toContain('LinearVariant `records`')
  expect(holdersOf('mark')).toEqual(
    expect.arrayContaining(['LinearBasic', 'LinearAlignments `pileup`']),
  )
  expect(holdersOf('placement')).toEqual(
    expect.arrayContaining([
      'LinearAlignments `junctions`',
      'LinearBasic `labels.subfeatures`',
    ]),
  )
})

// A red here is a new boolean named for a verb. Name the part and give it a
// `show`, as `header: { show }`; a mode, a command or a permission takes an
// entry in SWITCH_NAME_RULINGS saying which it is.
test('no view, session or display boolean is named show…, hide…, draw…, display…, disable…, …Visible or …Hidden', () => {
  expect(switchNames(configJsonSchema)).toEqual(
    Object.keys(SWITCH_NAME_RULINGS).sort(),
  )
  for (const reason of Object.values(SWITCH_NAME_RULINGS)) {
    expect(reason.trim()).not.toBe('')
  }
})

test('a switch name is found on every owner, inside a part and with no type', () => {
  const boolean = { type: 'boolean' }
  const schema = {
    $defs: {
      DemoViewKeys: {
        properties: {
          hideHeader: boolean,
          showThing: { description: 'a launch key' },
          showOld: { ...boolean, deprecated: true },
          displayName: { type: 'string' },
          displayMode: { enum: ['a', 'b'] },
          showAuto: { enum: [true, false, 'auto'] },
          levels: { items: { properties: { showBand: boolean } } },
          show: boolean,
          drawn: boolean,
          labelsVisible: boolean,
          axis: { $ref: '#/$defs/DemoAxis' },
          tracks: { items: { properties: { showLabels: boolean } } },
        },
      },
      DemoAxis: {
        properties: { show: boolean, drawGrid: { else: boolean } },
      },
      DemoDisplaySlots: { properties: { disableHover: boolean } },
      DemoDisplayState: {
        properties: { marks: { items: { properties: { showTip: boolean } } } },
      },
      DemoAdapterSlots: { properties: { disableIndex: boolean } },
      Session: { properties: { showDrawer: boolean } },
    },
  }
  expect(switchNames(schema)).toEqual([
    'DemoDisplay.disableHover',
    'DemoDisplay.marks.showTip',
    'DemoView.axis.drawGrid',
    'DemoView.hideHeader',
    'DemoView.labelsVisible',
    'DemoView.levels.showBand',
    'DemoView.showAuto',
    'DemoView.showThing',
    'Session.showDrawer',
  ])
})
