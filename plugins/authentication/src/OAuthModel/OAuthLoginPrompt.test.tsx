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

test('says where the login is sent before and after the window opens', () => {
  const { getByText } = render(
    <OAuthLoginPrompt
      accountName="My lab server"
      loginHost="login.mylab.org"
      domains={['data.mylab.org']}
      tokenHost="token.mylab.org"
      openLoginWindow={() => true}
      handleClose={() => {}}
    />,
  )
  getByText('token.mylab.org')
  getByText('data.mylab.org')
  fireEvent.click(getByText('Log in'))
  getByText('token.mylab.org')
  getByText('data.mylab.org')
})
