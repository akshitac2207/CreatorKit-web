import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import * as api from '../api/client.js'
import { useAuth } from '../auth/useAuth.js'

// Mutable so tests can shorten the wait.
export const timing = { pollMs: 10_000 }
const MAX_CAPTION = 2200

const UNFINISHED = ['creating', 'processing', 'publishing']
const videoLabel = (video) =>
  `${video.durationSeconds ? `${Math.round(video.durationSeconds)} s video` : 'Video'}, uploaded ${new Date(video.createdAt).toLocaleString()}`

/**
 * The Instagram part of a calendar entry: review the caption, post now, wait for Instagram,
 * then open the reel and bring its results back. Shows nothing until an account is connected.
 */
export function PostToInstagram({ post, onPublished, onResults }) {
  const { withAuth } = useAuth()
  const [status, setStatus] = useState(null)
  const [attempt, setAttempt] = useState(null)
  const [videos, setVideos] = useState([])
  const [videoId, setVideoId] = useState('')
  const [caption, setCaption] = useState([post.caption, (post.hashtags ?? []).join(' ')].filter(Boolean).join('\n\n'))
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const postId = post.id
  useEffect(() => {
    let cancelled = false
    async function load() {
      const found = await withAuth((token) => api.getInstagram(token))
      if (cancelled || !found.account) return
      const [{ post: latest }, { videos: list }] = await Promise.all([
        withAuth((token) => api.getInstagramPost(token, postId)),
        withAuth((token) => api.listVideos(token)),
      ])
      if (cancelled) return
      const ready = list.filter((video) => video.status === 'ready')
      setAttempt(latest)
      setVideos(ready)
      setVideoId(ready[0]?.id ?? '')
      setStatus(found)
    }
    load().catch(() => {}) // the rest of the entry works without Instagram
    return () => {
      cancelled = true
    }
  }, [postId, withAuth])

  const unfinished = UNFINISHED.includes(attempt?.status)
  useEffect(() => {
    if (!unfinished) return undefined
    let cancelled = false
    let timer
    const check = async () => {
      try {
        const { post: latest } = await withAuth((token) => api.getInstagramPost(token, postId))
        if (cancelled) return
        setError('')
        setAttempt(latest)
        if (latest?.status === 'published') onPublished()
      } catch (err) {
        if (cancelled || err.status === 401) return
        setError(err.message)
      }
      timer = setTimeout(check, timing.pollMs)
    }
    timer = setTimeout(check, timing.pollMs)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
    // onPublished changes on every render of the editor; restarting the wait for it would stall it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unfinished, postId, withAuth])

  async function run(action) {
    setPending(true)
    setError('')
    setMessage('')
    try {
      await action()
    } catch (err) {
      setError(err.message)
    } finally {
      setPending(false)
    }
  }

  const postNow = () =>
    run(async () => {
      const { post: created } = await withAuth((token) => api.createInstagramPost(token, { postId, videoId, caption }))
      setAttempt(created)
    })
  const getResults = () =>
    run(async () => {
      const { saved } = await withAuth((token) => api.pullInstagramResults(token, attempt.id))
      setMessage(saved ? 'Results saved below.' : 'Nothing has changed since the last time.')
      if (saved) onResults()
    })

  if (!status) return null
  const published = attempt?.status === 'published'

  return (
    <section className="results-panel" aria-label="Instagram">
      <h3>Instagram</h3>
      {unfinished && (
        <p role="status">
          {attempt.error ?? 'Instagram is preparing your reel. Keep this open: it goes live as soon as it is ready, usually within a few minutes.'}
        </p>
      )}
      {published && (
        <>
          <p className="success" role="status">
            Your reel is live.{' '}
            {attempt.permalink && (
              <a href={attempt.permalink} target="_blank" rel="noreferrer">
                Open it on Instagram
              </a>
            )}
          </p>
          <div>
            <button type="button" onClick={getResults} disabled={pending}>
              {pending ? 'Asking Instagram…' : 'Get results from Instagram'}
            </button>
          </div>
        </>
      )}
      {attempt?.status === 'failed' && <p className="error">The last try didn't go through. {attempt.error}</p>}

      {!unfinished && !published && !status.videosReachable && (
        <p className="muted">Posting is off on this server: it needs S3 storage.</p>
      )}
      {!unfinished && !published && status.videosReachable && videos.length === 0 && (
        <p className="muted">
          <Link to="/videos">Upload the finished video</Link> first, then post it from here.
        </p>
      )}
      {!unfinished && !published && status.videosReachable && videos.length > 0 && (
        <>
          <label className="field">
            <span>Video to post</span>
            <select value={videoId} onChange={(e) => setVideoId(e.target.value)}>
              {videos.map((video) => (
                <option key={video.id} value={video.id}>
                  {videoLabel(video)}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Caption on Instagram</span>
            <textarea rows={5} maxLength={MAX_CAPTION} value={caption} onChange={(e) => setCaption(e.target.value)} />
          </label>
          <div>
            <button type="button" className="primary" onClick={postNow} disabled={pending || !videoId}>
              {pending ? 'Sending to Instagram…' : `Post now to @${status.account.username}`}
            </button>
          </div>
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="success" role="status">
          {message}
        </p>
      )}
    </section>
  )
}
