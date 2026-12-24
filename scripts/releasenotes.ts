#!/usr/bin/env node
// Print a release's notes for the GitHub release body: summary + changelog,
// minus the frontmatter and Downloads block, or the summary's opening and a
// link to the post when that is over GitHub's limit. Defaults to the newest
// post; `--tag v4.3.1` selects one. release.yml pipes this into `--notes-file`.
import { githubReleaseBody, releaseBlogUrl } from './releaseBlog.ts'
import { loadReleasePost } from './releaseCli.ts'

const { file, tag, body } = loadReleasePost(process.argv.slice(2))

process.stdout.write(
  githubReleaseBody({ tag, body, blogUrl: releaseBlogUrl(file) }),
)
