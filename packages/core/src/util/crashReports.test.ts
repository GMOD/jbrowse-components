import type * as CrashReports from './crashReports.ts'

function load() {
  let mod!: typeof CrashReports
  jest.isolateModules(() => {
    mod = require('./crashReports.ts')
  })
  return mod
}

const { redactMessage } = load()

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

test.each([
  [
    "TypeError: Cannot read properties of undefined (reading 'length')",
    'TypeError: Cannot read properties of undefined (reading length)',
  ],
  [
    'TypeError: can\'t access property "foo", x is undefined',
    "TypeError: can't access property foo, x is undefined",
  ],
  ['TypeError: x.map is not a function', 'TypeError: x.map is not a function'],
  [
    'Error: bad header in https://lab.example.org/p/NA12878.bam?token=s3',
    'Error: bad header in <url>',
  ],
  ['Error: ENOENT, open /home/jo/data/x.bin', 'Error: ENOENT, open <path>'],
  ['Error: open C:\\Users\\jo\\x.bin', 'Error: open <path>'],
  ['Error: no index for patient7.vcf.gz', 'Error: no index for <file>'],
  ['Error: no sample "Jo Smith" here', 'Error: no sample <text> here'],
  ["Error: no sample 'Jo O'Neil' here", 'Error: no sample <text> here'],
  ['Error: too far at chr1:1,000-2,000', 'Error: too far at <region>'],
  [
    'Error: [mobx-state-tree] cannot convert `{"uri":"x"}` to `Foo`',
    'Error: [mobx-state-tree] cannot convert <text>',
  ],
  [
    "TypeError: undefined is not an object (evaluating 'e.displayedRegions.length')",
    'TypeError: undefined is not an object (evaluating e.displayedRegions.length)',
  ],
  [
    "NotFoundError: Failed to execute 'removeChild' on 'Node': not a child",
    'NotFoundError: Failed to execute removeChild on Node: not a child',
  ],
  [
    "TypeError: Cannot read properties of undefined (reading 'NA12878')",
    'TypeError: Cannot read properties of undefined (reading <text>)',
  ],
  [
    String.raw`Error: File at C:\Users\Jo Smith\Secret Project\p.jbrowse does not exist`,
    'Error: File at <path> does not exist',
  ],
  [
    'Error: Failed to read /home/jo/My Data/JoSmith melanoma.jbrowse: gone',
    'Error: Failed to read <path> <file>: gone',
  ],
  ['Error: cannot read data/JoSmith/p7.bam', 'Error: cannot read <path>'],
  ['Error: no feature at chr17:43,044,295', 'Error: no feature at <region>'],
  ['Error: ask jo@lab.org', 'Error: ask <email>'],
  ['Error: row "JoSmith\nsecret', 'Error: row <text>'],
])('%s', (message, expected) => {
  expect(redactMessage(message)).toBe(expected)
})

test('a long message without spaces is redacted quickly', () => {
  for (const unit of ['a', '{', 'a:1', '/a', "'", 'a.b@', '"a']) {
    const start = performance.now()
    redactMessage(`Error: ${unit.repeat(40_000)}`)
    expect(performance.now() - start).toBeLessThan(250)
  }
})

test('a crash waits for the config to allow it', () => {
  const { recordCrash, allowCrashReports } = load()
  recordCrash('boundary', new Error('early'))
  expect(fetchMock).not.toHaveBeenCalled()
  allowCrashReports(true, '5.0.0')
  expect(sent()).toMatchObject([
    { source: 'boundary', message: 'Error: early', version: '5.0.0' },
  ])
  recordCrash('reaction', new Error('later'))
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
    '    at f (https://x.org/static/js/a.js:1:2)',
  )
  recordCrash('boundary', repeated)
  recordCrash('uncaught', repeated)
  expect(sent()).toHaveLength(1)
  for (const name of 'abcdefgh') {
    recordCrash('uncaught', new Error(`distinct ${name}`))
  }
  expect(sent()).toHaveLength(5)
})

test('the stack names JBrowse and plugin scripts and no other address', () => {
  const { recordCrash, allowCrashReports } = load()
  allowCrashReports(true, '5.0.0')
  recordCrash(
    'uncaught',
    errorAt(
      'x',
      [
        '    at f (https://private.org/jb/static/js/main.6fea6e49.js:1:2)',
        '    at g (https://unpkg.com/jbrowse-plugin-msaview/dist/a.js:3:4)',
        '    at h (https://private.org/secret.js:5:6)',
        '    at file:///home/jo/static/js/b.js:7:8',
      ].join('\n'),
    ),
  )
  expect(sent()[0]!.stack!.split('\n')).toEqual([
    'f@static/js/main.6fea6e49.js:1:2',
    'g@jbrowse-plugin-msaview:3:4',
    'h@<other script>:5:6',
    '@static/js/b.js:7:8',
  ])
})

test('a cause is redacted like the message', () => {
  const { recordCrash, allowCrashReports } = load()
  allowCrashReports(true, '5.0.0')
  recordCrash(
    'uncaught',
    new Error('outer', { cause: new Error('bad https://private.org/a.bam') }),
  )
  expect(sent()[0]!.stack).toContain('Caused by: Error: bad <url>')
  expect(JSON.stringify(sent())).not.toContain('private.org')
})

test('a deep wrapper keeps its cause', () => {
  const { recordCrash, allowCrashReports } = load()
  allowCrashReports(true, '5.0.0')
  const frames = (name: string) =>
    Array.from(
      { length: 50 },
      (_, i) => `    at ${name} (https://x.org/static/js/a.js:1:${i + 1})`,
    ).join('\n')
  const outer = errorAt('outer', frames('wrap'))
  outer.cause = errorAt('inner', frames('deep'))
  recordCrash('uncaught', outer)
  const lines = sent()[0]!.stack!.split('\n')
  expect(lines).toHaveLength(17)
  expect(lines[8]).toBe('Caused by: TypeError: inner')
  expect(lines[9]).toBe('deep@static/js/a.js:1:1')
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
