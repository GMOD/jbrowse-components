import { render } from '@testing-library/react'

import { CredentialDestination } from './CredentialDestination.tsx'
import { ExternalTokenEntryForm } from './ExternalTokenModel/ExternalTokenEntryForm.tsx'
import { HTTPBasicLoginForm } from './HTTPBasicModel/HTTPBasicLoginForm.tsx'
import { OAuthLoginPrompt } from './OAuthModel/OAuthLoginPrompt.tsx'

function destinations(domains: string[], tokenHost?: string) {
  const { container } = render(
    <CredentialDestination domains={domains} tokenHost={tokenHost} />,
  )
  return [...container.querySelectorAll('bdi')].map(line => line.textContent)
}

test('each destination has its own line, the token host first', () => {
  expect(
    destinations(
      ['https://data.mylab.org/', 'files.mylab.org'],
      'token.mylab.org',
    ),
  ).toEqual(['token.mylab.org', 'https://data.mylab.org/', 'files.mylab.org'])
})

test('a token host the domains also list is named once', () => {
  expect(destinations(['api.mylab.org'], 'api.mylab.org')).toEqual([
    'api.mylab.org',
  ])
})

test('an account with no domains sends the login to this site', () => {
  expect(destinations([])).toEqual(['this site'])
  expect(destinations([], 'token.mylab.org')).toEqual([
    'token.mylab.org',
    'this site',
  ])
})

test('a domain that no address can match is left out', () => {
  expect(
    destinations([
      'data.mylab.org',
      '.',
      '',
      'Old mirrors. Not used.',
      'm\u00FCnchen.org',
      '\u202Egro.balym',
      'mylab.org/r\u00E9ads',
      'my\u212Aelvin.org',
    ]),
  ).toEqual(['data.mylab.org', 'my\u212Aelvin.org'])
})

test('domains that are all left out are said to get no login', () => {
  const { getByText, queryByText } = render(
    <CredentialDestination domains={['.', 'not used']} />,
  )
  getByText(/your login is sent to none of them/)
  expect(queryByText(/Your login is sent to:/)).toBeNull()
  expect(destinations(['.'], 'token.mylab.org')).toEqual(['token.mylab.org'])
})

test.each([
  ['com', 'com, and any address ending in .com'],
  ['.com', 'com, and any address ending in .com'],
  ['com.', 'com., and any address ending in .com.'],
  ['com:8443', 'com:8443, and any address ending in .com:8443'],
  ['1', '1, and any address ending in .1'],
  ['https://', 'any address starting with https://'],
  ['https:/', 'any address starting with https:/'],
  ['.mylab.org', '.mylab.org'],
  ['10.0.0.1:8080', '10.0.0.1:8080'],
  ['[::1]:8080', '[::1]:8080'],
  ['mylab.org/data', 'mylab.org/data'],
  ['https://localhost/', 'https://localhost/'],
])('the domain "%s" reads as "%s"', (domain, line) => {
  expect(destinations([domain])).toEqual([line])
})

test.each([
  [
    'HTTP Basic',
    <HTTPBasicLoginForm
      key="basic"
      accountName="<b>lab</b>"
      domains={['data.mylab.org']}
      handleClose={() => {}}
    />,
  ],
  [
    'external token',
    <ExternalTokenEntryForm
      key="token"
      accountName="<b>lab</b>"
      domains={['data.mylab.org']}
      handleClose={() => {}}
    />,
  ],
  [
    'OAuth',
    <OAuthLoginPrompt
      key="oauth"
      accountName="<b>lab</b>"
      loginHost="login.mylab.org"
      domains={['data.mylab.org']}
      openLoginWindow={() => true}
      handleClose={() => {}}
    />,
  ],
])('the %s dialog shows the account name as plain text', (_type, form) => {
  const { getByText } = render(form)
  getByText(/<b>lab<\/b>/)
  getByText('data.mylab.org')
})

test('carries the mark a tour hides by', () => {
  const { container } = render(<CredentialDestination domains={['a.org']} />)
  expect(container.querySelector('[data-login-destination]')).toBeTruthy()
})
