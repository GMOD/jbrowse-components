import { FirehoseClient, PutRecordCommand } from '@aws-sdk/client-firehose'

import { buildStats, errorResponse, pingResponse } from './stats.mjs'

// Two attempts of at most 1s connect plus 2s response stay well inside the
// Lambda's 10s timeout
const clientConfig = {
  maxAttempts: 2,
  requestHandler: {
    connectionTimeout: 1000,
    requestTimeout: 2000,
    throwOnRequestTimeout: true,
  },
}
const firehose = new FirehoseClient(clientConfig)

const streams = { jb1: process.env.JB1_STREAM, jb2: process.env.JB2_STREAM }

export async function handler(event) {
  if (event.httpMethod !== 'GET') {
    return errorResponse(`Unsupported method "${event.httpMethod}"`)
  }
  const { product, stats } = buildStats(event)

  try {
    await firehose.send(
      new PutRecordCommand({
        DeliveryStreamName: streams[product],
        Record: { Data: Buffer.from(`${JSON.stringify(stats)}\n`) },
      }),
    )
  } catch (error) {
    // A 502, not the 400 of a bad request, so a Firehose outage shows on the
    // API's 5xx metric and its alarm: the event is lost
    console.error(error)
    return errorResponse(error.message, 502)
  }
  return pingResponse(product)
}
