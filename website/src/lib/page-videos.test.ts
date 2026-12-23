import { pageVideos } from './page-videos.ts'

test('a page with only a tour is live and has no video', () => {
  expect(
    pageVideos(
      'text\n\n<Tour name="soybean/sort_by_copy_number" caption="Sort." />\n',
    ),
  ).toEqual({ video: false, liveTour: true })
})

test('a page with a clip has a video, live when the app can play its route', () => {
  expect(
    pageVideos('<Video src="/media/ui/highlight_region.mp4" caption="A." />'),
  ).toEqual({ video: true, liveTour: true })
  expect(
    pageVideos('<Video src="/media/synteny/dotplot_box_launch.mp4" caption="A." />'),
  ).toEqual({ video: true, liveTour: false })
  expect(pageVideos('text')).toEqual({ video: false, liveTour: false })
})
