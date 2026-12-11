const MAX_SHOWN = 3
const MAX_LENGTH = 300

/**
 * The page's own errors, quoted after a readiness failure: a wait that ran out
 * of time says what it was waiting for, and the page usually already said why
 * it never got there.
 */
export function withPageErrors(error: unknown, logged: Iterable<string>) {
  const errors = [...logged]
  return error instanceof Error && errors.length > 0
    ? new Error(
        `${error.message} The page logged ${errors.length} error(s)${errors.length > MAX_SHOWN ? `, the first ${MAX_SHOWN}` : ''}: ${errors
          .slice(0, MAX_SHOWN)
          .map(text => `"${text.slice(0, MAX_LENGTH)}"`)
          .join('; ')}.`,
        { cause: error },
      )
    : error
}
