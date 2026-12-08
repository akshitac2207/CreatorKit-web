import { useCallback, useEffect, useState } from 'react'
import * as api from '../api/client.js'
import { useAuth } from '../auth/useAuth.js'

// Mutable so tests can shorten the waits.
export const timing = {
  pollMs: 2000,
  slowAfterMs: 20000, // still "queued" after this long: the agents service may be down
  maxPollFailures: 3,
}

const storageKey = (kind, userId) => `creatorkit.${kind}Job.${userId}`

function readJobId(kind, userId) {
  try {
    return localStorage.getItem(storageKey(kind, userId))
  } catch {
    return null
  }
}

function writeJobId(kind, userId, id) {
  try {
    if (id) localStorage.setItem(storageKey(kind, userId), id)
    else localStorage.removeItem(storageKey(kind, userId))
  } catch {
    // Storage unavailable: the plan just won't be remembered across reloads.
  }
}

const isActive = (job) => job?.status === 'queued' || job?.status === 'running'

/**
 * Creates agent jobs with create(token, ...args) and polls GET /jobs/:id until they finish.
 * Remembers the user's latest job of this kind so the page shows it again after a reload.
 *
 * phase: idle | loading | starting | queued | running | done | failed
 */
export function useAgentJob(kind, create) {
  const { user, withAuth } = useAuth()
  const userId = user?.id

  const [jobId, setJobId] = useState(() => readJobId(kind, userId))
  const [job, setJob] = useState(null)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState('')
  const [pollFailed, setPollFailed] = useState(false)
  const [pollRound, setPollRound] = useState(0)
  const [slowJobId, setSlowJobId] = useState(null)

  useEffect(() => {
    if (!jobId) return undefined
    let cancelled = false
    let timer
    let failures = 0

    async function poll() {
      try {
        const { job: latest } = await withAuth((token) => api.getJob(token, jobId))
        if (cancelled) return
        failures = 0
        setJob(latest)
        if (isActive(latest)) timer = setTimeout(poll, timing.pollMs)
      } catch (err) {
        if (cancelled || err.status === 401) return
        if (err.status === 404) {
          // The remembered job is gone (deleted, or another account's id).
          writeJobId(kind, userId, null)
          setJobId(null)
          setJob(null)
          return
        }
        failures += 1
        if (failures >= timing.maxPollFailures) setPollFailed(true)
        else timer = setTimeout(poll, timing.pollMs)
      }
    }

    poll()
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [jobId, kind, pollRound, userId, withAuth])

  // Mark the job as slow if it is still queued after slowAfterMs.
  const status = job?.status
  useEffect(() => {
    if (status !== 'queued') return undefined
    const timer = setTimeout(() => setSlowJobId(jobId), timing.slowAfterMs)
    return () => clearTimeout(timer)
  }, [status, jobId])
  const slow = status === 'queued' && slowJobId === jobId

  const start = useCallback(
    async (...args) => {
      setStarting(true)
      setError('')
      setPollFailed(false)
      try {
        const { job: created } = await withAuth((token) => create(token, ...args))
        writeJobId(kind, userId, created.id)
        setJob(created)
        setJobId(created.id)
      } catch (err) {
        setError(err.message)
      } finally {
        setStarting(false)
      }
    },
    [create, kind, userId, withAuth],
  )

  // Forget the current job and go back to idle (e.g. to start over with new input).
  const reset = useCallback(() => {
    writeJobId(kind, userId, null)
    setJobId(null)
    setJob(null)
    setError('')
    setPollFailed(false)
  }, [kind, userId])

  const retryPolling = useCallback(() => {
    setPollFailed(false)
    setPollRound((n) => n + 1)
  }, [])

  let phase
  if (starting) phase = 'starting'
  else if (job) phase = job.status
  else phase = jobId ? 'loading' : 'idle'

  return { phase, job, error, pollFailed, slow, start, retryPolling, reset }
}
