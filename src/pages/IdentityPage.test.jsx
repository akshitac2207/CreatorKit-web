import { describe, expect, test } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { callsTo, fullUser, jsonResponse, mockRoutes, renderApp } from '../test/utils.jsx'

const auth = { token: 'tok', user: fullUser }
const empty = { about: '', audience: '', pillars: [], neverPost: [], city: '', updatedAt: null }
const local = {
  city: 'Hyderabad',
  trends: ['కిరణ్ అబ్బవరం'],
  trendSource: 'Google Trends, Telangana',
  places: ['Golconda Fort'],
  dates: ['26 Jan: Republic Day'],
}

function setup(identity = empty) {
  let saved = identity
  return mockRoutes([
    ['GET', '/api/profile/identity', () => jsonResponse(200, { identity: saved })],
    ['GET', '/api/profile/local', () => jsonResponse(200, { local: saved.city ? local : null })],
    ['PUT', '/api/profile/identity', (_url, body) => jsonResponse(200, { identity: (saved = { ...empty, ...body }) })],
  ])
}

describe('IdentityPage', () => {
  test('saves topics one per line and then shows what the next plan will know', async () => {
    const fetch = setup()
    renderApp('/settings/identity', { auth })
    fireEvent.change(await screen.findByLabelText('Your topics'), { target: { value: 'Steps\n\n steps \nTips' } })
    fireEvent.change(screen.getByLabelText('Your city'), { target: { value: 'hyderabad' } })
    expect(screen.queryByText('Golconda Fort')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Save identity' }))

    expect(await screen.findByText('Golconda Fort')).toBeTruthy()
    expect(screen.getByText('కిరణ్ అబ్బవరం')).toBeTruthy()
    expect(screen.getByText(/Source: Google Trends, Telangana/)).toBeTruthy()
    const body = JSON.parse(callsTo(fetch, 'PUT', '/api/profile/identity')[0][1].body)
    expect(body).toEqual({ about: '', audience: '', pillars: ['Steps', 'Tips'], neverPost: [], city: 'hyderabad' })
  })

  test('refuses too many topics before sending anything', async () => {
    const fetch = setup()
    renderApp('/settings/identity', { auth })
    fireEvent.change(await screen.findByLabelText('Your topics'), { target: { value: '1\n2\n3\n4\n5\n6' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save identity' }))
    expect(screen.getByRole('alert').textContent).toBe('Use at most 5 topics.')
    expect(callsTo(fetch, 'PUT', '/api/profile/identity')).toHaveLength(0)
  })
})
