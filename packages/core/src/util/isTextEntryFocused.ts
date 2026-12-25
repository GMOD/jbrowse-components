const CHOICE_TYPES = new Set(['checkbox', 'radio'])

// a shadow root reports its focused field on itself, and only its host element on
// the document
function focusedElement() {
  let el = document.activeElement
  while (el?.shadowRoot?.activeElement) {
    el = el.shadowRoot.activeElement
  }
  return el
}

/**
 * Whether the user is typing into a text field, for a document-level shortcut
 * that must leave that field's own keys alone: ctrl+z undoing typing rather
 * than the session, ctrl+arrow moving the caret rather than the view. A
 * `<textarea>` counts, which the multiline config and JSON editors render; a
 * checkbox or radio input does not, so ctrl+z after a tick undoes the tick.
 */
export function isTextEntryFocused() {
  const el = focusedElement()
  if (!(el instanceof HTMLElement)) {
    return false
  }
  const tag = el.tagName.toUpperCase()
  // coerced: isContentEditable is declared boolean but is undefined in jsdom,
  // so the raw expression returns undefined for an ordinary focused element
  return (
    (el instanceof HTMLInputElement && !CHOICE_TYPES.has(el.type)) ||
    tag === 'TEXTAREA' ||
    !!el.isContentEditable
  )
}
