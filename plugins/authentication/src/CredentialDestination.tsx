import { Typography } from '@mui/material'
import { observer } from 'mobx-react'

export const CredentialDestination = observer(function CredentialDestination({
  label = 'Sent to',
  domains,
  tokenHost,
}: {
  label?: string
  domains: readonly string[]
  /** where an OAuth login is traded for a token, if not at the login page */
  tokenHost?: string
}) {
  const destinations = new Set(domains.length ? domains : ['this site'])
  if (tokenHost) {
    destinations.add(tokenHost)
  }
  return (
    <Typography variant="body2" color="textSecondary">
      {label} {[...destinations].join(', ')}
    </Typography>
  )
})
