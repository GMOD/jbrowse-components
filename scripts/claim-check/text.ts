const SHOWN = 8

export function listed(names: readonly string[], most = SHOWN) {
  return names.length > most
    ? `${names.slice(0, most).join(', ')} and ${names.length - most} more`
    : names.join(', ')
}

/** `names` under what `textOf` says of each, those alike told together. */
export function grouped(
  names: readonly string[],
  textOf: (name: string) => string,
) {
  return [...Map.groupBy(names, textOf)]
    .map(([text, alike]) => `${listed(alike)}: ${text}`)
    .join('; ')
}

export function plural(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}

/**
 * A number in as few digits, from 3, as leave it on the same side of each of
 * `beside`: 10.04 held against 10 is not "10".
 */
export function told(value: number, beside: readonly number[] = []) {
  for (let digits = 3; digits < 17; digits++) {
    const short = Number(value.toPrecision(digits))
    if (beside.every(b => Math.sign(short - b) === Math.sign(value - b))) {
      return String(short)
    }
  }
  return String(value)
}
