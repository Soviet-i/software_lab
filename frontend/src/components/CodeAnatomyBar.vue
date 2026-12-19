<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import {
  copyToClipboard,
  fieldToCodeSegment,
  splitCodeSegments,
  type CodeSegmentKey,
} from '../utils/code'

export interface SegmentMeanings {
  geo?: string
  time?: string
  source?: string
  carrier?: string
  disaster?: string
}

const props = withDefaults(
  defineProps<{
    code: string
    compact?: boolean
    layout?: 'two-row' | 'strip'
    copyable?: boolean
    errorField?: string | null
    errorSegments?: CodeSegmentKey[]
    meanings?: SegmentMeanings | null
  }>(),
  {
    compact: false,
    layout: 'two-row',
    copyable: true,
    errorField: null,
    errorSegments: () => [],
    meanings: null,
  },
)

const copied = ref(false)
const segs = computed(() => splitCodeSegments(props.code))
const mappedError = computed(() => fieldToCodeSegment(props.errorField))

function isSegmentError(key: CodeSegmentKey): boolean {
  if (mappedError.value === 'all' || mappedError.value === key) return true
  return props.errorSegments.includes(key)
}

interface BlockDef {
  key: CodeSegmentKey
  range: string
  label: string
  value: string
  meaning?: string
  tooltip: string
}

const blocks = computed<BlockDef[]>(() => [
  {
    key: 'geo',
    range: '1–12',
    label: '震情·地理',
    value: segs.value.geo || '------------',
    meaning: props.meanings?.geo,
    tooltip: '震情码·地理（1–12 位）：省2 + 市2 + 县2 + 乡3 + 村3',
  },
  {
    key: 'time',
    range: '13–26',
    label: '震情·时间',
    value: segs.value.time || '--------------',
    meaning: props.meanings?.time,
    tooltip: '震情码·时间（13–26 位）：北京时间（UTC+8）',
  },
  {
    key: 'source',
    range: '27–29',
    label: '来源码',
    value: segs.value.source || '---',
    meaning: props.meanings?.source,
    tooltip: '来源码（27–29 位）：大类 1 位 + 子类 2 位',
  },
  {
    key: 'carrier',
    range: '30',
    label: '载体码',
    value: segs.value.carrier || '-',
    meaning: props.meanings?.carrier,
    tooltip: '载体码（30 位）：0 文字 · 1 图像 · 2 音频 · 3 视频 · 4 其他',
  },
  {
    key: 'disaster',
    range: '31–36',
    label: '灾情码',
    value: segs.value.disaster || '------',
    meaning: props.meanings?.disaster,
    tooltip: '灾情码（31–36 位）：大类 1 位 + 子类 2 位 + 指标 3 位',
  },
])

const hasMeanings = computed(() => {
  if (!props.meanings) return false
  return Object.values(props.meanings).some((v) => Boolean(v))
})

async function handleCopy(ev: MouseEvent) {
  ev.stopPropagation()
  if (!props.code) return
  const ok = await copyToClipboard(props.code)
  if (ok) {
    copied.value = true
    ElMessage.success({ message: '已复制 36 位统一编码', duration: 1500 })
    setTimeout(() => {
      copied.value = false
    }, 1400)
  } else {
    ElMessage.error('复制失败')
  }
}
</script>

<template>
  <!-- Compact single-container mode for table rows (color + 6px gap, zero individual boxes) -->
  <div v-if="compact" class="anatomy-compact">
    <div class="compact-well mono">
      <el-tooltip
        v-for="b in blocks"
        :key="b.key"
        :content="b.tooltip"
        placement="top"
        :show-after="320"
      >
        <span
          class="c-seg"
          :class="[`seg-${b.key}`, { 'is-err': isSegmentError(b.key) }]"
        >{{ b.value }}</span>
      </el-tooltip>
    </div>
    <button
      v-if="copyable && code"
      type="button"
      class="copy-icon-btn"
      :class="{ copied }"
      :title="copied ? '已复制' : '复制编码'"
      :aria-label="copied ? '已复制' : '复制 36 位统一编码'"
      @click="handleCopy"
    >
      <svg v-if="!copied" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square">
        <rect x="9" y="9" width="13" height="13" />
        <path d="M5 15H4V4h11v1" />
      </svg>
      <svg v-else width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square">
        <polyline points="20 6 9 17 4 12" />
      </svg>
    </button>
  </div>

  <!-- Full 4-Segment (5-Subsegment) Anatomy Bar -->
  <div v-else class="anatomy-full" :class="`layout-${layout}`">
    <div class="anatomy-blocks">
      <div
        v-for="b in blocks"
        :key="b.key"
        class="a-block"
        :class="[`seg-${b.key}`, { 'is-err': isSegmentError(b.key) }]"
        :title="b.tooltip"
      >
        <div class="a-ruler mono">
          <span class="a-range">{{ b.range }}</span>
          <span class="a-label">{{ b.label }}</span>
          <span v-if="isSegmentError(b.key)" class="a-err-tag">错段</span>
        </div>
        <div class="a-digits mono">{{ b.value }}</div>
        <div v-if="hasMeanings" class="a-meaning" :title="b.meaning || '—'">
          {{ b.meaning || '—' }}
        </div>
      </div>
    </div>

    <div v-if="copyable && code" class="anatomy-actions">
      <button
        type="button"
        class="copy-text-btn"
        :class="{ copied }"
        @click="handleCopy"
      >
        {{ copied ? '已复制' : '复制编码' }}
      </button>
    </div>
  </div>
</template>

<style scoped>
/* Compact Mode: Single Light-Gray Container, Text Color + 6px Gap Only */
.anatomy-compact {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  min-width: 0;
}

.compact-well {
  display: inline-flex;
  align-items: center;
  flex: 0 0 auto;
  gap: 6px;
  padding: 3px 8px;
  background: var(--bg-code-well);
  border: 1px solid var(--border-divider);
  border-radius: var(--radius-xs);
  font-size: 11px;
  font-weight: 500;
  line-height: 1.35;
  white-space: nowrap;
}

.c-seg {
  white-space: nowrap;
}

.c-seg.seg-geo {
  color: var(--seg-geo-text);
}

.c-seg.seg-time {
  color: var(--seg-time-text);
}

.c-seg.seg-source {
  color: var(--seg-source-text);
}

.c-seg.seg-carrier {
  color: var(--seg-carrier-text);
  font-weight: 700;
}

.c-seg.seg-disaster {
  color: var(--seg-disaster-text);
  font-weight: 600;
}

.c-seg.is-err {
  color: #b91c1c !important;
  text-decoration: underline;
  font-weight: 700;
}

.copy-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--radius-xs);
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  flex-shrink: 0;
  transition: color var(--dur-fast) var(--ease-smooth),
    background-color var(--dur-fast) var(--ease-smooth),
    border-color var(--dur-fast) var(--ease-smooth);
}

.copy-icon-btn:hover {
  background: var(--bg-surface);
  border-color: var(--border-panel);
  color: var(--text-primary);
}

.copy-icon-btn.copied {
  color: #0f766e;
}

/* Full Mode */
.anatomy-full {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  min-width: 0;
  container-type: inline-size;
}

/* Balanced 2-Row Grid: Row 1 = 2 cols (geo, time); Row 2 = 3 cols (source, carrier, disaster) */
.layout-two-row .anatomy-blocks {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 6px;
  width: 100%;
  min-width: 0;
}

.layout-two-row .a-block.seg-geo,
.layout-two-row .a-block.seg-time {
  grid-column: span 3;
}

.layout-two-row .a-block.seg-source,
.layout-two-row .a-block.seg-carrier,
.layout-two-row .a-block.seg-disaster {
  grid-column: span 2;
}

/* Wide Single-Row Strip (Report & Dictionaries full-width banner) */
.layout-strip .anatomy-blocks {
  display: grid;
  grid-template-columns: minmax(110px, 1.3fr) minmax(126px, 1.48fr) minmax(84px, 0.9fr) minmax(68px, 0.65fr) minmax(110px, 1.25fr);
  gap: 6px;
  width: 100%;
  min-width: 0;
}

@container (max-width: 720px) {
  .layout-strip .anatomy-blocks {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }

  .layout-strip .a-block.seg-geo,
  .layout-strip .a-block.seg-time {
    grid-column: span 3;
  }

  .layout-strip .a-block.seg-source,
  .layout-strip .a-block.seg-carrier,
  .layout-strip .a-block.seg-disaster {
    grid-column: span 2;
  }
}

.a-block {
  min-width: 0;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--border-panel);
  border-radius: var(--radius-sm);
  overflow: hidden;
  background: var(--bg-surface);
  transition: border-color var(--dur-fast) var(--ease-smooth), background-color var(--dur-fast) var(--ease-smooth);
}

.a-block.seg-geo {
  border-color: var(--seg-geo-border);
}

.a-block.seg-time {
  border-color: var(--seg-time-border);
}

.a-block.seg-source {
  border-color: var(--seg-source-border);
}

.a-block.seg-carrier {
  border-color: var(--seg-carrier-border);
}

.a-block.seg-disaster {
  border-color: var(--seg-disaster-border);
}

.a-block.is-err {
  border-color: #b91c1c !important;
  outline: 1px solid rgba(185, 28, 28, 0.55);
}

.a-ruler {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  padding: 3px 8px;
  font-size: 10.5px;
  line-height: 1.35;
  border-bottom: 1px solid rgba(15, 23, 42, 0.06);
}

.a-block.seg-geo .a-ruler {
  background: var(--seg-geo-bg);
  color: var(--seg-geo-text);
}

.a-block.seg-time .a-ruler {
  background: var(--seg-time-bg);
  color: var(--seg-time-text);
}

.a-block.seg-source .a-ruler {
  background: var(--seg-source-bg);
  color: var(--seg-source-text);
}

.a-block.seg-carrier .a-ruler {
  background: var(--seg-carrier-bg);
  color: var(--seg-carrier-text);
}

.a-block.seg-disaster .a-ruler {
  background: var(--seg-disaster-bg);
  color: var(--seg-disaster-text);
}

.a-block.is-err .a-ruler {
  background: #fef2f2 !important;
  color: #b91c1c !important;
}

.a-range {
  font-weight: 600;
  white-space: nowrap;
}

.a-label {
  font-family: var(--font-sans);
  font-weight: 500;
  white-space: nowrap;
}

.a-err-tag {
  padding: 0 5px;
  background: #b91c1c;
  color: #ffffff;
  font-family: var(--font-sans);
  font-size: 10px;
  font-weight: 600;
  border-radius: 4px;
  white-space: nowrap;
}

.a-digits {
  padding: 6px 8px;
  font-size: 12.5px;
  font-weight: 600;
  letter-spacing: 0.025em;
  line-height: 1.3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.a-block.seg-geo .a-digits {
  color: var(--seg-geo-text);
  background: #f8fbfe;
}

.a-block.seg-time .a-digits {
  color: var(--seg-time-text);
  background: #f9fbfc;
}

.a-block.seg-source .a-digits {
  color: var(--seg-source-text);
  background: #f6fdfb;
}

.a-block.seg-carrier .a-digits {
  color: var(--seg-carrier-text);
  background: #fbfaff;
}

.a-block.seg-disaster .a-digits {
  color: var(--seg-disaster-text);
  background: #fffafa;
}

.a-block.is-err .a-digits {
  color: #b91c1c !important;
  background: #fef2f2 !important;
}

.a-meaning {
  padding: 4px 8px;
  border-top: 1px solid #eef2f6;
  background: var(--bg-surface);
  font-size: 11.5px;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.anatomy-actions {
  display: flex;
  justify-content: flex-end;
}

.copy-text-btn {
  padding: 4px 11px;
  border: 1px solid var(--border-panel);
  border-radius: var(--radius-sm);
  background: var(--bg-surface);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color var(--dur-fast) var(--ease-smooth), color var(--dur-fast) var(--ease-smooth);
}

.copy-text-btn:hover {
  border-color: var(--border-hover);
  color: var(--text-primary);
}

.copy-text-btn.copied {
  border-color: #0f766e;
  color: #0f766e;
}

@media (max-width: 520px) {
  .compact-well {
    flex: 1 1 auto;
    min-width: 0;
    flex-wrap: wrap;
    gap: 2px 5px;
    font-size: 11px;
  }

  .a-digits {
    font-size: 11.5px;
    letter-spacing: 0.01em;
  }
}
</style>
