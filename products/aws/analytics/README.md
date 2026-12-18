# JBrowse analytics

The `jbrowse-analytics` Lambda behind `analytics.jbrowse.org/api/v1` records one
event per JBrowse 1 or JBrowse 2 usage ping. `index.mjs` is its source.

The Lambda sends each event to a Firehose delivery stream, and Firehose writes
gzipped newline-delimited JSON to a private, versioned S3 bucket about every 15
minutes:

```
s3://jbrowse-analytics-<account>/events/jb2/2026/10/08/*.json.gz
s3://jbrowse-analytics-<account>/events/jb1/2026/10/08/*.json.gz
```

The date in the path is the UTC arrival time. Each line holds the ping's
parameters plus the client address, user agent and referring page. The referer
keeps only its path: its query string and fragment are dropped, since a query
can carry a config URL or a share link's password (events before 2026-12-18
still hold them). Records
Firehose cannot deliver go under `errors/`, and delivery errors are logged to
the `/aws/kinesisfirehose/jbrowse-analytics` log group.

`template.yaml` creates the bucket, the two streams and the policy that lets the
Lambda write to them. The Lambda and the HTTP API in front of it
(`jbrowse-analytics-http`, routes `GET /api/v1` and `GET /jbrowse-analytics`,
payload format 1.0) stay outside the stack, so the endpoint released JBrowse
versions call does not change. The custom domain moved to that HTTP API from
the older REST API on 2026-12-18.

## Deploy

Needs the AWS CLI and `zip`.

```bash
./deploy.sh
```

## History before Firehose

The events used to live in the `JB1_Analytics_Events` and `JB2_Analytics_Events`
DynamoDB tables, deleted 2026-12-18. Their full exports from that day are under
`s3://jbrowse-analytics-<account>/dynamodb/`.

`parquet/<product>/history/` holds every event older than the product's first
Firehose record (jb1 2026-11-04T01:19:35.967Z, jb2 01:19:36.492Z), one directory
per export, disjoint by timestamp, each event once. Firehose holds everything
from there on, except 15 events (1 jb1, 14 jb2) whose Firehose write failed
while DynamoDB still had a copy: those are in `parquet/<product>/extra/`.

`timestamp` was the tables' only key, so DynamoDB kept one event per millisecond
and lost about 0.1% of them. Firehose keeps all of them: do not deduplicate its
events on `timestamp`.
