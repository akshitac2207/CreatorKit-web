import { ApiError, resolveUrl } from '../api/client.js'

export class UploadCancelled extends Error {
  constructor() {
    super('The upload was cancelled.')
    this.name = 'UploadCancelled'
  }
}

function errorMessage(xhr) {
  try {
    const { error } = JSON.parse(xhr.responseText)
    if (typeof error === 'string' && error) return error
  } catch {
    // S3 answers with XML, which carries nothing a person could act on.
  }
  return `The upload failed (status ${xhr.status}).`
}

// Sends `blob` to an upload target returned by POST /videos/upload-url, reporting progress.
//  - target "direct": a presigned S3 POST. The fields come first and the file last; no token.
//  - target "api":    a PUT to the API itself, with the token.
// Rejects with UploadCancelled if `signal` aborts, and with ApiError for a refusal or a network failure.
export function sendWithProgress({ upload, blob, token, onProgress, signal }) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new UploadCancelled())

    const xhr = new XMLHttpRequest()
    const direct = upload.target === 'direct'
    xhr.open(upload.method, direct ? upload.url : resolveUrl(upload.url))

    let body = blob
    if (direct) {
      body = new FormData()
      for (const [name, value] of Object.entries(upload.fields ?? {})) body.append(name, value)
      body.append('file', blob)
    } else {
      for (const [name, value] of Object.entries(upload.headers ?? {})) xhr.setRequestHeader(name, value)
      if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded, event.total)
    }
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new ApiError(xhr.status, errorMessage(xhr)))
    xhr.onerror = () =>
      reject(new ApiError(0, "The upload could not be completed. Check your connection and try again."))
    xhr.ontimeout = xhr.onerror
    xhr.onabort = () => reject(new UploadCancelled())

    signal?.addEventListener('abort', () => xhr.abort(), { once: true })
    xhr.send(body)
  })
}
