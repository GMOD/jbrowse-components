import { matchesSvChannels } from '../../../../plugins/alignments/src/LinearAlignmentsDisplay/menus/svChannelsPreset.ts'
import { volvoxSvChannelsTrack } from './NoConfigMessageSampleData.ts'

test('the SV channels link is the menu preset', () => {
  expect(matchesSvChannels(volvoxSvChannelsTrack)).toBe(true)
})
