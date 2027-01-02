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

export const CredentialDestination = observer(function CredentialDestination({
  domains,
  tokenHost,
}: {
  domains: readonly string[]
  /** where an OAuth login is traded for a token, if not at the login page */
  tokenHost?: string
}) {
  const destinations = new Set([
    ...(tokenHost ? [tokenHost] : []),
    ...(domains.length ? domains.map(describeDomain) : ['this site']),
  ])
  return (
    <Typography
      component="div"
      variant="body2"
      color="textSecondary"
      sx={{ overflowWrap: 'anywhere' }}
    >
      Your login is sent to:
      {[...destinations].map(destination => (
        <div key={destination}>
          <bdi>{destination}</bdi>
        </div>
      ))}
    </Typography>
  )
})
