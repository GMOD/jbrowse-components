/**
 * @jest-environment-options {"url": "https://jbrowse.org/code/jb2/"}
 */
import type * as CrashReports from './crashReports.ts'

function load() {
  let mod!: typeof CrashReports
  jest.isolateModules(() => {
    mod = require('./crashReports.ts')
  })
  return mod
}

function sent() {
  return fetchMock.mock.calls.map(
    ([, init]) => JSON.parse(init!.body as string) as Record<string, string>,
  )
}

function errorAt(message: string, stack: string) {
  return Object.assign(new TypeError(message), {
    stack: `TypeError: ${message}\n${stack}`,
  })
}

beforeEach(() => {
  fetchMock.resetMocks()
  fetchMock.mockResponse('{}')
})

function reportOf(error: unknown) {
  const { recordCrash, allowCrashReports } = load()
  allowCrashReports(true, '5.0.0')
  recordCrash('uncaught', error)
  return sent().at(-1)!
}

test.each([
  [
    "TypeError: Cannot read properties of undefined (reading 'Smith')",
    'TypeError: property of undefined',
  ],
  [
    `TypeError: can't access property "Smith", e is null`,
    'TypeError: property of null',
  ],
  [
    "TypeError: undefined is not an object (evaluating 'e.Smith')",
    'TypeError: property of undefined',
  ],
  ['TypeError: e.Smith is not a function', 'TypeError: not a function'],
  [
    "NotFoundError: Failed to execute 'removeChild' on 'Node': x",
    'NotFoundError: page changed under React',
  ],
  [
    'Error: Minified React error #185; visit https://react.dev/errors/185',
    'Error: React error 185',
  ],
  ['Error: no sample Smith in /home/smith/a.bam', 'Error'],
  ['SyntaxError: Unexpected token S, "Smith" is not valid JSON', 'SyntaxError'],
  ['SmithError: x', 'Other error'],
  ['Smith', 'Other error'],
])('%s', (text, expected) => {
  expect(reportOf(text).message).toBe(expected)
})

// Everything a report can hold is matched here in full, so a private word has
// no place in it to be
test('no text from an error, its causes or its stack is sent', () => {
  const secret = 'Smith chr17:43044295 NA12878'
  const private_ = [
    `    at Smith (https://smith.org/static/js/smith.js:43044295:1)`,
    `    at Object.NA12878 (https://smith.org/static/js/main.6fea6e49.js:1:2)`,
    `    at f (https://smith.org/static/js/Smith-BRCA1.6fea6e49.js:1:2)`,
    `    at f (https://smith.org/app.asar/Smith.6fea6e49.js:1:2)`,
    `    at f (https://smith.org/x.js?sample=jbrowse-plugin-NA12878:1:2)`,
    `    at f (https://smith.org/?u=https://jbrowse.org/plugins/jbrowse-plugin-smith/:1:2)`,
    `    at f (file:///home/a/jbrowse-plugin-smith-trio/lib/x.js:1:2)`,
    `Smith@file:///home/smith/x.js:43044295:9`,
    `Caused by: ${secret}`,
    secret,
  ].join('\n')
  const cause = errorAt(
    `${secret}\nat https://smith.org/a:1:43044295`,
    private_,
  )
  cause.cause = secret
  const errors = [
    Object.assign(errorAt(secret, private_), { cause }),
    Object.assign(errorAt(secret, private_), { name: 'Smith' }),
    new AggregateError([cause, secret, { Smith: 1 }], secret),
    { toString: () => secret, stack: private_ },
    secret,
  ]
  const word = String.raw`[A-Z][A-Za-z]+(?: error)?(?:: [A-Za-z ]+\d{0,3})?`
  const line = String.raw`app script|blob script|local script|other script|(?:Caused by|Aggregated error): ${word}`
  for (const error of errors) {
    const { source, message, stack, version, electron, ...rest } =
      reportOf(error)
    expect(rest).toEqual({})
    expect([source, version, electron]).toEqual(['uncaught', '5.0.0', false])
    expect(message).toMatch(new RegExp(`^${word}$`))
    expect(stack).toMatch(new RegExp(`^(?:(?:${line})(?:\n|$))*$`))
    expect(JSON.stringify([message, stack])).not.toMatch(
      /smith|43044295|12878/i,
    )
  }
})

test('a long message is described quickly', () => {
  for (const unit of ['a', "can't access property ", 'at https://a:1:2 ']) {
    const start = performance.now()
    reportOf(new Error(unit.repeat(40_000)))
    expect(performance.now() - start).toBeLessThan(500)
  }
})

test('a crash waits for the config to allow it', () => {
  const { recordCrash, allowCrashReports } = load()
  recordCrash('boundary', new Error('early'))
  expect(fetchMock).not.toHaveBeenCalled()
  allowCrashReports(true, '5.0.0')
  expect(sent()).toMatchObject([
    { source: 'boundary', message: 'Error', version: '5.0.0' },
  ])
  recordCrash('reaction', new TypeError('later'))
  expect(sent()).toHaveLength(2)
})

test('a config that opts out sends nothing, before or after', () => {
  const { recordCrash, allowCrashReports } = load()
  recordCrash('boundary', new Error('early'))
  allowCrashReports(false, '5.0.0')
  recordCrash('boundary', new Error('later'))
  allowCrashReports(true, '5.0.0')
  expect(fetchMock).not.toHaveBeenCalled()
})

test('loading another config holds reports until it has answered', () => {
  const { recordCrash, allowCrashReports, holdCrashReports } = load()
  allowCrashReports(true, '5.0.0')
  holdCrashReports()
  recordCrash('uncaught', new Error('while loading'))
  allowCrashReports(false, '5.0.0')
  expect(fetchMock).not.toHaveBeenCalled()
})

test('each distinct crash goes once, five in all', () => {
  const { recordCrash, allowCrashReports } = load()
  allowCrashReports(true, '5.0.0')
  const repeated = errorAt(
    'again',
    '    at f (https://jbrowse.org/code/jb2/static/js/a.0123abcd.js:1:2)',
  )
  recordCrash('boundary', repeated)
  recordCrash('uncaught', repeated)
  expect(sent()).toHaveLength(1)
  for (let i = 1; i < 9; i++) {
    recordCrash(
      'uncaught',
      errorAt(
        'x',
        `    at f (https://jbrowse.org/code/jb2/static/js/b.0123abcd.js:1:${i})`,
      ),
    )
  }
  expect(sent()).toHaveLength(5)
})

test('the stack names JBrowse and plugin scripts and no other address', () => {
  const { recordCrash, allowCrashReports, notePluginScript } = load()
  allowCrashReports(true, '5.0.0')
  notePluginScript('file:///home/jo/plugins/xrate.js?cb=1')
  recordCrash(
    'uncaught',
    errorAt(
      'x',
      [
        '    at f (https://jbrowse.org/code/jb2/static/js/main.6fea6e49.js:1:2)',
        '    at g (https://jbrowse.org/plugins/jbrowse-plugin-msaview/2.1.0/a.js:3:4)',
        '    at g (https://jbrowse.org/plugins/@gmod/jbrowse-plugin-hubs/1.0.0/a.js?x=1:3:4)',
        '    at h (https://private.org/secret.js:5:6)',
        '    at file:///home/jo/static/js/b.js:7:8',
        '    at k (file:///home/jo/plugins/xrate.js:13:14)',
      ].join('\n'),
    ),
  )
  expect(sent()[0]!.stack!.split('\n')).toEqual([
    'static/js/main.6fea6e49.js:1:2',
    'jbrowse-plugin-msaview:3:4',
    'jbrowse-plugin-hubs:3:4',
    'other script',
    'local script',
    'plugin script:13:14',
  ])
})

test('a Desktop script is named without the folder it is installed in', () => {
  const folder = 'file:///C:/Users/Jo%20Smith/JBrowse/resources/app.asar/'
  const base = document.createElement('base')
  base.href = `${folder}index.html`
  document.head.append(base)
  const { stack } = reportOf(
    errorAt(
      'x',
      [
        `    at f (${folder}main.a0896616.js:1:2)`,
        `    at g (${folder}42.0123abcd.chunk.js:3:4)`,
      ].join('\n'),
    ),
  )
  base.remove()
  expect(stack!.split('\n')).toEqual([
    'app.asar/main.a0896616.js:1:2',
    'app.asar/42.0123abcd.chunk.js:3:4',
  ])
})

test('a script inside the app is told apart from one the user put there', () => {
  const { recordCrash, allowCrashReports } = load()
  allowCrashReports(true, '5.0.0')
  recordCrash(
    'uncaught',
    errorAt(
      'x',
      [
        // a Desktop bundle the hashed names above do not match: a build of ours
        '    at f (file:///opt/JBrowse/resources/app.asar/main.js:1:2)',
        '    at g (file:///opt/JBrowse/resources/app.asar.unpacked/native/x.js:3:4)',
        '    at h (file:///home/jo/plugins/xrate.js:5:6)',
      ].join('\n'),
    ),
  )
  expect(sent()[0]!.stack!.split('\n')).toEqual(['app script', 'local script'])
})

test('each kind of unnamed script is worth one line, however deep the run', () => {
  const { recordCrash, allowCrashReports, notePluginScript } = load()
  allowCrashReports(true, '5.0.0')
  notePluginScript('file:///home/jo/plugins/xrate.js')
  // a run of one library's frames used to spend the whole budget, so the kinds
  // below it — the ones worth knowing — never left the page
  const library = Array.from(
    { length: 20 },
    (_, i) => `    at f (https://cdn.example.org/d3.js:1:${i + 1})`,
  )
  recordCrash(
    'uncaught',
    errorAt(
      'x',
      [
        ...library,
        '    at g (file:///home/jo/elsewhere.js:7:8)',
        '    at h (blob:file:///abcd-ef:3:4)',
        '    at i (file:///home/jo/plugins/xrate.js:5:6)',
        '    at j (https://jbrowse.org/code/jb2/static/js/main.6fea6e49.js:1:2)',
      ].join('\n'),
    ),
  )
  expect(sent()[0]!.stack!.split('\n')).toEqual([
    'other script',
    'local script',
    'blob script',
    'plugin script:5:6',
    'static/js/main.6fea6e49.js:1:2',
  ])
})

test('a reloaded config stops naming the last one\u2019s plugin scripts', () => {
  const { recordCrash, allowCrashReports, holdCrashReports, notePluginScript } =
    load()
  notePluginScript('https://cdn.example.org/xrate/plugin.js')
  holdCrashReports()
  allowCrashReports(true, '5.0.0')
  recordCrash(
    'uncaught',
    errorAt('x', '    at f (https://cdn.example.org/xrate/plugin.js:1:2)'),
  )
  expect(sent()[0]!.stack).toBe('other script')
})

test('a deep wrapper keeps its cause', () => {
  const { recordCrash, allowCrashReports } = load()
  allowCrashReports(true, '5.0.0')
  const frames = (name: string) =>
    Array.from(
      { length: 50 },
      (_, i) =>
        `    at ${name} (https://jbrowse.org/code/jb2/static/js/a.0123abcd.js:1:${i + 1})`,
    ).join('\n')
  const outer = errorAt('outer', frames('wrap'))
  outer.cause = errorAt('inner', frames('deep'))
  recordCrash('uncaught', outer)
  const lines = sent()[0]!.stack!.split('\n')
  expect(lines).toHaveLength(17)
  expect(lines[8]).toBe('Caused by: TypeError')
  expect(lines[9]).toBe('static/js/a.0123abcd.js:1:1')
})

test('aborts, unanswered servers and extensions are not crashes', () => {
  const { recordCrash, allowCrashReports } = load()
  allowCrashReports(true, '5.0.0')
  recordCrash('unhandledRejection', new DOMException('gone', 'AbortError'))
  recordCrash('unhandledRejection', new TypeError('Failed to fetch'))
  recordCrash('unhandledRejection', new Error('HTTP 404 fetching x'))
  recordCrash('uncaught', 'Script error.')
  recordCrash('boundary', new Error('Loading chunk 4521 failed.'))
  recordCrash(
    'boundary',
    new Error('no index', { cause: new TypeError('Failed to fetch') }),
  )
  recordCrash(
    'uncaught',
    errorAt('x', '    at chrome-extension://abc/a.js:1:2'),
  )
  expect(fetchMock).not.toHaveBeenCalled()
})

test('an error that cannot be turned into text does not throw', () => {
  const { recordCrash } = load()
  const spy = jest.spyOn(console, 'error').mockImplementation(() => {})
  expect(() => {
    recordCrash('uncaught', Object.create(null))
  }).not.toThrow()
  spy.mockRestore()
})
