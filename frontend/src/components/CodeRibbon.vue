<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { copyToClipboard, splitCodeSegments } from '../utils/code'

const props = withDefaults(
  defineProps<{
    code: string
    compact?: boolean
    showLegend?: boolean
    copyable?: boolean
  }>(),
  {
    compact: false,
    showLegend: false,
    copyable: true,
  },
)

const copied = ref(false)
const segments = computed(() => splitCodeSegments(props.code))
const isFull = computed(() => (props.code || '').trim().length === 36)

async function handleCopy(ev: MouseEvent) {
  ev.stopPropagation()
  const ok = await copyToClipboard(props.code)
  if (ok) {
    copied.value = true
    ElMessage.success({ message: '已复制 36 位统一编码', duration: 1800 })
    setTimeout(() => {
      copied.value = false
    }, 1500)
  } else {
    ElMessage.error('复制失败，请手动选中复制')
  }
}
</script>

<template>
  <div class="code-ribbon-wrap" :class="{ compact }">
    <div class="code-ribbon mono" :title="isFull ? '36位四段式统一编码' : '编码片段'">
      <el-tooltip content="震情码（第 1–26 位）：地理 12 位 + 发震时间 14 位" placement="top" :show-after="250">
        <span class="seg seg-event">{{ segments.event || '—' }}</span>
      </el-tooltip>
      <template v-if="segments.source">
        <span class="sep" aria-hidden="true">·</span>
        <el-tooltip content="来源码（第 27–29 位）：大类 1 位 + 子类 2 位" placement="top" :show-after="250">
          <span class="seg seg-source">{{ segments.source }}</span>
        </el-tooltip>
      </template>
      <template v-if="segments.carrier">
        <span class="sep" aria-hidden="true">·</span>
        <el-tooltip content="载体码（第 30 位）：0文字 1图像 2音频 3视频 4其他" placement="top" :show-after="250">
          <span class="seg seg-carrier">{{ segments.carrier }}</span>
        </el-tooltip>
      </template>
      <template v-if="segments.disaster">
        <span class="sep" aria-hidden="true">·</span>
        <el-tooltip content="灾情码（第 31–36 位）：大类 1 位 + 子类 2 位 + 指标 3 位" placement="top" :show-after="250">
          <span class="seg seg-disaster">{{ segments.disaster }}</span>
        </el-tooltip>
      </template>

      <button
        v-if="copyable && code"
        type="button"
        class="copy-btn"
        :class="{ copied }"
        :aria-label="copied ? '已复制编码' : '复制统一编码'"
        @click="handleCopy"
      >
        <svg v-if="!copied" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </svg>
        <svg v-else width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </button>
    </div>

    <div v-if="showLegend" class="ribbon-legend">
      <span class="legend-item"><i class="dot event" />震情 1–26</span>
      <span class="legend-item"><i class="dot source" />来源 27–29</span>
      <span class="legend-item"><i class="dot carrier" />载体 30</span>
      <span class="legend-item"><i class="dot disaster" />灾情 31–36</span>
    </div>
  </div>
</template>

<style scoped>
.code-ribbon-wrap {
  display: inline-flex;
  flex-direction: column;
  gap: 6px;
  max-width: 100%;
  min-width: 0;
}

.code-ribbon {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 2px 3px;
  padding: 5px 8px;
  background: #faf9f5;
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-sm);
  font-size: 12.5px;
  font-weight: 500;
  letter-spacing: 0.01em;
  line-height: 1.35;
  max-width: 100%;
  min-width: 0;
}

.compact .code-ribbon {
  padding: 3px 6px;
  font-size: 11px;
  letter-spacing: 0;
  gap: 1px 2px;
  background: #fbfaf7;
}

.seg {
  padding: 1px 3px;
  border-radius: 4px;
  border-bottom: 2px solid transparent;
  cursor: default;
  white-space: nowrap;
  transition: background-color var(--dur-fast) var(--ease-out);
}

.compact .seg {
  padding: 0 2px;
  border-bottom-width: 1.5px;
}

.seg-event {
  color: var(--seg-event);
  border-bottom-color: rgba(31, 110, 122, 0.45);
}

.seg-event:hover {
  background: var(--seg-event-bg);
}

.seg-source {
  color: var(--seg-source);
  border-bottom-color: rgba(109, 76, 158, 0.45);
}

.seg-source:hover {
  background: var(--seg-source-bg);
}

.seg-carrier {
  color: var(--seg-carrier);
  border-bottom-color: rgba(180, 83, 9, 0.48);
  font-weight: 700;
}

.seg-carrier:hover {
  background: var(--seg-carrier-bg);
}

.seg-disaster {
  color: var(--seg-disaster);
  border-bottom-color: rgba(200, 75, 49, 0.48);
}

.seg-disaster:hover {
  background: var(--seg-disaster-bg);
}

.sep {
  color: var(--border-strong);
  user-select: none;
  font-weight: 400;
}

.copy-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  margin-left: 4px;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--ink-muted);
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color var(--dur-fast) var(--ease-out), color var(--dur-fast) var(--ease-out);
}

.copy-btn:hover {
  background: var(--bg-subtle);
  color: var(--ink-primary);
}

.copy-btn.copied {
  color: var(--accent-emerald);
}

.ribbon-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 11.5px;
  color: var(--ink-muted);
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.dot {
  width: 7px;
  height: 7px;
  border-radius: 2px;
  display: inline-block;
}

.dot.event {
  background: var(--seg-event);
}

.dot.source {
  background: var(--seg-source);
}

.dot.carrier {
  background: var(--seg-carrier);
}

.dot.disaster {
  background: var(--seg-disaster);
}

@media (max-width: 480px) {
  .code-ribbon {
    font-size: 11.5px;
  }

  .seg {
    word-break: break-all;
    white-space: normal;
  }
}
</style>
