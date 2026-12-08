import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth.js'
import { nextPath } from '../auth/nextPath.js'
import { AuthForm } from './AuthForm.jsx'

function validate(email, password) {
  if (!email || !password) return 'Enter your email and password.'
  return null
}

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()

  return (
    <AuthForm
      title="Welcome back"
      submitLabel="Log in"
      pendingLabel="Logging in…"
      validate={validate}
      onSubmit={async (email, password) => {
        const user = await login(email, password)
        navigate(nextPath(user), { replace: true })
      }}
      footer={
        <>
          New to CreatorKit? <Link to="/register">Create an account</Link>
        </>
      }
    />
  )
}
