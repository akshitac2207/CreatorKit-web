import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import * as api from '../api/client.js'
import { useAuth } from '../auth/useAuth.js'

// Mutable so tests can watch where the browser is sent.
export const browser = { goTo: (url) => window.location.assign(url) }

const formatDate = (iso) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })

// Connect or disconnect the creator's Instagram account.
export function InstagramPage() {
  const { withAuth } = useAuth()
  const location = useLocation()
  const [status, setStatus] = useState(null)
  const [error, setError] = useState(location.state?.error ?? '')
  const [pending, setPending] = useState(false)

  useEffect(() => {
    let cancelled = false
    withAuth((token) => api.getInstagram(token))
      .then((found) => !cancelled && setStatus(found))
      .catch((err) => !cancelled && err.status !== 401 && setError(err.message))
    return () => {
      cancelled = true
    }
  }, [withAuth])

  async function run(action) {
    setPending(true)
    setError('')
    try {
      await action()
    } catch (err) {
      setError(err.message)
    } finally {
      setPending(false)
    }
  }

  const connect = () =>
    run(async () => {
      const { url } = await withAuth((token) => api.startInstagramConnect(token))
      browser.goTo(url)
    })
  const disconnect = () =>
    run(async () => {
      await withAuth((token) => api.disconnectInstagram(token))
      setStatus((current) => ({ ...current, account: null }))
    })

  const account = status?.account
  return (
    <main className="page">
      <section className="card wide">
        <p className="brand">CreatorKit</p>
        <h1>Instagram</h1>
        <p className="muted">
          Post reels from your calendar and bring their results back. Nothing is posted until you
          press Post now.
        </p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {!status && !error && <p className="muted">Checking your connection…</p>}

        {status && !status.configured && (
          <p role="status">
            Instagram isn't set up on this server yet. You can still post by hand and log your
            results on the calendar.
          </p>
        )}

        {status?.configured && !account && (
          <>
            <p>
              You need an Instagram <strong>creator or business</strong> account. During the pilot,
              your account must also be added as a tester first.
            </p>
            <div>
              <button type="button" className="primary" onClick={connect} disabled={pending}>
                {pending ? 'Opening Instagram…' : 'Connect Instagram'}
              </button>
            </div>
          </>
        )}

        {account && (
          <>
            <p role="status">
              Connected as <strong>@{account.username}</strong> until {formatDate(account.expiresAt)}.
              It renews itself when you post.
            </p>
            {!account.canPublish && <p className="error">Posting wasn't allowed. Connect again and allow it.</p>}
            {!account.canReadResults && (
              <p className="error">Reading results wasn't allowed. Connect again and allow it.</p>
            )}
            {!status.videosReachable && (
              <p className="muted">
                Posting is off on this server: Instagram can only fetch videos kept in S3 storage.
              </p>
            )}
            <div className="actions">
              <button type="button" onClick={connect} disabled={pending}>
                Connect again
              </button>
              <button type="button" className="danger" onClick={disconnect} disabled={pending}>
                Disconnect
              </button>
            </div>
            <p className="muted hint">
              Disconnecting deletes our access. Reels already on Instagram stay there.
            </p>
          </>
        )}
        <div className="actions">
          <Link className="button" to="/calendar">
            Calendar
          </Link>
          <Link className="button" to="/home">
            Back to studio
          </Link>
        </div>
      </section>
    </main>
  )
}

// Instagram sends the browser here with a one-time code.
export function InstagramCallbackPage() {
  const { withAuth } = useAuth()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const used = useRef(false)

  useEffect(() => {
    // The code works once, and React runs effects twice in development.
    if (used.current) return
    used.current = true
    // Replacing the address also takes the code out of the browser's history.
    const finish = (error) => navigate('/settings/instagram', { replace: true, state: error ? { error } : null })

    const code = params.get('code')
    const state = params.get('state')
    if (!code || !state) {
      finish(
        params.get('error') === 'access_denied'
          ? 'You cancelled the connection on Instagram.'
          : "Instagram didn't complete the connection. Try again.",
      )
      return
    }
    withAuth((token) => api.finishInstagramConnect(token, code, state))
      .then(() => finish())
      .catch((err) => err.status !== 401 && finish(err.message))
  }, [navigate, params, withAuth])

  return (
    <main className="page">
      <section className="card wide" role="status">
        <p className="brand">CreatorKit</p>
        <h1>Connecting Instagram…</h1>
      </section>
    </main>
  )
}
