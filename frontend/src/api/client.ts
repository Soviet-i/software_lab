import axios, { AxiosError } from 'axios'
import type { ApiError, CsrfInfo } from '../types/mshd'

let csrfCache: CsrfInfo | null = null
let csrfPromise: Promise<CsrfInfo> | null = null
let onUnauthorized: (() => void) | null = null

export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler
}

export const http = axios.create({
  baseURL: '/api',
  withCredentials: true,
  timeout: 15000,
})

export async function ensureCsrf(force = false): Promise<CsrfInfo> {
  if (csrfCache && !force) return csrfCache
  if (!csrfPromise || force) {
    csrfPromise = http
      .get<CsrfInfo>('/csrf')
      .then((res) => {
        csrfCache = res.data
        return res.data
      })
      .finally(() => {
        csrfPromise = null
      })
  }
  return csrfPromise
}

export function clearCsrfCache() {
  csrfCache = null
}

http.interceptors.request.use(async (config) => {
  const method = (config.method || 'get').toUpperCase()
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    const token = await ensureCsrf(false)
    config.headers = config.headers ?? {}
    config.headers[token.headerName] = token.token
  }
  return config
})

export function normalizeApiError(error: unknown): ApiError {
  if (axios.isAxiosError(error)) {
    const axErr = error as AxiosError<{ field?: string; message?: string }>
    const status = axErr.response?.status ?? 0
    const body = axErr.response?.data
    if (body && typeof body === 'object' && body.message) {
      return {
        status,
        field: body.field || 'request',
        message: body.message,
      }
    }
    if (status === 413) {
      return { status, field: 'file', message: '请求体超过 11 MiB 上限' }
    }
    if (status === 404) {
      return { status, field: 'code', message: '记录不存在或已过期' }
    }
    if (status === 403) {
      return { status, field: 'auth', message: '权限不足或防伪令牌无效' }
    }
    if (status === 401) {
      return { status, field: 'auth', message: '请先登录' }
    }
    if (status === 0) {
      return { status: 0, field: 'network', message: '无法连接后端服务，请检查服务是否启动' }
    }
    return { status, field: 'request', message: axErr.message || '请求失败' }
  }
  if (error && typeof error === 'object' && 'status' in error && 'message' in error) {
    return error as ApiError
  }
  return {
    status: 0,
    field: 'request',
    message: error instanceof Error ? error.message : '未知错误',
  }
}

http.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const status = error.response?.status
    const url = error.config?.url || ''
    if (status === 401 && !url.endsWith('/login') && !url.includes('/dictionaries/carrier')) {
      onUnauthorized?.()
    }
    if (status === 403) {
      // Token may be stale after session change
      csrfCache = null
    }
    return Promise.reject(normalizeApiError(error))
  },
)
