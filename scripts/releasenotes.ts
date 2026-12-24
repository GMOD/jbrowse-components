#!/usr/bin/env node
// Print the GitHub release body: the post's opening and a link to the rest.
// Defaults to the newest post; `--tag v4.3.1` selects one. release.yml pipes
// this into `--notes-file`.
import {
  githubReleaseBody,
  releaseBlogUrl,
  releaseSummary,
} from './releaseBlog.ts'
import { loadReleasePost } from './releaseCli.ts'

const { file, tag, body } = loadReleasePost(process.argv.slice(2))

process.stdout.write(
  githubReleaseBody({
    tag,
    notes: releaseSummary(body),
    blogUrl: releaseBlogUrl(file),
  }),
)
