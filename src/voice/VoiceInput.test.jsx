import { useRef, useState } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { FakeRecognition } from '../test/fakeSpeech.js'
import { LANGUAGE_KEY } from './languages.js'
import { resetVoicePreferences } from './preferences.js'
import { MAX_LISTENING_MS, VoiceInput } from './VoiceInput.jsx'

function Harness({ initial = '', multiline = false, maxLength, onValue }) {
  const [value, setValue] = useState(initial)
  const ref = useRef(null)
  const Field = multiline ? 'textarea' : 'input'
  return (
    <>
      <label>
        <span>Notes</span>
        <Field
          ref={ref}
          value={value}
          maxLength={maxLength}
          onChange={(e) => {
            setValue(e.target.value)
            onValue?.(e.target.value)
          }}
        />
      </label>
      <VoiceInput
        fieldRef={ref}
        value={value}
        label="Notes"
        maxLength={maxLength}
        onChange={(next) => {
          setValue(next)
          onValue?.(next)
        }}
      />
    </>
  )
}

const mic = () => screen.getByRole('button', { name: 'Voice input for Notes' })
const field = () => screen.getByLabelText('Notes')
const status = () => screen.getByRole('status').textContent

beforeEach(() => {
  FakeRecognition.install()
  resetVoicePreferences()
})
afterEach(() => vi.useRealTimers())

describe('VoiceInput: starting and stopping', () => {
  test('starts listening, reports it politely, and sets aria-pressed', () => {
    render(<Harness />)
    expect(mic().getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByRole('status').getAttribute('aria-live')).toBe('polite')

    fireEvent.click(mic())

    expect(FakeRecognition.last.started).toBe(true)
    expect(mic().getAttribute('aria-pressed')).toBe('true')
    expect(status()).toBe('Listening')
  })

  test('configures continuous, interim recognition in the chosen language', () => {
    render(<Harness />)
    fireEvent.click(mic())
    const recognition = FakeRecognition.last
    expect(recognition.lang).toBe('en-IN')
    expect(recognition.continuous).toBe(true)
    expect(recognition.interimResults).toBe(true)
  })

  test('a second click stops it', () => {
    render(<Harness />)
    fireEvent.click(mic())
    fireEvent.click(mic())

    expect(FakeRecognition.last.stopped).toBe(true)
    expect(mic().getAttribute('aria-pressed')).toBe('false')
    expect(status()).toBe('Stopped')
  })

  test('stops by itself after 60 seconds and says why', () => {
    vi.useFakeTimers()
    render(<Harness />)
    fireEvent.click(mic())

    act(() => vi.advanceTimersByTime(MAX_LISTENING_MS - 1))
    expect(FakeRecognition.last.stopped).toBe(false)
    act(() => vi.advanceTimersByTime(1))

    expect(FakeRecognition.last.stopped).toBe(true)
    expect(status()).toBe('Stopped. Voice input stops automatically after 60 seconds.')
  })

  test('is operable from the keyboard: it is a button that can take focus', () => {
    render(<Harness />)
    mic().focus()
    expect(document.activeElement).toBe(mic())
    expect(mic().tagName).toBe('BUTTON')
    expect(mic().getAttribute('type')).toBe('button')
  })

  test('stops listening without reporting anything when the page is left', () => {
    const { unmount } = render(<Harness />)
    fireEvent.click(mic())
    const recognition = FakeRecognition.last
    unmount()
    expect(recognition.aborted).toBe(true)
  })

  test('starting a second control stops the first', () => {
    render(
      <>
        <Harness />
        <Harness />
      </>,
    )
    const [first, second] = screen.getAllByRole('button', { name: 'Voice input for Notes' })
    fireEvent.click(first)
    fireEvent.click(second)

    expect(FakeRecognition.instances[0].stopped).toBe(true)
    expect(FakeRecognition.instances[1].stopped).toBe(false)
    expect(first.getAttribute('aria-pressed')).toBe('false')
    expect(second.getAttribute('aria-pressed')).toBe('true')
  })
})

describe('VoiceInput: inserting the transcript', () => {
  test('shows interim text while speaking and inserts only the final text', () => {
    const onValue = vi.fn()
    render(<Harness onValue={onValue} />)
    fireEvent.click(mic())

    act(() => FakeRecognition.last.say([{ transcript: 'home work', isFinal: false }]))
    expect(screen.getByText('Hearing: home work')).toBeTruthy()
    expect(field().value).toBe('')
    expect(onValue).not.toHaveBeenCalled()

    act(() => FakeRecognition.last.say([{ transcript: 'home workouts', isFinal: true }]))
    expect(field().value).toBe('home workouts')
    expect(screen.queryByText(/Hearing:/)).toBeNull()
  })

  test('inserts at the cursor and keeps the text on either side', () => {
    render(<Harness initial="Grow followers" />)
    field().setSelectionRange(4, 4)
    fireEvent.click(mic())

    act(() => FakeRecognition.last.say([{ transcript: 'my', isFinal: true }]))

    expect(field().value).toBe('Grow my followers')
    expect(field().selectionStart).toBe(7)
  })

  test('inserts at the end of an existing text when the cursor is there', () => {
    render(<Harness initial="Weekly plan" multiline />)
    field().setSelectionRange(11, 11)
    fireEvent.click(mic())

    act(() => FakeRecognition.last.say([{ transcript: 'for beginners', isFinal: true }]))

    expect(field().value).toBe('Weekly plan for beginners')
  })

  test('adds each later phrase after the previous one and never replaces a selection', () => {
    render(<Harness initial="Hello world" />)
    field().setSelectionRange(0, 5) // "Hello" is selected
    fireEvent.click(mic())

    act(() => FakeRecognition.last.say([{ transcript: 'first', isFinal: true }]))
    act(() =>
      FakeRecognition.last.say(
        [
          { transcript: 'first', isFinal: true },
          { transcript: 'second', isFinal: true },
        ],
        1,
      ),
    )

    expect(field().value).toBe('Hello first second world')
  })

  test('uses the cursor where the person has moved it while listening', () => {
    render(<Harness initial="ab cd" />)
    field().setSelectionRange(5, 5)
    fireEvent.click(mic())

    field().focus()
    field().setSelectionRange(2, 2)
    act(() => FakeRecognition.last.say([{ transcript: 'X', isFinal: true }]))

    expect(field().value).toBe('ab X cd')
  })

  test('keeps text typed while listening', () => {
    render(<Harness initial="One" />)
    field().setSelectionRange(3, 3)
    fireEvent.click(mic())
    field().focus() // typing happens in the field, so the cursor is there
    fireEvent.change(field(), { target: { value: 'One typed' } })
    field().setSelectionRange(9, 9)

    act(() => FakeRecognition.last.say([{ transcript: 'spoken', isFinal: true }]))

    expect(field().value).toBe('One typed spoken')
  })

  test('cuts the spoken text at the field limit, keeps everything typed, and says so', () => {
    render(<Harness initial="Hello" maxLength={12} />)
    field().setSelectionRange(5, 5)
    fireEvent.click(mic())

    act(() => FakeRecognition.last.say([{ transcript: 'wonderful world', isFinal: true }]))

    expect(field().value).toBe('Hello wonder')
    expect(screen.getByRole('alert').textContent).toBe(
      'This field has reached its character limit, so some of the spoken text was not added.',
    )
  })

  test('inserts Hindi and Telugu text unchanged', () => {
    render(<Harness />)
    fireEvent.click(mic())
    act(() => FakeRecognition.last.say([{ transcript: 'नमस्ते दुनिया', isFinal: true }]))
    expect(field().value).toBe('नमस्ते दुनिया')
  })
})

describe('VoiceInput: language', () => {
  test('offers English, Hindi and Telugu (India), defaulting to English', () => {
    render(<Harness />)
    const select = screen.getByRole('combobox', { name: 'Voice input language for Notes' })
    expect([...select.options].map((o) => o.textContent)).toEqual([
      'English (en-IN)',
      'Hindi (hi-IN)',
      'Telugu (te-IN)',
    ])
    expect(select.value).toBe('en-IN')
  })

  test('uses the chosen language and remembers it', () => {
    const { unmount } = render(<Harness />)
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'te-IN' } })
    fireEvent.click(mic())

    expect(FakeRecognition.last.lang).toBe('te-IN')
    expect(localStorage.getItem(LANGUAGE_KEY)).toBe('te-IN')

    unmount()
    render(<Harness />)
    expect(screen.getByRole('combobox').value).toBe('te-IN')
  })

  test('is shared by every control on the page', () => {
    render(
      <>
        <Harness />
        <Harness />
      </>,
    )
    const [first, second] = screen.getAllByRole('combobox')
    fireEvent.change(first, { target: { value: 'hi-IN' } })
    expect(second.value).toBe('hi-IN')
  })

  test('cannot be changed while listening', () => {
    render(<Harness />)
    fireEvent.click(mic())
    expect(screen.getByRole('combobox').disabled).toBe(true)
  })
})

describe('VoiceInput: errors', () => {
  test.each([
    ['not-allowed', 'Microphone access was denied. Allow microphone access for this site in your browser settings, then try again.'],
    ['no-speech', 'No speech was detected. Check that your microphone is working, then try again.'],
    ['network', 'A network error prevented the speech from being transcribed. Check your connection and try again.'],
    ['language-not-supported', 'The selected language is not supported by this browser. Please choose another language.'],
  ])('%s', (code, message) => {
    render(<Harness initial="Keep this" />)
    fireEvent.click(mic())

    act(() => FakeRecognition.last.fail(code))

    expect(screen.getByRole('alert').textContent).toBe(message)
    expect(mic().getAttribute('aria-pressed')).toBe('false')
    expect(field().value).toBe('Keep this')
  })

  test('text already typed or dictated survives an error', () => {
    render(<Harness initial="Typed" />)
    field().setSelectionRange(5, 5)
    fireEvent.click(mic())
    act(() => FakeRecognition.last.say([{ transcript: 'dictated', isFinal: true }]))

    act(() => FakeRecognition.last.fail('network'))

    expect(field().value).toBe('Typed dictated')
  })

  test('a new attempt clears the previous error', () => {
    render(<Harness />)
    fireEvent.click(mic())
    act(() => FakeRecognition.last.fail('no-speech'))
    expect(screen.getByRole('alert')).toBeTruthy()

    fireEvent.click(mic())
    expect(screen.queryByRole('alert')).toBeNull()
  })

  test('says so when recognition cannot be started', () => {
    FakeRecognition.startError = new Error('InvalidStateError')
    render(<Harness />)
    fireEvent.click(mic())

    expect(screen.getByRole('alert').textContent).toBe('Voice input could not be started. Please try again.')
    expect(mic().getAttribute('aria-pressed')).toBe('false')
  })
})

describe('VoiceInput: support', () => {
  test('is hidden where the browser has no speech recognition', () => {
    FakeRecognition.install({ supported: false })
    render(<Harness />)
    expect(screen.queryByRole('button', { name: /Voice input/ })).toBeNull()
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(field()).toBeTruthy()
  })

  test('uses the webkit-prefixed recogniser when that is all there is', () => {
    FakeRecognition.install({ supported: false })
    vi.stubGlobal('webkitSpeechRecognition', FakeRecognition)
    render(<Harness />)
    fireEvent.click(mic())
    expect(FakeRecognition.last.started).toBe(true)
  })
})
