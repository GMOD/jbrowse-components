import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2'

import { dayBefore, dayOf, digest, parseCrash } from './crash.mjs'
import { countCrash, crashesOn, markNew } from './crashStore.mjs'

const ses = new SESv2Client({ maxAttempts: 2 })

export async function count(event) {
  const body = event.isBase64Encoded
    ? Buffer.from(event.body ?? '', 'base64').toString('utf8')
    : event.body
  const crash = parseCrash(body)
  if (!crash) {
    return { statusCode: 400 }
  }
  await countCrash(dayOf(new Date()), crash)
  return { statusCode: 204 }
}

// `event.time` is the scheduled time, the same on every retry
export async function mailDigest(event) {
  const day = dayBefore(new Date(event.time))
  const { crashes, more } = await crashesOn(day)
  if (crashes.length > 0) {
    const { subject, text } = digest(day, await markNew(day, crashes), more)
    await ses.send(
      new SendEmailCommand({
        FromEmailAddress: process.env.FROM_ADDRESS,
        Destination: { ToAddresses: [process.env.TO_ADDRESS] },
        Content: {
          Simple: {
            Subject: { Data: subject, Charset: 'UTF-8' },
            Body: { Text: { Data: text, Charset: 'UTF-8' } },
          },
        },
      }),
    )
  }
}
