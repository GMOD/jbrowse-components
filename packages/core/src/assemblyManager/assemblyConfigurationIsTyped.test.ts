import type { IsAny } from '../util/types/isAny.ts'
import type { Assembly } from './assembly.ts'

type Configuration = Assembly['configuration']

// Typecheck-only: assemblyFactory took the assembly config schema as IAnyType,
// so `assembly.configuration` read as `any`.
test("an assembly's configuration is the assembly config, always there", () => {
  const notAny: IsAny<Configuration> = false
  const mayBeAbsent: undefined extends Configuration ? true : false = false
  expect([notAny, mayBeAbsent]).toEqual([false, false])
})
