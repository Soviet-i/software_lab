<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import CodeAnatomyBar, { type SegmentMeanings } from '../components/CodeAnatomyBar.vue'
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
  type CodeSegmentKey,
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
const lastErrorField = ref<string | null>(null)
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

function clearErrors() {
  for (const k of Object.keys(fieldErrors)) delete fieldErrors[k]
  lastErrorField.value = null
}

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

const anatomyMeanings = computed<SegmentMeanings | null>(() => {
  if (!decodedSegments.value) return null
  const s = decodedSegments.value
  return {
    geo: s.regionName,
    time: s.occurredAtDisplay,
    source: s.sourceName || '未知或已停用',
    carrier: s.carrierName || '未知或已停用',
    disaster: `${s.categoryName || '?'}·${s.subtypeName || '?'}·${s.indicatorName || '?'}`,
  }
})

const liveErrorSegments = computed<CodeSegmentKey[]>(() => {
  const errs: CodeSegmentKey[] = []
  if (parsedPreview.value && !parsedPreview.value.ok) {
    if (parsedPreview.value.error.errorField === 'occurredAt') errs.push('time')
    return errs
  }
  const s = decodedSegments.value
  if (!s) return errs
  if (!s.sourceOk) errs.push('source')
  if (!s.carrierOk) errs.push('carrier')
  if (!s.categoryOk || !s.subtypeOk || !s.indicatorOk) errs.push('disaster')
  return errs
})

const effectiveErrorField = computed(() => {
  if (lastErrorField.value) return lastErrorField.value
  if (parsedPreview.value && !parsedPreview.value.ok) return parsedPreview.value.error.errorField
  return null
})

function handlePickedFile(file: File | null) {
  clearErrors()
  if (!file) {
    selectedFile.value = null
    return
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    fieldErrors.file = `文件大小 ${formatBytes(file.size)} 超过 10 MiB 上限`
    lastErrorField.value = 'file'
    return
  }
  const check = extractFileCode(file.name)
  if (!check.ok) {
    fieldErrors.file = check.errorMessage
    lastErrorField.value = check.errorField
    selectedFile.value = file
    return
  }
  selectedFile.value = file
  codeInput.value = check.code
  contentInput.value = ''
  ElMessage.success('已从文件名识别 36 位统一编码')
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
    lastErrorField.value = 'code'
    return
  }

  if (isTextCarrier.value) {
    const parsed = parseCode(rawCode)
    if (!parsed.ok) {
      fieldErrors[parsed.error.errorField] = parsed.error.errorMessage
      lastErrorField.value = parsed.error.errorField
      return
    }
    if (!contentInput.value.trim()) {
      fieldErrors.content = '文字载体必须提交非空指标原文'
      lastErrorField.value = 'content'
      return
    }
  } else if (!selectedFile.value) {
    fieldErrors.file = `载体“${carrierSpec.value.label}”需上传匹配格式的文件`
    lastErrorField.value = 'file'
    return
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
    if (isTextCarrier.value) contentInput.value = ''
    else selectedFile.value = null
  } catch (err) {
    const apiErr = err as ApiError
    const key = apiErr.field || 'request'
    fieldErrors[key] = apiErr.message || '报送校验未通过'
    lastErrorField.value = key
    if (apiErr.status === 409) {
      ElMessage.warning(`冲突：${apiErr.message}`)
    } else {
      ElMessage.error(apiErr.message || '报送失败')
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
  <div class="report-console">
    <!-- Top Live 4-Segment Code Anatomy Banner -->
    <section class="carto-panel anatomy-banner">
      <div class="panel-header-strip">
        <div class="head-left">
          <span class="panel-heading">四段式统一编码解析（36 位）</span>
          <span
            v-if="codeInput.trim()"
            class="status-chip"
            :class="parsedPreview?.ok && liveErrorSegments.length === 0 && !lastErrorField ? 'ok' : 'danger'"
          >
            {{
              parsedPreview?.ok && liveErrorSegments.length === 0 && !lastErrorField
                ? '编码校验通过'
                : '检测到编码错段'
            }}
          </span>
        </div>
        <div class="head-actions">
          <el-button size="small" @click="builderOpen = !builderOpen">
            {{ builderOpen ? '收起拼码助手' : '四段拼码助手' }}
          </el-button>
          <el-button size="small" type="primary" plain @click="fillSampleQinghai">填入青海样例</el-button>
        </div>
      </div>

      <div class="banner-body">
        <CodeAnatomyBar
          :code="codeInput"
          layout="strip"
          :meanings="anatomyMeanings"
          :error-field="effectiveErrorField"
          :error-segments="liveErrorSegments"
          :copyable="Boolean(codeInput.trim())"
        />
      </div>
    </section>

    <!-- Main 2-Column Split: Form + Pre-flight Checklist & Receipts -->
    <div class="report-grid">
      <section class="carto-panel form-panel">
        <div class="panel-header-strip">
          <span class="panel-heading">灾情录入与提交</span>
          <span class="mono len-readout" :class="{ ok: codeInput.trim().length === 36 }">
            已输入 {{ codeInput.trim().length }} / 36 位
          </span>
        </div>

        <div class="form-body">
          <!-- Collapsible Guided Builder -->
          <Transition name="panel-expand">
            <div v-if="builderOpen" class="builder-box">
              <div class="builder-head">
                <span class="builder-title">可视化拼码助手</span>
                <el-button size="small" type="primary" @click="applyBuilderCode">装配至编码框</el-button>
              </div>
              <div class="builder-grid">
                <label class="b-field">
                  <span>震情·地理码（1–12 位）</span>
                  <el-input v-model="builder.region12" size="small" maxlength="12" class="mono-input" />
                </label>
                <label class="b-field">
                  <span>震情·发震时间（13–26 位）</span>
                  <el-input v-model="builder.occurredAtRaw" size="small" maxlength="14" class="mono-input" />
                </label>
                <label class="b-field">
                  <span>来源码（27–29 位）</span>
                  <el-select v-model="builder.source" size="small" filterable>
                    <el-option
                      v-for="s in dicts.map.source.filter((x) => x.enabled)"
                      :key="s.code"
                      :label="`${s.code} · ${s.name}`"
                      :value="s.code"
                    />
                  </el-select>
                </label>
                <label class="b-field">
                  <span>载体码（30 位）</span>
                  <el-select v-model="builder.carrier" size="small">
                    <el-option
                      v-for="c in dicts.map.carrier.filter((x) => x.enabled)"
                      :key="c.code"
                      :label="`${c.code} · ${c.name}`"
                      :value="c.code"
                    />
                  </el-select>
                </label>
                <label class="b-field">
                  <span>灾害大类（31 位）</span>
                  <el-select v-model="builder.category" size="small">
                    <el-option
                      v-for="k in dicts.map.class.filter((x) => x.enabled)"
                      :key="k.code"
                      :label="`${k.code} · ${k.name}`"
                      :value="k.code"
                    />
                  </el-select>
                </label>
                <label class="b-field">
                  <span>灾害子类（32–33 位）</span>
                  <el-select v-model="builder.subtype" size="small">
                    <el-option
                      v-for="st in filteredSubtypes"
                      :key="st.code"
                      :label="`${st.code} · ${st.name}`"
                      :value="st.code"
                    />
                  </el-select>
                </label>
                <label class="b-field b-span">
                  <span>灾情指标（34–36 位）</span>
                  <el-select v-model="builder.indicator" size="small">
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
          </Transition>

          <div class="field-group">
            <label for="code-field" class="field-label">36 位统一编码</label>
            <el-input
              id="code-field"
              v-model="codeInput"
              maxlength="36"
              clearable
              class="mono-input"
              placeholder="输入 36 位半角数字，例如 632626200206202105220204001010302001"
              @input="clearErrors"
            />
            <span v-if="fieldErrors.code" class="field-err">{{ fieldErrors.code }}</span>
          </div>

          <!-- Carrier 0: Text Payload -->
          <div v-if="isTextCarrier" class="field-group">
            <div class="label-row">
              <label for="content-field" class="field-label">指标原文（文字载体）</label>
              <span class="field-hint">保留计量单位，例如 500平方米、M7.4</span>
            </div>
            <el-input
              id="content-field"
              v-model="contentInput"
              type="textarea"
              :rows="5"
              placeholder="填写灾情描述与量化指标..."
              @input="clearErrors"
            />
            <span v-if="fieldErrors.content" class="field-err">{{ fieldErrors.content }}</span>
          </div>

          <!-- Carrier 1-4: Graphite File Upload Container -->
          <div v-else class="field-group">
            <div class="label-row">
              <span class="field-label">附件上传（{{ carrierSpec.label }}载体）</span>
              <span class="field-hint">{{ carrierSpec.mimeHint }} · 单文件上限 10 MiB</span>
            </div>
            <div
              class="upload-frame"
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
                <div class="uf-title">点击选择或拖拽文件至此</div>
                <div class="uf-desc">
                  文件需以 36 位统一编码命名，例如 <span class="mono">统一编码.{{ carrierSpec.extensions[0] }}</span>
                </div>
              </template>
              <template v-else>
                <div class="uf-picked">
                  <div class="mono uf-name">{{ selectedFile.name }}</div>
                  <div class="mono uf-size">{{ formatBytes(selectedFile.size) }} ({{ selectedFile.size.toLocaleString() }} B)</div>
                </div>
                <el-button size="small" @click.stop="selectedFile = null">移除</el-button>
              </template>
            </div>
            <span v-if="fieldErrors.file" class="field-err">{{ fieldErrors.file }}</span>
          </div>

          <div class="field-group">
            <div class="label-row">
              <label class="field-label">采集时间（选填 · UTC+8）</label>
              <span class="field-hint">未填写则留空</span>
            </div>
            <el-date-picker
              v-model="collectedAt"
              type="datetime"
              placeholder="选择现场采集时间"
              style="width: 100%"
            />
          </div>

          <div v-if="errorList.length > 0" class="error-strip">
            <span class="err-badge">校验未通过</span>
            <span>{{ errorList[0].message }}</span>
          </div>

          <div class="submit-bar">
            <el-button type="primary" :loading="submitting" @click="handleSubmit">
              校验并提交报送
            </el-button>
            <span class="submit-note">重报同码有效记录将提示冲突并保留原内容</span>
          </div>
        </div>
      </section>

      <!-- Right Column: Pre-submit Dictionary Check & Receipts -->
      <div class="side-stack">
        <section class="carto-panel check-panel">
          <div class="panel-header-strip">
            <span class="panel-heading">字典核验</span>
            <span class="panel-subnote">提交前实时比对</span>
          </div>
          <div class="check-body">
            <div v-if="!codeInput.trim()" class="empty-note">输入 36 位编码后即时核对各段字典启用状态。</div>
            <div v-else-if="parsedPreview && !parsedPreview.ok" class="err-box">
              <span class="status-chip danger">编码格式错误</span>
              <p>{{ parsedPreview.error.errorMessage }}</p>
            </div>
            <table v-else-if="decodedSegments" class="verify-table">
              <tbody>
                <tr>
                  <td class="vt-seg mono">1–12</td>
                  <td>{{ decodedSegments.regionName }}</td>
                  <td class="vt-st"><span class="status-chip ok">匹配</span></td>
                </tr>
                <tr>
                  <td class="vt-seg mono">13–26</td>
                  <td class="mono">{{ decodedSegments.occurredAtDisplay }}</td>
                  <td class="vt-st"><span class="status-chip ok">有效</span></td>
                </tr>
                <tr>
                  <td class="vt-seg mono">27–29</td>
                  <td>{{ decodedSegments.sourceName || '未定义或已停用' }} <span class="mono muted">({{ decodedSegments.sourceCode }})</span></td>
                  <td class="vt-st">
                    <span class="status-chip" :class="decodedSegments.sourceOk ? 'ok' : 'danger'">
                      {{ decodedSegments.sourceOk ? '启用' : '错误' }}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td class="vt-seg mono">30</td>
                  <td>{{ decodedSegments.carrierName || '未定义或已停用' }} <span class="mono muted">({{ decodedSegments.carrierCode }})</span></td>
                  <td class="vt-st">
                    <span class="status-chip" :class="decodedSegments.carrierOk ? 'ok' : 'danger'">
                      {{ decodedSegments.carrierOk ? '启用' : '错误' }}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td class="vt-seg mono">31–36</td>
                  <td>
                    {{ decodedSegments.categoryName || '?' }} / {{ decodedSegments.subtypeName || '?' }} / {{ decodedSegments.indicatorName || '?' }}
                  </td>
                  <td class="vt-st">
                    <span
                      class="status-chip"
                      :class="decodedSegments.categoryOk && decodedSegments.subtypeOk && decodedSegments.indicatorOk ? 'ok' : 'danger'"
                    >
                      {{ decodedSegments.categoryOk && decodedSegments.subtypeOk && decodedSegments.indicatorOk ? '启用' : '错误' }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section class="carto-panel receipt-panel">
          <div class="panel-header-strip">
            <span class="panel-heading">本次入库回执</span>
            <span class="panel-subnote mono">共 {{ receipts.length }} 条</span>
          </div>
          <div class="receipt-body">
            <div v-if="receipts.length === 0" class="empty-note">暂无回执；提交成功后将记录统一编码、接收时间与到期时间。</div>
            <ul v-else class="receipt-list">
              <li v-for="(r, idx) in receipts" :key="`${r.code}-${idx}`" class="receipt-row">
                <div class="r-top">
                  <span class="status-chip ok">已入库</span>
                  <span class="mono r-code">{{ r.code }}</span>
                </div>
                <div class="r-times mono">
                  <span>接收 {{ formatDateTime(r.receivedAt) }}</span>
                  <span>到期 {{ formatDateTime(r.expiresAt) }}</span>
                </div>
              </li>
            </ul>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.report-console {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.head-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.head-actions {
  display: flex;
  gap: 8px;
}

.banner-body {
  padding: 14px 16px;
}

.report-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  gap: 14px;
  align-items: start;
}

.len-readout {
  font-size: 12px;
  color: var(--text-muted);
  font-weight: 500;
}

.len-readout.ok {
  color: #0f766e;
  font-weight: 600;
}

.form-body {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.builder-box {
  padding: 12px 14px;
  background: var(--bg-panel-muted);
  border: 1px solid var(--border-divider);
  border-radius: var(--radius-md);
}

.builder-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.builder-title {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-primary);
}

.builder-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.b-span {
  grid-column: 1 / -1;
}

.b-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 11.5px;
  color: var(--text-secondary);
}

.field-group {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.label-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.field-label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-primary);
}

.field-hint {
  font-size: 11.5px;
  color: var(--text-muted);
}

.field-err {
  font-size: 12px;
  color: var(--signal-danger);
  font-weight: 500;
}

/* Deep Graphite Upload Frame */
.upload-frame {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 116px;
  padding: 16px;
  background: #111827;
  border: 1px dashed #475569;
  border-radius: var(--radius-md);
  color: #f8fafc;
  cursor: pointer;
  text-align: center;
  transition: border-color var(--dur-fast) var(--ease-smooth), background-color var(--dur-fast) var(--ease-smooth);
}

.upload-frame:hover,
.upload-frame.dragging {
  border-color: #94a3b8;
  background: #0f172a;
}

.upload-frame.filled {
  flex-direction: row;
  justify-content: space-between;
  text-align: left;
  border-style: solid;
  border-color: #0f766e;
  min-height: auto;
}

.uf-title {
  font-size: 13px;
  font-weight: 600;
  color: #f8fafc;
}

.uf-desc {
  font-size: 12px;
  color: #94a3b8;
}

.uf-name {
  font-size: 12px;
  font-weight: 600;
  color: #f8fafc;
  word-break: break-all;
}

.uf-size {
  margin-top: 2px;
  font-size: 11px;
  color: #94a3b8;
}

.error-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 9px 12px;
  border: 1px solid #f3c0c0;
  border-radius: var(--radius-md);
  background: #fef2f2;
  color: #991b1b;
  font-size: 12.5px;
}

.err-badge {
  padding: 1px 7px;
  background: #b91c1c;
  color: #ffffff;
  font-size: 11px;
  font-weight: 600;
  border-radius: var(--radius-xs);
}

.submit-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding-top: 4px;
}

.submit-note {
  font-size: 12px;
  color: var(--text-muted);
}

.side-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.check-body,
.receipt-body {
  padding: 12px 16px;
}

.empty-note {
  font-size: 12.5px;
  color: var(--text-muted);
  padding: 10px 2px;
}

.err-box {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
  font-size: 12.5px;
  color: #991b1b;
}

.verify-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
}

.verify-table td {
  padding: 8px 6px;
  border-bottom: 1px solid #eef2f6;
  vertical-align: middle;
}

.verify-table tr:last-child td {
  border-bottom: 0;
}

.vt-seg {
  width: 56px;
  font-size: 11px;
  font-weight: 600;
  color: var(--text-secondary);
}

.vt-st {
  width: 74px;
  text-align: right;
}

.muted {
  color: var(--text-muted);
  font-size: 11.5px;
}

.receipt-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.receipt-row {
  padding: 10px 12px;
  border: 1px solid #b8e0d8;
  border-radius: var(--radius-md);
  background: #f5fdfa;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.r-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.r-code {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-primary);
  word-break: break-all;
}

.r-times {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 11px;
  color: #0f766e;
}

@media (max-width: 960px) {
  .report-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 600px) {
  .builder-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
