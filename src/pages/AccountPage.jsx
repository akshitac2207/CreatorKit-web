import { useState } from 'react'
import { Link } from 'react-router-dom'
import * as api from '../api/client.js'
import { useAuth } from '../auth/useAuth.js'

const DELETE_PHRASE = 'DELETE MY DATA'

// Saves `data` to the user's device as a JSON file.
function saveJsonFile(data, fileName) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

function DownloadSection() {
  const { withAuth } = useAuth()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  async function download() {
    setPending(true)
    setError('')
    setDone(false)
    try {
      const data = await withAuth((token) => api.exportMyData(token))
      saveJsonFile(data, `creatorkit-data-${new Date().toISOString().slice(0, 10)}.json`)
      setDone(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="card wide" aria-labelledby="account-download">
      <h2 id="account-download">Download your data</h2>
      <p className="muted">
        Obtain a copy of the data held about you as a JSON file. Uploaded files are not included.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {done && (
        <p className="success" role="status">
          Your data has been downloaded.
        </p>
      )}
      <div>
        <button type="button" className="primary" onClick={download} disabled={pending}>
          {pending ? 'Preparing your data…' : 'Download my data'}
        </button>
      </div>
    </section>
  )
}

function DeleteSection() {
  const { token, logout } = useAuth()
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    if (!password) return setError('Enter your password.')
    if (confirmation.trim() !== DELETE_PHRASE) {
      return setError(`Type ${DELETE_PHRASE} exactly as shown to confirm.`)
    }

    setError('')
    setPending(true)
    try {
      // Called directly, not through withAuth: a rejected password must not end the session.
      await api.deleteMyData(token, password)
      logout()
    } catch (err) {
      setError(err.message)
      setPending(false)
    }
  }

  return (
    <form className="card wide" onSubmit={handleSubmit} noValidate aria-labelledby="account-delete">
      <h2 id="account-delete">Delete your data</h2>
      <p className="muted">
        This permanently deletes your account and the data associated with it. It cannot be
        reversed. You will be signed out once it is complete.
      </p>

      <label className="field">
        <span>Password</span>
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>

      <label className="field">
        <span>
          To confirm, type {DELETE_PHRASE}
        </span>
        <input
          type="text"
          autoComplete="off"
          spellCheck={false}
          value={confirmation}
          onChange={(e) => setConfirmation(e.target.value)}
        />
      </label>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <div>
        <button type="submit" className="danger" disabled={pending}>
          {pending ? 'Deleting…' : 'Delete my data'}
        </button>
      </div>
    </form>
  )
}

export function AccountPage() {
  const { user } = useAuth()

  return (
    <main className="page">
      <header className="card wide">
        <p className="brand">CreatorKit</p>
        <h1>Account settings</h1>
        <p className="muted">Signed in as {user.email}.</p>
        <p className="muted">
          <Link to="/privacy">Privacy Notice</Link> · <Link to="/home">Return to your studio</Link>
        </p>
      </header>
      <DownloadSection />
      <DeleteSection />
    </main>
  )
}
