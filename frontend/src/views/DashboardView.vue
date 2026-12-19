<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import type { EChartsOption } from 'echarts'
import CodeRibbon from '../components/CodeRibbon.vue'
import EChartBox from '../components/EChartBox.vue'
import RecordDetailDrawer from '../components/RecordDetailDrawer.vue'
import { mshdApi } from '../api/mshd'
import { useDictionaryStore } from '../stores/dictionaries'
import type { ApiError, DisasterReport, ReportFilter, Statistics } from '../types/mshd'
import { computeValidity, formatDateTime, formatIsoBeijing } from '../utils/code'

const router = useRouter()
const dicts = useDictionaryStore()

const loading = ref(false)
const stats = ref<Statistics>({ total: 0, categories: [], sources: [], carriers: [] })
const recent = ref<DisasterReport[]>([])
const dateRange = ref<[Date, Date] | null>(null)
const drawerOpen = ref(false)
const drawerCode = ref<string | null>(null)

const filters = reactive<{
  eventCode: string
  region: string
  source: string
  carrier: string
  category: string
}>({
  eventCode: '',
  region: '',
  source: '',
  carrier: '',
  category: '',
})

function buildQueryFilter(): ReportFilter {
  const f: ReportFilter = {}
  if (filters.eventCode.trim()) f.eventCode = filters.eventCode.trim()
  if (filters.region.trim()) f.region = filters.region.trim()
  if (filters.source) f.source = filters.source
  if (filters.carrier) f.carrier = filters.carrier
  if (filters.category) f.category = filters.category
  if (dateRange.value && dateRange.value.length === 2) {
    f.from = formatIsoBeijing(dateRange.value[0])
    f.to = formatIsoBeijing(dateRange.value[1])
  }
  return f
}

async function loadData() {
  loading.value = true
  try {
    const f = buildQueryFilter()
    const [statData, pageData] = await Promise.all([
      mshdApi.statistics(f),
      mshdApi.listReports(f, 1, 6),
    ])
    stats.value = statData
    recent.value = pageData.items
  } catch (err) {
    const apiErr = err as ApiError
    ElMessage.error(apiErr.message || '统计数据加载失败')
  } finally {
    loading.value = false
  }
}

function resetFilters() {
  filters.eventCode = ''
  filters.region = ''
  filters.source = ''
  filters.carrier = ''
  filters.category = ''
  dateRange.value = null
  loadData()
}

function drillDown(extra: Partial<ReportFilter>) {
  const query: Record<string, string> = {}
  const base = buildQueryFilter()
  const merged = { ...base, ...extra }
  for (const [k, v] of Object.entries(merged)) {
    if (v) query[k] = String(v)
  }
  router.push({ path: '/records', query })
}

function openDetail(code: string) {
  drawerCode.value = code
  drawerOpen.value = true
}

const topCarrier = computed(() => {
  if (stats.value.carriers.length === 0) return '—'
  const sorted = [...stats.value.carriers].sort((a, b) => b.count - a.count)
  return `${sorted[0].name} (${sorted[0].count})`
})

const categoryChartOption = computed<EChartsOption>(() => {
  const rows = [...stats.value.categories].sort((a, b) => a.count - b.count)
  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: '#141B24',
      borderColor: '#141B24',
      textStyle: { color: '#F6F5F1', fontSize: 12 },
      formatter: (params: unknown) => {
        const list = params as Array<{ name: string; value: number }>
        const item = list[0]
        return item ? `${item.name}：<strong>${item.value}</strong> 条<br/><span style="color:#b8c0c8">点击下钻查看明细</span>` : ''
      },
    },
    grid: { top: 10, right: 32, bottom: 16, left: 10, containLabel: true },
    xAxis: {
      type: 'value',
      minInterval: 1,
      splitLine: { lineStyle: { color: '#ECE9E1', type: 'dashed' } },
      axisLabel: { color: '#6B7280', fontSize: 11 },
    },
    yAxis: {
      type: 'category',
      data: rows.map((r) => r.name),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: '#141B24', fontSize: 12.5, width: 110, overflow: 'truncate' },
    },
    series: [
      {
        type: 'bar',
        barWidth: 20,
        cursor: 'pointer',
        data: rows.map((r) => ({
          value: r.count,
          code: r.code,
          itemStyle: {
            color: '#C84B31',
            borderRadius: [0, 5, 5, 0],
          },
        })),
        label: {
          show: true,
          position: 'right',
          color: '#141B24',
          fontWeight: 600,
          fontSize: 12,
        },
      },
    ],
  }
})

const sourceChartOption = computed<EChartsOption>(() => {
  const rows = [...stats.value.sources].sort((a, b) => a.count - b.count).slice(-8)
  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: '#141B24',
      borderColor: '#141B24',
      textStyle: { color: '#F6F5F1', fontSize: 12 },
      formatter: (params: unknown) => {
        const list = params as Array<{ name: string; value: number }>
        const item = list[0]
        return item ? `${item.name}：<strong>${item.value}</strong> 条<br/><span style="color:#b8c0c8">点击下钻查看明细</span>` : ''
      },
    },
    grid: { top: 10, right: 32, bottom: 16, left: 10, containLabel: true },
    xAxis: {
      type: 'value',
      minInterval: 1,
      splitLine: { lineStyle: { color: '#ECE9E1', type: 'dashed' } },
      axisLabel: { color: '#6B7280', fontSize: 11 },
    },
    yAxis: {
      type: 'category',
      data: rows.map((r) => r.name),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: '#141B24', fontSize: 12, width: 126, overflow: 'truncate' },
    },
    series: [
      {
        type: 'bar',
        barWidth: 18,
        cursor: 'pointer',
        data: rows.map((r) => ({
          value: r.count,
          code: r.code,
          itemStyle: {
            color: '#6D4C9E',
            borderRadius: [0, 5, 5, 0],
          },
        })),
        label: {
          show: true,
          position: 'right',
          color: '#141B24',
          fontWeight: 600,
          fontSize: 12,
        },
      },
    ],
  }
})

const CARRIER_COLORS = ['#1F6E7A', '#C84B31', '#B45309', '#6D4C9E', '#4F6D7A']

const carrierChartOption = computed<EChartsOption>(() => {
  const rows = stats.value.carriers
  return {
    tooltip: {
      trigger: 'item',
      backgroundColor: '#141B24',
      borderColor: '#141B24',
      textStyle: { color: '#F6F5F1', fontSize: 12 },
      formatter: '{b}：<strong>{c}</strong> 条 ({d}%)<br/><span style="color:#b8c0c8">点击下钻查看明细</span>',
    },
    legend: {
      bottom: 4,
      icon: 'roundRect',
      itemWidth: 10,
      itemHeight: 10,
      textStyle: { color: '#4B5563', fontSize: 12 },
    },
    series: [
      {
        type: 'pie',
        radius: ['46%', '72%'],
        center: ['50%', '43%'],
        cursor: 'pointer',
        avoidLabelOverlap: true,
        itemStyle: { borderColor: '#FFFFFF', borderWidth: 2, borderRadius: 4 },
        label: { show: true, formatter: '{b}\n{c}条', fontSize: 11.5, color: '#141B24' },
        data: rows.map((r, i) => ({
          name: r.name,
          value: r.count,
          code: r.code,
          itemStyle: { color: CARRIER_COLORS[i % CARRIER_COLORS.length] },
        })),
      },
    ],
  }
})

function onCategoryClick(ev: { data: unknown }) {
  const code = (ev.data as { code?: string })?.code
  if (code) drillDown({ category: code })
}

function onSourceClick(ev: { data: unknown }) {
  const code = (ev.data as { code?: string })?.code
  if (code) drillDown({ source: code })
}

function onCarrierClick(ev: { data: unknown }) {
  const code = (ev.data as { code?: string })?.code
  if (code) drillDown({ carrier: code })
}

onMounted(async () => {
  await dicts.ensureLoaded().catch(() => undefined)
  await loadData()
})
</script>

<template>
  <div class="dashboard-page">
    <div class="page-header">
      <div>
        <h1 class="page-title">灾情统计看板</h1>
        <p class="page-subtitle">与检索列表共享同一组有效性与筛选条件；点击图表分组直接下钻到对应记录。</p>
      </div>
      <div class="header-actions">
        <el-button @click="drillDown({})">进入全部检索</el-button>
        <el-button type="primary" :loading="loading" @click="loadData">刷新数据</el-button>
      </div>
    </div>

    <!-- Shared Filter Bar -->
    <section class="filter-bar surface-card">
      <div class="filter-grid">
        <el-input
          v-model="filters.region"
          clearable
          placeholder="地区前缀（2/4/6/9/12位）"
          class="mono-input"
          @keyup.enter="loadData"
        />
        <el-input
          v-model="filters.eventCode"
          clearable
          placeholder="震情码（26位）"
          class="mono-input"
          @keyup.enter="loadData"
        />
        <el-select v-model="filters.category" clearable placeholder="灾害大类" @change="loadData">
          <el-option
            v-for="item in dicts.map.class"
            :key="item.code"
            :label="`${item.code} · ${item.name}`"
            :value="item.code"
          />
        </el-select>
        <el-select v-model="filters.source" clearable filterable placeholder="报送来源" @change="loadData">
          <el-option
            v-for="item in dicts.map.source"
            :key="item.code"
            :label="`${item.code} · ${item.name}`"
            :value="item.code"
          />
        </el-select>
        <el-select v-model="filters.carrier" clearable placeholder="载体类型" @change="loadData">
          <el-option
            v-for="item in dicts.map.carrier"
            :key="item.code"
            :label="`${item.code} · ${item.name}`"
            :value="item.code"
          />
        </el-select>
        <el-date-picker
          v-model="dateRange"
          type="datetimerange"
          range-separator="至"
          start-placeholder="接收开始"
          end-placeholder="接收结束"
          style="width: 100%"
          @change="loadData"
        />
      </div>
      <div class="filter-actions">
        <el-button size="small" @click="resetFilters">清空筛选</el-button>
        <el-button size="small" type="primary" @click="loadData">应用筛选</el-button>
      </div>
    </section>

    <!-- KPI Row -->
    <section class="kpi-grid" v-loading="loading">
      <div class="kpi-card surface-card">
        <span class="kpi-label">有效灾情总数</span>
        <strong class="kpi-value tabular-nums">{{ stats.total }}</strong>
        <span class="kpi-foot">当前筛选条件下的未过期记录</span>
      </div>
      <div class="kpi-card surface-card">
        <span class="kpi-label">涉及灾害大类</span>
        <strong class="kpi-value tabular-nums">{{ stats.categories.length }} <small>/ 5</small></strong>
        <span class="kpi-foot">震情 / 伤亡 / 房屋 / 生命线 / 次生</span>
      </div>
      <div class="kpi-card surface-card">
        <span class="kpi-label">活跃报送来源</span>
        <strong class="kpi-value tabular-nums">{{ stats.sources.length }}</strong>
        <span class="kpi-foot">含指挥部、感知网络与地方局</span>
      </div>
      <div class="kpi-card surface-card">
        <span class="kpi-label">主力载体</span>
        <strong class="kpi-value kpi-text">{{ topCarrier }}</strong>
        <span class="kpi-foot">覆盖 {{ stats.carriers.length }} 种标准载体</span>
      </div>
    </section>

    <!-- Charts Grid -->
    <section class="charts-grid">
      <article class="chart-card surface-card">
        <div class="chart-head">
          <div>
            <h2 class="chart-title">灾害大类分布</h2>
            <p class="chart-sub">点击柱条筛选该大类记录</p>
          </div>
          <span class="chart-tag">按大类分组</span>
        </div>
        <EChartBox
          v-if="stats.categories.length > 0"
          :option="categoryChartOption"
          height="268px"
          @select="onCategoryClick"
        />
        <div v-else class="empty-chart">暂无匹配数据</div>
      </article>

      <article class="chart-card surface-card">
        <div class="chart-head">
          <div>
            <h2 class="chart-title">报送来源分布</h2>
            <p class="chart-sub">展示当前记录最多的前 8 个来源</p>
          </div>
          <span class="chart-tag">按来源分组</span>
        </div>
        <EChartBox
          v-if="stats.sources.length > 0"
          :option="sourceChartOption"
          height="268px"
          @select="onSourceClick"
        />
        <div v-else class="empty-chart">暂无匹配数据</div>
      </article>

      <article class="chart-card surface-card chart-carrier">
        <div class="chart-head">
          <div>
            <h2 class="chart-title">载体类型构成</h2>
            <p class="chart-sub">文字、图像、音频、视频与其他文档占比</p>
          </div>
          <span class="chart-tag">按载体分组</span>
        </div>
        <EChartBox
          v-if="stats.carriers.length > 0"
          :option="carrierChartOption"
          height="268px"
          @select="onCarrierClick"
        />
        <div v-else class="empty-chart">暂无匹配数据</div>
      </article>
    </section>

    <!-- Recent Records Strip -->
    <section class="recent-section surface-card">
      <div class="recent-head">
        <div>
          <h2 class="chart-title">最新有效记录</h2>
          <p class="chart-sub">点击任意行打开右侧溯源抽屉查看编码拆解与原文/附件</p>
        </div>
        <el-button link type="primary" @click="drillDown({})">查看全部 {{ stats.total }} 条 →</el-button>
      </div>

      <el-table :data="recent" stripe @row-click="(row: DisasterReport) => openDetail(row.code)">
        <el-table-column label="36 位统一编码" min-width="356">
          <template #default="{ row }">
            <CodeRibbon :code="row.code" compact />
          </template>
        </el-table-column>
        <el-table-column label="震情地点" min-width="180">
          <template #default="{ row }">
            <div class="cell-primary">{{ row.region.name }}</div>
            <div class="cell-sub mono">{{ formatDateTime(row.occurredAt, false) }}</div>
          </template>
        </el-table-column>
        <el-table-column label="灾情指标" min-width="165">
          <template #default="{ row }">
            <div class="cell-primary">{{ row.category.name }} · {{ row.subtype.name }}</div>
            <div class="cell-sub">{{ row.indicator.name }}</div>
          </template>
        </el-table-column>
        <el-table-column label="载体" width="76">
          <template #default="{ row }">
            <span class="carrier-tag">{{ row.carrier.name }}</span>
          </template>
        </el-table-column>
        <el-table-column label="时效" width="150">
          <template #default="{ row }">
            <span class="validity-dot" :class="computeValidity(row.receivedAt, row.expiresAt).status">
              {{ computeValidity(row.receivedAt, row.expiresAt).remainingLabel }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="72" align="right">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click.stop="openDetail(row.code)">
              溯源
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </section>

    <RecordDetailDrawer v-model="drawerOpen" :code="drawerCode" @expired="loadData" />
  </div>
</template>

<style scoped>
.dashboard-page {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-width: 0;
}

.filter-bar,
.kpi-card,
.chart-card,
.recent-section {
  min-width: 0;
  max-width: 100%;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.filter-bar {
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.filter-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.filter-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
}

.kpi-card {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.kpi-label {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--ink-muted);
}

.kpi-value {
  font-size: 30px;
  font-weight: 700;
  letter-spacing: -0.025em;
  color: var(--ink-primary);
  line-height: 1.15;
}

.kpi-value small {
  font-size: 16px;
  font-weight: 500;
  color: var(--ink-muted);
}

.kpi-value.kpi-text {
  font-size: 20px;
  padding-top: 6px;
  padding-bottom: 4px;
}

.kpi-foot {
  font-size: 12px;
  color: var(--ink-muted);
}

.charts-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  min-width: 0;
}

.chart-card {
  padding: 18px 18px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.chart-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.chart-title {
  font-size: 15px;
  font-weight: 650;
  color: var(--ink-primary);
}

.chart-sub {
  margin-top: 2px;
  font-size: 12px;
  color: var(--ink-muted);
}

.chart-tag {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--bg-subtle);
  color: var(--ink-secondary);
  font-size: 11px;
  font-weight: 500;
  white-space: nowrap;
}

.empty-chart {
  height: 268px;
  display: grid;
  place-items: center;
  color: var(--ink-muted);
  font-size: 13px;
}

.recent-section {
  padding: 18px 18px 8px;
}

.recent-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.cell-primary {
  font-weight: 500;
  color: var(--ink-primary);
  line-height: 1.35;
}

.cell-sub {
  font-size: 12px;
  color: var(--ink-muted);
  line-height: 1.35;
}

.carrier-tag {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 4px;
  background: var(--seg-carrier-bg);
  color: var(--seg-carrier);
  font-size: 12px;
  font-weight: 600;
}

.validity-dot {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
}

.validity-dot::before {
  content: '';
  width: 6px;
  height: 6px;
  border-radius: 50%;
}

.validity-dot.valid {
  color: var(--accent-emerald);
}

.validity-dot.valid::before {
  background: var(--accent-emerald);
}

.validity-dot.expiring {
  color: var(--accent-amber);
}

.validity-dot.expiring::before {
  background: var(--accent-amber);
}

.validity-dot.expired {
  color: var(--accent-signal);
}

.validity-dot.expired::before {
  background: var(--accent-signal);
}

:deep(.el-table__row) {
  cursor: pointer;
}

@media (max-width: 1200px) {
  .charts-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .chart-carrier {
    grid-column: 1 / -1;
  }
}

@media (max-width: 900px) {
  .kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .filter-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .kpi-grid,
  .charts-grid,
  .filter-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
