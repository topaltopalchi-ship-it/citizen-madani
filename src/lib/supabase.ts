import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
const rememberKey = 'madani-remember-session'
const authStorageKey = 'madani-auth-session'

const authStorage = {
  getItem: (key: string) => localStorage.getItem(key) ?? sessionStorage.getItem(key),
  setItem: (key: string, value: string) => {
    if (localStorage.getItem(rememberKey) === 'true') {
      sessionStorage.removeItem(key)
      localStorage.setItem(key, value)
    } else {
      localStorage.removeItem(key)
      sessionStorage.setItem(key, value)
    }
  },
  removeItem: (key: string) => {
    localStorage.removeItem(key)
    sessionStorage.removeItem(key)
  },
}

export function getRememberSession() {
  try { return localStorage.getItem(rememberKey) !== 'false' } catch { return true }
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

const rememberedEmailKey = 'madani-remembered-email'

export function getRememberedEmail() {
  try { return localStorage.getItem(rememberedEmailKey) || '' } catch { return '' }
}

export function setRememberedEmail(email: string) {
  try {
    if (email) localStorage.setItem(rememberedEmailKey, email)
    else localStorage.removeItem(rememberedEmailKey)
  } catch { /* Browser storage may be unavailable; password-manager autofill remains available. */ }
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

// نشست احراز هویت پنل‌های اختصاصی از نشست ورود اصلی شهروند مدنی جدا نگه داشته می‌شود.
export const specialPanelSupabase = url && publishableKey
  ? createClient(url, publishableKey, {
      auth: {
        storageKey: 'madani-special-panel-auth-session',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    })
  : null
