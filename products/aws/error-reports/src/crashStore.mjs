import {
  DynamoDBClient,
  QueryCommand,
  UpdateItemCommand,
} from '@aws-sdk/client-dynamodb'

import { signature } from './crash.mjs'

const TableName = process.env.TABLE_NAME
const db = new DynamoDBClient({ maxAttempts: 3 })
const daySeconds = 24 * 60 * 60
const maxRead = 1000
const maxVersions = 20

const expiry = days => ({
  N: String(Math.floor(Date.now() / 1000) + days * daySeconds),
})

// DynamoDB refuses a long list of words as bare attribute names
const names = (...attributes) =>
  Object.fromEntries(attributes.map(name => [`#${name}`, name]))

function countUpdate(day, crash, withVersion) {
  const { source, message, stack, version, electron } = crash
  return new UpdateItemCommand({
    TableName,
    Key: { day: { S: day }, signature: { S: signature(crash) } },
    UpdateExpression:
      `ADD #hits :one, #desktop :desktop${withVersion ? ', #versions :versions' : ''} ` +
      'SET #message = if_not_exists(#message, :message), ' +
      '#stack = if_not_exists(#stack, :stack), ' +
      '#origin = if_not_exists(#origin, :origin), #expires = :expires',
    ConditionExpression: withVersion
      ? 'attribute_not_exists(#versions) OR contains(#versions, :version) OR size(#versions) < :max'
      : undefined,
    ExpressionAttributeNames: names(
      'hits',
      'desktop',
      'message',
      'stack',
      'origin',
      'expires',
      ...(withVersion ? ['versions'] : []),
    ),
    ExpressionAttributeValues: {
      ':one': { N: '1' },
      ':desktop': { N: electron ? '1' : '0' },
      ':message': { S: message },
      ':stack': { S: stack },
      ':origin': { S: source },
      ':expires': expiry(90),
      ...(withVersion
        ? {
            ':versions': { SS: [version] },
            ':version': { S: version },
            ':max': { N: String(maxVersions) },
          }
        : {}),
    },
  })
}

// A row names at most `maxVersions` versions, since a write is billed by the
// size of its row and anyone can post one
export async function countCrash(day, crash) {
  try {
    await db.send(countUpdate(day, crash, true))
  } catch (error) {
    if (error.name !== 'ConditionalCheckFailedException') {
      throw error
    }
    await db.send(countUpdate(day, crash, false))
  }
}

export async function crashesOn(day) {
  const items = []
  let ExclusiveStartKey
  do {
    const page = await db.send(
      new QueryCommand({
        TableName,
        KeyConditionExpression: '#day = :day',
        ExpressionAttributeNames: names('day'),
        ExpressionAttributeValues: { ':day': { S: day } },
        ExclusiveStartKey,
      }),
    )
    items.push(...page.Items)
    ExclusiveStartKey = page.LastEvaluatedKey
  } while (ExclusiveStartKey && items.length < maxRead)
  return {
    more: ExclusiveStartKey !== undefined,
    crashes: items.map(item => ({
      signature: item.signature.S,
      count: Number(item.hits.N),
      desktop: Number(item.desktop.N),
      versions: item.versions.SS,
      message: item.message.S,
      stack: item.stack.S,
      source: item.origin.S,
    })),
  }
}

// Records the first day each crash was mailed and answers that day, so a
// digest that is retried still calls the same crashes new. A year without the
// crash forgets it.
async function firstSeen(day, id) {
  const { Attributes } = await db.send(
    new UpdateItemCommand({
      TableName,
      Key: { day: { S: 'first-seen' }, signature: { S: id } },
      UpdateExpression:
        'SET #firstDay = if_not_exists(#firstDay, :day), #expires = :expires',
      ExpressionAttributeNames: names('firstDay', 'expires'),
      ExpressionAttributeValues: {
        ':day': { S: day },
        ':expires': expiry(365),
      },
      ReturnValues: 'ALL_NEW',
    }),
  )
  return Attributes.firstDay.S
}

export async function markNew(day, crashes) {
  const marked = []
  for (let i = 0; i < crashes.length; i += 25) {
    marked.push(
      ...(await Promise.all(
        crashes.slice(i, i + 25).map(async crash => ({
          ...crash,
          isNew: (await firstSeen(day, crash.signature)) === day,
        })),
      )),
    )
  }
  return marked
}
