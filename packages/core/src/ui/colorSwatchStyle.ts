// ColorPicker's preset grid
export function swatchStyle(borderColor: string) {
  return {
    width: 24,
    height: 24,
    margin: 4,
    boxSizing: 'border-box',
    border: `1px solid ${borderColor}`,
    padding: 0,
    cursor: 'pointer',
    outline: 'none',
  } as const
}

const TRIGGER_SIZE = 16
const BAR_WIDTH = 6

export type SwatchShape = 'square' | 'bar'

/**
 * PopoverPicker's trigger, small enough to sit inside a table row: a square,
 * or a bar as thin as the one a row's color draws beside its label, centered
 * in the square's footprint, which a click anywhere in still opens.
 */
export function triggerSwatchStyle(
  borderColor: string,
  shape: SwatchShape = 'square',
) {
  const width = shape === 'bar' ? BAR_WIDTH : TRIGGER_SIZE
  const inset = (TRIGGER_SIZE - width) / 2
  return {
    position: 'relative',
    width,
    height: TRIGGER_SIZE,
    margin: `4px ${4 + inset}px`,
    boxSizing: 'border-box',
    border: `1px solid ${borderColor}`,
    '&::after': {
      content: '""',
      position: 'absolute',
      inset: `-1px ${-1 - inset}px`,
    },
  } as const
}
