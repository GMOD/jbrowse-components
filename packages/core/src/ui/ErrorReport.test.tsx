import { cleanup, render } from '@testing-library/react'

import packageJSON from '../../package.json' with { type: 'json' }
import ErrorReport from './ErrorReport.tsx'

afterEach(cleanup)

test('a report names the version with no session global, as an embedded view has', async () => {
  expect('JBrowseSession' in window).toBe(false)
  const { findByTestId } = render(
    <ErrorReport error={new Error('boom')} componentStack={'\n    at Track'} />,
  )
  const text = (await findByTestId('error-report-text')).textContent
  expect(text).toContain('Error: boom')
  expect(text).toContain('--- component stack ---\n    at Track')
  expect(text).toContain(`JBrowse ${packageJSON.version}\n`)
})

test('a report and its GitHub link leave the signature out of a file address in the error', async () => {
  const { findByTestId, getByText } = render(
    <ErrorReport
      error={
        new Error(
          'HTTP 403 fetching https://b.s3/c.json?X-Amz-Algorithm=A&X-Amz-Signature=SECRET',
        )
      }
    />,
  )
  const message = 'HTTP 403 fetching https://b.s3/c.json?redacted'
  const text = (await findByTestId('error-report-text')).textContent
  const link = decodeURIComponent(
    getByText('GitHub').closest('a')!.getAttribute('href')!,
  )
  for (const sent of [text, link]) {
    expect(sent).toContain(message)
    expect(sent).not.toContain('SECRET')
  }
})
