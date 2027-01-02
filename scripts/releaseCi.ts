import { execFileSync } from 'node:child_process'

import { REPO } from './releaseBlog.ts'

export interface CiJob {
  id: string
  name: string
  conclusion: string
}

// GitHub cancels a job no runner took within 15 minutes and fails its run, which
// says nothing about the code. Read off the annotation, because a queued job
// that someone cancels also ends `cancelled` with no steps.
function neverGotRunner({ id, conclusion }: CiJob) {
  return (
    conclusion === 'cancelled' &&
    execFileSync(
      'gh',
      [
        'api',
        `repos/${REPO}/check-runs/${id}/annotations`,
        '--jq',
        'any(.[]; .message | contains("not acquired by Runner"))',
      ],
      { encoding: 'utf8' },
    ).trim() === 'true'
  )
}

const isRed = ({ conclusion }: CiJob) =>
  !['success', 'skipped', 'neutral', ''].includes(conclusion)

/** The jobs that failed, less those that never got a runner, which it names. */
export function failedJobs(jobs: CiJob[], missedRunner = neverGotRunner) {
  return jobs.filter(isRed).filter(job => {
    const missed = missedRunner(job)
    if (missed) {
      console.warn(`  ! ${job.name} never got a runner, so it did not run`)
    }
    return !missed
  })
}

/** Whether a failed run failed for nothing but jobs that never got a runner. */
export function onlyMissedRunners(
  jobs: CiJob[],
  missedRunner = neverGotRunner,
) {
  return jobs.some(isRed) && failedJobs(jobs, missedRunner).length === 0
}

/**
 * The pre-push hook's autofix directly on top of `sha`, out of a `git log` in
 * `%H %P\t%s`. Any other commit there is someone else's work.
 */
export function autofixOf(sha: string, log: string) {
  return log
    .split('\n')
    .find(line => {
      const [commits = '', subject = ''] = line.split('\t')
      return (
        commits.split(' ').slice(1).join(' ') === sha &&
        subject.startsWith('chore: pre-push autofix')
      )
    })
    ?.split(' ')[0]
}
