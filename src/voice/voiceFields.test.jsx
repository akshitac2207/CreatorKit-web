import { beforeEach, describe, expect, test } from 'vitest'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { FakeRecognition } from '../test/fakeSpeech.js'
import { callsTo, fullUser, jsonResponse, mockRoutes, newUser, renderApp, requestBody } from '../test/utils.jsx'
import { resetVoicePreferences } from './preferences.js'

const auth = { token: 'tok', user: fullUser }
const micFor = (label) => screen.getByRole('button', { name: `Voice input for ${label}` })
const dictate = (transcript) => act(() => FakeRecognition.last.say([{ transcript, isFinal: true }]))

const voice = { tone: '', samplePhrases: [], wordsToAvoid: [], updatedAt: null }

beforeEach(() => {
  FakeRecognition.install()
  resetVoicePreferences()
})

describe('voice input on the profile fields', () => {
  test('onboarding: dictates into the niche and the goal separately, then saves them', async () => {
    const fetch = mockRoutes([['PUT', '/api/profile', (url, body) => jsonResponse(200, { user: { ...newUser, ...body } })]])
    renderApp('/onboarding', { auth: { token: 'tok', user: newUser } })

    fireEvent.click(micFor('Niche'))
    dictate('home workouts')
    fireEvent.click(micFor('Niche')) // stop
    fireEvent.click(micFor('Goal'))
    dictate('reach ten thousand followers')

    expect(screen.getByLabelText('Niche').value).toBe('home workouts')
    expect(screen.getByLabelText('Goal').value).toBe('reach ten thousand followers')

    fireEvent.click(screen.getByRole('button', { name: 'Save and continue' }))
    await waitFor(() => expect(callsTo(fetch, 'PUT', '/api/profile')).toHaveLength(1))
    expect(requestBody(fetch)).toMatchObject({ niche: 'home workouts', goal: 'reach ten thousand followers' })
  })

  test('profile editing: adds to the saved niche at the cursor', () => {
    renderApp('/onboarding', { auth })
    const niche = screen.getByLabelText('Niche')
    niche.setSelectionRange(niche.value.length, niche.value.length)

    fireEvent.click(micFor('Niche'))
    dictate('for parents')

    expect(niche.value).toBe('Home fitness for parents')
  })

  test('respects the 100-character limit of the niche and goal', () => {
    renderApp('/onboarding', { auth: { token: 'tok', user: { ...newUser, niche: 'x'.repeat(95) } } })
    fireEvent.click(micFor('Niche'))
    dictate('a long spoken sentence')

    expect(screen.getByLabelText('Niche').value).toHaveLength(100)
    expect(screen.getByLabelText('Niche').value.startsWith('x'.repeat(95))).toBe(true)
    expect(screen.getByRole('alert').textContent).toMatch(/character limit/)
  })

  test('shows no microphone where speech recognition is unsupported', () => {
    FakeRecognition.install({ supported: false })
    renderApp('/onboarding', { auth: { token: 'tok', user: newUser } })
    expect(screen.queryByRole('button', { name: /Voice input/ })).toBeNull()
    expect(screen.getByLabelText('Niche')).toBeTruthy()
  })
})

describe('voice input on the Repurpose text box', () => {
  function setup() {
    mockRoutes([['GET', '/api/calendar/due', () => jsonResponse(200, { entries: [] })]])
    renderApp('/repurpose', { auth })
  }

  test('dictates into the pasted-text box without disturbing what is there', () => {
    setup()
    const box = screen.getByLabelText('Transcript or blog post')
    fireEvent.change(box, { target: { value: 'Welcome back.' } })
    box.setSelectionRange(box.value.length, box.value.length)

    fireEvent.click(micFor('Transcript or blog post'))
    dictate('today we cover pacing')

    expect(box.value).toBe('Welcome back. today we cover pacing')
    expect(screen.getByText(/35 \/ 50,000 characters/)).toBeTruthy()
  })

  test('is hidden when the browser cannot recognise speech', () => {
    FakeRecognition.install({ supported: false })
    setup()
    expect(screen.queryByRole('button', { name: /Voice input/ })).toBeNull()
  })

  test('is not offered when uploading a file instead', () => {
    setup()
    fireEvent.click(screen.getByLabelText('Upload a file'))
    expect(screen.queryByRole('button', { name: /Voice input/ })).toBeNull()
  })
})

describe('voice input on the brand-voice sample phrases', () => {
  function setup() {
    mockRoutes([
      ['GET', '/api/profile/voice', () => jsonResponse(200, { voice })],
      ['GET', '/api/calendar/due', () => jsonResponse(200, { entries: [] })],
    ])
    renderApp('/settings/voice', { auth })
  }

  test('dictates a phrase on a new line', async () => {
    setup()
    const box = await screen.findByLabelText('Sample phrases')
    fireEvent.change(box, { target: { value: 'Real talk:\n' } })
    box.setSelectionRange(box.value.length, box.value.length)

    fireEvent.click(micFor('Sample phrases'))
    dictate('here is the thing')

    expect(box.value).toBe('Real talk:\nhere is the thing')
  })

  test('is hidden when the browser cannot recognise speech', async () => {
    FakeRecognition.install({ supported: false })
    setup()
    await screen.findByLabelText('Sample phrases')
    expect(screen.queryByRole('button', { name: /Voice input/ })).toBeNull()
  })
})
