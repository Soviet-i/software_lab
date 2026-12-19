import type {
  Account,
  ApiError,
  DictionaryEntry,
  DictionaryKind,
  DisasterReport,
  HealthStatus,
  ReportFilter,
  ReportPage,
  ReportReceipt,
  Role,
  StatGroup,
  Statistics,
} from '../types/mshd'
import {
  CARRIER_FORMAT_MAP,
  MAX_UPLOAD_BYTES,
  extractFileCode,
  formatIsoBeijing,
  parseCode,
  validateEventTime,
  validateRegionPrefix,
} from '../utils/code'

function makeError(status: number, field: string, message: string): ApiError {
  return { status, field, message }
}

// Inline SVG preview image depicting a realistic seismic survey field schematic
const DAMAGE_MAP_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 480" width="800" height="480">
  <defs>
    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#dce5e2" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="800" height="480" fill="#eef3f0"/>
  <rect width="800" height="480" fill="url(#grid)"/>
  <!-- Contour rings -->
  <ellipse cx="385" cy="240" rx="280" ry="175" fill="#e1ece9" stroke="#99b6b0" stroke-width="1.5" stroke-dasharray="6 4"/>
  <ellipse cx="385" cy="240" rx="205" ry="125" fill="#d9e3db" stroke="#7ea199" stroke-width="1.5"/>
  <ellipse cx="385" cy="240" rx="135" ry="82" fill="#f2ddd4" stroke="#c84b31" stroke-width="1.5" stroke-opacity="0.7"/>
  <ellipse cx="385" cy="240" rx="68" ry="44" fill="#eac2b6" stroke="#c84b31" stroke-width="2"/>
  <!-- Fault line -->
  <path d="M 90 365 C 210 310, 310 270, 405 232 C 510 190, 610 165, 720 112" fill="none" stroke="#8a3220" stroke-width="3" stroke-dasharray="10 5"/>
  <!-- Epicenter & Survey Points -->
  <circle cx="385" cy="240" r="10" fill="#c84b31"/>
  <circle cx="385" cy="240" r="20" fill="none" stroke="#c84b31" stroke-width="2" opacity="0.6"/>
  <rect x="448" y="198" width="12" height="12" rx="2" fill="#1f6e7a"/>
  <rect x="305" y="268" width="12" height="12" rx="2" fill="#1f6e7a"/>
  <rect x="520" y="152" width="12" height="12" rx="2" fill="#b45309"/>
  <!-- Labels -->
  <g font-family="monospace, sans-serif" fill="#141b24">
    <text x="32" y="42" font-size="16" font-weight="700">MSHD-SURVEY · 震中烈度与房屋破坏航拍配准图</text>
    <text x="32" y="64" font-size="12" fill="#4b5563">区域：632626200206 青海省果洛州玛多县 · 2021-05-22 02:04:00 (UTC+8)</text>
    <text x="410" y="246" font-size="12" font-weight="700" fill="#8a3220">震中 IX 度</text>
    <text x="466" y="209" font-size="11" fill="#1f6e7a">测点 A · 砖混轻损</text>
    <text x="195" y="280" font-size="11" fill="#1f6e7a">测点 B · 砖木严重</text>
    <text x="538" y="163" font-size="11" fill="#b45309">测点 C · 桥梁位移</text>
  </g>
  <!-- Legend card -->
  <rect x="32" y="388" width="330" height="64" rx="8" fill="#ffffff" stroke="#d3d0c7"/>
  <circle cx="54" cy="410" r="5" fill="#c84b31"/>
  <text x="68" y="414" font-size="12" fill="#141b24" font-family="sans-serif">微观震中 / 高烈度区</text>
  <line x1="205" y1="410" x2="230" y2="410" stroke="#8a3220" stroke-width="2.5" stroke-dasharray="6 3"/>
  <text x="238" y="414" font-size="12" fill="#141b24" font-family="sans-serif">发震断裂带</text>
  <rect x="49" y="429" width="10" height="10" rx="2" fill="#1f6e7a"/>
  <text x="68" y="438" font-size="12" fill="#141b24" font-family="sans-serif">实地核查采样点</text>
  <text x="205" y="438" font-size="11" fill="#6b7280" font-family="monospace">DEM 1:50000 · MOCK</text>
  <text x="615" y="446" font-size="11" fill="#6b7280" font-family="monospace">WGS84 · 34.59°N 98.34°E</text>
</svg>`)}`

const ROAD_DAMAGE_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 440" width="800" height="440">
  <rect width="800" height="440" fill="#f3f1ec"/>
  <rect x="0" y="0" width="800" height="150" fill="#dde6e8"/>
  <path d="M 0 150 Q 190 110 380 142 T 800 120 L 800 440 L 0 440 Z" fill="#cfd6cf"/>
  <!-- Road deck -->
  <polygon points="180,440 340,180 460,180 620,440" fill="#5b6168"/>
  <line x1="400" y1="185" x2="400" y2="435" stroke="#eae6dc" stroke-width="4" stroke-dasharray="22 18"/>
  <!-- Crack overlay -->
  <path d="M 270 325 L 338 308 L 372 332 L 420 296 L 478 318 L 530 292" fill="none" stroke="#c84b31" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M 338 308 L 352 276 L 385 266" fill="none" stroke="#c84b31" stroke-width="2.5"/>
  <!-- Marker box -->
  <rect x="28" y="28" width="440" height="58" rx="8" fill="rgba(255,255,255,0.92)" stroke="#d3d0c7"/>
  <text x="44" y="54" font-size="15" font-weight="700" fill="#141b24" font-family="sans-serif">国道 G214 野马滩段路面错断现场图（演示示意）</text>
  <text x="44" y="74" font-size="12" fill="#4b5563" font-family="monospace">桩号 K452+300 · 裂缝宽 18–35cm · 建议半幅管制</text>
</svg>`)}`

const regions: DictionaryEntry[] = [
  { code: '63', name: '青海省', enabled: true },
  { code: '6326', name: '青海省果洛藏族自治州', enabled: true },
  { code: '632626', name: '青海省果洛藏族自治州玛多县', enabled: true },
  { code: '13', name: '河北省', enabled: true },
  { code: '1301', name: '河北省石家庄市', enabled: true },
  { code: '130127', name: '河北省石家庄市高邑县', enabled: true },
  { code: '51', name: '四川省', enabled: true },
  { code: '5133', name: '四川省甘孜藏族自治州', enabled: true },
  { code: '513322', name: '四川省甘孜藏族自治州泸定县', enabled: true },
]

const sources: DictionaryEntry[] = [
  { code: '100', name: '前方地震应急指挥部', enabled: true },
  { code: '101', name: '后方地震应急指挥部', enabled: true },
  { code: '120', name: '应急指挥技术系统', enabled: true },
  { code: '121', name: '社会服务工程应急救援系统', enabled: true },
  { code: '140', name: '危险区预评估工作组', enabled: true },
  { code: '141', name: '地震应急指挥技术协调组', enabled: true },
  { code: '142', name: '震后政府信息支持工作项目组', enabled: true },
  { code: '180', name: '灾情快速上报接收处理系统', enabled: true },
  { code: '181', name: '地方地震局应急信息服务相关技术系统', enabled: true },
  { code: '199', name: '其他', enabled: true },
  { code: '200', name: '互联网感知', enabled: true },
  { code: '201', name: '通信网感知', enabled: true },
  { code: '202', name: '舆情网感知', enabled: true },
  { code: '203', name: '电力系统感知', enabled: true },
  { code: '204', name: '交通系统感知', enabled: true },
  { code: '205', name: '其他', enabled: true },
  { code: '300', name: '其他数据', enabled: true },
]

const carriers: DictionaryEntry[] = [
  { code: '0', name: '文字', enabled: true },
  { code: '1', name: '图像', enabled: true },
  { code: '2', name: '音频', enabled: true },
  { code: '3', name: '视频', enabled: true },
  { code: '4', name: '其他', enabled: true },
]

const classes: DictionaryEntry[] = [
  { code: '1', name: '震情', enabled: true },
  { code: '2', name: '人员伤亡及失踪', enabled: true },
  { code: '3', name: '房屋破坏', enabled: true },
  { code: '4', name: '生命线工程灾情', enabled: true },
  { code: '5', name: '次生灾害', enabled: true },
]

const subtypes: DictionaryEntry[] = [
  { code: '101', name: '震情信息', enabled: true },
  { code: '201', name: '死亡', enabled: true },
  { code: '202', name: '受伤', enabled: true },
  { code: '203', name: '失踪', enabled: true },
  { code: '301', name: '土木', enabled: true },
  { code: '302', name: '砖木', enabled: true },
  { code: '303', name: '砖混', enabled: true },
  { code: '304', name: '框架', enabled: true },
  { code: '305', name: '其他', enabled: true },
  { code: '401', name: '交通', enabled: true },
  { code: '402', name: '供水', enabled: true },
  { code: '403', name: '输油', enabled: true },
  { code: '404', name: '燃气', enabled: true },
  { code: '405', name: '电力', enabled: true },
  { code: '406', name: '通信', enabled: true },
  { code: '407', name: '水利', enabled: true },
  { code: '501', name: '崩塌', enabled: true },
  { code: '502', name: '滑坡', enabled: true },
  { code: '503', name: '泥石流', enabled: true },
  { code: '504', name: '岩溶塌陷', enabled: true },
  { code: '505', name: '地裂缝', enabled: true },
  { code: '506', name: '地面沉降', enabled: true },
  { code: '507', name: '其他（沙土液化、火灾、毒气泄露、爆炸、环境污染、瘟疫、海啸等）', enabled: true },
]

const indicators: DictionaryEntry[] = [
  { code: '1001', name: '地理位置', enabled: true },
  { code: '1002', name: '时间', enabled: true },
  { code: '1003', name: '震级', enabled: true },
  { code: '1004', name: '震源深度', enabled: true },
  { code: '1005', name: '烈度', enabled: true },
  { code: '2001', name: '受灾人数', enabled: true },
  { code: '2002', name: '受灾程度', enabled: true },
  { code: '3001', name: '一般损坏面积', enabled: true },
  { code: '3002', name: '严重损坏面积', enabled: true },
  { code: '3003', name: '受灾程度', enabled: true },
  { code: '4001', name: '受灾设施数', enabled: true },
  { code: '4002', name: '受灾范围', enabled: true },
  { code: '4003', name: '受灾程度', enabled: true },
  { code: '5001', name: '灾害损失', enabled: true },
  { code: '5002', name: '灾害范围', enabled: true },
  { code: '5003', name: '受灾程度', enabled: true },
]

const dictMap: Record<DictionaryKind, DictionaryEntry[]> = {
  region: regions,
  source: sources,
  carrier: carriers,
  class: classes,
  subtype: subtypes,
  indicator: indicators,
}

const retentionDays: Record<string, number> = {
  '0': 30,
  '1': 30,
  '2': 30,
  '3': 30,
  '4': 30,
}

const users: Account[] = [
  { id: 1, username: 'reporter', role: 'REPORTER', enabled: true },
  { id: 2, username: 'analyst', role: 'ANALYST', enabled: true },
  { id: 3, username: 'decision', role: 'DECISION', enabled: true },
  { id: 4, username: 'reader', role: 'READER', enabled: true },
  { id: 5, username: 'coder', role: 'CODER', enabled: true },
  { id: 6, username: 'admin', role: 'ADMIN', enabled: true },
]

function resolveRegionName(regionCode: string): string {
  const candidates = [12, 9, 6, 4, 2].map((len) => regionCode.slice(0, len))
  for (const prefix of candidates) {
    const found = regions.find((r) => r.enabled && r.code === prefix)
    if (found) return found.name
  }
  return regionCode
}

function findName(list: DictionaryEntry[], code: string): string {
  return list.find((e) => e.code === code)?.name ?? code
}

function buildReport(
  code: string,
  receivedOffsetHours: number,
  expiresInHours: number,
  content: string | null,
  file: { name: string; mediaType: string; bytes: number; url: string } | null,
  collectedOffsetHours: number | null = null,
): DisasterReport {
  const parsed = parseCode(code)
  if (!parsed.ok) throw new Error(`Invalid seed code: ${code}`)
  const d = parsed.data
  const now = Date.now()
  const receivedAt = formatIsoBeijing(new Date(now - receivedOffsetHours * 3600000))
  const expiresAt = formatIsoBeijing(new Date(now + expiresInHours * 3600000))
  const collectedAt =
    collectedOffsetHours === null
      ? null
      : formatIsoBeijing(new Date(now - collectedOffsetHours * 3600000))

  return {
    code: d.value,
    eventCode: d.eventCode,
    region: { code: d.regionCode, name: resolveRegionName(d.regionCode) },
    occurredAt: d.occurredAt,
    source: { code: d.sourceCode, name: findName(sources, d.sourceCode) },
    carrier: { code: d.carrierCode, name: findName(carriers, d.carrierCode) },
    category: { code: d.categoryCode, name: findName(classes, d.categoryCode) },
    subtype: { code: d.fullSubtypeCode, name: findName(subtypes, d.fullSubtypeCode) },
    indicator: { code: d.fullIndicatorCode, name: findName(indicators, d.fullIndicatorCode) },
    collectedAt,
    receivedAt,
    expiresAt,
    content,
    file: file
      ? {
          url: file.url,
          name: file.name,
          mediaType: file.mediaType,
          bytes: file.bytes,
        }
      : null,
  }
}

const seedReports: DisasterReport[] = [
  // 青海玛多地震 63262620020620210522020400
  buildReport(
    '632626200206202105220204001010302001',
    2,
    24 * 29,
    '500平方米（玛查理镇东南侧砖木结构民房出现墙体斜向裂缝与局部瓦片滑落，已完成人员转移）',
    null,
    3,
  ),
  buildReport(
    '632626200206202105220204001000101003',
    1.2,
    24 * 29.5,
    'M7.4',
    null,
    1.5,
  ),
  buildReport(
    '632626200206202105220204001800101004',
    1.8,
    24 * 29,
    '17 千米（青海果洛州玛多县震中位置东经98.34°、北纬34.59°）',
    null,
    2,
  ),
  buildReport(
    '632626200206202105220204001001303002',
    4,
    24 * 28,
    null,
    {
      name: '632626200206202105220204001001303002.png',
      mediaType: 'image/png',
      bytes: 1842610,
      url: DAMAGE_MAP_SVG,
    },
    5,
  ),
  buildReport(
    '632626200206202105220204002041401001',
    6,
    24 * 27,
    null,
    {
      name: '632626200206202105220204002041401001.jpg',
      mediaType: 'image/jpeg',
      bytes: 942180,
      url: ROAD_DAMAGE_SVG,
    },
    6.5,
  ),
  buildReport(
    '632626200206202105220204001404505002',
    10,
    24 * 26,
    null,
    {
      name: '632626200206202105220204001404505002.pdf',
      mediaType: 'application/pdf',
      bytes: 3124096,
      url: '',
    },
    11,
  ),
  buildReport(
    '632626200206202105220204001200405001',
    16,
    46, // Expiring soon (< 72h)
    '6座（35kV及以上变电站跳闸停运，主电网备用线路已启动切换，预计18小时内恢复县城核心供电）',
    null,
    17,
  ),
  buildReport(
    '632626200206202105220204002010406003',
    20,
    24 * 25,
    '中度受损（14个通信基站退服，已调派应急通信车3台进驻玛查理镇及花石峡镇）',
    null,
    21,
  ),

  // 河北高邑地震 13012710020120261218091500
  buildReport(
    '130127100201202612180915001810101005',
    3.5,
    24 * 29,
    'VI度（高邑县城普遍有明显震感，个别老旧院墙出现细微灰缝脱落）',
    null,
    4,
  ),
  buildReport(
    '130127100201202612180915002000301001',
    5,
    24 * 28,
    '120平方米（富村镇3户土木结构附属用房墙皮剥落，无主体承重结构损伤）',
    null,
    5.5,
  ),
  buildReport(
    '130127100201202612180915001412202001',
    8,
    24 * 27,
    null,
    {
      name: '130127100201202612180915001412202001.mp3',
      mediaType: 'audio/mpeg',
      bytes: 628450,
      url: '',
    },
    9,
  ),
  buildReport(
    '130127100201202612180915002030405002',
    12,
    24 * 26,
    '2个乡镇（10kV农网支线瞬时重合闸成功，现场巡检未发现倒杆断线）',
    null,
    13,
  ),

  // 四川泸定地震 51332210100120261215143000
  buildReport(
    '513322101001202612151430001000201001',
    14,
    24 * 24,
    '0人（截至当前核查，核心区无新增死亡报告，已转移安置群众1,280人）',
    null,
    15,
  ),
  buildReport(
    '513322101001202612151430001213502002',
    18,
    24 * 23,
    null,
    {
      name: '513322101001202612151430001213502002.mp4',
      mediaType: 'video/mp4',
      bytes: 6481920,
      url: '',
    },
    19,
  ),
  buildReport(
    '513322101001202612151430001010501003',
    26,
    28, // Expiring soon (< 72h)
    '较重（省道S211沿线边坡多处小型岩体崩塌，已设置警示锥桶并实施单侧清障）',
    null,
    27,
  ),
  buildReport(
    '513322101001202612151430002020304003',
    30,
    24 * 20,
    '轻微受损（框架结构公共建筑外立面瓷砖局部空鼓，主体结构安全评估通过）',
    null,
    31,
  ),
]

function filterValid(filter: ReportFilter = {}): DisasterReport[] {
  const now = Date.now()

  if (filter.eventCode) {
    const check = validateEventTime(filter.eventCode)
    if (!check.ok) throw makeError(400, check.errorField, check.errorMessage)
  }
  if (filter.region && !validateRegionPrefix(filter.region)) {
    throw makeError(400, 'region', '行政区前缀必须为 2、4、6、9 或 12 位数字')
  }
  if (filter.source && !/^[0-9]{3}$/.test(filter.source)) {
    throw makeError(400, 'source', '来源应为三位数字')
  }
  if (filter.carrier && !/^[0-4]$/.test(filter.carrier)) {
    throw makeError(400, 'carrier', '载体码无效')
  }
  if (filter.category && !/^[1-5]$/.test(filter.category)) {
    throw makeError(400, 'category', '灾害大类无效')
  }

  const fromMs = filter.from ? new Date(filter.from).getTime() : null
  const toMs = filter.to ? new Date(filter.to).getTime() : null
  if (fromMs !== null && toMs !== null && fromMs >= toMs) {
    throw makeError(400, 'to', '结束时间应晚于开始时间')
  }

  return seedReports
    .filter((r) => {
      if (new Date(r.expiresAt).getTime() <= now) return false
      if (filter.eventCode && r.eventCode !== filter.eventCode) return false
      if (filter.region && !r.eventCode.startsWith(filter.region)) return false
      if (filter.source && r.source.code !== filter.source) return false
      if (filter.carrier && r.carrier.code !== filter.carrier) return false
      if (filter.category && r.category.code !== filter.category) return false
      const recMs = new Date(r.receivedAt).getTime()
      if (fromMs !== null && recMs < fromMs) return false
      if (toMs !== null && recMs >= toMs) return false
      return true
    })
    .sort((a, b) => {
      const diff = new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime()
      return diff !== 0 ? diff : b.code.localeCompare(a.code)
    })
}

function groupBy(
  rows: DisasterReport[],
  pick: (r: DisasterReport) => { code: string; name: string },
): StatGroup[] {
  const counts = new Map<string, StatGroup>()
  for (const row of rows) {
    const { code, name } = pick(row)
    const cur = counts.get(code)
    if (cur) cur.count += 1
    else counts.set(code, { code, name, count: 1 })
  }
  return Array.from(counts.values()).sort((a, b) => a.code.localeCompare(b.code))
}

export const mockApi = {
  async health(): Promise<HealthStatus> {
    return {
      status: 'UP',
      database: 'UP',
      application: 'mshd-demo-local',
      time: formatIsoBeijing(new Date()),
    }
  },

  async listReports(filter: ReportFilter, page = 1, size = 20): Promise<ReportPage> {
    const matched = filterValid(filter)
    const offset = (page - 1) * size
    return {
      total: matched.length,
      items: matched.slice(offset, offset + size).map((r) => ({ ...r })),
    }
  },

  async getReport(code: string): Promise<DisasterReport> {
    const parsed = parseCode(code)
    if (!parsed.ok) throw makeError(400, parsed.error.errorField, parsed.error.errorMessage)
    const now = Date.now()
    const found = seedReports.find(
      (r) => r.code === code && new Date(r.expiresAt).getTime() > now,
    )
    if (!found) throw makeError(404, 'code', '未找到有效记录（可能不存在或已过期）')
    return { ...found }
  },

  async statistics(filter: ReportFilter): Promise<Statistics> {
    const matched = filterValid(filter)
    return {
      total: matched.length,
      categories: groupBy(matched, (r) => r.category),
      sources: groupBy(matched, (r) => r.source),
      carriers: groupBy(matched, (r) => r.carrier),
    }
  },

  async submitReport(payload: {
    code?: string
    content?: string
    file?: File | null
    collectedAt?: string | null
  }): Promise<ReportReceipt> {
    let code = payload.code?.trim() || ''
    let uploadFile: File | null = payload.file ?? null

    if (uploadFile) {
      if (payload.content && payload.content.trim().length > 0) {
        throw makeError(400, 'file', '仅允许提交一个文件，不能同时提交文字内容')
      }
      if (uploadFile.size > MAX_UPLOAD_BYTES) {
        throw makeError(413, 'file', '单文件大小超过 10 MiB 上限')
      }
      if (uploadFile.size === 0) {
        throw makeError(400, 'file', '上传文件不能为空')
      }
      const extracted = extractFileCode(uploadFile.name)
      if (!extracted.ok) throw makeError(400, extracted.errorField, extracted.errorMessage)
      if (code && code !== extracted.code) {
        throw makeError(400, 'code', '编码与文件名不一致')
      }
      code = extracted.code
    }

    const parsed = parseCode(code)
    if (!parsed.ok) throw makeError(400, parsed.error.errorField, parsed.error.errorMessage)
    const d = parsed.data

    const checkEnabled = (kind: DictionaryKind, key: string, field: string) => {
      const hit = dictMap[kind].find((item) => item.code === key)
      if (!hit || !hit.enabled) {
        throw makeError(400, field, `编码不存在或已停用：${key}`)
      }
    }
    checkEnabled('source', d.sourceCode, 'source')
    checkEnabled('carrier', d.carrierCode, 'carrier')
    checkEnabled('class', d.categoryCode, 'class')
    checkEnabled('subtype', d.fullSubtypeCode, 'subtype')
    checkEnabled('indicator', d.fullIndicatorCode, 'indicator')

    if (d.carrierCode === '0') {
      if (!payload.content || !payload.content.trim()) {
        throw makeError(400, 'content', '文字内容不能为空')
      }
      if (uploadFile) {
        throw makeError(400, 'file', '文字载体不能同时上传文件')
      }
    } else if (!uploadFile) {
      throw makeError(400, 'file', '非文字载体需要上传匹配格式的文件')
    }

    const now = Date.now()
    const existingIdx = seedReports.findIndex((r) => r.code === d.value)
    if (existingIdx >= 0) {
      const existing = seedReports[existingIdx]
      if (new Date(existing.expiresAt).getTime() > now) {
        throw makeError(409, 'code', '同码灾情仍在有效期内')
      }
      seedReports.splice(existingIdx, 1)
    }

    const days = retentionDays[d.carrierCode] ?? 30
    const receivedAt = formatIsoBeijing(new Date(now))
    const expiresAt = formatIsoBeijing(new Date(now + days * 86400000))

    let fileMeta: DisasterReport['file'] = null
    if (uploadFile) {
      const spec = CARRIER_FORMAT_MAP[d.carrierCode]
      const objectUrl = URL.createObjectURL(uploadFile)
      fileMeta = {
        url: objectUrl,
        name: uploadFile.name,
        mediaType: uploadFile.type || spec.mimeHint,
        bytes: uploadFile.size,
      }
    }

    const newRecord: DisasterReport = {
      code: d.value,
      eventCode: d.eventCode,
      region: { code: d.regionCode, name: resolveRegionName(d.regionCode) },
      occurredAt: d.occurredAt,
      source: { code: d.sourceCode, name: findName(sources, d.sourceCode) },
      carrier: { code: d.carrierCode, name: findName(carriers, d.carrierCode) },
      category: { code: d.categoryCode, name: findName(classes, d.categoryCode) },
      subtype: { code: d.fullSubtypeCode, name: findName(subtypes, d.fullSubtypeCode) },
      indicator: { code: d.fullIndicatorCode, name: findName(indicators, d.fullIndicatorCode) },
      collectedAt: payload.collectedAt || null,
      receivedAt,
      expiresAt,
      content: d.carrierCode === '0' ? (payload.content ?? '').trim() : null,
      file: fileMeta,
    }
    seedReports.unshift(newRecord)

    return { code: d.value, receivedAt, expiresAt }
  },

  async listDictionary(kind: DictionaryKind, category?: string): Promise<DictionaryEntry[]> {
    const list = dictMap[kind]
    if (category && (kind === 'subtype' || kind === 'indicator')) {
      return list.filter((e) => e.code.startsWith(category)).map((e) => ({ ...e }))
    }
    return list.map((e) => ({ ...e }))
  },

  async saveDictionary(
    kind: DictionaryKind,
    key: string,
    change: { name: string; enabled: boolean },
  ): Promise<DictionaryEntry> {
    if (!['region', 'source', 'indicator'].includes(kind)) {
      throw makeError(400, 'kind', '只可维护地区、来源和指标')
    }
    const cleanName = (change.name || '').trim()
    if (!cleanName || cleanName.length > 128) {
      throw makeError(400, 'name', '名称长度应为 1 至 128 个字符')
    }
    if (kind === 'region' && !validateRegionPrefix(key)) {
      throw makeError(400, 'key', '地区前缀必须为 2、4、6、9 或 12 位数字')
    }
    if (kind === 'source' && !/^[0-9]{3}$/.test(key)) {
      throw makeError(400, 'key', '来源码必须为 3 位数字')
    }
    if (kind === 'indicator') {
      if (!/^[0-9]{4}$/.test(key)) {
        throw makeError(400, 'key', '指标键必须为 1 位大类 + 3 位指标码（共 4 位数字）')
      }
      const cls = classes.find((c) => c.code === key.slice(0, 1) && c.enabled)
      if (!cls) throw makeError(400, 'class', `灾害大类不存在或已停用：${key.slice(0, 1)}`)
    }

    const target = dictMap[kind]
    const idx = target.findIndex((item) => item.code === key)
    const entry: DictionaryEntry = { code: key, name: cleanName, enabled: change.enabled }
    if (idx >= 0) target[idx] = entry
    else {
      target.push(entry)
      target.sort((a, b) => a.code.localeCompare(b.code))
    }
    return { ...entry }
  },

  async getRetention(carrier: string): Promise<{ days: number }> {
    return { days: retentionDays[carrier] ?? 30 }
  },

  async setRetention(carrier: string, days: number): Promise<{ days: number }> {
    if (!/^[0-4]$/.test(carrier)) throw makeError(400, 'carrier', '载体码无效')
    if (!Number.isInteger(days) || days < 1 || days > 36500) {
      throw makeError(400, 'days', '保留天数应为 1 至 36500')
    }
    retentionDays[carrier] = days
    return { days }
  },

  async cleanup(): Promise<{ deleted: number }> {
    const now = Date.now()
    let deleted = 0
    for (let i = seedReports.length - 1; i >= 0; i--) {
      if (new Date(seedReports[i].expiresAt).getTime() <= now) {
        seedReports.splice(i, 1)
        deleted += 1
      }
    }
    return { deleted }
  },

  async listUsers(): Promise<Account[]> {
    return users.map((u) => ({ ...u }))
  },

  async changeUserRole(id: number, role: Role, actorUsername: string): Promise<Account> {
    const target = users.find((u) => u.id === id)
    if (!target) throw makeError(404, 'id', '账户不存在')
    if (target.username === actorUsername) {
      throw makeError(400, 'id', '管理员不能更改自己的角色')
    }
    target.role = role
    return { ...target }
  },
}
