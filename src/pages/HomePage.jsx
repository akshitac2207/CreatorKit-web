import { Link } from 'react-router-dom'
import { useAuth } from '../auth/useAuth.js'
import { platformLabel } from './platforms.js'
import { DueReminders } from '../calendar/DueReminders.jsx'

export function HomePage() {
  const { user, logout } = useAuth()

  return (
    <main className="page">
      <section className="card wide">
        <p className="brand">CreatorKit</p>
        <h1>You're all set</h1>
        <p className="muted">Signed in as {user.email}</p>

        <dl className="summary">
          <dt>Niche</dt>
          <dd>{user.niche}</dd>
          <dt>Goal</dt>
          <dd>{user.goal}</dd>
          <dt>Platforms</dt>
          <dd>{user.platforms?.length ? user.platforms.map(platformLabel).join(', ') : 'None yet'}</dd>
        </dl>

        <div className="actions">
          <Link className="button primary" to="/ideas">
            Plan my week
          </Link>
          <Link className="button" to="/repurpose">
            Repurpose content
          </Link>
          <Link className="button" to="/calendar">
            Calendar
          </Link>
          <Link className="button" to="/analytics">
            Analytics
          </Link>
          <Link className="button" to="/review">
            Weekly review
          </Link>
          <Link className="button" to="/settings/voice">
            Brand voice
          </Link>
          <Link className="button" to="/onboarding">
            Edit profile
          </Link>
          <button type="button" onClick={logout}>
            Log out
          </button>
        </div>
      </section>
      <DueReminders />
    </main>
  )
}
