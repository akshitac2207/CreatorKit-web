import { beforeEach, describe, expect, test, vi } from 'vitest'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { STORAGE_KEY } from '../auth/storage.js'
import { callsTo, fullUser, jsonResponse, mockRoutes, renderApp } from '../test/utils.jsx'

const auth = { token: 'tok', user: fullUser }
const exported = { account: { email: 'creator@example.com' }, calendar: [{ id: 'c1' }] }

const readBlob = (blob) =>
  new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.readAsText(blob)
  })

function setup(routes = []) {
  return mockRoutes([
    ['GET', '/api/calendar/due', () => jsonResponse(200, { entries: [] })],
    ...routes,
  ])
}

function fillDelete({ password = 'correct-horse', phrase = 'DELETE MY DATA' } = {}) {
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } })
  fireEvent.change(screen.getByLabelText(/To confirm, type/), { target: { value: phrase } })
  fireEvent.click(screen.getByRole('button', { name: 'Delete my data' }))
}

describe('AccountPage', () => {
  test('home links to it', async () => {
    setup()
    renderApp('/home', { auth })
    fireEvent.click(screen.getByRole('link', { name: 'Account settings' }))
    expect(await screen.findByRole('heading', { name: 'Account settings' })).toBeTruthy()
  })

  describe('Download my data', () => {
    let blobs
    let saved

    beforeEach(() => {
      blobs = []
      saved = []
      vi.stubGlobal('URL', {
        createObjectURL: (blob) => (blobs.push(blob), 'blob:export'),
        revokeObjectURL: vi.fn(),
      })
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {
        saved.push({ href: this.href, download: this.download })
      })
    })

    test('calls GET /me/export and saves the response as a JSON file', async () => {
      const fetch = setup([['GET', '/api/me/export', () => jsonResponse(200, exported)]])
      renderApp('/settings/account', { auth })
      fireEvent.click(screen.getByRole('button', { name: 'Download my data' }))

      expect((await screen.findByRole('status')).textContent).toBe('Your data has been downloaded.')
      const [url, options] = callsTo(fetch, 'GET', '/api/me/export')[0]
      expect(url).toBe('/api/me/export')
      expect(options.headers.Authorization).toBe('Bearer tok')
      expect(saved).toHaveLength(1)
      expect(saved[0].download).toMatch(/^creatorkit-data-\d{4}-\d{2}-\d{2}\.json$/)
      expect(blobs[0].type).toBe('application/json')
      expect(JSON.parse(await readBlob(blobs[0]))).toEqual(exported)
    })

    test('shows the API error and saves nothing when the export fails', async () => {
      setup([['GET', '/api/me/export', () => jsonResponse(500, { error: 'Export is unavailable' })]])
      renderApp('/settings/account', { auth })
      fireEvent.click(screen.getByRole('button', { name: 'Download my data' }))

      expect((await screen.findByRole('alert')).textContent).toBe('Export is unavailable')
      expect(saved).toHaveLength(0)
    })
  })

  describe('Delete my data', () => {
    test('requires a password before calling the API', async () => {
      const fetch = setup()
      renderApp('/settings/account', { auth })
      fillDelete({ password: '' })

      expect((await screen.findByRole('alert')).textContent).toBe('Enter your password.')
      expect(callsTo(fetch, 'DELETE', '/api/me')).toHaveLength(0)
    })

    test('requires the typed confirmation before calling the API', async () => {
      const fetch = setup()
      renderApp('/settings/account', { auth })
      fillDelete({ phrase: 'delete' })

      expect((await screen.findByRole('alert')).textContent).toBe(
        'Type DELETE MY DATA exactly as shown to confirm.',
      )
      expect(callsTo(fetch, 'DELETE', '/api/me')).toHaveLength(0)
    })

    test('calls DELETE /me with the password, then logs out', async () => {
      const fetch = setup([['DELETE', '/api/me', () => jsonResponse(200, {})]])
      renderApp('/settings/account', { auth })
      fillDelete()

      expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeTruthy()
      const [url, options] = callsTo(fetch, 'DELETE', '/api/me')[0]
      expect(url).toBe('/api/me')
      expect(JSON.parse(options.body)).toEqual({ password: 'correct-horse' })
      expect(options.headers.Authorization).toBe('Bearer tok')
      expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    })

    test.each([401, 403])(
      'keeps the session and shows the error when the password is refused (%i)',
      async (status) => {
        setup([['DELETE', '/api/me', () => jsonResponse(status, { error: 'Incorrect password' })]])
        renderApp('/settings/account', { auth })
        fillDelete({ password: 'wrong' })

        expect((await screen.findByRole('alert')).textContent).toBe('Incorrect password')
        await waitFor(() =>
          expect(screen.getByRole('button', { name: 'Delete my data' }).disabled).toBe(false),
        )
        expect(JSON.parse(localStorage.getItem(STORAGE_KEY))).toEqual(auth)
        expect(screen.getByRole('heading', { name: 'Account settings' })).toBeTruthy()
      },
    )
  })
})
