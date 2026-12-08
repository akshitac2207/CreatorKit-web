import { useCallback, useMemo, useState } from 'react'
import * as api from '../api/client.js'
import { AuthContext } from './context.js'
import { loadAuth, saveAuth } from './storage.js'

export function AuthProvider({ children }) {
  const [auth, setAuthState] = useState(loadAuth)

  const setAuth = useCallback((next) => {
    saveAuth(next)
    setAuthState(next)
  }, [])

  const register = useCallback(
    async (email, password) => {
      const { token, user } = await api.register(email, password)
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

  const saveProfile = useCallback(
    async (profile) => {
      try {
        const { user } = await api.updateProfile(auth?.token, profile)
        setAuth({ token: auth.token, user })
        return user
      } catch (err) {
        // Expired or revoked token: drop the session so the guards send the user to /login.
        if (err.status === 401) setAuth(null)
        throw err
      }
    },
    [auth, setAuth],
  )

  const value = useMemo(
    () => ({ token: auth?.token ?? null, user: auth?.user ?? null, register, login, logout, saveProfile }),
    [auth, register, login, logout, saveProfile],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
