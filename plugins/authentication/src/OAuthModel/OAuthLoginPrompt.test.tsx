import { fireEvent, render } from '@testing-library/react'

import { OAuthLoginPrompt } from './OAuthLoginPrompt.tsx'

test('waits once the login window opens, and says when the browser blocks it', () => {
  const openLoginWindow = jest.fn(() => false)
  const { getByText, queryByText } = render(
    <OAuthLoginPrompt
      accountName="My lab server"
      loginHost="login.mylab.org"
      domains={['data.mylab.org']}
      openLoginWindow={openLoginWindow}
      handleClose={() => {}}
    />,
  )
  fireEvent.click(getByText('Log in'))
  getByText(/browser blocked the login window/)

  openLoginWindow.mockReturnValue(true)
  fireEvent.click(getByText('Log in'))
  getByText(/Waiting for you to log in at login.mylab.org/)
  expect(queryByText(/browser blocked/)).toBeNull()

  fireEvent.click(getByText('Open again'))
  expect(openLoginWindow).toHaveBeenCalledTimes(3)
})

test('a click back on the page keeps the login, and Cancel ends it', () => {
  const handleClose = jest.fn()
  const { getByText, baseElement } = render(
    <OAuthLoginPrompt
      accountName="My lab server"
      loginHost="login.mylab.org"
      domains={['data.mylab.org']}
      openLoginWindow={() => true}
      handleClose={handleClose}
    />,
  )
  fireEvent.click(baseElement.querySelector('.MuiDialog-container')!)
  expect(handleClose).not.toHaveBeenCalled()
  fireEvent.click(getByText('Cancel'))
  expect(handleClose).toHaveBeenCalledTimes(1)
})

test.each([
  [
    ['data.mylab.org', 'files.mylab.org'],
    undefined,
    'data.mylab.org, files.mylab.org',
  ],
  [['data.mylab.org'], 'token.mylab.org', 'data.mylab.org, token.mylab.org'],
  [['api.mylab.org'], 'api.mylab.org', 'api.mylab.org'],
  [[], undefined, 'this site'],
  [[], 'token.mylab.org', 'this site, token.mylab.org'],
])(
  'an account with domains %j and token host %s says the login is sent to %s',
  (domains, tokenHost, destinations) => {
    const { getByText } = render(
      <OAuthLoginPrompt
        accountName="My lab server"
        loginHost="login.mylab.org"
        domains={domains}
        tokenHost={tokenHost}
        openLoginWindow={() => true}
        handleClose={() => {}}
      />,
    )
    getByText(`The login is sent to ${destinations}`)
    fireEvent.click(getByText('Log in'))
    getByText(`The login is sent to ${destinations}`)
  },
)
