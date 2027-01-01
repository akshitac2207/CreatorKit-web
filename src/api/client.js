const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000'

export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export async function request(path, { method = 'GET', body, token } = {}) {
  const headers = {}
  // A FormData body sets its own multipart Content-Type, boundary included.
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`

  let res
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body === undefined || isForm ? body : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your connection and try again.")
  }

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new ApiError(res.status, data.error || `Request failed (${res.status})`)
  }
  return data
}

// Registration is only possible with consent to the Privacy Notice, so it is always true.
export const register = (email, password, inviteCode) =>
  request('/auth/register', { method: 'POST', body: { email, password, inviteCode, consent: true } })

export const login = (email, password) =>
  request('/auth/login', { method: 'POST', body: { email, password } })

export const updateProfile = (token, profile) =>
  request('/profile', { method: 'PUT', body: profile, token })

export const createPlanJob = (token) =>
  request('/jobs', { method: 'POST', body: { type: 'plan' }, token })

export const getJob = (token, id) => request(`/jobs/${encodeURIComponent(id)}`, { token })

export const scheduleEntries = (token, entries) =>
  request('/calendar', { method: 'POST', body: { entries }, token })

export const listCalendar = (token, from, to) =>
  request(
    `/calendar?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`,
    { token },
  )

export const listDueReminders = (token) => request('/calendar/due', { token })

export const updateEntry = (token, id, changes) =>
  request(`/calendar/${encodeURIComponent(id)}`, { method: 'PATCH', body: changes, token })

export const deleteEntry = (token, id) =>
  request(`/calendar/${encodeURIComponent(id)}`, { method: 'DELETE', token })

export const createRepurposeJob = (token, input) =>
  request('/jobs', { method: 'POST', body: { type: 'repurpose', ...input }, token })

// Reserves an upload; the response says where to send the file (S3 or the API).
export const createUpload = (token, { fileName, size }) =>
  request('/uploads', { method: 'POST', body: { fileName, size }, token })

export async function uploadFile(token, upload, file) {
  const direct = upload.target === 'direct' // presigned S3 URL: no API token
  const headers = { ...upload.headers }
  if (!direct && token) headers.Authorization = `Bearer ${token}`

  let res
  try {
    res = await fetch(direct ? upload.url : `${BASE_URL}${upload.url}`, {
      method: upload.method,
      headers,
      body: file,
    })
  } catch {
    throw new ApiError(0, "Couldn't upload the file. Check your connection and try again.")
  }
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new ApiError(direct ? 0 : res.status, data.error || `Upload failed (${res.status})`)
  }
}

export const getVoice = (token) => request('/profile/voice', { token })

export const saveVoice = (token, voice) =>
  request('/profile/voice', { method: 'PUT', body: voice, token })

export const logResults = (token, results) =>
  request('/analytics', { method: 'POST', body: results, token })

export function listAnalytics(token, { postId, latest } = {}) {
  const query = new URLSearchParams()
  if (postId) query.set('postId', postId)
  if (latest) query.set('latest', 'true')
  const qs = query.toString()
  return request(`/analytics${qs ? `?${qs}` : ''}`, { token })
}

export const updateLog = (token, id, changes) =>
  request(`/analytics/${encodeURIComponent(id)}`, { method: 'PUT', body: changes, token })

export const createReviewJob = (token) =>
  request('/jobs', { method: 'POST', body: { type: 'review' }, token })

// The account holder's own data as a JSON document.
export const exportMyData = (token) => request('/me/export', { token })

// Permanently deletes the account and its data. The password confirms the request.
export const deleteMyData = (token, password) =>
  request('/me', { method: 'DELETE', body: { password }, token })

// Video URLs from the local API storage are relative to the API; S3 URLs are absolute.
export const resolveUrl = (url) => (url.startsWith('/') ? `${BASE_URL}${url}` : url)

export const listVideos = (token) => request('/videos', { token })

export const createVideoUpload = (token, { contentType, sizeBytes, durationSeconds }) =>
  request('/videos/upload-url', {
    method: 'POST',
    body: { contentType, sizeBytes, durationSeconds, thumbnailType: 'image/jpeg' },
    token,
  })

export const completeVideo = (token, id) =>
  request(`/videos/${encodeURIComponent(id)}/complete`, { method: 'POST', token })

export const deleteVideo = (token, id) =>
  request(`/videos/${encodeURIComponent(id)}`, { method: 'DELETE', token })

// Step 7: score one uploaded reel. The API returns the existing analysis for the same video
// and caption unless fresh is true.
export const createAnalyzeJob = (token, videoId, { caption = '', fresh = false } = {}) =>
  request('/jobs', {
    method: 'POST',
    body: { type: 'analyze', videoId, caption, ...(fresh ? { fresh: true } : {}) },
    token,
  })

// Step 8: plan the cuts and effects of one uploaded video. As above, the same video, style and
// notes return the existing plan unless fresh is true.
export const createEditJob = (token, videoId, { style = 'dance', notes = '', fresh = false } = {}) =>
  request('/jobs', {
    method: 'POST',
    body: { type: 'edit', videoId, style, notes, ...(fresh ? { fresh: true } : {}) },
    token,
  })

// Queues a transcription of a short recording. `style` is roman, native or english. The answer
// is a job: read it with getJob until it is done, and its result is { text }.
export function transcribeVoice(token, audio, style) {
  const form = new FormData()
  form.append('style', style)
  form.append('audio', audio)
  return request('/voice/transcribe', { method: 'POST', body: form, token })
}

// Who the creator is and what they post about; plans read it.
export const getIdentity = (token) => request('/profile/identity', { token })
export const saveIdentity = (token, identity) =>
  request('/profile/identity', { method: 'PUT', body: identity, token })
// Trends, places and dates for the saved city, or null.
export const getLocal = (token) => request('/profile/local', { token })

// Reach and best posting time, worked out by the API from logged results.
export const getInsights = (token) => request('/insights', { token })
export const createRecoverJob = (token) =>
  request('/jobs', { method: 'POST', body: { type: 'recover' }, token })

export const getInstagram = (token) => request('/instagram', { token })
export const startInstagramConnect = (token) => request('/instagram/connect', { method: 'POST', token })
export const finishInstagramConnect = (token, code, state) =>
  request('/instagram/callback', { method: 'POST', body: { code, state }, token })
export const disconnectInstagram = (token) => request('/instagram', { method: 'DELETE', token })
// The latest attempt to post this on Instagram. Asking also moves the attempt along.
export const getInstagramPost = (token, postId) =>
  request(`/instagram/posts?postId=${encodeURIComponent(postId)}`, { token })
export const createInstagramPost = (token, { postId, videoId, caption }) =>
  request('/instagram/posts', { method: 'POST', body: { postId, videoId, caption }, token })
export const pullInstagramResults = (token, id) =>
  request(`/instagram/posts/${encodeURIComponent(id)}/results`, { method: 'POST', token })
