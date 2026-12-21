import { useCallback, useMemo, useState } from 'react'
import * as api from '../api/client.js'
import { AuthContext } from './context.js'
import { loadAuth, saveAuth } from './storage.js'

export function AuthProvider({ children }) {
  const [auth, setAuthState] = useState(loadAuth)
  const token = auth?.token ?? null

  const setAuth = useCallback((next) => {
    saveAuth(next)
    setAuthState(next)
  }, [])

  const register = useCallback(
    async (email, password, inviteCode) => {
      const { token, user } = await api.register(email, password, inviteCode)
      setAuth({ token, user })
      return user
    },
    [setAuth],
  )

  const login = useCallback(
    async (email, password) => {
      const { token, user } = await api.login(email, password)
      setAuth({ token, user })
      return user
    },
    [setAuth],
  )

  const logout = useCallback(() => setAuth(null), [setAuth])

  // Runs an authenticated API call. An expired or revoked token (401) drops the session,
  // so the route guards send the user to /login. Depends only on the token, so it stays
  // stable when the profile changes.
  const withAuth = useCallback(
    async (call) => {
      try {
        return await call(token)
      } catch (err) {
        if (err.status === 401) setAuth(null)
        throw err
      }
    },
    [token, setAuth],
  )

  const saveProfile = useCallback(
    async (profile) => {
      const { user } = await withAuth((t) => api.updateProfile(t, profile))
      setAuth({ token, user })
      return user
    },
    [withAuth, setAuth, token],
  )

  const value = useMemo(
    () => ({ token, user: auth?.user ?? null, register, login, logout, saveProfile, withAuth }),
    [token, auth, register, login, logout, saveProfile, withAuth],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
