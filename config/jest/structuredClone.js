// jsdom has no `structuredClone`, and the one node supplies builds its Maps,
// typed arrays and Dates in node's realm, where `instanceof` against the test's
// own constructors fails. So the clone is rebuilt here, in the test's realm.
// node's still runs first, for the errors: it throws a DataCloneError on a
// function or a mobx Proxy where a browser would, which a JSON round-trip or a
// polyfill alone does not, and that is how a promoted object config default
// reaching `BaseSession.preferencesOverrides` was caught.
import { deserialize, serialize } from '@ungap/structured-clone'

const native = globalThis.structuredClone

if (typeof native !== 'function' || !(native(new Map()) instanceof Map)) {
  globalThis.structuredClone = value => {
    native?.(value)
    return deserialize(serialize(value))
  }
}
