/** A token request the provider answered without a token. */
export class TokenRequestError extends Error {
  /** the `error` of RFC 6749 §5.2, such as `invalid_grant` */
  code: string | undefined

  constructor(message: string, code: string | undefined) {
    super(message)
    this.name = 'TokenRequestError'
    this.code = code
  }
}

type TokenAnswer = Partial<
  Record<
    'access_token' | 'refresh_token' | 'error' | 'error_description',
    string
  >
>

/** The answer's string members: some providers send `error` as an object. */
function parseAnswer(text: string): TokenAnswer {
  try {
    return Object.fromEntries(
      Object.entries(JSON.parse(text) as object).filter(
        ([, value]) => typeof value === 'string',
      ),
    )
  } catch {
    return {}
  }
}

/**
 * POST a grant to the token endpoint. Trading the authorization code and
 * trading a refresh token are the same request and the same answer
 * (RFC 6749 §4.1.3, §6), and some providers report a refusal with a 200.
 */
export async function requestToken(
  tokenEndpoint: string,
  params: Record<string, string>,
) {
  const response = await fetch(tokenEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString(),
    // a renewal holds a lock other tabs wait on
    signal: AbortSignal.timeout(30_000),
  })
  const text = await response.text()
  const answer = parseAnswer(text)
  if (response.ok && answer.access_token) {
    return {
      accessToken: answer.access_token,
      refreshToken: answer.refresh_token,
    }
  }
  const reason =
    answer.error_description ??
    answer.error ??
    // not the text of a 200, which could hold a token in a form unread here
    (response.ok ? 'no access_token in the answer' : text)
  throw new TokenRequestError(
    [`HTTP ${response.status}`, 'Failed to obtain token', reason]
      .filter(Boolean)
      .join(' - '),
    answer.error,
  )
}
