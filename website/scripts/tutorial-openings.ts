// What `check-tutorial-openings` asserts of one tutorial's text: the opening,
// everything above the first `##`, shows the page's finished figure or video.
export function openingShowsResult(text: string) {
  const body = text.replace(/^---\n[\s\S]*?\n---\n/, '')
  const firstSection = body.search(/^## /m)
  const opening = firstSection === -1 ? body : body.slice(0, firstSection)
  return /<(?:Figure|Video)\b/.test(opening)
}
