import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from './useAuth.js'
import { nextPath } from './nextPath.js'

export function RequireAuth() {
  const { token } = useAuth()
  return token ? <Outlet /> : <Navigate to="/login" replace />
}

// Screens that need a saved niche and goal (the API rejects plan jobs without them).
export function RequireProfile() {
  const { user } = useAuth()
  return user?.niche && user?.goal ? <Outlet /> : <Navigate to="/onboarding" replace />
}

export function GuestOnly() {
  const { token, user } = useAuth()
  return token ? <Navigate to={nextPath(user)} replace /> : <Outlet />
}

export function DefaultRedirect() {
  const { token, user } = useAuth()
  return <Navigate to={token ? nextPath(user) : '/login'} replace />
}
