<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import CodeAnatomyBar, { type SegmentMeanings } from './CodeAnatomyBar.vue'
import { mshdApi } from '../api/mshd'
import type { ApiError, DisasterReport } from '../types/mshd'
import { computeValidity, formatBytes, formatDateTime } from '../utils/code'

const props = withDefaults(
  defineProps<{
    code: string | null
    mode?: 'pane' | 'drawer'
    open?: boolean
  }>(),
  {
    mode: 'pane',
    open: true,
  },
)

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'expired', code: string): void
  (e: 'filter-event', eventCode: string): void
}>()

const router = useRouter()
const loading = ref(false)
const isExpiredError = ref(false)
const errorMsg = ref('')
const report = ref<DisasterReport | null>(null)

const validity = computed(() => {
  if (!report.value) return null
  return computeValidity(report.value.receivedAt, report.value.expiresAt)
})

const meanings = computed<SegmentMeanings | null>(() => {
  if (!report.value) return null
  return {
    geo: report.value.region.name,
    time: formatDateTime(report.value.occurredAt),
    source: report.value.source.name,
    carrier: report.value.carrier.name,
    disaster: `${report.value.category.name}·${report.value.subtype.name}·${report.value.indicator.name}`,
  }
})

const isImage = computed(() => report.value?.file?.mediaType.startsWith('image/'))
const isAudio = computed(() => report.value?.file?.mediaType.startsWith('audio/'))
const isVideo = computed(() => report.value?.file?.mediaType.startsWith('video/'))
const isPdf = computed(() => report.value?.file?.mediaType === 'application/pdf')

async function loadRecord(target: string | null) {
  if (!target) {
    report.value = null
    errorMsg.value = ''
    isExpiredError.value = false
    return
  }
  loading.value = true
  errorMsg.value = ''
  isExpiredError.value = false
  try {
    report.value = await mshdApi.getReport(target)
  } catch (err) {
    report.value = null
    const apiErr = err as ApiError
    isExpiredError.value = apiErr.status === 404
    errorMsg.value =
      apiErr.status === 404
        ? '该编码对应的灾情记录已过期淘汰或不存在，列表已自动刷新。'
        : apiErr.message || '加载记录详情失败'
    if (apiErr.status === 404) {
      emit('expired', target)
    }
  } finally {
    loading.value = false
  }
}

watch(
  () => [props.code, props.open] as const,
  ([code, isOpen]) => {
    if (props.mode === 'drawer' && !isOpen) return
    loadRecord(code)
  },
  { immediate: true },
)

function handleFilterSameEvent() {
  if (!report.value) return
  if (props.mode === 'pane') {
    emit('filter-event', report.value.eventCode)
  } else {
    emit('close')
    router.push({ path: '/records', query: { eventCode: report.value.eventCode } })
  }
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
  <Transition name="slide-pane">
    <aside
      v-if="mode === 'pane' || open"
      class="inspector-root"
      :class="mode === 'drawer' ? 'as-drawer' : 'as-pane'"
      aria-label="灾情记录溯源详情"
    >
      <!-- Header Bar -->
      <div class="inspector-head">
        <div class="head-left">
          <span class="panel-heading">记录溯源</span>
          <span v-if="report && validity" class="ttl-plain" :class="validity.status">
            {{ validity.label }}
          </span>
          <span v-else-if="isExpiredError" class="ttl-plain expired">已失效</span>
        </div>
        <div class="head-actions">
          <button
            v-if="report"
            type="button"
            class="head-btn"
            @click="handleFilterSameEvent"
          >
            筛选同次地震
          </button>
          <button
            v-if="mode === 'drawer' || code"
            type="button"
            class="head-btn close-btn"
            aria-label="关闭详情"
            @click="emit('close')"
          >
            ✕
          </button>
        </div>
      </div>

      <!-- Body (keeps previous report softly dimmed while fetching next record to avoid flicker) -->
      <div class="inspector-body" :class="{ 'is-refreshing': loading && Boolean(report) }">
        <!-- Empty idle state -->
        <div v-if="!code && !loading" class="inspector-empty">
          <p class="empty-title">在左侧列表选择一条灾情记录</p>
          <p class="empty-desc">此处将展示四段式统一编码解析、原件内容与有效期进度，便于在列表间连续比对。</p>
        </div>

        <!-- Initial Loading (only when no report is displayed yet) -->
        <div v-else-if="loading && !report" class="inspector-loading">
          <el-skeleton :rows="6" animated />
        </div>

        <!-- 404 / Error -->
        <div v-else-if="errorMsg" class="inspector-error">
          <span class="status-chip danger">{{ isExpiredError ? '记录已过期或不存在' : '读取失败' }}</span>
          <p class="err-msg">{{ errorMsg }}</p>
          <div v-if="code" class="err-code mono">{{ code }}</div>
        </div>

        <!-- Loaded Report -->
        <template v-else-if="report">
          <!-- Headline -->
          <div class="record-banner">
            <div class="banner-title">{{ report.region.name }} · {{ report.indicator.name }}</div>
            <div class="banner-sub">
              <span>震情码 <span class="mono">{{ report.eventCode }}</span></span>
              <span v-if="validity" class="ttl-plain" :class="validity.status">
                {{ validity.remainingLabel }}
              </span>
            </div>
          </div>

          <!-- 4-Segment Anatomy (Fixed 2-Row Balanced Grid) -->
          <section class="sec-block">
            <div class="sec-title">四段式统一编码解析（36 位）</div>
            <CodeAnatomyBar :code="report.code" layout="two-row" :meanings="meanings" />
          </section>

          <!-- Structured Decoded Fields -->
          <section class="sec-block">
            <div class="sec-title">解码明细</div>
            <dl class="kv-grid">
              <div class="kv-item">
                <dt>行政区划</dt>
                <dd>
                  <strong>{{ report.region.name }}</strong>
                  <span class="mono kv-code">{{ report.region.code }}</span>
                </dd>
              </div>
              <div class="kv-item">
                <dt>发震时间（UTC+8）</dt>
                <dd class="mono">{{ formatDateTime(report.occurredAt) }}</dd>
              </div>
              <div class="kv-item">
                <dt>报送来源</dt>
                <dd>
                  <strong>{{ report.source.name }}</strong>
                  <span class="mono kv-code">{{ report.source.code }}</span>
                </dd>
              </div>
              <div class="kv-item">
                <dt>数据载体</dt>
                <dd>
                  <strong>{{ report.carrier.name }}</strong>
                  <span class="mono kv-code">{{ report.carrier.code }}</span>
                </dd>
              </div>
              <div class="kv-item kv-span">
                <dt>灾害分类与指标</dt>
                <dd>
                  <strong>{{ report.category.name }} / {{ report.subtype.name }} / {{ report.indicator.name }}</strong>
                  <span class="mono kv-code">
                    {{ report.category.code }} · {{ report.subtype.code.slice(1) }} · {{ report.indicator.code.slice(1) }}
                  </span>
                </dd>
              </div>
            </dl>
          </section>

          <!-- Original Text or #111827 Graphite Media Container -->
          <section class="sec-block">
            <div class="sec-title">{{ report.file ? '原始附件预览与下载' : '灾情指标原文' }}</div>

            <div v-if="!report.file" class="text-ledger">
              {{ report.content || '（空内容）' }}
            </div>

            <div v-else class="media-shell">
              <div class="media-meta-bar mono">
                <div class="media-meta-left">
                  <span class="media-filename" :title="report.file.name">{{ report.file.name }}</span>
                  <span class="media-spec">
                    {{ report.file.mediaType }} · {{ formatBytes(report.file.bytes) }} ({{ report.file.bytes.toLocaleString() }} B)
                  </span>
                </div>
                <button
                  type="button"
                  class="media-dl-btn"
                  :disabled="!report.file.url"
                  @click="handleDownload"
                >
                  下载原件
                </button>
              </div>

              <div class="media-stage">
                <template v-if="report.file.url">
                  <img v-if="isImage" :src="report.file.url" :alt="report.file.name" class="stage-img" />
                  <audio v-else-if="isAudio" :src="report.file.url" controls class="stage-audio" />
                  <video v-else-if="isVideo" :src="report.file.url" controls class="stage-video" />
                  <iframe v-else-if="isPdf" :src="report.file.url" title="PDF 附件预览" class="stage-pdf" />
                </template>
                <div v-else class="stage-offline">
                  <div class="offline-ext mono">{{ report.file.name.split('.').pop()?.toUpperCase() || 'FILE' }}</div>
                  <div class="offline-text">离线演示占位附件，连接真实后端服务后支持在线播放与原件下载。</div>
                </div>
              </div>
            </div>
          </section>

          <!-- Validity Timeline -->
          <section v-if="validity" class="sec-block">
            <div class="sec-head-row">
              <span class="sec-title">数据有效期进度</span>
              <span class="mono pct-label">剩余 {{ validity.percentRemaining }}%</span>
            </div>

            <div class="ttl-track" role="progressbar" :aria-valuenow="validity.percentRemaining" aria-valuemin="0" aria-valuemax="100">
              <div class="ttl-elapsed" :style="{ width: `${validity.elapsedPercent}%` }" />
              <div
                class="ttl-remain"
                :class="validity.status"
                :style="{ width: `${validity.percentRemaining}%` }"
              />
            </div>

            <div class="ttl-meta mono">
              <div>
                <span class="ttl-k">采集时间</span>
                <span class="ttl-v">{{ report.collectedAt ? formatDateTime(report.collectedAt) : '未填写' }}</span>
              </div>
              <div>
                <span class="ttl-k">入库接收</span>
                <span class="ttl-v">{{ formatDateTime(report.receivedAt) }}</span>
              </div>
              <div>
                <span class="ttl-k">到期淘汰</span>
                <span class="ttl-v">{{ formatDateTime(report.expiresAt) }}</span>
              </div>
            </div>
          </section>
        </template>
      </div>
    </aside>
  </Transition>
</template>

<style scoped>
.inspector-root {
  display: flex;
  flex-direction: column;
  background: var(--bg-surface);
  border: 1px solid var(--border-panel);
  border-radius: var(--radius-lg);
  box-shadow: var(--edge-ambient);
  min-width: 0;
  overflow: hidden;
}

.inspector-root.as-pane {
  position: sticky;
  top: calc(var(--topbar-height) + 14px);
  max-height: calc(100vh - var(--topbar-height) - 28px);
}

.inspector-root.as-drawer {
  position: fixed;
  top: calc(var(--topbar-height) + 8px);
  right: 8px;
  bottom: 8px;
  width: 472px;
  max-width: calc(100vw - 16px);
  border-radius: var(--radius-lg);
  box-shadow: var(--edge-float);
  z-index: 45;
}

.inspector-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  background: var(--bg-panel-muted);
  border-bottom: 1px solid var(--border-divider);
  flex-shrink: 0;
}

.head-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.head-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.head-btn {
  height: 26px;
  padding: 0 10px;
  border: 1px solid var(--border-panel);
  border-radius: var(--radius-sm);
  background: var(--bg-surface);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color var(--dur-fast) var(--ease-smooth), color var(--dur-fast) var(--ease-smooth);
}

.head-btn:hover {
  border-color: var(--border-hover);
  color: var(--text-primary);
}

.close-btn {
  padding: 0 7px;
  font-size: 11px;
}

.inspector-body {
  flex: 1;
  overflow-y: auto;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  transition: opacity var(--dur-fast) var(--ease-smooth);
}

.inspector-empty {
  padding: 44px 18px;
  text-align: center;
  border: 1px dashed var(--border-panel);
  border-radius: var(--radius-md);
  background: #fafbfc;
}

.empty-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
}

.empty-desc {
  margin-top: 6px;
  font-size: 12.5px;
  color: var(--text-secondary);
  line-height: 1.6;
}

.inspector-error {
  padding: 18px 14px;
  border: 1px solid #f3c0c0;
  border-radius: var(--radius-md);
  background: #fef2f2;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
}

.err-msg {
  font-size: 13px;
  color: #7f1d1d;
  line-height: 1.5;
}

.err-code {
  font-size: 11.5px;
  color: #991b1b;
  word-break: break-all;
}

.record-banner {
  padding-bottom: 10px;
  border-bottom: 1px solid var(--border-divider);
}

.banner-title {
  font-size: 15.5px;
  font-weight: 700;
  color: var(--text-primary);
  line-height: 1.35;
}

.banner-sub {
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 10px;
  font-size: 12px;
  color: var(--text-secondary);
}

.sec-block {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sec-head-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.sec-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
}

.kv-grid {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  border: 1px solid var(--border-divider);
  border-radius: var(--radius-md);
  overflow: hidden;
  background: var(--border-divider);
  gap: 1px;
}

.kv-item {
  padding: 9px 11px;
  background: var(--bg-surface);
  min-width: 0;
}

.kv-span {
  grid-column: 1 / -1;
}

.kv-item dt {
  font-size: 11px;
  color: var(--text-muted);
  margin-bottom: 3px;
}

.kv-item dd {
  margin: 0;
  font-size: 12.5px;
  color: var(--text-primary);
  display: flex;
  flex-direction: column;
  gap: 2px;
  word-break: break-word;
}

.kv-code {
  font-size: 11px;
  color: var(--text-secondary);
}

.text-ledger {
  position: relative;
  padding: 12px 14px 12px 18px;
  background: #f8fafc;
  border: 1px solid var(--border-divider);
  border-radius: var(--radius-md);
  font-size: 14px;
  line-height: 1.7;
  color: var(--text-primary);
  white-space: pre-wrap;
  word-break: break-word;
  overflow: hidden;
}

.text-ledger::before {
  content: '';
  position: absolute;
  top: 10px;
  bottom: 10px;
  left: 0;
  width: 3.5px;
  border-radius: 0 3px 3px 0;
  background: var(--brand-primary);
}

/* Deep Graphite #111827 Multi-Carrier Media Container */
.media-shell {
  background: #111827;
  border: 1px solid #263144;
  border-radius: var(--radius-md);
  overflow: hidden;
  color: #f8fafc;
}

.media-meta-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 12px;
  background: #0b1120;
  border-bottom: 1px solid #1f2937;
}

.media-meta-left {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.media-filename {
  font-size: 11.5px;
  font-weight: 600;
  color: #f8fafc;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.media-spec {
  font-size: 10.5px;
  color: #94a3b8;
}

.media-dl-btn {
  padding: 4px 11px;
  border: 1px solid #475569;
  border-radius: var(--radius-sm);
  background: #1e293b;
  color: #f8fafc;
  font-family: var(--font-sans);
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color var(--dur-fast) var(--ease-smooth);
}

.media-dl-btn:hover:not(:disabled) {
  background: #334155;
}

.media-dl-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.media-stage {
  padding: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 140px;
}

.stage-img {
  display: block;
  width: 100%;
  max-height: 280px;
  object-fit: contain;
  background: #0f172a;
}

.stage-audio {
  width: 100%;
}

.stage-video {
  width: 100%;
  max-height: 280px;
}

.stage-pdf {
  width: 100%;
  height: 300px;
  border: 0;
  background: #ffffff;
}

.stage-offline {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 8px;
  width: 100%;
}

.offline-ext {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border: 1px solid #334155;
  border-radius: var(--radius-sm);
  background: #1e293b;
  color: #e2e8f0;
  font-size: 11px;
  font-weight: 700;
  flex-shrink: 0;
}

.offline-text {
  font-size: 12px;
  color: #cbd5e1;
  line-height: 1.5;
}

/* Validity Progress Bar */
.pct-label {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-secondary);
}

.ttl-track {
  display: flex;
  height: 6px;
  border: 1px solid var(--border-divider);
  border-radius: 999px;
  overflow: hidden;
  background: #f1f5f9;
}

.ttl-elapsed {
  background: #cbd5e1;
  transition: width 320ms var(--ease-smooth);
}

.ttl-remain {
  transition: width 320ms var(--ease-smooth);
}

.ttl-remain.valid {
  background: #10b981;
}

.ttl-remain.expiring {
  background: #d97706;
}

.ttl-remain.expired {
  background: #b91c1c;
}

.ttl-meta {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  padding: 9px 11px;
  background: #f8fafc;
  border: 1px solid var(--border-divider);
  border-radius: var(--radius-md);
}

.ttl-k {
  display: block;
  font-family: var(--font-sans);
  font-size: 10.5px;
  color: var(--text-muted);
}

.ttl-v {
  display: block;
  margin-top: 2px;
  font-size: 11px;
  font-weight: 600;
  color: var(--text-primary);
}

@media (max-width: 640px) {
  .kv-grid,
  .ttl-meta {
    grid-template-columns: 1fr;
  }
}
</style>
