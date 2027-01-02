import { Typography } from '@mui/material'
import { observer } from 'mobx-react'

/** A `domains` entry, and what else `uriMatchesDomains` takes it to cover. */
function describeDomain(domain: string) {
  if (/^https?:\/\/?$/.test(domain)) {
    return `any address starting with ${domain}`
  }
  const name = domain.replace(/^\./, '')
  return /^[^./[\]:]+\.?(:\d+)?$/.test(name)
    ? `${name}, and any address ending in .${name}`
    : domain
}

/**
 * False only for an entry `uriMatchesDomains` never matches: it compares with a
 * parsed URL, which is printable ASCII, after lowercasing a host, and one
 * letter outside ASCII, the Kelvin sign, lowercases into it.
 */
function canMatch(domain: string) {
  return domain !== '.' && /^[!-~]+$/.test(domain.toLowerCase())
}

export const CredentialDestination = observer(function CredentialDestination({
  domains,
  tokenHost,
}: {
  domains: readonly string[]
  /** where an OAuth login is traded for a token, if not at the login page */
  tokenHost?: string
}) {
  const destinations = [
    ...new Set([
      ...(tokenHost ? [tokenHost] : []),
      ...(domains.length
        ? domains.filter(canMatch).map(describeDomain)
        : ['this site']),
    ]),
  ]
  return (
    <Typography
      component="div"
      // a tour hides while one is up, so nothing covers where the login goes
      data-login-destination=""
      sx={{ mt: 1, overflowWrap: 'anywhere' }}
    >
      {destinations.length
        ? 'Your login is sent to:'
        : "None of this account's domains is a web address, so your login is sent to none of them."}
      {destinations.map(destination => (
        <div key={destination}>
          <bdi>{destination}</bdi>
        </div>
      ))}
    </Typography>
  )
})
