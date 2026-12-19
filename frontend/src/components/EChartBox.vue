<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as echarts from 'echarts'
import type { ECharts, EChartsOption } from 'echarts'

const props = withDefaults(
  defineProps<{
    option: EChartsOption
    height?: string
  }>(),
  {
    height: '260px',
  },
)

const emit = defineEmits<{
  (e: 'select', params: { name: string; dataIndex: number; data: unknown }): void
}>()

const container = ref<HTMLElement | null>(null)
let chart: ECharts | null = null
let resizeObserver: ResizeObserver | null = null

function initChart() {
  if (!container.value) return
  chart = echarts.init(container.value)
  chart.setOption(props.option, true)
  chart.on('click', (params) => {
    emit('select', {
      name: String(params.name ?? ''),
      dataIndex: params.dataIndex ?? -1,
      data: params.data,
    })
  })
}

watch(
  () => props.option,
  (opt) => {
    if (chart) {
      chart.setOption(opt, true)
    }
  },
  { deep: true },
)

let rafId: number | null = null

onMounted(() => {
  initChart()
  if (container.value && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      if (rafId !== null) cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(() => {
        chart?.resize()
        rafId = null
      })
    })
    resizeObserver.observe(container.value)
  }
})

onBeforeUnmount(() => {
  if (rafId !== null) cancelAnimationFrame(rafId)
  resizeObserver?.disconnect()
  resizeObserver = null
  chart?.dispose()
  chart = null
})
</script>

<template>
  <div ref="container" class="echart-box" :style="{ height }" />
</template>

<style scoped>
.echart-box {
  width: 100%;
  max-width: 100%;
  min-width: 0;
  min-height: 180px;
  overflow: hidden;
}
</style>
