import { types } from '@jbrowse/mobx-state-tree'

import TimeTraveller from './TimeTraveller.ts'

// A minimal store to target. TimeTraveller watches this via env.targetStore.
const TargetStore = types.model('Target', { value: 0 }).actions(self => ({
  setValue(v: number) {
    self.value = v
  },
}))

function makeStores() {
  const target = TargetStore.create({ value: 0 })
  const undo = TimeTraveller.create(
    { undoIdx: -1, targetPath: '' },
    { targetStore: target },
  )
  undo.initialize()
  return { target, undo }
}

// Advance fake timers past the 300 ms debounce
function flushDebounce() {
  jest.advanceTimersByTime(300)
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  jest.useRealTimers()
})

test('records initial state and a change', () => {
  const { target, undo } = makeStores()
  expect(undo.history).toHaveLength(1)

  target.setValue(1)
  flushDebounce()

  expect(undo.history).toHaveLength(2)
  expect(undo.canUndo).toBe(true)
})

// a color-picker drag writes on every pointer move; however long the drag, it
// is one undo step while no two moves are 300 ms apart
test('a burst that outlasts the debounce without pausing records one step', () => {
  const { target, undo } = makeStores()
  for (let i = 1; i <= 60; i++) {
    target.setValue(i)
    jest.advanceTimersByTime(16)
  }
  flushDebounce()

  expect(undo.history).toHaveLength(2)
  undo.undo()
  expect(target.value).toBe(0)
})

test('undo restores previous value', () => {
  const { target, undo } = makeStores()
  target.setValue(42)
  flushDebounce()

  undo.undo()
  expect(target.value).toBe(0)
  expect(undo.canUndo).toBe(false)
})

test('redo re-applies the change', () => {
  const { target, undo } = makeStores()
  target.setValue(42)
  flushDebounce()

  undo.undo()
  expect(undo.canRedo).toBe(true)
  undo.redo()
  expect(target.value).toBe(42)
})

test('change after undo is recorded (skipNextUndoState reset regression)', () => {
  // Regression: after undo with no pending debounce, skipNextUndoState was
  // never reset to false. The next user change would be silently dropped from
  // undo history, so canUndo stayed false and the change was unrecoverable.
  const { target, undo } = makeStores()

  target.setValue(1)
  flushDebounce()
  // history: [0, 1], undoIdx=1

  undo.undo()
  // history: [0, 1], undoIdx=0 — no debounce pending at this point
  expect(target.value).toBe(0)

  target.setValue(2)
  flushDebounce()
  // history should be [0, 2] (undo truncated forward history, then recorded 2)

  expect(undo.canUndo).toBe(true)
  undo.undo()
  expect(target.value).toBe(0)
})

// Two fields, because `applySnapshot` emits one patch per changed leaf and the
// recorder listens to patches: an undo that restores more than one of them
// re-enters the recorder after the first patch has already consumed the skip.
// A single-field target can't show it — every applySnapshot there is one patch.
const WideStore = types.model('Wide', { a: 0, b: 0 }).actions(self => ({
  setBoth(a: number, b: number) {
    self.a = a
    self.b = b
  },
}))

function makeWideStores() {
  const target = WideStore.create({ a: 0, b: 0 })
  const undo = TimeTraveller.create(
    { undoIdx: -1, targetPath: '' },
    { targetStore: target },
  )
  undo.initialize()
  return { target, undo }
}

test('undoing a multi-field change leaves redo intact', () => {
  const { target, undo } = makeWideStores()
  target.setBoth(1, 1)
  flushDebounce()
  // history: [{0,0}, {1,1}], undoIdx=1

  undo.undo()
  expect(target).toMatchObject({ a: 0, b: 0 })
  // The undo's own patches must not be recorded — the trailing ones used to
  // schedule a debounce that then truncated the forward history.
  flushDebounce()

  expect(undo.history).toHaveLength(2)
  expect(undo.canRedo).toBe(true)
  undo.redo()
  expect(target).toMatchObject({ a: 1, b: 1 })
})

test('a second undo of multi-field changes keeps walking back', () => {
  const { target, undo } = makeWideStores()
  target.setBoth(1, 1)
  flushDebounce()
  target.setBoth(2, 2)
  flushDebounce()
  // history: [{0,0}, {1,1}, {2,2}], undoIdx=2

  undo.undo()
  flushDebounce()
  expect(target).toMatchObject({ a: 1, b: 1 })

  // A recorded undo re-pushes the state just restored, so undoIdx lands back on
  // it and this second undo appeared to do nothing at all.
  undo.undo()
  flushDebounce()
  expect(target).toMatchObject({ a: 0, b: 0 })
})

// Mirrors HistoryManagementMixin: the TimeTraveller sits next to a `session`
// prop that the root replaces wholesale, and its init autorun re-fires each time.
const Root = types
  .model('Root', {
    session: types.optional(TargetStore, { value: 0 }),
    history: types.optional(TimeTraveller, { targetPath: '../session' }),
  })
  .actions(self => ({
    setSession(value: number) {
      self.session = TargetStore.create({ value })
    },
  }))

test('re-initializing for a new session resets history', () => {
  // Regression: initialize() re-runs on every setSession, but skipped its
  // baseline once history was non-empty and never disposed the old onSnapshot.
  // `history` is volatile while `undoIdx` is a persisted prop, so undo applied
  // the *previous* session's snapshot to the new session.
  const root = Root.create()
  root.history.initialize()

  root.session.setValue(1)
  flushDebounce()
  expect(root.history.history).toHaveLength(2)
  expect(root.history.undoIdx).toBe(1)

  root.setSession(100)
  root.history.initialize()

  expect(root.history.history).toEqual([{ value: 100 }])
  expect(root.history.undoIdx).toBe(0)
  expect(root.history.canUndo).toBe(false)

  // and undo now walks the new session's history, not the old one's
  root.session.setValue(101)
  flushDebounce()
  root.history.undo()
  expect(root.session.value).toBe(100)
})

test('undo during pending debounce records the pending edit first, and the debounce does not fire again', () => {
  const { target, undo } = makeStores()

  target.setValue(1)
  flushDebounce()
  target.setValue(2)

  undo.undo()
  expect(target.value).toBe(1)
  flushDebounce()
  expect(target.value).toBe(1)
  expect(undo.history).toHaveLength(3)
})

test('undo inside the debounce window keeps the pending edit as a step', () => {
  const { target, undo } = makeStores()
  target.setValue(1)
  expect(undo.canUndo).toBe(true)
  undo.undo()
  expect(target.value).toBe(0)
  expect(undo.canRedo).toBe(true)
  undo.redo()
  expect(target.value).toBe(1)
})

test('undo with a pending edit goes to the last recorded state, not past it', () => {
  const { target, undo } = makeStores()
  target.setValue(1)
  flushDebounce()
  target.setValue(2)
  undo.undo()
  expect(target.value).toBe(1)
  undo.redo()
  expect(target.value).toBe(2)
})

test('redo is unavailable while an edit is pending, and redo records that edit instead', () => {
  const { target, undo } = makeStores()

  target.setValue(1)
  flushDebounce()
  undo.undo()
  expect(undo.canRedo).toBe(true)

  target.setValue(5)
  expect(undo.canRedo).toBe(false)
  expect(undo.canUndo).toBe(true)

  undo.redo()
  expect(target.value).toBe(5)
  expect(undo.history).toHaveLength(2)
})

test('a recorded step is its own entry, and undo and redo replay it', () => {
  const { target, undo } = makeStores()
  const outside: string[] = []
  target.setValue(1)
  undo.record({
    redo: () => {
      outside.push('redo')
      target.setValue(2)
    },
    undo: () => {
      outside.push('undo')
    },
  })
  flushDebounce()
  expect(undo.history).toHaveLength(3)

  undo.undo()
  expect(target.value).toBe(1)
  expect(outside).toEqual(['redo', 'undo'])

  undo.redo()
  expect(target.value).toBe(2)
  expect(outside).toEqual(['redo', 'undo', 'redo'])
  expect(undo.canRedo).toBe(false)
})

const ViewStore = types
  .model('ViewStore', {
    tracks: types.array(types.string),
    views: types.array(types.model({ windowStartBp: 0 })),
  })
  .actions(self => ({
    pan(bp: number) {
      self.views[0]!.windowStartBp += bp
    },
    setTracks(tracks: string[]) {
      self.tracks.replace(tracks)
    },
  }))

function makeViewStore() {
  const target = ViewStore.create({
    tracks: ['genes'],
    views: [{ windowStartBp: 0 }],
  })
  const undo = TimeTraveller.create(
    { undoIdx: -1, targetPath: '' },
    { targetStore: target },
  )
  undo.initialize()
  function panTimes(n: number) {
    for (let i = 0; i < n; i++) {
      target.pan(10)
      flushDebounce()
    }
  }
  return { target, undo, panTimes }
}

test('panning past the history limit keeps the edit before it undoable', () => {
  const { target, undo, panTimes } = makeViewStore()
  target.setTracks([])
  flushDebounce()
  panTimes(50)
  expect(undo.history).toHaveLength(20)

  while (undo.canUndo) {
    undo.undo()
  }
  expect(target.tracks).toEqual(['genes'])
  while (undo.canRedo) {
    undo.redo()
  }
  expect(target.tracks).toEqual([])
  expect(target.views[0]!.windowStartBp).toBe(500)
})

test('a pan inside the history limit is still a step of its own', () => {
  const { target, undo, panTimes } = makeViewStore()
  panTimes(2)
  undo.undo()
  expect(target.views[0]!.windowStartBp).toBe(10)
})

test('an edit made in the same burst as a pan counts as an edit', () => {
  const { target, undo, panTimes } = makeViewStore()
  target.pan(10)
  target.setTracks([])
  target.pan(10)
  flushDebounce()
  panTimes(50)
  while (undo.canUndo) {
    undo.undo()
  }
  expect(target.tracks).toEqual(['genes'])
})

// a click in a split view's row writes the focus twice, once for the split view
// and once for the row
test('moving the focus is no edit, so pans keep an edit in reach and redo survives', () => {
  const target = types
    .model({
      hidden: false,
      offsetPx: 0,
      focusedViewId: types.maybe(types.string),
    })
    .actions(self => ({
      hide() {
        self.hidden = true
      },
      drag(px: number) {
        self.focusedViewId = 'split'
        self.focusedViewId = 'row'
        self.offsetPx = px
      },
      focus(id: string) {
        self.focusedViewId = id
      },
    }))
    .create()
  const undo = TimeTraveller.create({}, { targetStore: target })
  undo.initialize()
  target.hide()
  flushDebounce()
  for (let px = 1; px <= 25; px++) {
    target.drag(px)
    flushDebounce()
  }
  while (undo.canUndo) {
    undo.undo()
  }
  expect(target.hidden).toBe(false)

  target.focus('other')
  flushDebounce()
  expect(undo.canUndo).toBe(false)
  undo.redo()
  expect(target.hidden).toBe(true)
  expect(target.focusedViewId).toBe('other')
  undo.undo()
  expect(target.focusedViewId).toBe('other')
})

// what a display picks off its loaded data: as an entry of its own, an undo
// clears it, the display picks again, and no undo gets past it
describe('a write that amends the history', () => {
  test('joins the entry before it, so undo goes past both', () => {
    const { target, undo } = makeStores()
    target.setValue(1)
    flushDebounce()

    undo.amend(() => {
      target.setValue(2)
    })
    flushDebounce()

    expect(undo.history).toHaveLength(2)
    undo.undo()
    expect(target.value).toBe(0)
    undo.redo()
    expect(target.value).toBe(2)
  })

  test('joins an edit still waiting to be recorded', () => {
    const { target, undo } = makeStores()
    target.setValue(1)
    undo.amend(() => {
      target.setValue(2)
    })
    flushDebounce()

    expect(undo.history).toHaveLength(2)
    undo.undo()
    expect(target.value).toBe(0)
  })

  test('leaves a pan still waiting to be recorded a pan', () => {
    const target = types
      .model({ offsetPx: 0, value: 0 })
      .actions(self => ({
        pan(px: number) {
          self.offsetPx = px
        },
        setValue(value: number) {
          self.value = value
        },
      }))
      .create()
    const undo = TimeTraveller.create({}, { targetStore: target })
    undo.initialize()
    flushDebounce()
    target.pan(5)
    undo.amend(() => {
      target.setValue(1)
    })
    flushDebounce()
    expect(undo.changes.at(-1)).toMatchObject({ viewportOnly: true })

    target.setValue(2)
    undo.amend(() => {
      target.setValue(3)
    })
    flushDebounce()
    expect(undo.changes.at(-1)).toMatchObject({ viewportOnly: false })
  })

  test('leaves redo in reach', () => {
    const { target, undo } = makeStores()
    target.setValue(1)
    flushDebounce()
    target.setValue(2)
    flushDebounce()
    undo.undo()

    undo.amend(() => {
      target.setValue(10)
    })
    flushDebounce()

    expect(undo.canRedo).toBe(true)
    undo.redo()
    expect(target.value).toBe(2)
    undo.undo()
    expect(target.value).toBe(10)
  })

  test('records the next edit as usual', () => {
    const { target, undo } = makeStores()
    undo.amend(() => {
      target.setValue(1)
    })
    target.setValue(2)
    flushDebounce()

    expect(undo.history).toHaveLength(2)
    undo.undo()
    expect(target.value).toBe(1)
  })
})

// The launch reruns whenever a state it was still running in is applied, so
// `settle` lands whatever is launching, as the app would after an undo or redo.
describe('a view that takes its time to launch', () => {
  const Session = types
    .model({
      views: types.array(
        types.model({ id: types.identifier, state: types.string }),
      ),
      other: 0,
      sessionAssemblies: types.array(types.string),
    })
    .volatile(() => ({
      failed: false,
      assemblyManager: { forgetUnrecognized: jest.fn() },
    }))
    .views(self => ({
      get launchingViewIds() {
        return self.views.filter(v => v.state === 'launching').map(v => v.id)
      },
      get launchesFailed() {
        return self.failed && this.launchingViewIds.length > 0
      },
      get now() {
        return `${self.views.map(v => v.state).join(',')}/${self.other}`
      },
    }))
    .actions(self => ({
      setView(state: string, index = 0) {
        self.views[index]!.state = state
      },
      closeView() {
        self.views.clear()
      },
      setOther(n: number) {
        self.other = n
      },
      setFailed(failed: boolean) {
        self.failed = failed
      },
      loadGenome() {
        self.sessionAssemblies.push('mm39')
      },
    }))

  function make(...states: string[]) {
    const session = Session.create({
      views: (states.length ? states : ['original']).map((state, i) => ({
        id: `v${i}`,
        state,
      })),
    })
    const undo = TimeTraveller.create(
      { undoIdx: -1, targetPath: '' },
      { targetStore: session },
    )
    undo.initialize()
    return {
      session,
      undo,
      set(state: string) {
        session.setView(state)
        flushDebounce()
      },
      edit(n: number) {
        session.setOther(n)
        flushDebounce()
      },
      settle() {
        if (session.launchingViewIds.length) {
          session.setView('landed')
        }
        flushDebounce()
        return session.now
      },
    }
  }

  function walk(t: ReturnType<typeof make>) {
    const back = []
    while (t.undo.canUndo && back.length < 10) {
      t.undo.undo()
      back.push(t.settle())
    }
    const forward = []
    while (t.undo.canRedo && forward.length < 10) {
      t.undo.redo()
      forward.push(t.settle())
    }
    return { back, forward }
  }

  test('is one step, so one undo goes back past the launch', () => {
    const t = make()
    t.set('launching')
    t.settle()
    expect(walk(t)).toEqual({ back: ['original/0'], forward: ['landed/0'] })
  })

  test('is one step when it loads a genome on the way', () => {
    const t = make()
    t.set('launching')
    t.session.loadGenome()
    flushDebounce()
    t.settle()
    expect(walk(t)).toEqual({ back: ['original/0'], forward: ['landed/0'] })
    expect(t.session.sessionAssemblies).toEqual(['mm39'])
  })

  test('lets undo past a replayed launch that writes elsewhere as it lands', () => {
    const t = make()
    t.set('launching')
    t.session.setOther(1)
    t.set('landed')
    // the launch writes `other` again each time it runs
    const settle = () => {
      if (t.session.launchingViewIds.length) {
        t.session.setOther(1)
      }
      return t.settle()
    }
    t.undo.undo()
    expect(settle()).toBe('landed/1')
    t.undo.undo()
    expect(settle()).toBe('original/0')
  })

  test('lets undo past a replayed launch that writes elsewhere before it lands', () => {
    const t = make()
    t.set('launching')
    t.edit(1)
    t.settle()
    t.undo.undo()
    t.edit(1)
    expect(t.settle()).toBe('landed/1')
    t.undo.undo()
    expect(t.session.now).toBe('original/0')
  })

  test('lets undo past two replayed launches that write one field in turn', () => {
    const t = make('original', 'original')
    const settle = () => {
      for (const index of [0, 1]) {
        if (t.session.views[index]!.state === 'launching') {
          t.session.setView('landed', index)
          t.session.setOther(t.session.other + 1)
          flushDebounce()
        }
      }
      return t.session.now
    }
    t.session.setView('launching', 0)
    t.session.setView('launching', 1)
    flushDebounce()
    expect(settle()).toBe('landed,landed/2')
    const back = []
    while (t.undo.canUndo && back.length < 10) {
      t.undo.undo()
      back.push(settle())
    }
    expect(back.at(-1)).toBe('original,original/0')
    expect(t.undo.canRedo).toBe(true)
  })

  test('leaves edits made while a restored view launches steps of their own', () => {
    const t = make('launching')
    t.session.closeView()
    flushDebounce()
    t.undo.undo()
    t.edit(1)
    t.edit(2)
    expect(t.undo.canRedo).toBe(false)
    expect(walk(t)).toEqual({
      back: ['landed/1', 'landed/0'],
      forward: ['landed/1', 'landed/2'],
    })
  })

  test('brings back a view closed again before it launched', () => {
    const t = make('launching')
    t.session.closeView()
    flushDebounce()
    t.undo.undo()
    t.session.closeView()
    flushDebounce()
    t.undo.undo()
    expect(t.session.now).toBe('launching/0')
  })

  test('lets undo past a launch that failed and then ran', () => {
    const t = make()
    t.set('launching')
    t.session.setFailed(true)
    t.edit(1)
    t.session.setFailed(false)
    expect(walk(t)).toEqual({
      back: ['landed/0', 'original/0'],
      forward: ['landed/0', 'landed/1'],
    })
  })

  test('asks again for a genome only when undo reruns a launch', () => {
    const t = make()
    t.set('launching')
    t.edit(1)
    t.settle()
    const { forgetUnrecognized } = t.session.assemblyManager
    t.undo.undo()
    expect(forgetUnrecognized).toHaveBeenCalledTimes(1)
    t.settle()
    t.undo.undo()
    expect(forgetUnrecognized).toHaveBeenCalledTimes(1)
  })

  test('leaves edits after an undo made mid-launch steps of their own', () => {
    const t = make()
    t.set('launching')
    t.edit(1)
    t.edit(2)
    t.undo.undo()
    t.edit(3)
    t.edit(4)
    t.settle()
    expect(walk(t).back).toEqual([
      'landed/3',
      'landed/1',
      'landed/0',
      'original/0',
    ])
  })

  test('leaves edits after a rerun that failed steps of their own', () => {
    const t = make()
    t.set('launching')
    t.edit(1)
    t.settle()
    t.undo.undo()
    t.session.setFailed(true)
    t.edit(2)
    t.edit(3)
    t.undo.undo()
    expect(t.session.other).toBe(2)
    t.undo.undo()
    expect(t.session.other).toBe(0)
  })

  test('can be undone before it lands', () => {
    const t = make()
    t.set('launching')
    t.undo.undo()
    expect(t.session.now).toBe('original/0')
  })

  test('leaves the edit after it a step of its own', () => {
    const t = make()
    t.set('launching')
    t.settle()
    t.edit(1)
    expect(walk(t)).toEqual({
      back: ['landed/0', 'original/0'],
      forward: ['landed/0', 'landed/1'],
    })
  })

  test('leaves edits made elsewhere meanwhile steps of their own', () => {
    const t = make()
    t.set('launching')
    t.edit(1)
    t.edit(2)
    t.settle()
    expect(walk(t)).toEqual({
      back: ['landed/1', 'landed/0', 'original/0'],
      forward: ['landed/0', 'landed/1', 'landed/2'],
    })
  })

  test('takes no edit as the baseline of a session that opens on a launch', () => {
    const t = make('launching')
    t.edit(1)
    t.settle()
    expect(walk(t)).toEqual({ back: ['landed/0'], forward: ['landed/1'] })
  })

  test('lets undo past an edit that landed in the same burst', () => {
    const t = make()
    t.set('launching')
    t.session.setOther(1)
    t.settle()
    expect(walk(t)).toEqual({
      back: ['landed/0', 'original/0'],
      forward: ['landed/0', 'landed/1'],
    })
  })

  test('keeps a step made meanwhile, whose undo and redo have to run', () => {
    const t = make()
    t.set('launching')
    const ran: string[] = []
    t.undo.record({
      redo: () => {
        ran.push('redo')
        t.session.setOther(1)
      },
      undo: () => {
        ran.push('undo')
      },
    })
    t.settle()
    expect(walk(t)).toEqual({
      back: ['landed/0', 'original/0'],
      forward: ['landed/0', 'landed/1'],
    })
    expect(ran).toEqual(['redo', 'undo', 'redo'])
  })
})
