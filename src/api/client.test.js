import { describe, expect, test, vi } from 'vitest'
import { ApiError, login, updateProfile } from './client.js'
import { jsonResponse, mockFetch } from '../test/utils.jsx'

describe('api client', () => {
  test('sends a JSON body to /api', async () => {
    const fetch = mockFetch(jsonResponse(200, { token: 't', user: {} }))
    await login('a@b.co', 'secret-pass')

    const [url, options] = fetch.mock.calls[0]
    expect(url).toBe('/api/auth/login')
    expect(options.method).toBe('POST')
    expect(options.headers['Content-Type']).toBe('application/json')
    expect(JSON.parse(options.body)).toEqual({ email: 'a@b.co', password: 'secret-pass' })
  })

  test('sends the Bearer token', async () => {
    const fetch = mockFetch(jsonResponse(200, { user: {} }))
    await updateProfile('tok123', { niche: 'x' })

    const [url, options] = fetch.mock.calls[0]
    expect(url).toBe('/api/profile')
    expect(options.method).toBe('PUT')
    expect(options.headers.Authorization).toBe('Bearer tok123')
  })

  test("turns the API's { error } into an ApiError with the status", async () => {
    mockFetch(jsonResponse(401, { error: 'Invalid email or password' }))
    const err = await login('a@b.co', 'nope').catch((e) => e)

    expect(err).toBeInstanceOf(ApiError)
    expect(err.status).toBe(401)
    expect(err.message).toBe('Invalid email or password')
  })

  test('falls back to a generic message when the body has no error', async () => {
    mockFetch({ ok: false, status: 502, json: async () => { throw new SyntaxError('bad json') } })
    await expect(login('a@b.co', 'x')).rejects.toThrow('Request failed (502)')
  })

  test('reports a network failure clearly', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const err = await login('a@b.co', 'x').catch((e) => e)

    expect(err.status).toBe(0)
    expect(err.message).toMatch(/can't reach the server/i)
  })
})
