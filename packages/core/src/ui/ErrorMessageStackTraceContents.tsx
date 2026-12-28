import { useState } from 'react'

import { Button, TextField, Typography } from '@mui/material'
import { observer } from 'mobx-react'

import { makeStyles } from '../util/tss-react/index.ts'
import ControlRow from './ControlRow.tsx'
import ExternalLink from './ExternalLink.tsx'
import { ERROR_REPORT_EMAIL, sendErrorReport } from './errorReportEmail.ts'
import { alpha } from './palette.ts'

const useStyles = makeStyles()(theme => ({
  pre: {
    background: alpha(theme.palette.error.main, 0.2),
    border: `1px solid ${theme.palette.divider}`,
    overflow: 'auto',
    margin: 0,
    maxHeight: 300,
  },
  stack: {
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(2),
    marginBlock: theme.spacing(1),
  },
  email: {
    flexGrow: 1,
    maxWidth: 360,
  },
}))

const MAX_LINK_BODY = 6000
const MAX_LINK_TEXT = 4500

function takeEncoded(chars: string[], encodedLength: number) {
  let used = 0
  const end = chars.findIndex(char => {
    used += encodeURIComponent(char).length
    return used > encodedLength
  })
  return end === -1 ? chars : chars.slice(0, end)
}

function cutMiddleForLink(text: string, encodedLength: number) {
  if (encodeURIComponent(text).length <= encodedLength) {
    return text
  }
  const chars = Array.from(text)
  const head = takeEncoded(chars, encodedLength * 0.5)
  const tail = takeEncoded(chars.toReversed(), encodedLength * 0.5).toReversed()
  return `${head.join('')}\n[... cut to fit in this link ...]\n${tail.join('')}`
}

function supportingData(extra: unknown) {
  return extra ? `supporting data: ${JSON.stringify(extra, null, 2)}` : ''
}

export function withSupportingData(text: string, extra: unknown) {
  return [text, supportingData(extra)].filter(Boolean).join('\n')
}

type SendState = 'idle' | 'sending' | 'sent' | 'failed'

const ErrorMessageStackTraceContents = observer(
  function ErrorMessageStackTraceContents({
    text,
    extra,
  }: {
    text: string
    extra?: unknown
  }) {
    const { classes } = useStyles()
    const [comment, setComment] = useState('')
    const [email, setEmail] = useState('')
    const [sendState, setSendState] = useState<SendState>('idle')
    const extraStr = supportingData(extra)
    const displayText = withSupportingData(text, extra)
    const linkText = cutMiddleForLink(
      text.replace(/^(URL: .{300}).+$/m, '$1...'),
      MAX_LINK_TEXT,
    )
    const linkExtra = cutMiddleForLink(
      extraStr,
      MAX_LINK_BODY - encodeURIComponent(linkText).length,
    )
    const issueBody = encodeURIComponent(
      `I got this error from JBrowse, here is the stack trace:\n\n\`\`\`\n${linkText}\n\`\`\`\n${linkExtra}\n`,
    )
    const githubLink = `https://github.com/GMOD/jbrowse-components/issues/new?labels=bug&title=JBrowse+issue&body=${issueBody}`
    const emailLink = `mailto:${ERROR_REPORT_EMAIL}?subject=JBrowse%202%20error&body=${issueBody}`
    const emailAddressLink = (
      <ExternalLink href={emailLink}>{ERROR_REPORT_EMAIL}</ExternalLink>
    )

    return (
      <div className={classes.stack}>
        <pre className={classes.pre} data-testid="error-report-text">
          {displayText}
        </pre>
        <TextField
          label="What were you doing when this happened? (optional)"
          multiline
          minRows={2}
          value={comment}
          onChange={event => {
            setComment(event.target.value)
          }}
        />
        <ControlRow>
          <TextField
            className={classes.email}
            label="Your email, for a reply (optional)"
            type="email"
            value={email}
            onChange={event => {
              setEmail(event.target.value)
            }}
          />
          <Button
            variant="contained"
            color="primary"
            disabled={sendState === 'sending' || sendState === 'sent'}
            onClick={async () => {
              setSendState('sending')
              try {
                await sendErrorReport({ report: displayText, comment, email })
                setSendState('sent')
              } catch (e) {
                console.error(e)
                setSendState('failed')
              }
            }}
          >
            {sendState === 'sending'
              ? 'Sending...'
              : sendState === 'sent'
                ? 'Sent'
                : 'Send report'}
          </Button>
        </ControlRow>
        {sendState === 'sent' ? (
          <Typography>Thank you. The JBrowse team has your report.</Typography>
        ) : sendState === 'failed' ? (
          <Typography color="error">
            The report could not be sent. Please email it to {emailAddressLink}{' '}
            instead.
          </Typography>
        ) : (
          <Typography variant="body2">
            Reports are anonymous, so we can't reply unless you add your email.
            You can also email {emailAddressLink} or post an issue on{' '}
            <ExternalLink href={githubLink}>GitHub</ExternalLink>.
          </Typography>
        )}
      </div>
    )
  },
)

export default ErrorMessageStackTraceContents
