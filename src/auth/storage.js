export const STORAGE_KEY = 'creatorkit.auth'

// Returns { token, user } or null. Missing, blocked or corrupt storage means logged out.
export function loadAuth() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY))
    if (typeof data?.token === 'string' && data.user && typeof data.user === 'object') return data
  } catch {
    // fall through
  }
  return null
}

export function saveAuth(auth) {
  try {
    if (auth) localStorage.setItem(STORAGE_KEY, JSON.stringify(auth))
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Storage unavailable (private mode etc.): the session lasts until reload.
  }
}
