import { describe, expect, test } from 'vitest'
import { insertTranscript } from './insert.js'

describe('insertTranscript', () => {
  test('inserts into an empty field', () => {
    expect(insertTranscript('', 0, ' home workouts ')).toEqual({
      value: 'home workouts',
      cursor: 13,
      truncated: false,
    })
  })

  test('adds a space after existing text, but not after a space or a new line', () => {
    expect(insertTranscript('Hello', 5, 'world').value).toBe('Hello world')
    expect(insertTranscript('Hello ', 6, 'world').value).toBe('Hello world')
    expect(insertTranscript('Hello\n', 6, 'world').value).toBe('Hello\nworld')
  })

  test('inserts at the cursor and keeps the text on both sides', () => {
    const result = insertTranscript('Grow followers', 4, 'my')
    expect(result.value).toBe('Grow my followers')
    expect(result.cursor).toBe(7)
  })

  test('does not add a space before punctuation that follows', () => {
    expect(insertTranscript('Hello.', 5, 'there').value).toBe('Hello there.')
  })

  test('places the cursor straight after what was inserted', () => {
    const { value, cursor } = insertTranscript('A B', 1, 'x')
    expect(value.slice(0, cursor)).toBe('A x')
  })

  test('clamps a cursor that lies outside the text', () => {
    expect(insertTranscript('Hi', 99, 'there').value).toBe('Hi there')
    expect(insertTranscript('Hi', -3, 'there').value).toBe('there Hi')
    expect(insertTranscript('Hi', undefined, 'there').value).toBe('Hi there')
  })

  test('ignores an empty transcript', () => {
    expect(insertTranscript('Hi', 2, '   ')).toEqual({ value: 'Hi', cursor: 2, truncated: false })
  })

  test('cuts the spoken text short at the field limit and never removes typed text', () => {
    const result = insertTranscript('Hello', 5, 'wonderful world', 12)
    expect(result.value).toBe('Hello wonder')
    expect(result.value.length).toBeLessThanOrEqual(12)
    expect(result.truncated).toBe(true)
    expect(result.value.startsWith('Hello')).toBe(true)
  })

  test('adds nothing when the field is already full', () => {
    const result = insertTranscript('Hello', 5, 'world', 5)
    expect(result).toEqual({ value: 'Hello', cursor: 5, truncated: true })
  })

  test('keeps text in Hindi and Telugu intact', () => {
    expect(insertTranscript('नमस्ते', 6, 'दुनिया').value).toBe('नमस्ते दुनिया')
    expect(insertTranscript('', 0, 'నమస్కారం').value).toBe('నమస్కారం')
  })
})
