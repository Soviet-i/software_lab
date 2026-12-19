<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import CodeRibbon from '../components/CodeRibbon.vue'
import { mshdApi } from '../api/mshd'
import { useDictionaryStore } from '../stores/dictionaries'
import type { ApiError, ReportReceipt } from '../types/mshd'
import {
  CARRIER_FORMAT_MAP,
  MAX_UPLOAD_BYTES,
  SAMPLE_QINGHAI_CODE,
  extractFileCode,
  formatBytes,
  formatDateTime,
  formatIsoBeijing,
  parseCode,
} from '../utils/code'

const dicts = useDictionaryStore()

const codeInput = ref('')
const contentInput = ref('')
const collectedAt = ref<Date | null>(null)
const selectedFile = ref<File | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)
const isDragging = ref(false)
const builderOpen = ref(false)
const submitting = ref(false)
const fieldErrors = reactive<Record<string, string>>({})
const receipts = ref<ReportReceipt[]>([])

const builder = reactive({
  region12: '632626200206',
  occurredAtRaw: '20210522020400',
  source: '101',
  carrier: '0',
  category: '3',
  subtype: '302',
  indicator: '3001',
})

const filteredSubtypes = computed(() =>
  dicts.map.subtype.filter((s) => s.enabled && s.code.startsWith(builder.category)),
)

const filteredIndicators = computed(() =>
  dicts.map.indicator.filter((i) => i.enabled && i.code.startsWith(builder.category)),
)

watch(
  () => builder.category,
  () => {
    if (!filteredSubtypes.value.some((s) => s.code === builder.subtype)) {
      builder.subtype = filteredSubtypes.value[0]?.code || ''
    }
    if (!filteredIndicators.value.some((i) => i.code === builder.indicator)) {
      builder.indicator = filteredIndicators.value[0]?.code || ''
    }
  },
)

function applyBuilderCode() {
  const region = builder.region12.replace(/\D/g, '').padEnd(12, '0').slice(0, 12)
  const time = builder.occurredAtRaw.replace(/\D/g, '').slice(0, 14)
  const sub = builder.subtype.slice(1, 3) || '01'
  const ind = builder.indicator.slice(1, 4) || '001'
  codeInput.value = `${region}${time}${builder.source}${builder.carrier}${builder.category}${sub}${ind}`
  clearErrors()
}

function fillSampleQinghai() {
  codeInput.value = SAMPLE_QINGHAI_CODE
  contentInput.value = '500平方米'
  selectedFile.value = null
  collectedAt.value = new Date()
  clearErrors()
}

const parsedPreview = computed(() => {
  const raw = codeInput.value.trim()
  if (!raw) return null
  return parseCode(raw)
})

const activeCarrier = computed(() => {
  if (parsedPreview.value?.ok) return parsedPreview.value.data.carrierCode
  const trimmed = codeInput.value.trim()
  if (trimmed.length >= 30 && /[0-4]/.test(trimmed[29])) return trimmed[29]
  return '0'
})

const carrierSpec = computed(() => CARRIER_FORMAT_MAP[activeCarrier.value] || CARRIER_FORMAT_MAP['0'])
const isTextCarrier = computed(() => activeCarrier.value === '0')

const decodedSegments = computed(() => {
  if (!parsedPreview.value?.ok) return null
  const d = parsedPreview.value.data
  const sourceEntry = dicts.findEntry('source', d.sourceCode)
  const carrierEntry = dicts.findEntry('carrier', d.carrierCode)
  const classEntry = dicts.findEntry('class', d.categoryCode)
  const subtypeEntry = dicts.findEntry('subtype', d.fullSubtypeCode)
  const indicatorEntry = dicts.findEntry('indicator', d.fullIndicatorCode)
  const regionName = dicts.resolveRegion(d.regionCode)

  return {
    regionName,
    regionCode: d.regionCode,
    occurredAtDisplay: d.occurredAtDisplay,
    sourceCode: d.sourceCode,
    sourceName: sourceEntry?.name,
    sourceOk: Boolean(sourceEntry?.enabled),
    carrierCode: d.carrierCode,
    carrierName: carrierEntry?.name,
    carrierOk: Boolean(carrierEntry?.enabled),
    categoryCode: d.categoryCode,
    categoryName: classEntry?.name,
    categoryOk: Boolean(classEntry?.enabled),
    subtypeCode: d.fullSubtypeCode,
    subtypeName: subtypeEntry?.name,
    subtypeOk: Boolean(subtypeEntry?.enabled),
    indicatorCode: d.fullIndicatorCode,
    indicatorName: indicatorEntry?.name,
    indicatorOk: Boolean(indicatorEntry?.enabled),
  }
})

function clearErrors() {
  for (const k of Object.keys(fieldErrors)) delete fieldErrors[k]
}

function handlePickedFile(file: File | null) {
  clearErrors()
  if (!file) {
    selectedFile.value = null
    return
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    fieldErrors.file = `文件大小 ${formatBytes(file.size)} 超过 10 MiB 上限`
    return
  }
  const check = extractFileCode(file.name)
  if (!check.ok) {
    fieldErrors.file = check.errorMessage
    selectedFile.value = file
    return
  }
  selectedFile.value = file
  codeInput.value = check.code
  contentInput.value = ''
  ElMessage.success('已自动从文件名识别 36 位统一编码')
}

function onFileChange(ev: Event) {
  const target = ev.target as HTMLInputElement
  handlePickedFile(target.files?.[0] ?? null)
  target.value = ''
}

function onDrop(ev: DragEvent) {
  isDragging.value = false
  handlePickedFile(ev.dataTransfer?.files?.[0] ?? null)
}

async function handleSubmit() {
  clearErrors()
  const rawCode = codeInput.value.trim()

  if (!rawCode && !selectedFile.value) {
    fieldErrors.code = '请输入 36 位统一编码或上传按编码命名的文件'
    return
  }

  if (isTextCarrier.value) {
    const parsed = parseCode(rawCode)
    if (!parsed.ok) {
      fieldErrors[parsed.error.errorField] = parsed.error.errorMessage
      return
    }
    if (!contentInput.value.trim()) {
      fieldErrors.content = '文字载体必须填写非空指标原文'
      return
    }
    if (selectedFile.value) {
      fieldErrors.file = '文字载体不能同时上传文件'
      return
    }
  } else {
    if (!selectedFile.value) {
      fieldErrors.file = `载体“${carrierSpec.value.label}”需要上传 ${carrierSpec.value.mimeHint}`
      return
    }
  }

  submitting.value = true
  try {
    const receipt = await mshdApi.submitReport({
      code: rawCode || undefined,
      content: isTextCarrier.value ? contentInput.value.trim() : undefined,
      file: isTextCarrier.value ? null : selectedFile.value,
      collectedAt: collectedAt.value ? formatIsoBeijing(collectedAt.value) : null,
    })
    receipts.value.unshift(receipt)
    ElMessage.success('报送成功，已生成入库回执')
    if (isTextCarrier.value) {
      contentInput.value = ''
    } else {
      selectedFile.value = null
    }
  } catch (err) {
    const apiErr = err as ApiError
    const key = apiErr.field || 'request'
    fieldErrors[key] = apiErr.message || '报送失败'
    if (apiErr.status === 409) {
      ElMessage.warning(`冲突：${apiErr.message}`)
    } else {
      ElMessage.error(apiErr.message || '报送校验未通过')
    }
  } finally {
    submitting.value = false
  }
}

const errorList = computed(() =>
  Object.entries(fieldErrors).map(([field, message]) => ({ field, message })),
)

onMounted(async () => {
  await dicts.ensureLoaded().catch(() => undefined)
})
</script>

<template>
  <div class="report-page">
    <div class="page-header">
      <div>
        <h1 class="page-title">灾情数据报送</h1>
        <p class="page-subtitle">输入 36 位统一编码或拖入按编码命名的附件文件，提交前即时核对各段解码结果。</p>
      </div>
      <div class="header-actions">
        <el-button @click="builderOpen = !builderOpen">
          {{ builderOpen ? '收起拼码助手' : '可视化拼码助手' }}
        </el-button>
        <el-button type="primary" plain @click="fillSampleQinghai">填入青海样例</el-button>
      </div>
    </div>

    <div class="workbench-grid">
      <!-- Left: Form & Builder -->
      <section class="form-col surface-card">
        <!-- Optional Code Builder -->
        <transition name="page-fade">
          <div v-if="builderOpen" class="builder-panel">
            <div class="builder-head">
              <span class="section-label">四段式拼码助手</span>
              <el-button size="small" type="primary" @click="applyBuilderCode">生成并填入编码</el-button>
            </div>
            <div class="builder-grid">
              <label class="field-box">
                <span>地理码（12 位）</span>
                <el-input v-model="builder.region12" maxlength="12" class="mono-input" />
              </label>
              <label class="field-box">
                <span>发震时间（YYYYMMDDHHmmss）</span>
                <el-input v-model="builder.occurredAtRaw" maxlength="14" class="mono-input" />
              </label>
              <label class="field-box">
                <span>来源（3 位）</span>
                <el-select v-model="builder.source" filterable>
                  <el-option
                    v-for="s in dicts.map.source.filter((x) => x.enabled)"
                    :key="s.code"
                    :label="`${s.code} · ${s.name}`"
                    :value="s.code"
                  />
                </el-select>
              </label>
              <label class="field-box">
                <span>载体（1 位）</span>
                <el-select v-model="builder.carrier">
                  <el-option
                    v-for="c in dicts.map.carrier.filter((x) => x.enabled)"
                    :key="c.code"
                    :label="`${c.code} · ${c.name}`"
                    :value="c.code"
                  />
                </el-select>
              </label>
              <label class="field-box">
                <span>灾害大类</span>
                <el-select v-model="builder.category">
                  <el-option
                    v-for="k in dicts.map.class.filter((x) => x.enabled)"
                    :key="k.code"
                    :label="`${k.code} · ${k.name}`"
                    :value="k.code"
                  />
                </el-select>
              </label>
              <label class="field-box">
                <span>灾害子类</span>
                <el-select v-model="builder.subtype">
                  <el-option
                    v-for="st in filteredSubtypes"
                    :key="st.code"
                    :label="`${st.code} · ${st.name}`"
                    :value="st.code"
                  />
                </el-select>
              </label>
              <label class="field-box builder-span">
                <span>灾情指标</span>
                <el-select v-model="builder.indicator">
                  <el-option
                    v-for="ind in filteredIndicators"
                    :key="ind.code"
                    :label="`${ind.code} · ${ind.name}`"
                    :value="ind.code"
                  />
                </el-select>
              </label>
            </div>
          </div>
        </transition>

        <!-- Primary Code Input -->
        <div class="form-group">
          <div class="label-row">
            <label for="report-code-input" class="form-label">统一编码（36 位半角数字）</label>
            <span class="mono char-counter" :class="{ valid: codeInput.trim().length === 36 }">
              {{ codeInput.trim().length }} / 36
            </span>
          </div>
          <el-input
            id="report-code-input"
            v-model="codeInput"
            size="large"
            maxlength="36"
            clearable
            placeholder="例如：632626200206202105220204001010302001"
            class="mono-input"
            @input="clearErrors"
          />
          <p v-if="fieldErrors.code" class="field-error">{{ fieldErrors.code }}</p>
        </div>

        <!-- Payload Area driven by carrier digit -->
        <div class="form-group" v-if="isTextCarrier">
          <div class="label-row">
            <label for="report-content" class="form-label">指标原文（载体 0 · 文字）</label>
            <span class="form-hint">保留计量单位，例如“500平方米”或“M7.4”</span>
          </div>
          <el-input
            id="report-content"
            v-model="contentInput"
            type="textarea"
            :rows="5"
            placeholder="请输入灾情文字描述与量化指标…"
            @input="clearErrors"
          />
          <p v-if="fieldErrors.content" class="field-error">{{ fieldErrors.content }}</p>
        </div>

        <div class="form-group" v-else>
          <div class="label-row">
            <span class="form-label">附件文件（载体 {{ activeCarrier }} · {{ carrierSpec.label }}）</span>
            <span class="form-hint">{{ carrierSpec.mimeHint }} · 上限 10 MiB</span>
          </div>
          <div
            class="drop-zone"
            :class="{ dragging: isDragging, filled: Boolean(selectedFile) }"
            @dragover.prevent="isDragging = true"
            @dragleave="isDragging = false"
            @drop.prevent="onDrop"
            @click="fileInputRef?.click()"
          >
            <input
              ref="fileInputRef"
              type="file"
              class="sr-only"
              :accept="carrierSpec.accept"
              @change="onFileChange"
            />
            <template v-if="!selectedFile">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="drop-icon">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
              <div class="drop-title">点击选择或拖入文件</div>
              <div class="drop-sub">命名格式：<span class="mono">36位统一编码.{{ carrierSpec.extensions[0] }}</span></div>
            </template>
            <template v-else>
              <div class="picked-info">
                <div class="picked-name mono">{{ selectedFile.name }}</div>
                <div class="picked-size">{{ formatBytes(selectedFile.size) }}</div>
              </div>
              <el-button size="small" @click.stop="selectedFile = null">移除</el-button>
            </template>
          </div>
          <p v-if="fieldErrors.file" class="field-error">{{ fieldErrors.file }}</p>
        </div>

        <!-- Optional collectedAt -->
        <div class="form-group">
          <div class="label-row">
            <label class="form-label">采集时间（可选）</label>
            <span class="form-hint">北京时间，留空表示未指定</span>
          </div>
          <el-date-picker
            v-model="collectedAt"
            type="datetime"
            placeholder="选择现场采集时间"
            style="width: 100%"
          />
        </div>

        <!-- Validation Error Summary -->
        <el-alert
          v-if="errorList.length > 0"
          type="error"
          :closable="false"
          show-icon
          class="error-summary"
          :title="`提交未通过（${errorList[0].field}）：${errorList[0].message}`"
        />

        <div class="submit-row">
          <el-button type="primary" size="large" :loading="submitting" @click="handleSubmit">
            校验并提交报送
          </el-button>
          <span class="submit-note">重报同码有效记录将返回 409 冲突并保留原内容</span>
        </div>
      </section>

      <!-- Right: Live Decode Preview & Receipts -->
      <div class="side-col">
        <section class="surface-card preview-card">
          <div class="card-head">
            <span class="section-label">提交前实时解码校验</span>
            <span
              v-if="parsedPreview"
              class="decode-status"
              :class="parsedPreview.ok ? 'ok' : 'bad'"
            >
              {{ parsedPreview.ok ? '格式有效' : '格式错误' }}
            </span>
          </div>

          <div v-if="!codeInput.trim()" class="empty-preview">
            在左侧输入 36 位编码后，这里将即时拆解震情、来源、载体与灾情指标，并核对字典启用状态。
          </div>

          <div v-else-if="parsedPreview && !parsedPreview.ok" class="bad-preview">
            <p class="bad-title">{{ parsedPreview.error.errorMessage }}</p>
            <p class="bad-hint">请检查编码长度（36 位半角数字）以及第 13–26 位发震时间。</p>
          </div>

          <div v-else-if="decodedSegments" class="live-decode">
            <CodeRibbon :code="codeInput.trim()" show-legend />

            <ul class="check-list">
              <li class="ok">
                <span class="check-tag">震情</span>
                <div class="check-body">
                  <strong>{{ decodedSegments.regionName }}</strong>
                  <span class="mono">{{ decodedSegments.occurredAtDisplay }}</span>
                </div>
              </li>
              <li :class="decodedSegments.sourceOk ? 'ok' : 'err'">
                <span class="check-tag">来源</span>
                <div class="check-body">
                  <strong>{{ decodedSegments.sourceName || '未知来源码' }}</strong>
                  <span class="mono">{{ decodedSegments.sourceCode }}</span>
                </div>
              </li>
              <li :class="decodedSegments.carrierOk ? 'ok' : 'err'">
                <span class="check-tag">载体</span>
                <div class="check-body">
                  <strong>{{ decodedSegments.carrierName || '未知载体码' }}</strong>
                  <span class="mono">{{ decodedSegments.carrierCode }}</span>
                </div>
              </li>
              <li :class="decodedSegments.categoryOk && decodedSegments.subtypeOk && decodedSegments.indicatorOk ? 'ok' : 'err'">
                <span class="check-tag">灾情</span>
                <div class="check-body">
                  <strong>
                    {{ decodedSegments.categoryName || '?' }} /
                    {{ decodedSegments.subtypeName || '?' }} /
                    {{ decodedSegments.indicatorName || '未知指标' }}
                  </strong>
                  <span class="mono">
                    {{ decodedSegments.categoryCode }} · {{ decodedSegments.subtypeCode.slice(1) }} · {{ decodedSegments.indicatorCode.slice(1) }}
                  </span>
                </div>
              </li>
            </ul>
          </div>
        </section>

        <section class="surface-card receipts-card">
          <div class="card-head">
            <span class="section-label">本次报送回执（{{ receipts.length }}）</span>
          </div>
          <div v-if="receipts.length === 0" class="empty-preview">
            提交成功后，入库回执（统一编码、接收时间与到期时间）将记录在这里。
          </div>
          <ul v-else class="receipt-list">
            <li v-for="(r, idx) in receipts" :key="`${r.code}-${idx}`" class="receipt-item">
              <div class="receipt-code mono">{{ r.code }}</div>
              <div class="receipt-meta mono">
                <span>接收 {{ formatDateTime(r.receivedAt) }}</span>
                <span>到期 {{ formatDateTime(r.expiresAt) }}</span>
              </div>
            </li>
          </ul>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.report-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.header-actions {
  display: flex;
  gap: 10px;
}

.workbench-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  gap: 18px;
  align-items: start;
}

.form-col {
  padding: 22px;
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.builder-panel {
  padding: 16px;
  background: #f8f7f3;
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-md);
}

.builder-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.builder-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.builder-span {
  grid-column: 1 / -1;
}

.field-box {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: var(--ink-secondary);
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.form-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink-primary);
}

.form-hint {
  font-size: 12px;
  color: var(--ink-muted);
}

.char-counter {
  font-size: 12px;
  color: var(--ink-muted);
}

.char-counter.valid {
  color: var(--accent-emerald);
  font-weight: 600;
}

.field-error {
  font-size: 12px;
  color: var(--accent-signal);
}

.drop-zone {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 138px;
  padding: 20px;
  border: 1.5px dashed var(--border-strong);
  border-radius: var(--radius-md);
  background: #faf9f5;
  cursor: pointer;
  text-align: center;
  transition: border-color var(--dur-fast) var(--ease-out), background-color var(--dur-fast) var(--ease-out);
}

.drop-zone:hover,
.drop-zone.dragging {
  border-color: var(--accent-primary);
  background: var(--accent-primary-soft);
}

.drop-zone.filled {
  flex-direction: row;
  justify-content: space-between;
  text-align: left;
  border-style: solid;
  border-color: var(--accent-primary);
  background: var(--bg-surface);
  min-height: auto;
}

.drop-icon {
  color: var(--accent-primary);
}

.drop-title {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--ink-primary);
}

.drop-sub {
  font-size: 12px;
  color: var(--ink-muted);
}

.picked-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink-primary);
  word-break: break-all;
}

.picked-size {
  font-size: 12px;
  color: var(--ink-muted);
}

.submit-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
  padding-top: 4px;
}

.submit-note {
  font-size: 12px;
  color: var(--ink-muted);
}

.side-col {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.preview-card,
.receipts-card {
  padding: 18px 20px;
}

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}

.decode-status {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
}

.decode-status.ok {
  background: var(--accent-emerald-soft);
  color: var(--accent-emerald);
}

.decode-status.bad {
  background: var(--accent-signal-soft);
  color: var(--accent-signal);
}

.empty-preview {
  padding: 18px 12px;
  text-align: center;
  font-size: 13px;
  color: var(--ink-muted);
  background: #faf9f5;
  border-radius: var(--radius-sm);
}

.bad-preview {
  padding: 14px;
  border-radius: var(--radius-sm);
  background: var(--accent-signal-soft);
}

.bad-title {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--accent-signal);
}

.bad-hint {
  margin-top: 4px;
  font-size: 12px;
  color: var(--ink-secondary);
}

.live-decode {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.check-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.check-list li {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 9px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-hairline);
  background: #faf9f5;
}

.check-list li.err {
  border-color: rgba(200, 75, 49, 0.35);
  background: var(--accent-signal-soft);
}

.check-tag {
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 600;
  background: var(--bg-surface);
  color: var(--ink-secondary);
  border: 1px solid var(--border-hairline);
  flex-shrink: 0;
}

.check-body {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  font-size: 12.5px;
}

.check-body strong {
  color: var(--ink-primary);
  font-weight: 600;
}

.check-body span {
  font-size: 11.5px;
  color: var(--ink-muted);
}

.receipt-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.receipt-item {
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: var(--accent-emerald-soft);
  border: 1px solid rgba(31, 122, 82, 0.18);
}

.receipt-code {
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-primary);
  word-break: break-all;
}

.receipt-meta {
  margin-top: 4px;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 11.5px;
  color: var(--accent-emerald);
}

@media (max-width: 960px) {
  .workbench-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 600px) {
  .builder-grid {
    grid-template-columns: 1fr;
  }
}
</style>
