import { vi } from 'vitest'

// A stand-in for XMLHttpRequest. Tests drive it by hand (progress, respond, fail) or set
// `FakeXhr.onSend` to answer every request automatically.
export class FakeXhr {
  static instances = []
  static onSend = null

  static install() {
    FakeXhr.instances = []
    FakeXhr.onSend = null
    vi.stubGlobal('XMLHttpRequest', FakeXhr)
  }

  static answerWith(status, text = '') {
    FakeXhr.onSend = (xhr) => queueMicrotask(() => xhr.respond(status, text))
  }

  constructor() {
    this.upload = {}
    this.headers = {}
    this.status = 0
    this.responseText = ''
    this.aborted = false
    FakeXhr.instances.push(this)
  }

  open(method, url) {
    this.method = method
    this.url = url
  }

  setRequestHeader(name, value) {
    this.headers[name] = value
  }

  send(body) {
    this.body = body
    FakeXhr.onSend?.(this)
  }

  abort() {
    this.aborted = true
    this.onabort?.()
  }

  progress(loaded, total) {
    this.upload.onprogress?.({ lengthComputable: true, loaded, total })
  }

  respond(status, text = '') {
    this.status = status
    this.responseText = text
    this.onload?.()
  }

  fail() {
    this.onerror?.()
  }
}
