import { allowCrashReports, recordCrash } from './crashReports.ts'

// jest serves its page from http://localhost, as a local build does
test('a page served from this machine sends nothing', () => {
  fetchMock.resetMocks()
  allowCrashReports(true, '5.0.0')
  recordCrash('uncaught', new Error('x'))
  expect(fetchMock).not.toHaveBeenCalled()
})
