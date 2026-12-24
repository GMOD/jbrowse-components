import { useState } from 'react'

/** What typed text spells: a finite number, nothing for a blank, else itself. */
export function draftValue(text: string) {
  const trimmed = text.trim()
  const n = Number(trimmed)
  return trimmed === '' ? undefined : Number.isFinite(n) ? n : trimmed
}

/**
 * The text of a box over a `value` that can be a number: what is typed stays
 * on screen while the value spells the same number, so `1.` is not rewritten
 * to `1` before its next digit.
 */
export function useDraftText(value: string) {
  const [text, setText] = useState(value)
  const [held, setHeld] = useState(value)
  if (value !== held) {
    setHeld(value)
    if (draftValue(text) !== draftValue(value)) {
      setText(value)
    }
  }
  return [text, setText] as const
}
