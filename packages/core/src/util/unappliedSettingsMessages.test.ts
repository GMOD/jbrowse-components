import { ConfigurationSchema } from '../configuration/configurationSchema.ts'
import {
  displayConfigSchema,
  displayMisnamed,
  unappliedSettingsMessages,
} from './unknownSnapshotKeys.ts'

const rows = ConfigurationSchema(
  'ReportRows',
  { step: { type: 'number', defaultValue: 10 } },
  { misnamed: { height: 'step' } },
)

const displaySchema = ConfigurationSchema(
  'ReportDisplay',
  { rows },
  {
    explicitlyTyped: true,
    explicitIdentifier: 'displayId',
    misnamed: { rowHeight: 'rows.step' },
  },
)

const display = { configuration: displaySchema.create({ displayId: 'd' }) }
const label = 'ReportDisplay for track "t"'

test("a display's misnamed words are its config schema's", () => {
  expect(displayMisnamed(display)).toEqual({ rowHeight: 'rows.step' })
  expect(displayMisnamed({})).toEqual({})
  expect(displayMisnamed(undefined)).toEqual({})
})

test('a misnamed key points at its path over the setter the display has', () => {
  expect(
    unappliedSettingsMessages(
      label,
      [{ key: 'rowHeight', reason: 'setter-only' }],
      displayMisnamed(display),
    ),
  ).toEqual([
    'ReportDisplay for track "t" did not apply rowHeight: no config slot takes it — did you mean rows.step?',
  ])
})

test('a dotted key naming a declared path points at its nested spelling', () => {
  expect(
    unappliedSettingsMessages(
      label,
      [
        { key: 'rows.step', reason: 'no-slot' },
        { key: 'rows.colour', reason: 'no-slot' },
      ],
      displayMisnamed(display),
      displayConfigSchema(display),
    ),
  ).toEqual([
    'ReportDisplay for track "t" did not apply rows.step: no config slot takes it — did you mean rows: { step }?',
    'ReportDisplay for track "t" ignored unknown key(s): rows.colour',
  ])
})

test('the other keys keep their own sentences', () => {
  expect(
    unappliedSettingsMessages(
      label,
      [
        { key: 'rowHeight', reason: 'no-slot' },
        { key: 'scrollTop', reason: 'setter-only' },
        { key: 'colour', reason: 'no-slot' },
      ],
      displayMisnamed(display),
    ),
  ).toEqual([
    'ReportDisplay for track "t" did not apply rowHeight: no config slot takes it — did you mean rows.step?',
    'ReportDisplay for track "t" ignored unknown key(s): colour',
    'ReportDisplay for track "t" did not apply scrollTop: no config slot takes it. Call setScrollTop on the display instead.',
  ])
})

test('a display property names the shows that set it, not an unknown key', () => {
  expect(
    unappliedSettingsMessages(
      label,
      [
        { key: 'layoutMode', reason: 'display-prop' },
        { key: 'nonsense', reason: 'no-slot' },
      ],
      {},
    ),
  ).toEqual([
    'ReportDisplay for track "t" ignored unknown key(s): nonsense',
    'ReportDisplay for track "t" did not apply layoutMode: it is a property of the display rather than a config slot, which a first show or a display switch takes from settings.',
  ])
})
