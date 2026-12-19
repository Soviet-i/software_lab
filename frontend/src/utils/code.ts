export interface ParsedCode {
  value: string
  eventCode: string
  regionCode: string
  timeRaw: string
  occurredAt: string
  occurredAtDisplay: string
  sourceCode: string
  carrierCode: string
  categoryCode: string
  subtypeCode: string
  indicatorCode: string
  fullSubtypeCode: string
  fullIndicatorCode: string
}

export interface CodeParseError {
  errorField: string
  errorMessage: string
}

export type CodeParseResult =
  | { ok: true; data: ParsedCode }
  | { ok: false; error: CodeParseError }

export const SAMPLE_QINGHAI_CODE = '632626200206202105220204001010302001'

export const CARRIER_FORMAT_MAP: Record<
  string,
  { label: string; extensions: string[]; accept: string; mimeHint: string }
> = {
  '0': { label: '文字', extensions: [], accept: '', mimeHint: '纯文本指标内容' },
  '1': {
    label: '图像',
    extensions: ['png', 'jpg', 'jpeg'],
    accept: '.png,.jpg,.jpeg,image/png,image/jpeg',
    mimeHint: 'PNG / JPEG 图片',
  },
  '2': {
    label: '音频',
    extensions: ['mp3'],
    accept: '.mp3,audio/mpeg',
    mimeHint: 'MP3 音频',
  },
  '3': {
    label: '视频',
    extensions: ['mp4'],
    accept: '.mp4,video/mp4',
    mimeHint: 'MP4 视频',
  },
  '4': {
    label: '其他',
    extensions: ['pdf'],
    accept: '.pdf,application/pdf',
    mimeHint: 'PDF 文档',
  },
}

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024 // 10 MiB

export type CodeSegmentKey = 'geo' | 'time' | 'source' | 'carrier' | 'disaster'

export interface CodeFiveSegments {
  geo: string
  time: string
  event: string
  source: string
  carrier: string
  disaster: string
}

export function splitCodeSegments(raw: string): CodeFiveSegments {
  const clean = (raw || '').trim()
  return {
    geo: clean.slice(0, 12),
    time: clean.slice(12, 26),
    event: clean.slice(0, 26),
    source: clean.slice(26, 29),
    carrier: clean.slice(29, 30),
    disaster: clean.slice(30, 36),
  }
}

export function fieldToCodeSegment(field?: string | null): CodeSegmentKey | 'all' | null {
  if (!field) return null
  switch (field) {
    case 'region':
    case 'geo':
      return 'geo'
    case 'occurredAt':
    case 'time':
    case 'eventCode':
      return 'time'
    case 'source':
      return 'source'
    case 'carrier':
      return 'carrier'
    case 'class':
    case 'category':
    case 'subtype':
    case 'indicator':
    case 'disaster':
      return 'disaster'
    case 'code':
      return 'all'
    default:
      return null
  }
}

export function validateEventTime(eventCode: string): {
  ok: true
  occurredAt: string
  display: string
} | {
  ok: false
  errorField: string
  errorMessage: string
} {
  if (!/^[0-9]{26}$/.test(eventCode)) {
    return {
      ok: false,
      errorField: 'eventCode',
      errorMessage: '震情码必须为 26 位半角数字',
    }
  }
  const timeRaw = eventCode.slice(12, 26)
  const year = Number(timeRaw.slice(0, 4))
  const month = Number(timeRaw.slice(4, 6))
  const day = Number(timeRaw.slice(6, 8))
  const hour = Number(timeRaw.slice(8, 10))
  const minute = Number(timeRaw.slice(10, 12))
  const second = Number(timeRaw.slice(12, 14))

  if (year < 1000) {
    return { ok: false, errorField: 'occurredAt', errorMessage: '年份不能小于 1000' }
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return { ok: false, errorField: 'occurredAt', errorMessage: '震情码中的发震日期无效' }
  }
  if (hour > 23 || minute > 59 || second > 59) {
    return { ok: false, errorField: 'occurredAt', errorMessage: '震情码中的发震时刻无效' }
  }
  const probe = new Date(Date.UTC(year, month - 1, day, hour, minute, second))
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return { ok: false, errorField: 'occurredAt', errorMessage: '震情码中的发震时间不存在' }
  }

  const pad = (n: number) => String(n).padStart(2, '0')
  const datePart = `${timeRaw.slice(0, 4)}-${pad(month)}-${pad(day)}`
  const timePart = `${pad(hour)}:${pad(minute)}:${pad(second)}`
  return {
    ok: true,
    occurredAt: `${datePart}T${timePart}+08:00`,
    display: `${datePart} ${timePart}`,
  }
}

export function parseCode(raw: string): CodeParseResult {
  const value = (raw || '').trim()
  if (!/^[0-9]{36}$/.test(value)) {
    return {
      ok: false,
      error: {
        errorField: 'code',
        errorMessage: `统一编码必须为 36 位半角数字（当前 ${value.length} 位）`,
      },
    }
  }
  const eventCode = value.slice(0, 26)
  const timeResult = validateEventTime(eventCode)
  if (!timeResult.ok) {
    return {
      ok: false,
      error: {
        errorField: timeResult.errorField,
        errorMessage: timeResult.errorMessage,
      },
    }
  }

  const regionCode = eventCode.slice(0, 12)
  const sourceCode = value.slice(26, 29)
  const carrierCode = value.slice(29, 30)
  const categoryCode = value.slice(30, 31)
  const subtypeCode = value.slice(31, 33)
  const indicatorCode = value.slice(33, 36)

  return {
    ok: true,
    data: {
      value,
      eventCode,
      regionCode,
      timeRaw: eventCode.slice(12, 26),
      occurredAt: timeResult.occurredAt,
      occurredAtDisplay: timeResult.display,
      sourceCode,
      carrierCode,
      categoryCode,
      subtypeCode,
      indicatorCode,
      fullSubtypeCode: categoryCode + subtypeCode,
      fullIndicatorCode: categoryCode + indicatorCode,
    },
  }
}

export function extractFileCode(filename: string): {
  ok: true
  code: string
  extension: string
  carrierCode: string
} | {
  ok: false
  errorField: string
  errorMessage: string
} {
  const match = /^([0-9]{36})\.([a-zA-Z0-9]+)$/.exec((filename || '').trim())
  if (!match) {
    return {
      ok: false,
      errorField: 'file',
      errorMessage: '文件名必须为“36位统一编码.扩展名”格式',
    }
  }
  const code = match[1]
  const extension = match[2].toLowerCase()
  const carrierCode = code.charAt(29)
  const spec = CARRIER_FORMAT_MAP[carrierCode]
  if (!spec || carrierCode === '0' || !spec.extensions.includes(extension)) {
    return {
      ok: false,
      errorField: 'file',
      errorMessage: `扩展名 .${extension} 与第 30 位载体码 ${carrierCode} 不匹配`,
    }
  }
  return { ok: true, code, extension, carrierCode }
}

export function validateRegionPrefix(prefix: string): boolean {
  const clean = (prefix || '').trim()
  return /^[0-9]+$/.test(clean) && [2, 4, 6, 9, 12].includes(clean.length)
}

export function formatIsoBeijing(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00'
  const hour = get('hour') === '24' ? '00' : get('hour')
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}:${get('second')}+08:00`
}

export function formatDateTime(iso: string | null | undefined, withSeconds = true): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const formatted = formatIsoBeijing(d)
  const body = formatted.slice(0, 19).replace('T', ' ')
  return withSeconds ? body : body.slice(0, 16)
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  return formatDateTime(iso, false).slice(5)
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export interface ValidityState {
  status: 'valid' | 'expiring' | 'expired'
  label: string
  remainingLabel: string
  percentRemaining: number
  elapsedPercent: number
}

export function computeValidity(
  receivedAt: string,
  expiresAt: string,
  nowMs = Date.now(),
): ValidityState {
  const start = new Date(receivedAt).getTime()
  const end = new Date(expiresAt).getTime()
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
    return {
      status: 'expired',
      label: '已过期',
      remainingLabel: '已到期',
      percentRemaining: 0,
      elapsedPercent: 100,
    }
  }

  const remaining = end - nowMs
  const total = end - start
  if (remaining <= 0) {
    return {
      status: 'expired',
      label: '已过期',
      remainingLabel: '已到期',
      percentRemaining: 0,
      elapsedPercent: 100,
    }
  }

  const pct = Math.max(2, Math.min(100, Math.round((remaining / total) * 100)))
  const hours = remaining / 3600000
  const days = Math.floor(hours / 24)
  const remHours = Math.floor(hours % 24)
  const remMins = Math.max(1, Math.floor((remaining % 3600000) / 60000))

  let remainingLabel: string
  if (days >= 1) {
    remainingLabel = remHours > 0 ? `剩余 ${days} 天 ${remHours} 小时` : `剩余 ${days} 天`
  } else if (hours >= 1) {
    remainingLabel = `剩余 ${Math.floor(hours)} 小时 ${remMins} 分`
  } else {
    remainingLabel = `剩余 ${remMins} 分钟`
  }

  const isExpiring = hours <= 72
  return {
    status: isExpiring ? 'expiring' : 'valid',
    label: isExpiring ? '即将到期' : '有效',
    remainingLabel,
    percentRemaining: pct,
    elapsedPercent: 100 - pct,
  }
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fall through to execCommand
    }
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.focus()
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch {
    return false
  }
}
