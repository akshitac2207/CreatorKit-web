import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import { AuthProvider } from '../auth/AuthProvider.jsx'
import { STORAGE_KEY } from '../auth/storage.js'
import App from '../App.jsx'

export const fullUser = {
  id: 'u1',
  email: 'creator@example.com',
  niche: 'Home fitness',
  goal: 'Grow to 10k followers',
  platforms: ['tiktok'],
}

export const newUser = { id: 'u1', email: 'creator@example.com', platforms: [] }

// Renders the whole app at `path`, optionally already signed in.
export function renderApp(path, { auth } = {}) {
  if (auth) localStorage.setItem(STORAGE_KEY, JSON.stringify(auth))
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
}

export function jsonResponse(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

// Stubs global fetch with a queue of responses; returns the mock for assertions.
export function mockFetch(...responses) {
  const fn = vi.fn()
  for (const r of responses) fn.mockResolvedValueOnce(r)
  vi.stubGlobal('fetch', fn)
  return fn
}

export function requestBody(fetchMock, call = 0) {
  return JSON.parse(fetchMock.mock.calls[call][1].body)
}

// Stubs fetch with routes: [[method, pathPrefix or RegExp, (url, body) => response], ...].
// Later routes win, so tests can override defaults. Unmatched requests fail loudly.
export function mockRoutes(routes) {
  const fn = vi.fn(async (url, options = {}) => {
    const method = options.method ?? 'GET'
    const body = typeof options.body === 'string' ? JSON.parse(options.body) : options.body
    for (const [m, pattern, respond] of [...routes].reverse()) {
      const matches = typeof pattern === 'string' ? url.startsWith(pattern) : pattern.test(url)
      if (m === method && matches) return respond(url, body)
    }
    throw new Error(`Unexpected request ${method} ${url}`)
  })
  vi.stubGlobal('fetch', fn)
  return fn
}

export const callsTo = (fetchMock, method, prefix) =>
  fetchMock.mock.calls.filter(
    ([url, options = {}]) => (options.method ?? 'GET') === method && url.startsWith(prefix),
  )
