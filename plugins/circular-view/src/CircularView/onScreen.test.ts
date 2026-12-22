import {
  inBoth,
  isCutOff,
  labelStretch,
  middleOnScreen,
  turnsOnScreen,
} from './onScreen.ts'

const TWO_PI = 2 * Math.PI

const box = {
  canvasWidth: 800,
  canvasHeight: 400,
  centerX: 400,
  centerY: 200,
  offsetRadians: -Math.PI / 2,
}

test('a circle inside the box is on screen all the way round', () => {
  expect(turnsOnScreen(box, 150, 10)).toEqual([
    { startRadians: 0, endRadians: TWO_PI },
  ])
})

test.each([
  ['the box is inside the circle', box, 1000],
  ['the circle is off to one side', { ...box, centerX: -500 }, 300],
])('nothing is on screen where %s', (_, frame, radiusPx) => {
  expect(turnsOnScreen(frame, radiusPx, 0)).toEqual([])
})

// against the answer each point of the circle gives for itself
test.each([
  [box, 300, 0],
  [{ ...box, offsetRadians: 9.7 }, 420, 7],
  [{ ...box, centerX: -900, centerY: 700 }, 1200, 7],
  [{ ...box, centerX: 380, centerY: 2600, offsetRadians: -4 }, 2500, 30],
])(
  'the stretches hold every point in the box and no other',
  (frame, r, inset) => {
    const stretches = turnsOnScreen(frame, r, inset)
    expect(stretches.length).toBeGreaterThan(0)
    for (let i = 0; i < 5000; i++) {
      const turn = ((i + 0.5) / 5000) * TWO_PI
      const x = frame.centerX + r * Math.cos(turn + frame.offsetRadians)
      const y = frame.centerY + r * Math.sin(turn + frame.offsetRadians)
      const inside =
        x >= inset &&
        x <= frame.canvasWidth - inset &&
        y >= inset &&
        y <= frame.canvasHeight - inset
      expect(
        stretches.some(s => s.startRadians <= turn && turn <= s.endRadians),
      ).toBe(inside)
    }
  },
)

test('inBoth holds what both do', () => {
  const at = (startRadians: number, endRadians: number) => ({
    startRadians,
    endRadians,
  })
  expect(inBoth([at(0, 2), at(3, 5)], [at(1, 4)])).toEqual([at(1, 2), at(3, 4)])
  expect(inBoth([at(0, 1)], [at(1, 2)])).toEqual([])
})

describe('labelStretch', () => {
  const arc = { startRadians: 1, endRadians: 3 }

  test('is the whole arc until a zoom cuts the circle off', () => {
    expect(labelStretch(arc, 100, 1000, undefined)).toBe(arc)
  })

  test('is the longest stretch on screen, where the label fits it', () => {
    const onScreen = [
      { startRadians: 0, endRadians: 1.2 },
      { startRadians: 2, endRadians: 5 },
    ]
    expect(labelStretch(arc, 100, 90, onScreen)).toEqual({
      startRadians: 2,
      endRadians: 3,
    })
    expect(labelStretch(arc, 100, 110, onScreen)).toBeUndefined()
  })

  test('keeps an arc too short for its label while all of it shows', () => {
    const whole = [{ startRadians: 0, endRadians: TWO_PI }]
    expect(labelStretch(arc, 100, 500, whole)).toEqual(arc)
  })
})

test('the middle stays put in the box, and stops at its edge outside', () => {
  expect(middleOnScreen(box, 50, 20)).toEqual([0, 0])
  expect(middleOnScreen({ ...box, centerX: -900 }, 50, 20)).toEqual([950, 0])
  expect(middleOnScreen({ ...box, centerY: 3000 }, 50, 20)).toEqual([0, -2620])
})

test('a circle is cut off once it reaches past the nearest edge', () => {
  expect(isCutOff(box, 199)).toBe(false)
  expect(isCutOff(box, 201)).toBe(true)
})
