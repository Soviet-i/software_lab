import { clearCsrfCache, ensureCsrf, http } from './client'
import { mockApi } from './mock'
import type {
  Account,
  DictionaryEntry,
  DictionaryKind,
  DisasterReport,
  HealthStatus,
  ReportFilter,
  ReportPage,
  ReportReceipt,
  Role,
  Statistics,
  UserSession,
} from '../types/mshd'

let demoMode = false

export function setApiDemoMode(enabled: boolean) {
  demoMode = enabled
}

export function isApiDemoMode(): boolean {
  return demoMode
}

function cleanParams(filter: ReportFilter, extra: Record<string, string | number> = {}) {
  const params: Record<string, string | number> = { ...extra }
  for (const [k, v] of Object.entries(filter)) {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      params[k] = String(v).trim()
    }
  }
  return params
}

export const mshdApi = {
  async health(): Promise<HealthStatus> {
    const { data } = await http.get<HealthStatus>('/health', { timeout: 4000 })
    return data
  },

  async login(username: string, password: string): Promise<UserSession> {
    await ensureCsrf(true)
    const body = new URLSearchParams({ username, password })
    const { data } = await http.post<UserSession>('/login', body, {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    })
    await ensureCsrf(true)
    return { ...data, demoMode: false }
  },

  async logout(): Promise<void> {
    if (demoMode) return
    try {
      await http.post('/logout')
    } finally {
      clearCsrfCache()
      await ensureCsrf(true).catch(() => undefined)
    }
  },

  async verifySession(): Promise<boolean> {
    if (demoMode) return true
    try {
      await http.get('/dictionaries/carrier')
      return true
    } catch {
      return false
    }
  },

  async listReports(filter: ReportFilter, page = 1, size = 20): Promise<ReportPage> {
    if (demoMode) return mockApi.listReports(filter, page, size)
    const { data } = await http.get<ReportPage>('/disaster-data', {
      params: cleanParams(filter, { page, size }),
    })
    return data
  },

  async getReport(code: string): Promise<DisasterReport> {
    if (demoMode) return mockApi.getReport(code)
    const { data } = await http.get<DisasterReport>(`/disaster-data/${encodeURIComponent(code)}`)
    return data
  },

  async statistics(filter: ReportFilter): Promise<Statistics> {
    if (demoMode) return mockApi.statistics(filter)
    const { data } = await http.get<Statistics>('/statistics', {
      params: cleanParams(filter),
    })
    return data
  },

  async submitReport(payload: {
    code?: string
    content?: string
    file?: File | null
    collectedAt?: string | null
  }): Promise<ReportReceipt> {
    if (demoMode) return mockApi.submitReport(payload)
    const fd = new FormData()
    if (payload.file) {
      fd.append('file', payload.file)
      if (payload.code && payload.code.trim()) {
        fd.append('code', payload.code.trim())
      }
    } else {
      if (payload.code) fd.append('code', payload.code.trim())
      if (payload.content !== undefined) fd.append('content', payload.content)
    }
    if (payload.collectedAt) {
      fd.append('collectedAt', payload.collectedAt)
    }
    const { data } = await http.post<ReportReceipt>('/disaster-data', fd)
    return data
  },

  async listDictionary(kind: DictionaryKind, category?: string): Promise<DictionaryEntry[]> {
    if (demoMode) return mockApi.listDictionary(kind, category)
    const { data } = await http.get<DictionaryEntry[]>(`/dictionaries/${kind}`, {
      params: category ? { category } : undefined,
    })
    return data
  },

  async saveDictionary(
    kind: DictionaryKind,
    key: string,
    change: { name: string; enabled: boolean },
  ): Promise<DictionaryEntry> {
    if (demoMode) return mockApi.saveDictionary(kind, key, change)
    const { data } = await http.put<DictionaryEntry>(
      `/dictionaries/${kind}/${encodeURIComponent(key)}`,
      change,
    )
    return data
  },

  async getRetention(carrier: string): Promise<{ days: number }> {
    if (demoMode) return mockApi.getRetention(carrier)
    const { data } = await http.get<{ days: number }>(`/retention/${encodeURIComponent(carrier)}`)
    return data
  },

  async setRetention(carrier: string, days: number): Promise<{ days: number }> {
    if (demoMode) return mockApi.setRetention(carrier, days)
    const { data } = await http.put<{ days: number }>(
      `/retention/${encodeURIComponent(carrier)}`,
      { days },
    )
    return data
  },

  async cleanup(): Promise<{ deleted: number }> {
    if (demoMode) return mockApi.cleanup()
    const { data } = await http.post<{ deleted: number }>('/retention/cleanup')
    return data
  },

  async listUsers(): Promise<Account[]> {
    if (demoMode) return mockApi.listUsers()
    const { data } = await http.get<Account[]>('/users')
    return data
  },

  async changeUserRole(id: number, role: Role, actorUsername: string): Promise<Account> {
    if (demoMode) return mockApi.changeUserRole(id, role, actorUsername)
    const { data } = await http.put<Account>(`/users/${id}/role`, { role })
    return data
  },
}
