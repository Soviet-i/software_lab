export type Role =
  | 'REPORTER'
  | 'ANALYST'
  | 'DECISION'
  | 'READER'
  | 'CODER'
  | 'ADMIN'

export const ALL_ROLES: Role[] = [
  'DECISION',
  'ANALYST',
  'REPORTER',
  'READER',
  'CODER',
  'ADMIN',
]

export const ROLE_META: Record<Role, { label: string; shortLabel: string; description: string }> = {
  DECISION: {
    label: '应急决策用户',
    shortLabel: '决策',
    description: '查看统计看板、分布下钻与原文溯源',
  },
  ANALYST: {
    label: '分析人员',
    shortLabel: '分析',
    description: '检索有效灾情、按码溯源与统计分析',
  },
  REPORTER: {
    label: '采集员',
    shortLabel: '报送',
    description: '按 36 位统一编码报送文字与多媒体灾情',
  },
  READER: {
    label: '外部只读账户',
    shortLabel: '只读',
    description: '查询有效灾情明细与下载原始附件',
  },
  CODER: {
    label: '编码管理员',
    shortLabel: '编码',
    description: '维护地区、来源与灾情指标编码字典',
  },
  ADMIN: {
    label: '系统管理员',
    shortLabel: '管理',
    description: '管理载体保留期、清理过期数据与分配角色',
  },
}

export interface UserSession {
  username: string
  role: Role
  demoMode?: boolean
}

export interface HealthStatus {
  status: string
  database: string
  application: string
  time: string
}

export interface CsrfInfo {
  headerName: string
  parameterName?: string
  token: string
}

export interface CodeLabel {
  code: string
  name: string
}

export interface AttachmentMeta {
  url: string
  name: string
  mediaType: string
  bytes: number
}

export interface DisasterReport {
  code: string
  eventCode: string
  region: CodeLabel
  occurredAt: string
  source: CodeLabel
  carrier: CodeLabel
  category: CodeLabel
  subtype: CodeLabel
  indicator: CodeLabel
  collectedAt: string | null
  receivedAt: string
  expiresAt: string
  content: string | null
  file: AttachmentMeta | null
}

export interface ReportPage {
  total: number
  items: DisasterReport[]
}

export interface StatGroup {
  code: string
  name: string
  count: number
}

export interface Statistics {
  total: number
  categories: StatGroup[]
  sources: StatGroup[]
  carriers: StatGroup[]
}

export interface ReportFilter {
  eventCode?: string
  region?: string
  source?: string
  carrier?: string
  category?: string
  from?: string
  to?: string
}

export interface ReportReceipt {
  code: string
  receivedAt: string
  expiresAt: string
}

export type DictionaryKind =
  | 'region'
  | 'source'
  | 'carrier'
  | 'class'
  | 'subtype'
  | 'indicator'

export interface DictionaryEntry {
  code: string
  name: string
  enabled: boolean
}

export interface Account {
  id: number
  username: string
  role: Role
  enabled: boolean
}

export interface ApiError {
  status: number
  field: string
  message: string
}
