import configSchema from './configSchema.ts'
import stateModelFactory from './model.tsx'

function getToken(authEndpoint: string) {
  const account = stateModelFactory(configSchema).create({
    type: 'OAuthInternetAccount',
    configuration: {
      type: 'OAuthInternetAccount',
      internetAccountId: 'testOAuth',
      clientId: 'id',
      authEndpoint,
    },
  })
  return new Promise<string>((resolve, reject) => {
    account.getTokenFromUser(resolve, reject)
  })
}

beforeEach(() => {
  localStorage.clear()
  window.open = jest.fn()
})

test.each(['javascript:void(0)//', 'data:text/html,hi', 'file:///tmp/a.html'])(
  'a login window does not open %s',
  async endpoint => {
    await expect(getToken(endpoint)).rejects.toThrow('no http(s) authEndpoint')
    expect(window.open).not.toHaveBeenCalled()
  },
)

test('a login window opens an https endpoint', async () => {
  void getToken('https://provider.example.com/authorize')
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(window.open).toHaveBeenCalledTimes(1)
})
