import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth.js'
import { AuthForm } from './AuthForm.jsx'

const MIN_PASSWORD = 8
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validate(email, password, { inviteCode, consent }) {
  if (!EMAIL_RE.test(email)) return 'Enter a valid email address.'
  if (password.length < MIN_PASSWORD) return `Password must be at least ${MIN_PASSWORD} characters.`
  if (!inviteCode) return 'Enter your invitation code.'
  if (!consent) return 'You must accept the Privacy Notice to create an account.'
  return null
}

export function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()

  return (
    <AuthForm
      title="Create your account"
      submitLabel="Create account"
      pendingLabel="Creating account…"
      pilot
      validate={validate}
      onSubmit={async (email, password, { inviteCode }) => {
        await register(email, password, inviteCode)
        navigate('/onboarding', { replace: true })
      }}
      footer={
        <>
          Already have an account? <Link to="/login">Log in</Link>
        </>
      }
    />
  )
}
