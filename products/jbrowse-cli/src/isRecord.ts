// a JSON object, as opposed to a string/number/array/null. Parsed JSON reaches
// several commands as `unknown`, and the failure mode of not checking is that
// spreading a string yields an object of numeric keys.
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
