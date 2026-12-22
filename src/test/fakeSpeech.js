import { vi } from 'vitest'

// A stand-in for SpeechRecognition. Tests play the browser's part: emit results and errors.
export class FakeRecognition {
  static instances = []
  static startError = null

  // Installs the fake under the standard name, or removes support when `supported` is false.
  static install({ supported = true } = {}) {
    FakeRecognition.instances = []
    FakeRecognition.startError = null
    vi.stubGlobal('SpeechRecognition', supported ? FakeRecognition : undefined)
    vi.stubGlobal('webkitSpeechRecognition', undefined)
  }

  static get last() {
    return FakeRecognition.instances.at(-1)
  }

  constructor() {
    this.started = false
    this.stopped = false
    this.aborted = false
    FakeRecognition.instances.push(this)
  }

  start() {
    if (FakeRecognition.startError) throw FakeRecognition.startError
    this.started = true
    this.onstart?.()
  }

  stop() {
    this.stopped = true
    this.onend?.()
  }

  abort() {
    this.aborted = true
  }

  // `results` is the session so far: [{ transcript, isFinal }, ...]; `resultIndex` the first that changed.
  say(results, resultIndex = 0) {
    this.onresult?.({
      resultIndex,
      results: results.map(({ transcript, isFinal }) => Object.assign([{ transcript }], { isFinal })),
    })
  }

  fail(error) {
    this.onerror?.({ error })
    this.onend?.()
  }
}
