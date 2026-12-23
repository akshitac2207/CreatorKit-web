import { useSyncExternalStore } from 'react'

const stores = []

// A remembered choice from a fixed list, kept in localStorage (inside try/catch) and shared by
// every voice control on the page. Where storage is blocked, the choice lasts until reload.
export function createChoiceStore({ key, values, fallback }) {
  const listeners = new Set()
  let chosen = null

  const get = () => {
    if (chosen) return chosen
    try {
      const stored = localStorage.getItem(key)
      if (values.includes(stored)) return stored
    } catch {
      // Storage unavailable: use the default.
    }
    return fallback
  }

  const set = (value) => {
    if (!values.includes(value)) return
    chosen = value
    try {
      localStorage.setItem(key, value)
    } catch {
      // Not remembered beyond this visit.
    }
    listeners.forEach((listener) => listener())
  }

  const subscribe = (listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  const store = { get, set, reset: () => (chosen = null), useValue: () => useSyncExternalStore(subscribe, get) }
  stores.push(store)
  return store
}

// For tests: forget every in-memory choice.
export const resetVoicePreferences = () => stores.forEach((store) => store.reset())
