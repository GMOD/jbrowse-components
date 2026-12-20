import { types } from '@jbrowse/mobx-state-tree'

import {
  ConfigurationSchema,
  expressionList,
} from '../../configuration/index.ts'
import {
  configuredJexlFilters,
  writeJexlFilters,
} from '../../util/jexlFilters.ts'
import { filterByValueItems, jexlFilterDisplay } from './jexlFilterActions.ts'

import type { MenuItem } from '../../ui/MenuTypes.ts'
import type { SnackAction } from '../../util/types/services.ts'

const CONFIGURED = ["jexl:feature.FILTER == 'PASS'"]

const PredicateSchema = ConfigurationSchema('TestPredicate', {
  field: { type: 'featureField', defaultValue: '' },
  equal: { type: 'maybeBoolean' },
})

// A display's `filter` list is offered the Filter actions only where its
// schema declares that it takes expressions
const displayModel = (name: string, takesExpressions: boolean) =>
  types.model(name, {
    type: types.literal(name),
    configuration: ConfigurationSchema(`${name}Config`, {
      filter: takesExpressions
        ? expressionList(types.array(PredicateSchema))
        : types.array(PredicateSchema),
    }),
  })

function setup() {
  const notify = jest.fn<undefined, [string, string, SnackAction]>()
  const filter = CONFIGURED.map(field => ({ field, equal: true }))
  const session = types
    .model('Session', {
      rpcManager: types.optional(types.frozen(), {}),
      configuration: ConfigurationSchema('test', {}),
      track: types.model('Track', {
        displays: types.array(
          types.union(
            displayModel('FieldsOnlyDisplay', false),
            displayModel('ExpressionDisplay', true),
          ),
        ),
      }),
    })
    .actions(() => ({ notify }))
    .create({
      track: {
        displays: [
          { type: 'FieldsOnlyDisplay', configuration: { filter } },
          { type: 'ExpressionDisplay', configuration: { filter } },
        ],
      },
    })
  const display = jexlFilterDisplay(session.track)!
  return { display, notify, session }
}

function click(item: MenuItem | undefined) {
  if (item && 'onClick' in item) {
    item.onClick()
  }
}

test("finds the track's display whose filter takes expressions", () => {
  const { display, session } = setup()
  expect(display).toBe(session.track.displays[1])
})

test('a number gets show, hide and at-least items', () => {
  const { display } = setup()
  const items = filterByValueItems(display, ['INFO', 'DP'], 30)
  expect(items.map(item => 'label' in item && item.label)).toEqual([
    'Show only INFO.DP = 30',
    'Hide INFO.DP = 30',
    'Show only INFO.DP ≥ 30',
  ])
  click(items[2])
  expect(configuredJexlFilters(display)).toEqual([
    ...CONFIGURED,
    'jexl:feature.INFO.DP >= 30',
  ])
})

test('hiding text writes != with the key quoted where it has to be', () => {
  const { display } = setup()
  const items = filterByValueItems(display, ['INFO', 'CLN-SIG'], "it's")
  expect(items).toHaveLength(2)
  click(items[1])
  expect(configuredJexlFilters(display)).toEqual([
    ...CONFIGURED,
    "jexl:feature.INFO['CLN-SIG'] != 'it\\'s'",
  ])
})

test('undo restores the filters as they were', () => {
  const { display, notify } = setup()
  const narrowed = [...CONFIGURED, 'jexl:feature.DP > 1']
  writeJexlFilters(display, narrowed)
  click(filterByValueItems(display, ['QUAL'], 5)[0])
  const [message, , action] = notify.mock.calls[0]!
  expect(message).toBe('Filter added')
  expect(action.name).toBe('Undo')
  action.onClick()
  expect(configuredJexlFilters(display)).toEqual(narrowed)
})

test('offers nothing for a value that is not text or a number', () => {
  const { display } = setup()
  expect(filterByValueItems(display, ['INFO', 'DB'], true)).toEqual([])
  expect(filterByValueItems(display, ['ALT'], ['A', 'T'])).toEqual([])
})
