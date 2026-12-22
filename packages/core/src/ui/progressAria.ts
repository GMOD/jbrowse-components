/**
 * The progressbar attributes for a loading label that carries its percentage in
 * words, so a screen reader is told the number without a bar being drawn.
 * Nothing for work with no fraction, whose label animates its dots.
 */
export function progressAria(label: string, fraction: number | undefined) {
  return fraction === undefined
    ? {}
    : {
        role: 'progressbar',
        'aria-label': label,
        'aria-valuemin': 0,
        'aria-valuemax': 100,
        'aria-valuenow': Math.round(Math.min(1, Math.max(0, fraction)) * 100),
      }
}
