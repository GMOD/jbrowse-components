/**
 * `jb.sessionSummary()`, or undefined on a page that publishes no `window.jb`.
 * Serialized into the page.
 */
export function sessionSummaryInPage() {
  const jb: unknown = Reflect.get(window, 'jb')
  const summary: unknown =
    typeof jb === 'object' &&
    jb !== null &&
    'sessionSummary' in jb &&
    typeof jb.sessionSummary === 'function'
      ? Reflect.apply(jb.sessionSummary, jb, [])
      : undefined
  return summary
}

function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null
    ? Reflect.get(value, key)
    : undefined
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function noticesOf(value: unknown, name: string) {
  return list(field(value, 'notices')).map(
    notice => `${String(field(value, name))}: ${String(notice)}`,
  )
}

/**
 * The `notices` a `jb.sessionSummary()` answer carries on its views and their
 * tracks, each led by the view's type or the trackId.
 */
export function sessionNotices(summary: unknown): string[] {
  return list(field(summary, 'views')).flatMap(view => [
    ...noticesOf(view, 'type'),
    ...list(field(view, 'tracks')).flatMap(t => noticesOf(t, 'trackId')),
    ...sessionNotices(view),
  ])
}
