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
    copyable?: boolean
    errorField?: string | null
    errorSegments?: CodeSegmentKey[]
    meanings?: SegmentMeanings | null
  }>(),
  {
    compact: false,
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
    range: '1-12',
    label: '震情·地理',
    value: segs.value.geo || '------------',
    meaning: props.meanings?.geo,
    tooltip: '震情码·地理（1–12位）：省2+市2+县2+乡3+村3',
  },
  {
    key: 'time',
    range: '13-26',
    label: '震情·时间',
    value: segs.value.time || '--------------',
    meaning: props.meanings?.time,
    tooltip: '震情码·时间（13–26位）：北京时间 YYYYMMDDHHmmss',
  },
  {
    key: 'source',
    range: '27-29',
    label: '来源码',
    value: segs.value.source || '---',
    meaning: props.meanings?.source,
    tooltip: '来源码（27–29位）：大类1位 + 子类2位',
  },
  {
    key: 'carrier',
    range: '30',
    label: '载体',
    value: segs.value.carrier || '-',
    meaning: props.meanings?.carrier,
    tooltip: '载体码（30位）：0文字 1图像 2音频 3视频 4其他',
  },
  {
    key: 'disaster',
    range: '31-36',
    label: '灾情码',
    value: segs.value.disaster || '------',
    meaning: props.meanings?.disaster,
    tooltip: '灾情码（31–36位）：大类1位 + 子类2位 + 指标3位',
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
  <!-- Compact inline mode for 48px ledger rows -->
  <div v-if="compact" class="anatomy-compact">
    <div class="compact-strip mono">
      <el-tooltip
        v-for="b in blocks"
        :key="b.key"
        :content="b.tooltip"
        placement="top"
        :show-after="300"
      >
        <span
          class="c-seg"
          :class="[`seg-${b.key}`, { 'is-err': isSegmentError(b.key) }]"
        >
          {{ b.value }}
        </span>
      </el-tooltip>
    </div>
    <button
      v-if="copyable && code"
      type="button"
      class="copy-icon-btn"
      :class="{ copied }"
      :aria-label="copied ? '已复制' : '复制 36 位编码'"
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

  <!-- Full Seismic Cartography 5-Segment Anatomy Bar -->
  <div v-else class="anatomy-full">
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
          <span v-if="isSegmentError(b.key)" class="a-err-tag">ERR</span>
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
        class="copy-text-btn mono"
        :class="{ copied }"
        @click="handleCopy"
      >
        {{ copied ? 'COPIED' : 'COPY 36D' }}
      </button>
    </div>
  </div>
</template>

<style scoped>
/* Compact Mode (Table Row) */
.anatomy-compact {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  min-width: 0;
}

.compact-strip {
  display: inline-flex;
  align-items: center;
  flex-wrap: nowrap;
  gap: 2px;
  font-size: 10.5px;
  font-weight: 500;
  line-height: 1.3;
  min-width: 0;
}

.c-seg {
  padding: 1px 3px;
  border-radius: 2px;
  border: 1px solid transparent;
  white-space: nowrap;
}

.c-seg.seg-geo {
  color: var(--seg-geo-text);
  background: var(--seg-geo-bg);
  border-color: var(--seg-geo-border);
}

.c-seg.seg-time {
  color: var(--seg-time-text);
  background: var(--seg-time-bg);
  border-color: var(--seg-time-border);
}

.c-seg.seg-source {
  color: var(--seg-source-text);
  background: var(--seg-source-bg);
  border-color: var(--seg-source-border);
}

.c-seg.seg-carrier {
  color: var(--seg-carrier-text);
  background: var(--seg-carrier-bg);
  border-color: var(--seg-carrier-border);
  font-weight: 700;
}

.c-seg.seg-disaster {
  color: var(--seg-disaster-text);
  background: var(--seg-disaster-bg);
  border-color: var(--seg-disaster-border);
}

.c-seg.is-err {
  color: #b91c1c !important;
  background: #fef2f2 !important;
  border-color: #b91c1c !important;
  font-weight: 700;
}

.copy-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 1px solid var(--border-subtle);
  border-radius: 2px;
  background: var(--bg-surface);
  color: var(--text-secondary);
  cursor: pointer;
  flex-shrink: 0;
}

.copy-icon-btn:hover {
  border-color: var(--border-strong);
  color: var(--text-primary);
}

.copy-icon-btn.copied {
  border-color: #0f766e;
  color: #0f766e;
}

/* Full 5-Segment Anatomy Mode */
.anatomy-full {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
  min-width: 0;
  container-type: inline-size;
}

.anatomy-blocks {
  display: grid;
  grid-template-columns: minmax(100px, 1.3fr) minmax(114px, 1.48fr) minmax(66px, 0.82fr) minmax(48px, 0.52fr) minmax(96px, 1.22fr);
  gap: 6px;
  width: 100%;
  min-width: 0;
}

.a-block {
  min-width: 0;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--border-subtle);
  border-radius: 2px;
  overflow: hidden;
  background: var(--bg-surface);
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
  outline: 1px solid #b91c1c;
}

.a-ruler {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 3px 7px;
  font-size: 10.5px;
  line-height: 1.3;
  border-bottom: 1px solid rgba(15, 23, 42, 0.08);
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
  font-weight: 700;
  opacity: 0.9;
  white-space: nowrap;
}

.a-label {
  font-family: var(--font-sans);
  font-weight: 500;
  white-space: nowrap;
}

.a-err-tag {
  padding: 0 4px;
  background: #b91c1c;
  color: #ffffff;
  font-size: 9.5px;
  font-weight: 700;
  border-radius: 2px;
}

.a-digits {
  padding: 5px 6px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.02em;
  line-height: 1.3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.a-block.seg-geo .a-digits {
  color: var(--seg-geo-text);
  background: #f7fafd;
}

.a-block.seg-time .a-digits {
  color: var(--seg-time-text);
  background: #f8fafc;
}

.a-block.seg-source .a-digits {
  color: var(--seg-source-text);
  background: #f5fdfa;
}

.a-block.seg-carrier .a-digits {
  color: var(--seg-carrier-text);
  background: #faf9ff;
}

.a-block.seg-disaster .a-digits {
  color: var(--seg-disaster-text);
  background: #fff9f9;
}

.a-block.is-err .a-digits {
  color: #b91c1c !important;
  background: #fef2f2 !important;
}

.a-meaning {
  padding: 4px 7px;
  border-top: 1px solid #e2e8f0;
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
  padding: 3px 9px;
  border: 1px solid var(--border-subtle);
  border-radius: 2px;
  background: var(--bg-surface);
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.copy-text-btn:hover {
  border-color: var(--border-strong);
  color: var(--text-primary);
}

.copy-text-btn.copied {
  border-color: #0f766e;
  color: #0f766e;
}

@container (max-width: 490px) {
  .anatomy-blocks {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .a-block.seg-disaster {
    grid-column: 1 / -1;
  }
}

@media (max-width: 520px) {
  .compact-strip {
    flex-wrap: wrap;
  }

  .a-digits {
    font-size: 11.5px;
    letter-spacing: 0.01em;
    white-space: normal;
    word-break: break-all;
  }
}
</style>
