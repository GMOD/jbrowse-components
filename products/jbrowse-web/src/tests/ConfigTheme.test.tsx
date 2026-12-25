import {
  createView,
  doBeforeEach,
  setup,
  volvoxConfigWithTracks,
} from './util.tsx'

setup()

beforeEach(() => {
  doBeforeEach()
})

test("a config's theme cannot change which elements the app renders", async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {})
  const config = volvoxConfigWithTracks(['volvox_microarray'])
  await createView({
    ...config,
    configuration: {
      ...config.configuration,
      theme: {
        components: { MuiSvgIcon: { defaultProps: { component: 'iframe' } } },
      },
    },
  })

  expect(document.querySelector('svg.MuiSvgIcon-root')).toBeTruthy()
  expect(document.querySelector('iframe')).toBeNull()
}, 60000)
