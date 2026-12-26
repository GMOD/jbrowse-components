/**
 * Name the options a host passed that nothing reads, once per call: a v4
 * `onChange`, a callback given to `createViewState` rather than the component,
 * a typo. `unread` is what is left of the options after the known ones are
 * taken out, so it cannot fall behind them.
 */
export function warnUnknownOptions(caller: string, unread: object) {
  const names = Object.entries(unread).flatMap(([name, value]) =>
    value === undefined ? [] : [name],
  )
  if (names.length > 0) {
    console.warn(
      `${caller} does not take ${names.join(', ')}, so nothing reads ${names.length > 1 ? 'them' : 'it'}. Its options and callbacks: https://jbrowse.org/jb2/docs/embedded_components/`,
    )
  }
}
