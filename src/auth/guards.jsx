import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from './useAuth.js'
import { nextPath } from './nextPath.js'

export function RequireAuth() {
  const { token } = useAuth()
  return token ? <Outlet /> : <Navigate to="/login" replace />
}

export function GuestOnly() {
  const { token, user } = useAuth()
  return token ? <Navigate to={nextPath(user)} replace /> : <Outlet />
}

export function DefaultRedirect() {
  const { token, user } = useAuth()
  return <Navigate to={token ? nextPath(user) : '/login'} replace />
}
