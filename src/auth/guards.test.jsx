import { describe, expect, test } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { STORAGE_KEY } from './storage.js'
import { fullUser, newUser, renderApp } from '../test/utils.jsx'

describe('route guards', () => {
  test('a signed-out user is sent from onboarding to login', () => {
    renderApp('/onboarding')
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeTruthy()
  })

  test('corrupt stored auth counts as signed out', () => {
    localStorage.setItem(STORAGE_KEY, '{not json')
    renderApp('/home')
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeTruthy()
  })

  test('a signed-in user visiting /login goes to their next step', () => {
    renderApp('/login', { auth: { token: 'tok', user: newUser } })
    expect(screen.getByRole('heading', { name: 'Tell us about your content' })).toBeTruthy()
  })

  test('unknown paths redirect based on the session', () => {
    renderApp('/nope', { auth: { token: 'tok', user: fullUser } })
    expect(screen.getByRole('heading', { name: "You're all set" })).toBeTruthy()
  })

  test('log out clears the session', () => {
    renderApp('/home', { auth: { token: 'tok', user: fullUser } })
    fireEvent.click(screen.getByRole('button', { name: 'Log out' }))

    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeTruthy()
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })
})
