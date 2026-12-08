import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth.js'
import { AuthForm } from './AuthForm.jsx'

const MIN_PASSWORD = 8
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validate(email, password) {
  if (!EMAIL_RE.test(email)) return 'Enter a valid email address.'
  if (password.length < MIN_PASSWORD) return `Password must be at least ${MIN_PASSWORD} characters.`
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
      validate={validate}
      onSubmit={async (email, password) => {
        await register(email, password)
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
