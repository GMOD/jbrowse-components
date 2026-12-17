import { ExternalLink, InfoDialog } from '@jbrowse/core/ui'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { Typography } from '@mui/material'
import { observer } from 'mobx-react'

const useStyles = makeStyles()({
  content: {
    minWidth: 800,
  },
})

const AboutDialog = observer(function AboutDialog({
  open,
  version,
  onClose,
}: {
  open: boolean
  version: string
  onClose: () => void
}) {
  const { classes } = useStyles()
  return (
    <InfoDialog
      open={open}
      onClose={onClose}
      maxWidth="xl"
      title={`JBrowse v${version}`}
    >
      <div className={classes.content}>
        <Typography>
          JBrowse is a GMOD project © 2019-2026, The Evolutionary Software
          Foundation
        </Typography>
        <Typography>
          Here are some resources and documentation. Please report the version
          number above when asking questions. Thanks!
        </Typography>
        <ul>
          <li>
            <ExternalLink href="https://github.com/GMOD/jbrowse-components/discussions">
              Question & answer forum
            </ExternalLink>
          </li>
          <li>
            <ExternalLink href="https://github.com/GMOD/jbrowse-components/issues/new/choose">
              Report a bug
            </ExternalLink>
          </li>
          <li>
            <ExternalLink href="https://jbrowse.org/jb2/docs/user_guide">
              User guide
            </ExternalLink>
          </li>
          <li>
            <ExternalLink href="https://jbrowse.org/jb2/docs/">
              Documentation
            </ExternalLink>
          </li>
        </ul>
      </div>
    </InfoDialog>
  )
})

export default AboutDialog
