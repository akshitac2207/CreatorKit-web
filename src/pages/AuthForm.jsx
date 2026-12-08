import { useState } from 'react'

// Shared email + password form for register and login.
export function AuthForm({ title, submitLabel, pendingLabel, onSubmit, validate, footer }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    const problem = validate?.(email.trim(), password)
    if (problem) return setError(problem)

    setError('')
    setPending(true)
    try {
      await onSubmit(email.trim(), password)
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
