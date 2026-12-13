import { describe, expect, test } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { callsTo, fullUser, jsonResponse, mockRoutes, renderApp } from '../test/utils.jsx'

const auth = { token: 'tok', user: fullUser }
const saved = {
  tone: 'Warm, direct',
  samplePhrases: ['Real talk:', 'Here is the thing'],
  wordsToAvoid: ['hustle', 'grind'],
  updatedAt: '2026-12-10T09:00:00.000Z',
}
const empty = { tone: '', samplePhrases: [], wordsToAvoid: [], updatedAt: null }

function setup({ voice = saved, put } = {}) {
  return mockRoutes([
    ['GET', '/api/profile/voice', () => jsonResponse(200, { voice })],
    [
      'PUT',
      '/api/profile/voice',
      put ??
        ((url, body) =>
          jsonResponse(200, {
            voice: { tone: '', samplePhrases: [], wordsToAvoid: [], ...body, updatedAt: 'now' },
          })),
    ],
    ['GET', '/api/calendar/due', () => jsonResponse(200, { entries: [] })],
  ])
}

const putBody = (fetch) => JSON.parse(callsTo(fetch, 'PUT', '/api/profile/voice').at(-1)[1].body)
const wordChips = () =>
  within(screen.getByRole('list', { name: 'Words to avoid' }))
    .getAllByRole('listitem')
    .map((li) => li.textContent.replace('×', ''))

describe('BrandVoicePage', () => {
  test('home links to it', async () => {
    setup()
    renderApp('/home', { auth })
    fireEvent.click(screen.getByRole('link', { name: 'Brand voice' }))
    expect(await screen.findByRole('heading', { name: 'Brand voice' })).toBeTruthy()
  })

  test('loads and shows the saved voice', async () => {
    setup()
    renderApp('/settings/voice', { auth })

    expect((await screen.findByLabelText('Tone')).value).toBe('Warm, direct')
    expect(screen.getByLabelText('Sample phrases').value).toBe('Real talk:\nHere is the thing')
    expect(wordChips()).toEqual(['hustle', 'grind'])
  })

  test('edits and saves: phrases per line, words as chips, typed words included', async () => {
    const fetch = setup({ voice: empty })
    renderApp('/settings/voice', { auth })

    fireEvent.change(await screen.findByLabelText('Tone'), { target: { value: '  Calm and kind ' } })
    fireEvent.change(screen.getByLabelText('Sample phrases'), {
      target: { value: 'Quick one:\n\n  quick one:\nLet me show you' },
    })
    const add = screen.getByLabelText('Add words to avoid')
    fireEvent.change(add, { target: { value: 'hustle, Grind,' } })
    fireEvent.keyDown(add, { key: 'Enter' })
    expect(wordChips()).toEqual(['hustle', 'Grind'])

    fireEvent.click(screen.getByRole('button', { name: 'Remove hustle' }))
    fireEvent.change(add, { target: { value: 'crush it' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save voice' }))

    expect(await screen.findByText(/Saved\./)).toBeTruthy()
    expect(putBody(fetch)).toEqual({
      tone: 'Calm and kind',
      samplePhrases: ['Quick one:', 'Let me show you'],
      wordsToAvoid: ['Grind', 'crush it'],
    })
    expect(wordChips()).toEqual(['Grind', 'crush it'])
    expect(screen.getByLabelText('Add words to avoid').value).toBe('')
  })

  test('Clear voice saves an empty voice', async () => {
    const fetch = setup()
    renderApp('/settings/voice', { auth })
    await screen.findByLabelText('Tone')

    fireEvent.click(screen.getByRole('button', { name: 'Clear voice' }))

    await waitFor(() => expect(screen.getByLabelText('Tone').value).toBe(''))
    expect(putBody(fetch)).toEqual({})
    expect(screen.queryByRole('list', { name: 'Words to avoid' })).toBeNull()
  })

  for (const [name, act, message] of [
    [
      'more than 10 phrases',
      () =>
        fireEvent.change(screen.getByLabelText('Sample phrases'), {
          target: { value: Array.from({ length: 11 }, (_, i) => `Phrase ${i}`).join('\n') },
        }),
      'Use at most 10 sample phrases.',
    ],
    [
      'a phrase over 200 characters',
      () =>
        fireEvent.change(screen.getByLabelText('Sample phrases'), {
          target: { value: 'x'.repeat(201) },
        }),
      'Each sample phrase can be at most 200 characters.',
    ],
    [
      'more than 30 words to avoid',
      () =>
        fireEvent.change(screen.getByLabelText('Add words to avoid'), {
          target: { value: Array.from({ length: 31 }, (_, i) => `w${i}`).join(',') },
        }),
      'Use at most 30 words to avoid.',
    ],
    [
      'a word over 50 characters',
      () =>
        fireEvent.change(screen.getByLabelText('Add words to avoid'), {
          target: { value: 'x'.repeat(51) },
        }),
      'Each word to avoid can be at most 50 characters.',
    ],
  ]) {
    test(`blocks ${name} before saving`, async () => {
      const fetch = setup({ voice: empty })
      renderApp('/settings/voice', { auth })
      await screen.findByLabelText('Tone')

      act()
      fireEvent.click(screen.getByRole('button', { name: 'Save voice' }))

      expect(screen.getByRole('alert').textContent).toBe(message)
      expect(callsTo(fetch, 'PUT', '/api/profile/voice')).toHaveLength(0)
    })
  }

  test('shows an API error from saving', async () => {
    setup({ put: () => jsonResponse(400, { error: 'tone must be at most 200 characters' }) })
    renderApp('/settings/voice', { auth })
    await screen.findByLabelText('Tone')

    fireEvent.click(screen.getByRole('button', { name: 'Save voice' }))

    expect((await screen.findByRole('alert')).textContent).toBe('tone must be at most 200 characters')
  })

  test('shows a load error', async () => {
    mockRoutes([['GET', '/api/profile/voice', () => jsonResponse(500, { error: 'Database is down' })]])
    renderApp('/settings/voice', { auth })
    expect((await screen.findByRole('alert')).textContent).toBe('Database is down')
  })
})
