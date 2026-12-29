import { Reaction, compareStructural, createAtom } from 'mobx'

/** What a derivation holds of one observable it read. */
interface Dependency {
  name_: string
  value_?: unknown
}

interface TrackedReaction {
  name_: string
  observing_: Dependency[]
}

export interface WastedRenderCensus {
  /** End a frame: judge the components that rendered in it. */
  frame: () => void
  /**
   * The components with an instance that rendered over unchanged values in at
   * least `frames` frames, each with the values that came back as new objects.
   */
  wasted: (frames: number) => Record<string, string[]>
  /** Stop counting and unpatch MobX. */
  stop: () => void
}

const OBSERVER = 'observer'

/** `LinearMarkDisplay@12.encodings` without the instance's number. */
const withoutId = (name: string) => name.replace(/@\d+/, '')

function sameContent(a: unknown, b: unknown) {
  try {
    return compareStructural(a, b)
  } catch {
    return false
  }
}

/**
 * Finds the `observer` components that render although every value they read
 * is equal to the one they read last: a getter that reads the zoom and answers
 * a fresh object with the same content re-renders its readers on every frame
 * of a gesture, and nothing on screen shows it.
 *
 * `renderCensus.ts` counts renders, so it catches one only where an arm bounds
 * that component. This names the component and the getter unasked. A component
 * that also read something that did change is not reported, since it owed the
 * render, and neither is one its parent rendered with fresh props.
 *
 * Reads MobX's internals, which only its development build leaves unminified.
 */
export function censusWastedRenders(): WastedRenderCensus {
  const held = new Map<TrackedReaction, Map<Dependency, unknown>>()
  // per mounted component and not per name: a dozen tracks each refetching once
  // on a frame of its own would read as one component wasting a dozen
  const tally = new Map<
    TrackedReaction,
    { frames: number; values: Set<string> }
  >()
  let rendered = new Set<TrackedReaction>()
  let reported = new Set<unknown>()

  const { track } = Reaction.prototype
  Reaction.prototype.track = function (fn) {
    const reaction = this as unknown as TrackedReaction
    if (reaction.name_.startsWith(OBSERVER)) {
      rendered.add(reaction)
    }
    track.call(this, fn)
  }
  // an array's or a map's atom holds no value to compare, so its changes are
  // noted as they are reported
  const atomPrototype = Object.getPrototypeOf(createAtom('census')) as {
    reportChanged: () => void
  }
  const { reportChanged } = atomPrototype
  atomPrototype.reportChanged = function () {
    reported.add(this)
    reportChanged.call(this)
  }

  const judge = (reaction: TrackedReaction) => {
    const fresh: string[] = []
    for (const [dep, before] of held.get(reaction) ?? []) {
      if (!('value_' in dep)) {
        if (reported.has(dep)) {
          return []
        }
      } else if (dep.value_ !== before) {
        if (!sameContent(before, dep.value_)) {
          return []
        }
        fresh.push(withoutId(dep.name_))
      }
    }
    return fresh
  }

  return {
    frame: () => {
      for (const reaction of rendered) {
        const fresh = judge(reaction)
        if (fresh.length > 0) {
          const entry = tally.get(reaction) ?? { frames: 0, values: new Set() }
          entry.frames += 1
          for (const value of fresh) {
            entry.values.add(value)
          }
          tally.set(reaction, entry)
        }
        held.set(
          reaction,
          new Map(reaction.observing_.map(dep => [dep, dep.value_])),
        )
      }
      rendered = new Set()
      reported = new Set()
    },
    wasted: frames => {
      const byName: Record<string, string[]> = {}
      for (const [reaction, entry] of tally) {
        if (entry.frames >= frames) {
          const name = reaction.name_.slice(OBSERVER.length)
          byName[name] = [
            ...new Set([...(byName[name] ?? []), ...entry.values]),
          ].sort()
        }
      }
      return byName
    },
    stop: () => {
      Reaction.prototype.track = track
      atomPrototype.reportChanged = reportChanged
    },
  }
}
