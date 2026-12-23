import { vi } from 'vitest'

// Stand-ins for MediaRecorder and getUserMedia. Tests play the browser: emit audio, end it.
export class FakeMediaRecorder {
  static instances = []
  static supportedTypes = ['audio/webm;codecs=opus', 'audio/webm']
  static startError = null

  static isTypeSupported(type) {
    return FakeMediaRecorder.supportedTypes.includes(type)
  }

  static get last() {
    return FakeMediaRecorder.instances.at(-1)
  }

  // Installs the fakes. `microphone`: 'granted', 'denied', 'missing' or 'broken'. Returns the
  // stream handed out, so a test can check that its tracks were stopped.
  static install({ microphone = 'granted', recorder = true } = {}) {
    FakeMediaRecorder.instances = []
    FakeMediaRecorder.supportedTypes = ['audio/webm;codecs=opus', 'audio/webm']
    FakeMediaRecorder.startError = null

    const track = { stop: vi.fn() }
    const stream = { getTracks: () => [track], track }
    const errors = {
      denied: Object.assign(new Error('denied'), { name: 'NotAllowedError' }),
      missing: Object.assign(new Error('missing'), { name: 'NotFoundError' }),
      broken: Object.assign(new Error('broken'), { name: 'AbortError' }),
    }
    const getUserMedia = vi.fn(async () => {
      if (microphone !== 'granted') throw errors[microphone]
      return stream
    })
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true })
    vi.stubGlobal('MediaRecorder', recorder ? FakeMediaRecorder : undefined)
    return { stream, track, getUserMedia }
  }

  static uninstall() {
    delete navigator.mediaDevices
  }

  constructor(stream, options = {}) {
    this.stream = stream
    this.options = options
    this.state = 'inactive'
    FakeMediaRecorder.instances.push(this)
  }

  start(timeslice) {
    if (FakeMediaRecorder.startError) throw FakeMediaRecorder.startError
    this.state = 'recording'
    this.timeslice = timeslice
  }

  stop() {
    if (this.state === 'inactive') return
    this.state = 'inactive'
    this.onstop?.()
  }

  // A chunk of `bytes` bytes of audio, or any object with a `size`.
  hear(bytes) {
    const data = typeof bytes === 'number' ? new Blob([new Uint8Array(bytes)]) : bytes
    this.ondataavailable?.({ data })
  }

  crash() {
    this.onerror?.({})
  }
}
