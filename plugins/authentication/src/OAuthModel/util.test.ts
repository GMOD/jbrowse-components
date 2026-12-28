import { finishOAuthRedirect } from './util.ts'

import type { OAuthRedirectParams } from './util.ts'

function makeParams(
  overrides?: Partial<OAuthRedirectParams>,
): OAuthRedirectParams {
  return {
    expectedState: 'st',
    exchangeAuthorizationCode: async () => 'exchanged-token',
    ...overrides,
  }
}

describe('finishOAuthRedirect', () => {
  it('returns access_token from implicit flow (hash fragment)', async () => {
    const token = await finishOAuthRedirect(
      'http://localhost/auth#access_token=my-token&token_type=bearer&state=st',
      makeParams(),
    )
    expect(token).toBe('my-token')
  })

  it('exchanges code and returns token from authorization code flow', async () => {
    const token = await finishOAuthRedirect(
      'http://localhost/auth?code=auth-code&state=st',
      makeParams({
        exchangeAuthorizationCode: async (code, redirectUri) => {
          expect(code).toBe('auth-code')
          expect(redirectUri).toBe('http://localhost/auth')
          return 'code-exchanged-token'
        },
      }),
    )
    expect(token).toBe('code-exchanged-token')
  })

  // rewriting the '#' into a '?' gave the URL two of them, and the whole
  // fragment then parsed as one value of the last query parameter
  it('reads the fragment even when the redirect also carries a query', async () => {
    const token = await finishOAuthRedirect(
      'http://localhost/auth?session=abc#access_token=my-token&state=s',
      makeParams({ expectedState: 's' }),
    )
    expect(token).toBe('my-token')
  })

  it('throws on state mismatch', async () => {
    await expect(
      finishOAuthRedirect(
        'http://localhost/auth?code=abc&state=wrong',
        makeParams({ expectedState: 'expected' }),
      ),
    ).rejects.toThrow('OAuth state mismatch')
  })

  it('passes state check when state matches', async () => {
    const token = await finishOAuthRedirect(
      'http://localhost/auth?code=abc&state=correct',
      makeParams({ expectedState: 'correct' }),
    )
    expect(token).toBe('exchanged-token')
  })

  it('throws "OAuth flow was cancelled" for access_denied error', async () => {
    await expect(
      finishOAuthRedirect(
        'http://localhost/auth?error=access_denied&state=st',
        makeParams(),
      ),
    ).rejects.toThrow('OAuth flow was cancelled')
  })

  it('throws "OAuth flow error: X" for other errors', async () => {
    await expect(
      finishOAuthRedirect(
        'http://localhost/auth?error=server_error&state=st',
        makeParams(),
      ),
    ).rejects.toThrow('OAuth flow error: server_error')
  })

  it('throws when the redirect has no token, code, or error', async () => {
    await expect(
      finishOAuthRedirect('http://localhost/auth?state=st', makeParams()),
    ).rejects.toThrow('the login page returned no token')
  })
})
