import { useState } from 'react'
import { Link } from 'react-router-dom'

// Shared email + password form for register and login. With `pilot`, it also asks for an
// invitation code and for consent to the Privacy Notice.
export function AuthForm({ title, submitLabel, pendingLabel, onSubmit, validate, footer, pilot = false }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [consent, setConsent] = useState(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    const extras = pilot ? { inviteCode: inviteCode.trim(), consent } : undefined
    const problem = validate?.(email.trim(), password, extras)
    if (problem) return setError(problem)

    setError('')
    setPending(true)
    try {
      await onSubmit(email.trim(), password, extras)
    } catch (err) {
      setError(err.message)
      setPending(false)
    }
  }

  return (
    <main className="page">
      <form className="card" onSubmit={handleSubmit} noValidate>
        <p className="brand">CreatorKit</p>
        <h1>{title}</h1>

        <label className="field">
          <span>Email</span>
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>

        <label className="field">
          <span>Password</span>
          <input
            type="password"
            autoComplete={submitLabel === 'Log in' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>

        {pilot && (
          <>
            <label className="field">
              <span>Invitation code</span>
              <input
                type="text"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
                required
              />
            </label>

            <label className="checkbox">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                required
              />
              <span>
                I have read and accept the{' '}
                <Link to="/privacy" target="_blank" rel="noopener noreferrer">
                  Privacy Notice
                </Link>
                .
              </span>
            </label>
          </>
        )}

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="primary" disabled={pending}>
          {pending ? pendingLabel : submitLabel}
        </button>

        <p className="muted">{footer}</p>
      </form>
    </main>
  )
}
