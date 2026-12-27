import { loadErrorHint } from './loadErrorHint.ts'

const BAM = 'https://example.org/data/volvox.bam'

const cors =
  'could not be reached: the server is down, or it does not send the CORS headers (Access-Control-Allow-Origin, Access-Control-Expose-Headers: Content-Range) that let this site read it.'

test.each([
  {
    text: `Error: HTTP 404 fetching ${BAM}`,
    hint: `${BAM} was not found (HTTP 404): check the track's file location for a typo or a file that moved.`,
  },
  {
    text: `Error: HTTP 404 fetching ${BAM} bytes 0-65535 (no such file; check the URL, and that the index file sits where the reader expects it alongside the data file)`,
    hint: `${BAM} was not found (HTTP 404): check the track's file location for a typo or a file that moved.`,
  },
  {
    text: `HTTP 404 fetching ${BAM}.bai`,
    hint: `The index ${BAM}.bai was not found (HTTP 404): set the track's index location, or put the index beside the data file.`,
  },
  {
    text: 'HTTP 404 fetching https://example.org/v.vcf.gz.tbi?token=abc',
    hint: "The index https://example.org/v.vcf.gz.tbi?token=abc was not found (HTTP 404): set the track's index location, or put the index beside the data file.",
  },
  {
    text: `Error: Network error fetching ${BAM}.bai (no response at all, so there is no status to report — most often CORS: the server must send Access-Control-Allow-Origin)`,
    hint: `${BAM}.bai ${cors}`,
  },
  {
    text: `Network error fetching ${BAM} bytes 0-65535 (no response at all)`,
    hint: `${BAM} ${cors}`,
  },
  {
    text: `Network error fetching http://example.org/a.bam (a page served over https may not load a file served over http, and the browser blocked this before it left; the file has to be served over https too)`,
    hint: undefined,
  },
  {
    text: `Network error fetching ${BAM} (the browser reports no network connection)`,
    hint: undefined,
  },
  {
    text: `TypeError: Failed to fetch fetching ${BAM}`,
    hint: `${BAM} ${cors}`,
  },
  {
    text: `NetworkError when attempting to fetch resource fetching ${BAM}`,
    hint: `${BAM} ${cors}`,
  },
  {
    text: `Load failed fetching ${BAM}`,
    hint: `${BAM} ${cors}`,
  },
  {
    text: `${BAM} fetch returned status 200, expected 206`,
    hint: `${BAM} sent the whole file instead of the requested bytes: the server must support HTTP Range requests.`,
  },
  {
    text: `HTTP 200 fetching ${BAM} bytes 65536-131071 (the server ignored the Range header and returned the whole file; byte-range support is required for BAM/CRAM/tabix/bigwig files)`,
    hint: `${BAM} sent the whole file instead of the requested bytes: the server must support HTTP Range requests.`,
  },
  {
    text: 'Error: Not a BAI file',
    hint: "The index is not a BAI file: point the track's index location at the .bai made for this data file.",
  },
  {
    text: 'Not a TBI file',
    hint: "The index is not a TBI file: point the track's index location at the .tbi made for this data file.",
  },
  {
    text: 'invalid .crai index file, expected 6 fields per record but got 1',
    hint: "The index is not a CRAI file: point the track's index location at the .crai made for this data file.",
  },
  {
    text: `Error: ${BAM} changed on the server while it was open (1000 bytes when first read, 2000 bytes now), so bytes already read from it cannot be combined with new ones; reload the page, or call clearCacheFor on it, to read the new copy`,
    hint: `${BAM} changed on the server while this page had it open: reload the page to read the new copy.`,
  },
  {
    text: 'Error: invalid bgzf header',
    hint: 'The index does not match the data file: if the files were just replaced on the server, reload the page to read the new copies; otherwise index the data file again, or check that the server does not send it with Content-Encoding: gzip.',
  },
  { text: 'HTTP 500 fetching https://example.org/a.bam', hint: undefined },
  { text: 'HTTP 404 - missing', hint: undefined },
  { text: 'Failed to fetch', hint: undefined },
  {
    text: 'file ("x.bam") was opened from a local disk, in an earlier session or by whoever shared this one, so this page cannot read it. To load it from this computer, choose the file again from track settings',
    hint: undefined,
  },
  { text: 'something else went wrong', hint: undefined },
])('$text', ({ text, hint }) => {
  expect(loadErrorHint(text)).toBe(hint)
})
