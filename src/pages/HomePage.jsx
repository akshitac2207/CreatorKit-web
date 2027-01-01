import { useCallback } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth.js'
import { platformLabel } from './platforms.js'
import { DueReminders } from '../calendar/DueReminders.jsx'
import { FrostedFolderLookbook } from '@/components/ui/frosted-folder-lookbook'

// The four tools, as the sheets inside the studio folder. Clicking an opened sheet opens the tool.
export const STUDIO_SHEETS = [
  { image: '/folder/sheet-plan.svg', alt: 'A week of posts laid out as a checklist', code: 'Tool 01', title: 'Plan my week', detail: 'Hooks, scripts, captions', to: '/ideas' },
  { image: '/folder/sheet-repurpose.svg', alt: 'One video branching into many posts', code: 'Tool 02', title: 'Repurpose', detail: 'One video, many posts', to: '/repurpose' },
  { image: '/folder/sheet-calendar.svg', alt: 'A weekly calendar with scheduled posts', code: 'Tool 03', title: 'Calendar', detail: 'Schedule + reminders', to: '/calendar' },
  { image: '/folder/sheet-review.svg', alt: 'A rising chart of post results', code: 'Tool 04', title: 'Weekly review', detail: 'What worked, what next', to: '/review' },
]

export function HomePage() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const openTool = useCallback((_index, sheet) => navigate(sheet.to), [navigate])

  return (
    <main className="studio-page">
      <header className="board-header">
        <div>
          <p className="brand">CreatorKit</p>
          <h1>Your studio</h1>
          <p className="muted">Open the folder and pick a tool.</p>
        </div>
        <nav className="actions" aria-label="Studio">
          <button type="button" onClick={logout}>
            Log out
          </button>
        </nav>
      </header>

      <section className="studio-folder" aria-label="Your tools">
        <FrostedFolderLookbook
          title="CreatorKit"
          subtitle="Content studio"
          line="Four tools inside"
          footer="One idea in"
          wordmark="Studio"
          sheets={STUDIO_SHEETS}
          onSheetSelect={openTool}
          openLabel="Open your tools"
          closeLabel="Close folder"
          background="transparent"
          height="min(78svh, 720px)"
        />
      </section>

      <div className="studio-details">
        <section className="card" aria-label="Your profile">
          <h2>Profile</h2>
          <p className="muted">Signed in as {user.email}</p>
          <dl className="summary">
            <dt>Niche</dt>
            <dd>{user.niche}</dd>
            <dt>Goal</dt>
            <dd>{user.goal}</dd>
            <dt>Platforms</dt>
            <dd>{user.platforms?.length ? user.platforms.map(platformLabel).join(', ') : 'None yet'}</dd>
          </dl>
        </section>
        <section className="card" aria-label="All tools">
          <h2>All tools</h2>
          <nav className="actions">
            <Link className="button primary" to="/ideas">
              Plan my week
            </Link>
            <Link className="button" to="/repurpose">
              Repurpose content
            </Link>
            <Link className="button" to="/calendar">
              Calendar
            </Link>
            <Link className="button" to="/review">
              Weekly review
            </Link>
            <Link className="button" to="/videos">
              Videos
            </Link>
            <Link className="button" to="/analytics">
              Analytics
            </Link>
            <Link className="button" to="/settings/voice">
              Brand voice
            </Link>
            <Link className="button" to="/settings/identity">
              Your identity
            </Link>
            <Link className="button" to="/settings/instagram">
              Instagram
            </Link>
            <Link className="button" to="/onboarding">
              Edit profile
            </Link>
            <Link className="button" to="/settings/account">
              Account settings
            </Link>
          </nav>
        </section>
        <DueReminders />
      </div>
    </main>
  )
}
