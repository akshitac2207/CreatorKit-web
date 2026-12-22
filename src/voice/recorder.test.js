import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { FakeMediaRecorder } from '../test/fakeRecorder.js'
import { MAX_AUDIO_BYTES, MAX_RECORDING_MS, RecordingError, canRecord, startRecording } from './recorder.js'

let microphone
beforeEach(() => {
  microphone = FakeMediaRecorder.install()
})
afterEach(() => {
  vi.useRealTimers()
  FakeMediaRecorder.uninstall()
})

describe('canRecord', () => {
  test('needs both MediaRecorder and a microphone API', () => {
    expect(canRecord()).toBe(true)
    FakeMediaRecorder.install({ recorder: false })
    expect(canRecord()).toBe(false)
    FakeMediaRecorder.install()
    FakeMediaRecorder.uninstall()
    expect(canRecord()).toBe(false)
  })
})

describe('startRecording', () => {
  test('records until stopped and gives a file the API accepts, then releases the microphone', async () => {
    const recording = await startRecording()
    const recorder = FakeMediaRecorder.last
    expect(recorder.state).toBe('recording')
    expect(recorder.options).toEqual({ mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 32000 })

    recorder.hear(1000)
    recorder.hear(500)
    recording.stop()
    const { file, stoppedAtLimit } = await recording.result

    expect(file.type).toBe('audio/webm') // the bare type: the API does not accept parameters
    expect(file.name).toBe('voice.webm')
    expect(file.size).toBe(1500)
    expect(stoppedAtLimit).toBe(false)
    expect(microphone.track.stop).toHaveBeenCalled()
  })

  test('falls back to MP4 where WebM is not supported', async () => {
    FakeMediaRecorder.supportedTypes = ['audio/mp4']
    const recording = await startRecording()
    FakeMediaRecorder.last.hear(10)
    recording.stop()
    expect((await recording.result).file.type).toBe('audio/mp4')
  })

  test('stops by itself after 60 seconds and says so', async () => {
    vi.useFakeTimers()
    const recording = await startRecording()
    FakeMediaRecorder.last.hear(100)

    await vi.advanceTimersByTimeAsync(MAX_RECORDING_MS - 1)
    expect(FakeMediaRecorder.last.state).toBe('recording')
    await vi.advanceTimersByTimeAsync(1)

    expect(FakeMediaRecorder.last.state).toBe('inactive')
    expect((await recording.result).stoppedAtLimit).toBe(true)
    expect(microphone.track.stop).toHaveBeenCalled()
  })

  test('refuses a recording larger than 5 MB as soon as it passes the limit', async () => {
    const recording = await startRecording()
    FakeMediaRecorder.last.hear(MAX_AUDIO_BYTES)
    expect(FakeMediaRecorder.last.state).toBe('recording')
    FakeMediaRecorder.last.hear({ size: 1 })

    await expect(recording.result).rejects.toMatchObject({
      code: 'too-large',
      message: 'The recording is larger than 5 MB. Please record a shorter clip.',
    })
    expect(FakeMediaRecorder.last.state).toBe('inactive')
  })

  test('cancelling discards the clip and releases the microphone', async () => {
    const recording = await startRecording()
    FakeMediaRecorder.last.hear(100)
    recording.cancel()
    expect(await recording.result).toBeNull()
    expect(microphone.track.stop).toHaveBeenCalled()
  })

  test('a recording with no audio is reported as empty', async () => {
    const recording = await startRecording()
    recording.stop()
    await expect(recording.result).rejects.toMatchObject({ code: 'empty' })
  })

  test('a recorder error ends the recording with a clear message', async () => {
    const recording = await startRecording()
    FakeMediaRecorder.last.hear(100)
    FakeMediaRecorder.last.crash()
    await expect(recording.result).rejects.toMatchObject({ code: 'failed' })
  })

  test.each([
    ['denied', 'denied', 'Microphone access was denied. Allow microphone access for this site in your browser settings, then try again.'],
    ['missing', 'no-microphone', 'No microphone was found. Connect a microphone and try again.'],
    ['broken', 'failed', 'The recording could not be made. Please try again.'],
  ])('microphone %s', async (kind, code, message) => {
    FakeMediaRecorder.install({ microphone: kind })
    const error = await startRecording().catch((err) => err)
    expect(error).toBeInstanceOf(RecordingError)
    expect(error.code).toBe(code)
    expect(error.message).toBe(message)
    expect(FakeMediaRecorder.instances).toHaveLength(0)
  })

  test('releases the microphone and explains when no recording format is supported', async () => {
    FakeMediaRecorder.supportedTypes = []
    await expect(startRecording()).rejects.toMatchObject({ code: 'unsupported' })
    expect(microphone.track.stop).toHaveBeenCalled()
  })

  test('releases the microphone when the recorder cannot start', async () => {
    FakeMediaRecorder.startError = new Error('InvalidStateError')
    await expect(startRecording()).rejects.toMatchObject({ code: 'failed' })
    expect(microphone.track.stop).toHaveBeenCalled()
  })
})
