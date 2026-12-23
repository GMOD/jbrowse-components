import { videoSpecName } from './figure-live-links.ts'
import { videoLiveRefs, videoTours } from './liveLinks.generated.ts'

const named = (markdown: string, re: RegExp) =>
  [...markdown.matchAll(re)].map(match => match[1] ?? '')

export function pageVideos(markdown: string) {
  const clips = named(markdown, /<Video\s[^\n]*?src="([^"]+)"/g).map(
    src => videoSpecName(src) ?? '',
  )
  const tours = named(markdown, /<Tour\s[^\n]*?name="([^"]+)"/g)
  return {
    video: clips.length > 0,
    liveTour: [...clips, ...tours].some(
      name => name in videoTours && name in videoLiveRefs,
    ),
  }
}
