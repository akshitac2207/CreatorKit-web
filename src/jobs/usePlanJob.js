import { useCallback, useEffect, useState } from 'react'
import * as api from '../api/client.js'
import { useAuth } from '../auth/useAuth.js'

// Mutable so tests can shorten the waits.
export const timing = {
  pollMs: 2000,
  slowAfterMs: 20000, // still "queued" after this long: the agents service may be down
  maxPollFailures: 3,
}

const storageKey = (userId) => `creatorkit.planJob.${userId}`

function readJobId(userId) {
  try {
    return localStorage.getItem(storageKey(userId))
  } catch {
    return null
  }
}

function writeJobId(userId, id) {
  try {
    if (id) localStorage.setItem(storageKey(userId), id)
    else localStorage.removeItem(storageKey(userId))
  } catch {
    // Storage unavailable: the plan just won't be remembered across reloads.
  }
}

const isActive = (job) => job?.status === 'queued' || job?.status === 'running'

/**
 * Creates plan jobs and polls GET /jobs/:id until they finish.
 * Remembers the user's latest job id so the board shows it again after a reload.
 *
 * phase: idle | loading | starting | queued | running | done | failed
 */
export function usePlanJob() {
  const { user, withAuth } = useAuth()
  const userId = user?.id

  const [jobId, setJobId] = useState(() => readJobId(userId))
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
          writeJobId(userId, null)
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
  }, [jobId, pollRound, userId, withAuth])

  // Mark the job as slow if it is still queued after slowAfterMs.
  const status = job?.status
  useEffect(() => {
    if (status !== 'queued') return undefined
    const timer = setTimeout(() => setSlowJobId(jobId), timing.slowAfterMs)
    return () => clearTimeout(timer)
  }, [status, jobId])
  const slow = status === 'queued' && slowJobId === jobId

  const start = useCallback(async () => {
    setStarting(true)
    setError('')
    setPollFailed(false)
    try {
      const { job: created } = await withAuth((token) => api.createPlanJob(token))
      writeJobId(userId, created.id)
      setJob(created)
      setJobId(created.id)
    } catch (err) {
      setError(err.message)
    } finally {
      setStarting(false)
    }
  }, [userId, withAuth])

  const retryPolling = useCallback(() => {
    setPollFailed(false)
    setPollRound((n) => n + 1)
  }, [])

  let phase
  if (starting) phase = 'starting'
  else if (job) phase = job.status
  else phase = jobId ? 'loading' : 'idle'

  return { phase, job, error, pollFailed, slow, start, retryPolling }
}
