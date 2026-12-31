import { HelpLinks, InfoDialog, jbrowseCopyright } from '@jbrowse/core/ui'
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
        <Typography>JBrowse is a GMOD project {jbrowseCopyright()}</Typography>
        <Typography>
          Here are some resources and documentation. Please report the version
          number above when asking questions. Thanks!
        </Typography>
        <HelpLinks version={version} />
      </div>
    </InfoDialog>
  )
})

export default AboutDialog
