import { observer } from 'mobx-react'

import ExternalLink from './ExternalLink.tsx'

/**
 * The line About and the embedded version dialog both credit, with the year
 * the page is read in rather than a literal that goes stale each January.
 * Read at render, so a test's fake clock reaches it.
 */
export function jbrowseCopyright() {
  return `© 2019-${new Date().getFullYear()} The Evolutionary Software Foundation`
}

/**
 * Where to ask a question, report a bug or read the docs: the list Help and
 * the embedded version dialog both show. The docs site reads `v` to offer the
 * docs of an older major.
 */
const HelpLinks = observer(function HelpLinks({
  version,
}: {
  version?: string
}) {
  const query = version ? `?v=${version}` : ''
  return (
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
        <ExternalLink href={`https://jbrowse.org/jb2/docs/user_guide/${query}`}>
          User guide
        </ExternalLink>
      </li>
      <li>
        <ExternalLink href={`https://jbrowse.org/jb2/docs/${query}`}>
          Documentation
        </ExternalLink>
      </li>
    </ul>
  )
})

export default HelpLinks
