import { ChordPass } from './chordPass.ts'

import type { ChordPassView } from './chordPass.ts'
import type { DisplayStatusPhase } from '@jbrowse/render-core/displayPhase'

function passOver(...phases: DisplayStatusPhase[]) {
  const pass = ChordPass.create({})
  pass.setView({
    chordDisplays: phases.map(displayPhase => ({
      chordCell: undefined,
      displayPhase,
    })),
  } as unknown as ChordPassView)
  return pass
}

// a capture waits on the canvas, and waited out its timeout on one that was
// never going to paint
test('a circle whose every chord track failed or is too large is done', () => {
  expect(passOver('error', 'tooLarge').painted).toBe(true)
})

test('a circle still loading a chord track is not', () => {
  expect(passOver('error', 'loading').painted).toBe(false)
})
