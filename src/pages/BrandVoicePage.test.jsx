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
      contentStyle: 'english',
      samplePhrases: ['Quick one:', 'Let me show you'],
      wordsToAvoid: ['Grind', 'crush it'],
    })
    expect(wordChips()).toEqual(['Grind', 'crush it'])
    expect(screen.getByLabelText('Add words to avoid').value).toBe('')
  })

  describe('content style', () => {
    const styleRadio = (name) => screen.getByRole('radio', { name })

    test('offers the five styles, each with a one-line description, English by default', async () => {
      setup({ voice: empty })
      renderApp('/settings/voice', { auth })
      await screen.findByLabelText('Tone')

      const group = screen.getByRole('group', { name: 'Content style' })
      expect(within(group).getAllByRole('radio').map((r) => r.getAttribute('value'))).toEqual([
        'english',
        'hinglish',
        'tenglish',
        'hindi_script',
        'telugu_script',
      ])
      expect(styleRadio('English').checked).toBe(true)
      expect(styleRadio('Hinglish').getAttribute('aria-describedby')).toBe('content-style-hinglish')
      expect(screen.getByText('Hindi and English mixed, written in Roman letters.')).toBeTruthy()
      expect(screen.getByText('Telugu and English mixed, written in Roman letters.')).toBeTruthy()
      expect(screen.getByText('Hindi written in the Devanagari script.')).toBeTruthy()
      expect(screen.getByText('Telugu written in the Telugu script.')).toBeTruthy()
    })

    test('shows the saved style, and treats a missing one as English', async () => {
      setup({ voice: { ...saved, contentStyle: 'tenglish' } })
      const { unmount } = renderApp('/settings/voice', { auth })
      await screen.findByLabelText('Tone')
      expect(styleRadio('Tenglish').checked).toBe(true)
      unmount()

      setup({ voice: saved }) // an older API answer without contentStyle
      renderApp('/settings/voice', { auth })
      await screen.findByLabelText('Tone')
      expect(styleRadio('English').checked).toBe(true)
    })

    test('is saved with the voice profile', async () => {
      const fetch = setup({ voice: empty })
      renderApp('/settings/voice', { auth })
      await screen.findByLabelText('Tone')

      fireEvent.click(styleRadio('Hindi script'))
      fireEvent.click(screen.getByRole('button', { name: 'Save voice' }))

      expect(await screen.findByText(/Saved\./)).toBeTruthy()
      expect(putBody(fetch)).toMatchObject({ contentStyle: 'hindi_script' })
    })

    test('the stored style is shown again after saving', async () => {
      setup({
        voice: empty,
        put: (url, body) =>
          jsonResponse(200, { voice: { tone: '', samplePhrases: [], wordsToAvoid: [], ...body, updatedAt: 'now' } }),
      })
      renderApp('/settings/voice', { auth })
      await screen.findByLabelText('Tone')
      fireEvent.click(styleRadio('Telugu script'))
      fireEvent.click(screen.getByRole('button', { name: 'Save voice' }))
      await screen.findByText(/Saved\./)
      expect(styleRadio('Telugu script').checked).toBe(true)
    })

    test('Clear voice sends an empty voice, which returns the style to English', async () => {
      const fetch = setup({ voice: { ...saved, contentStyle: 'hinglish' } })
      renderApp('/settings/voice', { auth })
      await screen.findByLabelText('Tone')
      fireEvent.click(screen.getByRole('button', { name: 'Clear voice' }))

      await waitFor(() => expect(screen.getByLabelText('Tone').value).toBe(''))
      expect(putBody(fetch)).toEqual({})
    })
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
