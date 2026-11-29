import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { FirehoseClient, PutRecordCommand } from '@aws-sdk/client-firehose'
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb'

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
const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient(clientConfig))

const streams = { jb1: process.env.JB1_STREAM, jb2: process.env.JB2_STREAM }
const tables = { jb1: 'JB1_Analytics_Events', jb2: 'JB2_Analytics_Events' }
const writeDynamo = process.env.WRITE_DYNAMO === 'true'

export async function handler(event) {
  if (event.httpMethod !== 'GET') {
    return errorResponse(`Unsupported method "${event.httpMethod}"`)
  }
  const { product, stats } = buildStats(event)

  const writes = [
    firehose.send(
      new PutRecordCommand({
        DeliveryStreamName: streams[product],
        Record: { Data: Buffer.from(`${JSON.stringify(stats)}\n`) },
      }),
    ),
  ]
  if (writeDynamo) {
    writes.push(
      dynamo.send(new PutCommand({ TableName: tables[product], Item: stats })),
    )
  }

  const failures = (await Promise.allSettled(writes)).filter(
    result => result.status === 'rejected',
  )
  for (const failure of failures) {
    console.error(failure.reason)
  }
  return failures.length === writes.length
    ? errorResponse(failures[0].reason.message)
    : pingResponse(product)
}
