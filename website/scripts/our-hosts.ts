// Ours, or not a fetch at all. Matched against `host/first-path-segment`, not
// the bare host, because a handful of specs address our own bucket path-style
// as `s3.amazonaws.com/jbrowse.org/...`; on the host alone those read as a
// third-party dependency on AWS, which they are not. (They are worth repointing
// at jbrowse.org anyway — path-style bypasses the CloudFront distribution — but
// that is a spec change, not this list's business.)
const OURS = [
  // subdomains too, matching check-external-links.ts's OUR_HOST: the
  // genomes_basics figures capture genomes.jbrowse.org's own catalog pages, and
  // that site is ours (~/src/jb2hubs) rather than a server we depend on
  /(^|\.)jbrowse\.org(\/|$)/,
  /^s3\.amazonaws\.com\/jbrowse\.org(\/|$)/,
  /^localhost(\/|$)/,
  /^127\.0\.0\.1(\/|$)/,
  /^example\.com(\/|$)/,
  /^google\.com(\/|$)/,
]

// The host of a server we do not run, given a URL's host and its path; undefined
// for one of ours.
export function thirdPartyHost(host: string, pathname = '') {
  const hostAndFirstSegment = host + pathname.split('/').slice(0, 2).join('/')
  return OURS.some(re => re.test(hostAndFirstSegment)) ? undefined : host
}
