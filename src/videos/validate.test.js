import { afterEach, describe, expect, test, vi } from 'vitest'
import { checkDuration, checkFile, videoContentType } from './validate.js'
import { formatDuration, formatSize } from './format.js'

const MB = 1024 * 1024
function file(name, type, size = 1000) {
  const f = new File(['x'], name, { type })
  Object.defineProperty(f, 'size', { value: size })
  return f
}

afterEach(() => vi.unstubAllEnvs())

describe('videoContentType', () => {
  test('accepts MP4 and MOV by type', () => {
    expect(videoContentType(file('a.mp4', 'video/mp4'))).toBe('video/mp4')
    expect(videoContentType(file('a.mov', 'video/quicktime'))).toBe('video/quicktime')
  })

  test('uses the extension only when the browser reports no type', () => {
    expect(videoContentType(file('clip.MOV', ''))).toBe('video/quicktime')
    expect(videoContentType(file('clip.mp4', ''))).toBe('video/mp4')
    expect(videoContentType(file('clip.mp4', 'application/pdf'))).toBeNull()
  })

  test('rejects other formats', () => {
    expect(videoContentType(file('a.avi', 'video/x-msvideo'))).toBeNull()
    expect(videoContentType(file('notes.txt', ''))).toBeNull()
  })
})

describe('checkFile', () => {
  test('accepts a small MP4', () => {
    expect(checkFile(file('a.mp4', 'video/mp4', 5 * MB))).toBe('')
  })

  test('refuses other types and empty files', () => {
    expect(checkFile(file('a.avi', 'video/x-msvideo'))).toBe('Choose an MP4 or MOV video.')
    expect(checkFile(file('a.mp4', 'video/mp4', 0))).toBe('That file is empty.')
  })

  test('refuses files over the default limit of 100 MB', () => {
    expect(checkFile(file('a.mp4', 'video/mp4', 100 * MB))).toBe('')
    expect(checkFile(file('a.mp4', 'video/mp4', 100 * MB + 1))).toBe(
      'The video is 100.0 MB. Videos may be at most 100 MB.',
    )
  })

  test('takes the limit from VITE_MAX_VIDEO_MB, falling back to 100 when it is invalid', () => {
    vi.stubEnv('VITE_MAX_VIDEO_MB', '10')
    expect(checkFile(file('a.mp4', 'video/mp4', 11 * MB))).toBe(
      'The video is 11.0 MB. Videos may be at most 10 MB.',
    )
    vi.stubEnv('VITE_MAX_VIDEO_MB', 'abc')
    expect(checkFile(file('a.mp4', 'video/mp4', 11 * MB))).toBe('')
  })
})

describe('checkDuration', () => {
  test('allows up to 90 seconds and an unknown duration', () => {
    expect(checkDuration(90)).toBe('')
    expect(checkDuration(null)).toBe('')
  })

  test('refuses longer videos with a clear message', () => {
    expect(checkDuration(105)).toBe('The video is 1:45 long. Videos may be at most 90 seconds long.')
  })
})

describe('formatting', () => {
  test('sizes and durations', () => {
    expect(formatSize(300)).toBe('1 KB')
    expect(formatSize(2048)).toBe('2 KB')
    expect(formatSize(12.34 * MB)).toBe('12.3 MB')
    expect(formatDuration(65.4)).toBe('1:05')
    expect(formatDuration(9)).toBe('0:09')
  })
})
