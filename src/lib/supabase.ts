import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const rememberKey = 'madani-remember-session'
const authStorageKey = 'madani-auth-session'

const authStorage = {
  getItem: (key: string) => {
    const storage = localStorage.getItem(rememberKey) === 'true' ? localStorage : sessionStorage
    return storage.getItem(key)
  },
  setItem: (key: string, value: string) => {
    const storage = localStorage.getItem(rememberKey) === 'true' ? localStorage : sessionStorage
    storage.setItem(key, value)
  },
  removeItem: (key: string) => {
    localStorage.removeItem(key)
    sessionStorage.removeItem(key)
  },
}

export function setRememberSession(remember: boolean) {
  localStorage.removeItem(authStorageKey)
  sessionStorage.removeItem(authStorageKey)
  localStorage.setItem(rememberKey, String(remember))
}

export function clearRememberedSession() {
  localStorage.removeItem(authStorageKey)
  sessionStorage.removeItem(authStorageKey)
}

export const supabase = url && publishableKey
  ? createClient(url, publishableKey, {
      auth: {
        storage: authStorage,
        storageKey: authStorageKey,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null
