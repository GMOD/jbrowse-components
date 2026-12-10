import { videoSpecName } from './figure-live-links.ts'
import { videoLiveRefs, videoTours } from './liveLinks.generated.ts'

export function pageVideos(markdown: string) {
  const names = [...markdown.matchAll(/<Video\s[^\n]*?src="([^"]+)"/g)].map(
    match => videoSpecName(match[1] ?? '') ?? '',
  )
  return {
    video: names.length > 0,
    liveTour: names.some(name => name in videoTours && name in videoLiveRefs),
  }
}
