import { cleanup, fireEvent, render } from '@testing-library/react'

import ErrorMessageStackTraceContents from './ErrorMessageStackTraceContents.tsx'
import { withoutKeys, withoutUrlSecrets } from './errorReportEmail.ts'

afterEach(() => {
  cleanup()
  jest.restoreAllMocks()
})

function mockFetch(ok: boolean) {
  return jest
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response('{}', { status: ok ? 200 : 500 }))
}

test('Send report posts the shown text with the note and address', async () => {
  const fetchSpy = mockFetch(true)
  const { getByLabelText, getByText, findByText } = render(
    <ErrorMessageStackTraceContents
      text="TypeError: boom"
      extra={{ trackId: 'genes' }}
    />,
  )
  fireEvent.change(getByLabelText(/What were you doing/), {
    target: { value: 'opened a BAM' },
  })
  fireEvent.change(getByLabelText(/Your email/), {
    target: { value: 'me@example.org' },
  })
  fireEvent.click(getByText('Send report'))
  await findByText(/The JBrowse team has your report/)

  const [url, init] = fetchSpy.mock.calls[0]!
  expect(url).toBe('https://api.jbrowse.org/errors/v1/report')
  expect(JSON.parse(`${init?.body}`)).toEqual({
    report: 'TypeError: boom\nsupporting data: {\n  "trackId": "genes"\n}',
    comment: 'opened a BAM',
    email: 'me@example.org',
  })
  expect(getByText('Sent').closest('button')?.disabled).toBe(true)
})

test('the dialog says a report is anonymous unless an email is added', () => {
  const { getByText } = render(
    <ErrorMessageStackTraceContents text="TypeError: boom" />,
  )
  expect(
    getByText(
      /Reports are anonymous, so we can't reply unless you add your email/,
    ),
  ).toBeTruthy()
})

test('a failed send points at the email address', async () => {
  mockFetch(false)
  jest.spyOn(console, 'error').mockImplementation(() => {})
  const { getByText, findByText } = render(
    <ErrorMessageStackTraceContents text="TypeError: boom" />,
  )
  fireEvent.click(getByText('Send report'))
  await findByText(/could not be sent/)
  expect(
    getByText('jbrowse2@berkeley.edu').closest('a')?.getAttribute('href'),
  ).toMatch(/^mailto:jbrowse2@berkeley\.edu\?/)
})

test('the page address in a report hides a share link password', () => {
  expect(
    withoutKeys(
      'https://jbrowse.org/code/jb2/main/?session=share-abc&password=secret',
    ),
  ).toBe(
    'https://jbrowse.org/code/jb2/main/?session=share-redacted&password=redacted',
  )
  expect(withoutKeys('https://example.org/?config=a.json')).toBe(
    'https://example.org/?config=a.json',
  )
})

test.each([
  [
    'https://example.org/#config=a.json&session=share-abc&password=SECRET',
    'https://example.org/#config=a.json&session=share-redacted&password=redacted',
  ],
  [
    'https://example.org/?session=share-abcSECRETSECRETSECR',
    'https://example.org/?session=share-redacted',
  ],
])('an error report leaves the share key out of %s', (href, expected) => {
  expect(withoutKeys(href)).toBe(expected)
})

test.each(['?', '#'])(
  'an error report leaves the signature and login out of an address in the %s params',
  mark => {
    const page = (params: Record<string, string>) =>
      `https://example.org/${mark}${new URLSearchParams(params)}`
    expect(
      withoutKeys(
        page({
          config:
            'https://me:pw@bucket.example/config.json?X-Amz-Signature=abc',
          hubURL: 'https://a.example/hub.txt?t=1,https://b.example/hub.txt?t=2',
          loc: 'chr1:1-100',
        }),
      ),
    ).toBe(
      page({
        config: 'https://redacted@bucket.example/config.json?redacted',
        hubURL:
          'https://a.example/hub.txt?redacted,https://b.example/hub.txt?redacted',
        loc: 'chr1:1-100',
      }),
    )
    const plain = page({ config: 'https://hub.example/config.json' })
    expect(withoutKeys(plain)).toBe(plain)
  },
)

test('an error report leaves out the signature of an address nested unencoded', () => {
  expect(
    withoutKeys(
      'https://example.org/?config=https://b.s3/c.json?X-Amz-Algorithm=A&X-Amz-Signature=SECRET&loc=chr1',
    ),
  ).toBe(
    `https://example.org/?${new URLSearchParams({
      config: 'https://b.s3/c.json?redacted',
      'X-Amz-Signature': 'redacted',
      loc: 'chr1',
    })}`,
  )
})

test.each(['/', '//a', 'a', '//a@', 'https://a?', '//?,'])(
  'redacting a long run of %s takes linear time',
  unit => {
    const start = performance.now()
    withoutUrlSecrets(unit.repeat(200_000))
    expect(performance.now() - start).toBeLessThan(2000)
  },
)

describe('the GitHub and email links', () => {
  function linkBodies(text: string, extra?: unknown) {
    const { getByText } = render(
      <ErrorMessageStackTraceContents text={text} extra={extra} />,
    )
    return ['GitHub', 'jbrowse2@berkeley.edu'].map(name => {
      const href = getByText(name).closest('a')!.getAttribute('href')!
      const encoded = href.slice(href.indexOf('body=') + 'body='.length)
      return { encoded, body: decodeURIComponent(encoded) }
    })
  }

  test('carry a short report whole', () => {
    for (const { body } of linkBodies('TypeError: boom', {
      trackId: 'genes',
    })) {
      expect(body).toContain('```\nTypeError: boom\n```\nsupporting data: {')
      expect(body).not.toContain('cut to fit')
    }
  })

  test('name the version of a report from a page with a long address', () => {
    const stack = 'at foo (bar.js:1:2)\n'.repeat(1000)
    const url = `https://example.org/?session=spec-${'%7B%22a%22%7D'.repeat(200)}`
    for (const { body } of linkBodies(
      `TypeError: boom\n${stack}\nJBrowse 5.0.0\nURL: ${url}\nMozilla/5.0`,
    )) {
      expect(body).toContain('JBrowse 5.0.0')
      expect(body).toContain('URL: https://example.org/')
      expect(body).toContain('Mozilla/5.0')
    }
  })

  test.each([
    ['ascii', 'at foo (bar.js:1:2)\n'.repeat(1000)],
    ['emoji', '\u{1F9EC}'.repeat(5000)],
  ])('cut the middle of a long report, %s', (_label, middle) => {
    for (const { encoded, body } of linkBodies(
      `TypeError: boom\n${middle}\nJBrowse 5.0.0`,
      { features: 'x y '.repeat(5000) },
    )) {
      expect(encoded.length).toBeLessThan(6500)
      expect(encoded.length).toBeGreaterThan(5500)
      expect(body).toContain('TypeError: boom')
      expect(body).toContain('JBrowse 5.0.0')
      expect(body).toContain('supporting data')
      expect(body).toContain('cut to fit')
    }
  })
})

test('a report leaves the adminKey out of the page address', () => {
  expect(withoutKeys('http://localhost:9090/?adminKey=abc&config=a.json')).toBe(
    'http://localhost:9090/?adminKey=redacted&config=a.json',
  )
  expect(withoutKeys('http://localhost:9090/#config=a.json&adminKey=abc')).toBe(
    'http://localhost:9090/#config=a.json&adminKey=redacted',
  )
})
