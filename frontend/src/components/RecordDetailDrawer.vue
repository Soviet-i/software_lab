<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import CodeRibbon from './CodeRibbon.vue'
import { mshdApi } from '../api/mshd'
import type { ApiError, DisasterReport } from '../types/mshd'
import { computeValidity, formatBytes, formatDateTime } from '../utils/code'

const props = defineProps<{
  modelValue: boolean
  code: string | null
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'expired', code: string): void
}>()

const router = useRouter()
const loading = ref(false)
const errorMsg = ref('')
const errorStatus = ref<number | null>(null)
const report = ref<DisasterReport | null>(null)
const isMobile = ref(window.innerWidth < 768)

function updateMobile() {
  isMobile.value = window.innerWidth < 768
}

const drawerSize = computed(() => (isMobile.value ? '100%' : '620px'))

const validity = computed(() => {
  if (!report.value) return null
  return computeValidity(report.value.receivedAt, report.value.expiresAt)
})

const isImage = computed(() => report.value?.file?.mediaType.startsWith('image/'))
const isAudio = computed(() => report.value?.file?.mediaType.startsWith('audio/'))
const isVideo = computed(() => report.value?.file?.mediaType.startsWith('video/'))
const isPdf = computed(() => report.value?.file?.mediaType === 'application/pdf')

async function fetchDetail(targetCode: string) {
  loading.value = true
  errorMsg.value = ''
  errorStatus.value = null
  report.value = null
  try {
    report.value = await mshdApi.getReport(targetCode)
  } catch (err) {
    const apiErr = err as ApiError
    errorStatus.value = apiErr.status ?? 0
    errorMsg.value =
      apiErr.status === 404
        ? '该记录已过期或不存在，可能已被时效机制自动淘汰。'
        : apiErr.message || '加载详情失败'
    if (apiErr.status === 404) {
      emit('expired', targetCode)
    }
  } finally {
    loading.value = false
  }
}

watch(
  () => [props.modelValue, props.code] as const,
  ([open, targetCode]) => {
    updateMobile()
    if (open && targetCode) {
      fetchDetail(targetCode)
    }
  },
)

function filterByEvent() {
  if (!report.value) return
  emit('update:modelValue', false)
  router.push({ path: '/records', query: { eventCode: report.value.eventCode } })
}

function handleDownload() {
  if (!report.value?.file?.url) return
  const link = document.createElement('a')
  link.href = report.value.file.url
  link.download = report.value.file.name
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}
</script>

<template>
  <el-drawer
    :model-value="modelValue"
    :size="drawerSize"
    direction="rtl"
    append-to-body
    class="trace-drawer"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <template #header>
      <div class="drawer-head">
        <div>
          <p class="section-label">编码溯源详情</p>
          <h2 class="drawer-title">
            {{ report ? `${report.region.name} · ${report.indicator.name}` : '灾情记录核查' }}
          </h2>
        </div>
        <span
          v-if="validity && report"
          class="status-pill"
          :class="validity.status"
        >
          {{ validity.label }} · {{ validity.remainingLabel }}
        </span>
      </div>
    </template>

    <div v-if="loading" class="drawer-state">
      <el-skeleton :rows="6" animated />
    </div>

    <div v-else-if="errorMsg" class="drawer-error">
      <div class="error-badge">{{ errorStatus === 404 ? '404 · 已失效或不存在' : '读取失败' }}</div>
      <p class="error-text">{{ errorMsg }}</p>
      <p v-if="code" class="mono error-code">{{ code }}</p>
      <el-button @click="emit('update:modelValue', false)">关闭抽屉</el-button>
    </div>

    <div v-else-if="report" class="drawer-content">
      <!-- 1. 4-Segment Ribbon -->
      <section class="panel">
        <div class="panel-head">
          <span class="section-label">统一编码结构（36 位）</span>
          <el-button link type="primary" size="small" @click="filterByEvent">
            查看同次地震全部记录
          </el-button>
        </div>
        <CodeRibbon :code="report.code" show-legend />
      </section>

      <!-- 2. Decoded 4 Segments Grid -->
      <section class="decode-grid">
        <div class="decode-card seg-card-event">
          <div class="decode-tag">震情码 · 1–26</div>
          <div class="decode-main">{{ report.region.name }}</div>
          <div class="decode-sub">
            <span class="mono">{{ report.region.code }}</span>
            <span>发震：{{ formatDateTime(report.occurredAt) }}</span>
          </div>
        </div>

        <div class="decode-card seg-card-source">
          <div class="decode-tag">来源码 · 27–29</div>
          <div class="decode-main">{{ report.source.name }}</div>
          <div class="decode-sub mono">编码 {{ report.source.code }}</div>
        </div>

        <div class="decode-card seg-card-carrier">
          <div class="decode-tag">载体码 · 30</div>
          <div class="decode-main">{{ report.carrier.name }}</div>
          <div class="decode-sub mono">类型 {{ report.carrier.code }}</div>
        </div>

        <div class="decode-card seg-card-disaster">
          <div class="decode-tag">灾情码 · 31–36</div>
          <div class="decode-main">{{ report.category.name }} / {{ report.subtype.name }}</div>
          <div class="decode-sub">
            指标：<strong>{{ report.indicator.name }}</strong>
            <span class="mono">({{ report.indicator.code }})</span>
          </div>
        </div>
      </section>

      <!-- 3. Original Payload -->
      <section class="panel payload-panel">
        <div class="panel-head">
          <span class="section-label">
            {{ report.file ? '原始附件与下载' : '指标原文' }}
          </span>
          <span v-if="report.file" class="meta-chip mono">
            {{ report.file.mediaType }} · {{ formatBytes(report.file.bytes) }}
          </span>
        </div>

        <div v-if="!report.file" class="text-payload">
          {{ report.content || '（无文字内容）' }}
        </div>

        <div v-else class="attachment-box">
          <div class="attachment-preview" v-if="report.file.url">
            <img v-if="isImage" :src="report.file.url" :alt="report.file.name" class="preview-img" />
            <audio v-else-if="isAudio" :src="report.file.url" controls class="preview-media" />
            <video v-else-if="isVideo" :src="report.file.url" controls class="preview-video" />
            <iframe v-else-if="isPdf" :src="report.file.url" class="preview-pdf" title="PDF 预览" />
          </div>
          <div v-else class="attachment-placeholder">
            <div class="placeholder-icon mono">
              {{ report.file.name.split('.').pop()?.toUpperCase() || 'FILE' }}
            </div>
            <div>
              <div class="placeholder-title">{{ report.file.name }}</div>
              <div class="placeholder-desc">当前为离线演示数据，连接后端服务后可在线播放与下载真实原件。</div>
            </div>
          </div>

          <div class="attachment-footer">
            <span class="mono attachment-name">{{ report.file.name }}</span>
            <el-button
              type="primary"
              size="small"
              :disabled="!report.file.url"
              @click="handleDownload"
            >
              下载原件
            </el-button>
          </div>
        </div>
      </section>

      <!-- 4. Validity Timeline -->
      <section class="panel" v-if="validity">
        <div class="panel-head">
          <span class="section-label">数据生命周期与时效</span>
          <span class="mono validity-pct">{{ validity.remainingLabel }}</span>
        </div>

        <div class="timeline-track" role="progressbar" :aria-valuenow="validity.percentRemaining" aria-valuemin="0" aria-valuemax="100">
          <div class="timeline-elapsed" :style="{ width: `${validity.elapsedPercent}%` }" />
          <div
            class="timeline-remain"
            :class="validity.status"
            :style="{ width: `${validity.percentRemaining}%` }"
          />
        </div>

        <div class="timeline-points">
          <div>
            <span class="tl-label">采集时间</span>
            <span class="tl-value mono">{{ report.collectedAt ? formatDateTime(report.collectedAt) : '未填写' }}</span>
          </div>
          <div>
            <span class="tl-label">接收时间（入库）</span>
            <span class="tl-value mono">{{ formatDateTime(report.receivedAt) }}</span>
          </div>
          <div class="tl-right">
            <span class="tl-label">到期时间（淘汰）</span>
            <span class="tl-value mono">{{ formatDateTime(report.expiresAt) }}</span>
          </div>
        </div>
      </section>
    </div>
  </el-drawer>
</template>

<style scoped>
.drawer-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px 16px;
  width: 100%;
  padding-right: 12px;
}

.drawer-title {
  margin-top: 4px;
  font-size: 17px;
  font-weight: 650;
  color: var(--ink-primary);
  line-height: 1.3;
}

.status-pill {
  display: inline-flex;
  align-items: center;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

.status-pill.valid {
  background: var(--accent-emerald-soft);
  color: var(--accent-emerald);
}

.status-pill.expiring {
  background: var(--accent-amber-soft);
  color: var(--accent-amber);
}

.status-pill.expired {
  background: var(--accent-signal-soft);
  color: var(--accent-signal);
}

.drawer-content {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.panel {
  padding: 14px 16px;
  background: #faf9f5;
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-md);
}

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

.decode-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.decode-card {
  padding: 12px 14px;
  background: var(--bg-surface);
  border: 1px solid var(--border-hairline);
  border-left-width: 3px;
  border-radius: var(--radius-md);
}

.seg-card-event {
  border-left-color: var(--seg-event);
}

.seg-card-source {
  border-left-color: var(--seg-source);
}

.seg-card-carrier {
  border-left-color: var(--seg-carrier);
}

.seg-card-disaster {
  border-left-color: var(--seg-disaster);
}

.decode-tag {
  font-size: 11px;
  font-weight: 600;
  color: var(--ink-muted);
  margin-bottom: 4px;
}

.decode-main {
  font-size: 14px;
  font-weight: 600;
  color: var(--ink-primary);
  line-height: 1.4;
}

.decode-sub {
  margin-top: 4px;
  font-size: 12px;
  color: var(--ink-secondary);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.payload-panel {
  background: var(--bg-surface);
}

.text-payload {
  padding: 14px 16px;
  background: #faf9f5;
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-sm);
  font-size: 15px;
  line-height: 1.7;
  color: var(--ink-primary);
  white-space: pre-wrap;
  word-break: break-word;
}

.meta-chip {
  font-size: 11.5px;
  color: var(--ink-muted);
  background: var(--bg-subtle);
  padding: 2px 8px;
  border-radius: 4px;
}

.attachment-box {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.attachment-preview {
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-sm);
  overflow: hidden;
  background: #f3f1ec;
}

.preview-img {
  display: block;
  width: 100%;
  max-height: 300px;
  object-fit: contain;
  background: #eef3f0;
}

.preview-media {
  width: 100%;
  padding: 12px;
}

.preview-video {
  width: 100%;
  max-height: 300px;
  display: block;
  background: #141b24;
}

.preview-pdf {
  width: 100%;
  height: 320px;
  border: 0;
}

.attachment-placeholder {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px;
  background: #faf9f5;
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius-sm);
}

.placeholder-icon {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 8px;
  background: var(--bg-subtle);
  color: var(--ink-primary);
  font-weight: 700;
  font-size: 12px;
  flex-shrink: 0;
}

.placeholder-title {
  font-size: 13px;
  font-weight: 600;
  word-break: break-all;
}

.placeholder-desc {
  margin-top: 2px;
  font-size: 12px;
  color: var(--ink-muted);
}

.attachment-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.attachment-name {
  font-size: 12px;
  color: var(--ink-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.validity-pct {
  font-size: 12px;
  color: var(--ink-secondary);
  font-weight: 600;
}

.timeline-track {
  display: flex;
  height: 8px;
  border-radius: 999px;
  overflow: hidden;
  background: var(--bg-subtle);
  margin-bottom: 12px;
}

.timeline-elapsed {
  background: #d8d4ca;
  transition: width 360ms var(--ease-out);
}

.timeline-remain {
  transition: width 360ms var(--ease-out);
}

.timeline-remain.valid {
  background: var(--accent-emerald);
}

.timeline-remain.expiring {
  background: var(--accent-amber);
}

.timeline-remain.expired {
  background: var(--accent-signal);
}

.timeline-points {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.tl-label {
  display: block;
  font-size: 11px;
  color: var(--ink-muted);
}

.tl-value {
  display: block;
  margin-top: 2px;
  font-size: 12px;
  color: var(--ink-primary);
  font-weight: 500;
}

.tl-right {
  text-align: right;
}

.drawer-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 12px;
  padding: 40px 20px;
}

.error-badge {
  padding: 4px 12px;
  border-radius: 999px;
  background: var(--accent-signal-soft);
  color: var(--accent-signal);
  font-size: 12.5px;
  font-weight: 600;
}

.error-text {
  color: var(--ink-secondary);
  max-width: 380px;
}

.error-code {
  font-size: 12px;
  color: var(--ink-muted);
  word-break: break-all;
}

@media (max-width: 640px) {
  .decode-grid {
    grid-template-columns: 1fr;
  }

  .timeline-points {
    grid-template-columns: 1fr;
    gap: 8px;
  }

  .tl-right {
    text-align: left;
  }
}
</style>
