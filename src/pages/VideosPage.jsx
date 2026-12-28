import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import * as api from '../api/client.js'
import { useAuth } from '../auth/useAuth.js'
import { EditPlanPanel } from '../videos/EditPlanPanel.jsx'
import { formatDate, formatDuration, formatSize } from '../videos/format.js'
import { readVideoMetadata } from '../videos/inspect.js'
import { KEEP_DAYS, MAX_VIDEOS, MAX_VIDEO_SECONDS, maxVideoMb } from '../videos/limits.js'
import { discardUpload, newUploadJob, runUpload } from '../videos/uploadVideo.js'
import { checkDuration, checkFile, videoContentType } from '../videos/validate.js'
import { ReachScorePanel } from '../videos/ReachScorePanel.jsx'
import { UploadCancelled } from '../videos/xhrUpload.js'
import './videos.css'

const CAP_MESSAGE = `You already have ${MAX_VIDEOS} videos. Delete one before uploading another.`
const UNREADABLE_NOTICE =
  'This browser could not read the video, which can happen with some phone videos. You may still upload it, but its duration is unknown and a placeholder will be shown in place of a thumbnail.'
const NO_THUMBNAIL_NOTICE =
  'A thumbnail could not be created from this video. You may still upload it, and a placeholder will be shown in its place.'
const ONE_AT_A_TIME_NOTICE = 'Only one video may be uploaded at a time, so the first of those chosen has been used.'

function Placeholder({ label }) {
  return (
    <div className="thumb thumb-placeholder" role="img" aria-label={label}>
      <span aria-hidden="true">No thumbnail</span>
    </div>
  )
}

function Limits() {
  return (
    <section className="card wide" aria-labelledby="video-limits">
      <h2 id="video-limits">Limits</h2>
      <ul className="limits">
        <li>Videos must be in MP4 or MOV format.</li>
        <li>Each video may be at most {maxVideoMb()} MB.</li>
        <li>Each video may be at most {MAX_VIDEO_SECONDS} seconds long.</li>
        <li>You may keep at most {MAX_VIDEOS} videos at a time.</li>
        <li>Each video is kept for {KEEP_DAYS} days and is then deleted automatically.</li>
      </ul>
      <p className="muted">
        Videos may be processed by an AI service. See the <Link to="/privacy">Privacy Notice</Link>.
      </p>
    </section>
  )
}

function UploadMeter({ percent }) {
  return (
    <div>
      <div
        className="meter"
        role="progressbar"
        aria-label="Upload progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${percent} per cent`}
      >
        <div className="meter-fill" style={{ width: `${percent}%` }} />
      </div>
      <p className="muted">{percent} per cent uploaded</p>
    </div>
  )
}

// Choosing a file (by picker or drag and drop), checking it, and uploading it.
function UploadPanel({ count, onUploaded, onReserved }) {
  const { withAuth } = useAuth()
  const [item, setItem] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [previewUrl, setPreviewUrl] = useState(null)
  const inputRef = useRef(null)
  const jobRef = useRef(null)
  const controllerRef = useRef(null)
  const attemptRef = useRef(0)
  const busy = item?.status === 'checking' || item?.status === 'uploading'
  const thumbnail = item?.thumbnail ?? null

  useEffect(() => {
    if (!thumbnail) return setPreviewUrl(null)
    const url = URL.createObjectURL(thumbnail)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [thumbnail])

  // Leaving the page cancels a transfer in progress and releases its slot.
  useEffect(() => () => controllerRef.current?.abort(), [])

  async function selectFiles(files) {
    const file = files?.[0]
    if (!file || busy) return
    const attempt = ++attemptRef.current

    const problem = checkFile(file) || (count >= MAX_VIDEOS ? CAP_MESSAGE : '')
    if (problem) return setItem({ status: 'refused', file, problem })

    setItem({ status: 'checking', file })
    const { duration, thumbnail: frame } = await readVideoMetadata(file)
    if (attempt !== attemptRef.current) return

    const tooLong = checkDuration(duration)
    if (tooLong) return setItem({ status: 'refused', file, problem: tooLong })

    const notices = []
    if (duration === null) notices.push(UNREADABLE_NOTICE)
    else if (!frame) notices.push(NO_THUMBNAIL_NOTICE)
    if (files.length > 1) notices.push(ONE_AT_A_TIME_NOTICE)

    jobRef.current = newUploadJob({
      file,
      contentType: videoContentType(file),
      durationSeconds: duration,
      thumbnail: frame,
    })
    setItem({ status: 'ready', file, duration, thumbnail: frame, notices })
  }

  async function start() {
    const job = jobRef.current
    const controller = new AbortController()
    controllerRef.current = controller
    setItem((current) => ({ ...current, status: 'uploading', progress: 0, error: '' }))
    try {
      await runUpload(job, {
        withAuth,
        signal: controller.signal,
        onReserved,
        onProgress: (progress) => setItem((current) => ({ ...current, progress })),
      })
      jobRef.current = null
      onReserved(null)
      setItem(null)
      onUploaded()
    } catch (err) {
      if (err instanceof UploadCancelled) {
        await discardUpload(job, { withAuth })
        onReserved(null)
        setItem((current) => ({ ...current, status: 'cancelled' }))
      } else {
        setItem((current) => ({ ...current, status: 'failed', error: err.message }))
      }
    }
  }

  async function discard() {
    attemptRef.current += 1
    if (jobRef.current) await discardUpload(jobRef.current, { withAuth })
    jobRef.current = null
    onReserved(null)
    setItem(null)
  }

  return (
    <section className="card wide" aria-labelledby="video-upload">
      <h2 id="video-upload">Upload a video</h2>

      <div
        className={`dropzone${dragging ? ' is-dragging' : ''}`}
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragging(false)
          selectFiles(event.dataTransfer.files)
        }}
      >
        <p>Drag an MP4 or MOV video here, or</p>
        <button type="button" onClick={() => inputRef.current.click()} disabled={busy}>
          Choose a video
        </button>
        <input
          ref={inputRef}
          type="file"
          hidden
          aria-label="Video file"
          accept=".mp4,.mov,video/mp4,video/quicktime"
          onChange={(event) => {
            selectFiles(event.target.files)
            event.target.value = ''
          }}
        />
      </div>

      {item?.status === 'checking' && <p role="status">Checking the video…</p>}

      {item?.status === 'refused' && (
        <p className="error" role="alert">
          {item.problem}
        </p>
      )}

      {item && ['ready', 'uploading', 'failed', 'cancelled'].includes(item.status) && (
        <div className="upload-item">
          <div className="upload-summary">
            {previewUrl ? (
              <img className="thumb" src={previewUrl} alt="Thumbnail taken from the chosen video" />
            ) : (
              <Placeholder label="Placeholder in place of a thumbnail" />
            )}
            <dl className="summary">
              <dt>File</dt>
              <dd>{item.file.name}</dd>
              <dt>Size</dt>
              <dd>{formatSize(item.file.size)}</dd>
              <dt>Duration</dt>
              <dd>{item.duration == null ? 'Unknown' : formatDuration(item.duration)}</dd>
            </dl>
          </div>

          {item.notices?.map((notice) => (
            <p key={notice} className="muted" role="status">
              {notice}
            </p>
          ))}

          {item.status === 'uploading' && <UploadMeter percent={item.progress ?? 0} />}

          {item.status === 'failed' && (
            <p className="error" role="alert">
              The upload failed. {item.error}
            </p>
          )}
          {item.status === 'cancelled' && <p role="status">The upload was cancelled.</p>}

          <div className="actions">
            {item.status === 'ready' && (
              <button type="button" className="primary" onClick={start}>
                Upload video
              </button>
            )}
            {item.status === 'uploading' && (
              <button type="button" onClick={() => controllerRef.current?.abort()}>
                Cancel upload
              </button>
            )}
            {(item.status === 'failed' || item.status === 'cancelled') && (
              <button type="button" className="primary" onClick={start}>
                {item.status === 'failed' ? 'Retry upload' : 'Upload again'}
              </button>
            )}
            {item.status !== 'uploading' && (
              <button type="button" onClick={discard}>
                {item.status === 'ready' ? 'Choose a different video' : 'Discard'}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

// One video in the list: details, an inline player and a delete button that asks first.
function VideoRow({ video, onDeleted, onLinkExpired }) {
  const { withAuth } = useAuth()
  const [playing, setPlaying] = useState(false)
  const [scoring, setScoring] = useState(false)
  const [planning, setPlanning] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const keepRef = useRef(null)
  const playerId = useId()
  const ready = video.status === 'ready'
  const description = `video uploaded on ${formatDate(video.createdAt)}`

  useEffect(() => {
    if (confirming) keepRef.current?.focus()
  }, [confirming])

  async function remove() {
    setPending(true)
    setError('')
    try {
      await withAuth((token) => api.deleteVideo(token, video.id))
      onDeleted(video.id)
    } catch (err) {
      setError(err.message)
      setPending(false)
    }
  }

  return (
    <li className="video-row">
      {video.thumbnailUrl ? (
        <img
          className="thumb"
          src={api.resolveUrl(video.thumbnailUrl)}
          alt={`Thumbnail of the ${description}`}
        />
      ) : (
        <Placeholder label={`Placeholder in place of a thumbnail for the ${description}`} />
      )}

      <div className="video-details">
        <h3>{ready ? `Video of ${formatDate(video.createdAt)}` : 'Upload not completed'}</h3>
        <dl className="summary">
          <dt>Duration</dt>
          <dd>{video.durationSeconds ? formatDuration(video.durationSeconds) : 'Unknown'}</dd>
          <dt>Size</dt>
          <dd>{formatSize(video.sizeBytes)}</dd>
          <dt>Availability</dt>
          <dd>Available until {formatDate(video.expiresAt)}</dd>
        </dl>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        {playing && ready && (
          <video
            id={playerId}
            className="player"
            controls
            preload="metadata"
            aria-label={`Player for the ${description}`}
            src={api.resolveUrl(video.playbackUrl)}
            poster={video.thumbnailUrl ? api.resolveUrl(video.thumbnailUrl) : undefined}
            onError={() => {
              setPlaying(false)
              setError('The video could not be played. Its link may have expired, so the list has been refreshed.')
              onLinkExpired()
            }}
          />
        )}

        {confirming ? (
          <div className="confirm" role="group" aria-label={`Confirm deletion of the ${description}`}>
            <p>Delete this video permanently? This cannot be undone.</p>
            <div className="actions">
              <button type="button" className="danger" onClick={remove} disabled={pending}>
                {pending ? 'Deleting…' : 'Delete video'}
              </button>
              <button type="button" ref={keepRef} onClick={() => setConfirming(false)} disabled={pending}>
                Keep video
              </button>
            </div>
          </div>
        ) : (
          <div className="actions">
            {ready && (
              <button
                type="button"
                aria-expanded={playing}
                aria-controls={playing ? playerId : undefined}
                aria-label={`${playing ? 'Close player for the' : 'Play the'} ${description}`}
                onClick={() => setPlaying((value) => !value)}
              >
                {playing ? 'Close player' : 'Play'}
              </button>
            )}
            {ready && (
              <button
                type="button"
                aria-expanded={scoring}
                aria-label={`${scoring ? 'Hide the Reach Score for the' : 'Get a Reach Score for the'} ${description}`}
                onClick={() => setScoring((value) => !value)}
              >
                {scoring ? 'Hide Reach Score' : 'Reach Score'}
              </button>
            )}
            {ready && (
              <button
                type="button"
                aria-expanded={planning}
                aria-label={`${planning ? 'Hide the edit plan for the' : 'Plan the edit of the'} ${description}`}
                onClick={() => setPlanning((value) => !value)}
              >
                {planning ? 'Hide edit plan' : 'Edit plan'}
              </button>
            )}
            <button
              type="button"
              className="danger"
              aria-label={`Delete the ${description}`}
              onClick={() => setConfirming(true)}
            >
              Delete
            </button>
          </div>
        )}

        {scoring && ready && <ReachScorePanel video={video} />}
        {planning && ready && <EditPlanPanel video={video} />}
      </div>
    </li>
  )
}

export function VideosPage() {
  const { withAuth } = useAuth()
  const [videos, setVideos] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [message, setMessage] = useState('')
  const [reservedId, setReservedId] = useState(null)
  const headingRef = useRef(null)

  // Resolves with the outcome, or null when the session ended (the route guards take over).
  const fetchList = useCallback(
    () =>
      withAuth((token) => api.listVideos(token))
        .then((data) => ({ videos: data.videos, error: '' }))
        .catch((err) => (err.status === 401 ? null : { error: err.message })),
    [withAuth],
  )

  const show = useCallback((result) => {
    if (result?.videos) setVideos(result.videos)
    if (result) setLoadError(result.error)
    setLoaded(true)
  }, [])

  const refresh = useCallback(() => fetchList().then(show), [fetchList, show])

  useEffect(() => {
    let cancelled = false
    fetchList().then((result) => {
      if (!cancelled) show(result)
    })
    return () => {
      cancelled = true
    }
  }, [fetchList, show])

  // The upload being made now is shown by the upload panel, not as an incomplete video.
  const listed = videos.filter((video) => video.id !== reservedId)

  return (
    <main className="page">
      <div className="videos">
        <header className="card wide">
          <p className="brand">CreatorKit</p>
          <h1>Videos</h1>
          <p className="muted">Upload a short video, get its Reach Score, then play or delete it here.</p>
          <p className="muted">
            <Link to="/home">Return to your studio</Link>
          </p>
        </header>

        <Limits />

        <UploadPanel
          count={videos.length}
          onReserved={setReservedId}
          onUploaded={() => {
            setMessage('The video has been uploaded.')
            refresh()
          }}
        />

        <div role="status">{message && <p className="success">{message}</p>}</div>

        <section className="card wide" aria-labelledby="video-list">
          <h2 id="video-list" ref={headingRef} tabIndex={-1}>
            Your videos
          </h2>
          {loadError && (
            <p className="error" role="alert">
              {loadError}
            </p>
          )}
          {!loaded && !loadError && <p className="muted">Loading your videos…</p>}
          {loaded && !loadError && listed.length === 0 && (
            <p className="muted">You have not uploaded any videos.</p>
          )}
          {listed.length > 0 && (
            <ul className="video-list" aria-labelledby="video-list">
              {listed.map((video) => (
                <VideoRow
                  key={video.id}
                  video={video}
                  onLinkExpired={refresh}
                  onDeleted={(id) => {
                    setVideos((current) => current.filter((v) => v.id !== id))
                    setMessage('The video has been deleted.')
                    headingRef.current?.focus()
                  }}
                />
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  )
}
