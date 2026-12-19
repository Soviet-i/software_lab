import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { mshdApi, setApiDemoMode } from '../api/mshd'
import { setUnauthorizedHandler } from '../api/client'
import type { Role, UserSession } from '../types/mshd'

const STORAGE_KEY = 'mshd_session_v1'

export function defaultRouteForRole(role: Role): string {
  switch (role) {
    case 'DECISION':
      return '/dashboard'
    case 'ANALYST':
      return '/records'
    case 'READER':
      return '/records'
    case 'REPORTER':
      return '/report'
    case 'CODER':
      return '/dictionaries'
    case 'ADMIN':
      return '/admin'
  }
}

export function canAccessRoute(role: Role, routeRoles?: Role[]): boolean {
  if (!routeRoles || routeRoles.length === 0) return true
  return routeRoles.includes(role)
}

function readStoredSession(): UserSession | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as UserSession
    if (!parsed.username || !parsed.role) return null
    return parsed
  } catch {
    return null
  }
}

function writeStoredSession(session: UserSession | null) {
  try {
    if (session) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session))
    else sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Ignore storage errors
  }
}

export const useAuthStore = defineStore('auth', () => {
  const initial = readStoredSession()
  if (initial?.demoMode) {
    setApiDemoMode(true)
  }

  const session = ref<UserSession | null>(initial)
  const verified = ref(false)
  const booting = ref(false)

  const isAuthenticated = computed(() => session.value !== null)
  const role = computed<Role | null>(() => session.value?.role ?? null)
  const username = computed(() => session.value?.username ?? '')
  const demoMode = computed(() => Boolean(session.value?.demoMode))

  const canQuery = computed(
    () => role.value === 'ANALYST' || role.value === 'DECISION' || role.value === 'READER',
  )
  const canStats = computed(() => role.value === 'ANALYST' || role.value === 'DECISION')
  const canReport = computed(() => role.value === 'REPORTER')
  const canEditDict = computed(() => role.value === 'CODER')
  const canAdmin = computed(() => role.value === 'ADMIN')

  function clearSession() {
    session.value = null
    setApiDemoMode(false)
    writeStoredSession(null)
  }

  setUnauthorizedHandler(() => {
    if (!demoMode.value) {
      clearSession()
      if (window.location.pathname !== '/login') {
        window.location.assign('/login')
      }
    }
  })

  async function ensureBootVerified(): Promise<boolean> {
    if (verified.value) return isAuthenticated.value
    if (booting.value) return isAuthenticated.value
    booting.value = true
    try {
      if (!session.value) {
        verified.value = true
        return false
      }
      if (session.value.demoMode) {
        setApiDemoMode(true)
        verified.value = true
        return true
      }
      const ok = await mshdApi.verifySession()
      if (!ok) clearSession()
      verified.value = true
      return ok
    } finally {
      booting.value = false
    }
  }

  async function login(user: string, password: string): Promise<UserSession> {
    setApiDemoMode(false)
    const data = await mshdApi.login(user, password)
    session.value = data
    verified.value = true
    writeStoredSession(data)
    return data
  }

  function enterDemo(targetRole: Role) {
    setApiDemoMode(true)
    const demoSession: UserSession = {
      username: targetRole.toLowerCase(),
      role: targetRole,
      demoMode: true,
    }
    session.value = demoSession
    verified.value = true
    writeStoredSession(demoSession)
  }

  async function logout() {
    const wasDemo = demoMode.value
    clearSession()
    verified.value = true
    if (!wasDemo) {
      await mshdApi.logout().catch(() => undefined)
    }
  }

  return {
    session,
    verified,
    isAuthenticated,
    role,
    username,
    demoMode,
    canQuery,
    canStats,
    canReport,
    canEditDict,
    canAdmin,
    ensureBootVerified,
    login,
    enterDemo,
    logout,
    clearSession,
  }
})
