<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import CodeAnatomyBar from '../components/CodeAnatomyBar.vue'
import EChartBox from '../components/EChartBox.vue'
import RecordInspectorPane from '../components/RecordInspectorPane.vue'
import { mshdApi } from '../api/mshd'
import { useDictionaryStore } from '../stores/dictionaries'
import type { ApiError, DisasterReport, ReportFilter, Statistics } from '../types/mshd'
import { computeValidity, formatDateTime, formatIsoBeijing } from '../utils/code'
import {
  CATEGORY_COLORS,
  SOURCE_PALETTE,
  buildCarrierDonutOption,
  buildHorizontalBarOption,
} from '../utils/echartsTheme'

const route = useRoute()
const router = useRouter()
const dicts = useDictionaryStore()

const loading = ref(false)
const stats = ref<Statistics>({ total: 0, categories: [], sources: [], carriers: [] })
const recent = ref<DisasterReport[]>([])
const dateRange = ref<[Date, Date] | null>(null)
const activeCode = ref<string | null>(null)
const inspectorOpen = ref(false)

const filters = reactive({
  eventCode: '',
  region: '',
  source: '',
  carrier: '',
  category: '',
})

function hydrateFromQuery() {
  filters.eventCode = String(route.query.eventCode || '')
  filters.region = String(route.query.region || '')
  filters.source = String(route.query.source || '')
  filters.carrier = String(route.query.carrier || '')
  filters.category = String(route.query.category || '')
  const from = route.query.from ? new Date(String(route.query.from)) : null
  const to = route.query.to ? new Date(String(route.query.to)) : null
  if (from && to && !Number.isNaN(from.getTime()) && !Number.isNaN(to.getTime())) {
    dateRange.value = [from, to]
  } else {
    dateRange.value = null
  }
}

function buildFilter(): ReportFilter {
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
    const f = buildFilter()
    const [statData, pageData] = await Promise.all([
      mshdApi.statistics(f),
      mshdApi.listReports(f, 1, 8),
    ])
    stats.value = statData
    recent.value = pageData.items
  } catch (err) {
    ElMessage.error((err as ApiError).message || '统计数据加载失败')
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

function removeChip(key: keyof typeof filters | 'dateRange') {
  if (key === 'dateRange') dateRange.value = null
  else filters[key] = ''
  loadData()
}

function openInRecords() {
  const query: Record<string, string> = {}
  const f = buildFilter()
  for (const [k, v] of Object.entries(f)) {
    if (v) query[k] = String(v)
  }
  router.push({ path: '/records', query })
}

function inspectRow(code: string) {
  activeCode.value = code
  inspectorOpen.value = true
}

function rowClassName({ row }: { row: DisasterReport }) {
  return row.code === activeCode.value && inspectorOpen.value ? 'is-selected-row' : ''
}

function handleChartSelect(field: 'category' | 'source' | 'carrier', ev: { data: unknown }) {
  const code = (ev.data as { code?: string } | null)?.code
  if (!code) return
  filters[field] = filters[field] === code ? '' : code
  loadData()
}

const activeChips = computed(() => {
  const list: Array<{ key: keyof typeof filters | 'dateRange'; label: string }> = []
  if (filters.region.trim()) list.push({ key: 'region', label: `地理前缀：${filters.region.trim()}` })
  if (filters.eventCode.trim()) list.push({ key: 'eventCode', label: `震情码：${filters.eventCode.trim()}` })
  if (filters.category) {
    list.push({
      key: 'category',
      label: `灾害大类：${dicts.resolveLabel('class', filters.category) || filters.category}`,
    })
  }
  if (filters.source) {
    list.push({
      key: 'source',
      label: `报送来源：${dicts.resolveLabel('source', filters.source) || filters.source}`,
    })
  }
  if (filters.carrier) {
    list.push({
      key: 'carrier',
      label: `数据载体：${dicts.resolveLabel('carrier', filters.carrier) || filters.carrier}`,
    })
  }
  if (dateRange.value && dateRange.value.length === 2) {
    list.push({
      key: 'dateRange',
      label: `接收时段：${formatDateTime(dateRange.value[0].toISOString(), false)} 至 ${formatDateTime(dateRange.value[1].toISOString(), false)}`,
    })
  }
  return list
})

const topCarrier = computed(() => {
  if (stats.value.carriers.length === 0) return '暂无'
  const sorted = [...stats.value.carriers].sort((a, b) => b.count - a.count)
  return `${sorted[0].name}（${sorted[0].count}）`
})

const categoryChartOption = computed(() =>
  buildHorizontalBarOption(stats.value.categories, {
    activeCode: filters.category,
    labelWidth: 112,
    colorMap: CATEGORY_COLORS,
  }),
)

const sourceChartOption = computed(() =>
  buildHorizontalBarOption(
    [...stats.value.sources].sort((a, b) => b.count - a.count).slice(0, 8),
    {
      activeCode: filters.source,
      labelWidth: 128,
      palette: SOURCE_PALETTE,
    },
  ),
)

const carrierChartOption = computed(() =>
  buildCarrierDonutOption(stats.value.carriers, filters.carrier),
)

onMounted(async () => {
  hydrateFromQuery()
  await dicts.ensureLoaded().catch(() => undefined)
  await loadData()
})
</script>

<template>
  <div class="dashboard-console">
    <!-- Shared Filter Panel -->
    <section class="carto-panel filter-panel">
      <div class="panel-header-strip">
        <div class="head-meta">
          <span class="panel-heading">态势统计与共享筛选</span>
          <span class="panel-subnote">点击图表分组可实时联动筛选条件与下方列表</span>
        </div>
        <div class="head-btns">
          <el-button size="small" @click="openInRecords">转至分屏检索台</el-button>
          <el-button size="small" type="primary" :loading="loading" @click="loadData">刷新数据</el-button>
        </div>
      </div>

      <div class="filter-body">
        <div class="filter-grid">
          <el-input
            v-model="filters.region"
            size="small"
            clearable
            class="mono-input"
            placeholder="地理前缀（2/4/6/9/12位）"
            @keyup.enter="loadData"
          />
          <el-input
            v-model="filters.eventCode"
            size="small"
            clearable
            class="mono-input"
            placeholder="震情码（26位）"
            @keyup.enter="loadData"
          />
          <el-select v-model="filters.category" size="small" clearable placeholder="灾害大类" @change="loadData">
            <el-option
              v-for="item in dicts.map.class"
              :key="item.code"
              :label="`${item.code} · ${item.name}`"
              :value="item.code"
            />
          </el-select>
          <el-select v-model="filters.source" size="small" clearable filterable placeholder="报送来源" @change="loadData">
            <el-option
              v-for="item in dicts.map.source"
              :key="item.code"
              :label="`${item.code} · ${item.name}`"
              :value="item.code"
            />
          </el-select>
          <el-select v-model="filters.carrier" size="small" clearable placeholder="载体类型" @change="loadData">
            <el-option
              v-for="item in dicts.map.carrier"
              :key="item.code"
              :label="`${item.code} · ${item.name}`"
              :value="item.code"
            />
          </el-select>
          <el-date-picker
            v-model="dateRange"
            size="small"
            type="datetimerange"
            range-separator="至"
            start-placeholder="接收起始"
            end-placeholder="接收截止"
            @change="loadData"
          />
        </div>

        <div class="filter-status-row">
          <div class="chips-strip">
            <span class="count-readout">共 <strong class="mono">{{ stats.total }}</strong> 条有效记录</span>
            <TransitionGroup name="chip-fade" tag="div" class="chip-list">
              <span v-for="chip in activeChips" :key="chip.key" class="filter-chip">
                <span>{{ chip.label }}</span>
                <button type="button" class="chip-x" :aria-label="`移除${chip.label}`" @click="removeChip(chip.key)">×</button>
              </span>
            </TransitionGroup>
          </div>
          <div class="filter-ops">
            <el-button size="small" @click="resetFilters">清空</el-button>
            <el-button size="small" type="primary" @click="loadData">查询</el-button>
          </div>
        </div>
      </div>
    </section>

    <!-- Compact High-Contrast 4-Cell KPI Strip (30px numerals) -->
    <section class="carto-panel kpi-strip" :class="{ 'is-refreshing': loading }">
      <div class="kpi-cell">
        <span class="kpi-label">有效灾情总数</span>
        <strong class="kpi-num mono">{{ stats.total }}</strong>
        <span class="kpi-sub">当前筛选范围内未过期记录</span>
      </div>
      <div class="kpi-cell">
        <span class="kpi-label">覆盖灾害大类</span>
        <strong class="kpi-num mono">{{ stats.categories.length }}<span class="kpi-denom"> / 5</span></strong>
        <span class="kpi-sub">震情 · 伤亡 · 房屋 · 生命线 · 次生</span>
      </div>
      <div class="kpi-cell">
        <span class="kpi-label">活跃报送来源</span>
        <strong class="kpi-num mono">{{ stats.sources.length }}</strong>
        <span class="kpi-sub">含指挥部、感知网与地方地震局</span>
      </div>
      <div class="kpi-cell">
        <span class="kpi-label">主要数据载体</span>
        <strong class="kpi-num kpi-num-sm">{{ topCarrier }}</strong>
        <span class="kpi-sub">覆盖 {{ stats.carriers.length }} 种标准载体</span>
      </div>
    </section>

    <!-- 3 ECharts Analysis Panels (Charts stay mounted to prevent empty-filter flicker) -->
    <section class="charts-grid">
      <article class="carto-panel chart-panel">
        <div class="panel-header-strip">
          <span class="panel-heading">灾害大类分布</span>
          <span class="panel-subnote">点击柱条筛选</span>
        </div>
        <div class="chart-stage">
          <div class="chart-canvas-wrap" :class="{ 'is-empty': stats.categories.length === 0 }">
            <EChartBox
              :option="categoryChartOption"
              height="244px"
              @select="(e) => handleChartSelect('category', e)"
            />
          </div>
          <Transition name="soft-fade">
            <div v-if="stats.categories.length === 0" class="chart-empty-overlay">
              <span>当前筛选条件下暂无数据</span>
            </div>
          </Transition>
        </div>
      </article>

      <article class="carto-panel chart-panel">
        <div class="panel-header-strip">
          <span class="panel-heading">报送来源分布（前 8 项）</span>
          <span class="panel-subnote">点击柱条筛选</span>
        </div>
        <div class="chart-stage">
          <div class="chart-canvas-wrap" :class="{ 'is-empty': stats.sources.length === 0 }">
            <EChartBox
              :option="sourceChartOption"
              height="244px"
              @select="(e) => handleChartSelect('source', e)"
            />
          </div>
          <Transition name="soft-fade">
            <div v-if="stats.sources.length === 0" class="chart-empty-overlay">
              <span>当前筛选条件下暂无数据</span>
            </div>
          </Transition>
        </div>
      </article>

      <article class="carto-panel chart-panel chart-carrier">
        <div class="panel-header-strip">
          <span class="panel-heading">载体类型构成</span>
          <span class="panel-subnote">点击扇区筛选</span>
        </div>
        <div class="chart-stage">
          <div class="chart-canvas-wrap" :class="{ 'is-empty': stats.carriers.length === 0 }">
            <EChartBox
              :option="carrierChartOption"
              height="244px"
              @select="(e) => handleChartSelect('carrier', e)"
            />
          </div>
          <Transition name="soft-fade">
            <div v-if="stats.carriers.length === 0" class="chart-empty-overlay">
              <span>当前筛选条件下暂无数据</span>
            </div>
          </Transition>
        </div>
      </article>
    </section>

    <!-- Linked Valid Records Preview Table -->
    <section class="carto-panel ledger-panel">
      <div class="panel-header-strip">
        <div class="head-meta">
          <span class="panel-heading">联动有效记录</span>
          <span class="panel-subnote">点击任意行在右侧展开四段编码解析与原件</span>
        </div>
        <el-button size="small" link type="primary" @click="openInRecords">
          查看全部 {{ stats.total }} 条记录
        </el-button>
      </div>

      <div class="table-stage" :class="{ 'is-refreshing': loading }">
        <el-table
          :data="recent"
          empty-text="当前筛选条件下暂无有效记录"
          :row-class-name="rowClassName"
          @row-click="(row: DisasterReport) => inspectRow(row.code)"
        >
          <el-table-column label="36 位统一编码" min-width="326">
            <template #default="{ row }">
              <CodeAnatomyBar :code="row.code" compact />
            </template>
          </el-table-column>

          <el-table-column label="震情地点 / 发震时刻" min-width="210">
            <template #default="{ row }">
              <div class="cell-main">{{ row.region.name }}</div>
              <div class="cell-sub mono">{{ formatDateTime(row.occurredAt, false) }}</div>
            </template>
          </el-table-column>

          <el-table-column label="灾害分类 / 指标" min-width="176">
            <template #default="{ row }">
              <div class="cell-main">{{ row.category.name }} · {{ row.subtype.name }}</div>
              <div class="cell-sub">{{ row.indicator.name }}</div>
            </template>
          </el-table-column>

          <el-table-column label="报送来源 / 载体" min-width="196">
            <template #default="{ row }">
              <div class="cell-main">{{ row.source.name }}</div>
              <div class="cell-sub">{{ row.carrier.name }}</div>
            </template>
          </el-table-column>

          <el-table-column label="有效期状态" width="142">
            <template #default="{ row }">
              <span
                class="ttl-plain"
                :class="computeValidity(row.receivedAt, row.expiresAt).status"
              >
                {{ computeValidity(row.receivedAt, row.expiresAt).remainingLabel }}
              </span>
            </template>
          </el-table-column>

          <el-table-column label="操作" width="70" align="right">
            <template #default="{ row }">
              <el-button link type="primary" size="small" @click.stop="inspectRow(row.code)">
                溯源
              </el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </section>

    <!-- Unmasked Right Side Inspector -->
    <RecordInspectorPane
      mode="drawer"
      :open="inspectorOpen"
      :code="activeCode"
      @close="inspectorOpen = false"
      @expired="loadData"
    />
  </div>
</template>

<style scoped>
.dashboard-console {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.filter-panel,
.kpi-strip,
.chart-panel,
.ledger-panel {
  min-width: 0;
  max-width: 100%;
}

.head-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
}

.head-btns {
  display: flex;
  align-items: center;
  gap: 8px;
}

.filter-body {
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.filter-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px;
}

.filter-status-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding-top: 8px;
  border-top: 1px solid var(--border-divider);
}

.chips-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.chip-list {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.count-readout {
  font-size: 12.5px;
  color: var(--text-secondary);
}

.count-readout strong {
  color: var(--text-primary);
  font-size: 13.5px;
}

.filter-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border: 1px solid #b6c8dc;
  border-radius: var(--radius-xs);
  background: var(--brand-primary-soft);
  color: var(--brand-primary);
  font-size: 12px;
  font-weight: 500;
}

.chip-x {
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  padding: 0 2px;
  font-size: 13px;
  line-height: 1;
}

.filter-ops {
  display: flex;
  gap: 6px;
}

/* Compact Authoritative KPI Strip (30px numerals) */
.kpi-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  overflow: hidden;
  transition: opacity var(--dur-fast) var(--ease-smooth);
}

.kpi-cell {
  padding: 11px 16px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  border-right: 1px solid var(--border-divider);
}

.kpi-cell:last-child {
  border-right: 0;
}

.kpi-label {
  font-size: 12px;
  font-weight: 500;
  color: var(--text-secondary);
}

.kpi-num {
  font-size: 30px;
  font-weight: 700;
  line-height: 1.12;
  letter-spacing: -0.02em;
  color: var(--text-primary);
}

.kpi-num-sm {
  font-size: 22px;
  line-height: 1.3;
  padding-top: 4px;
}

.kpi-denom {
  font-size: 16px;
  font-weight: 500;
  color: var(--text-muted);
}

.kpi-sub {
  font-size: 11.5px;
  color: var(--text-muted);
}

/* Charts with smooth non-teardown empty overlay */
.charts-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  min-width: 0;
}

.chart-stage {
  position: relative;
  padding: 10px 12px 8px;
  min-height: 262px;
  min-width: 0;
}

.chart-canvas-wrap {
  transition: opacity var(--dur-base) var(--ease-smooth);
}

.chart-canvas-wrap.is-empty {
  opacity: 0;
  pointer-events: none;
}

.chart-empty-overlay {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  font-size: 12.5px;
  color: var(--text-muted);
}

/* Table Cells */
.ledger-panel {
  overflow: hidden;
}

.table-stage {
  min-height: 200px;
  transition: opacity var(--dur-fast) var(--ease-smooth);
}

.cell-main {
  font-weight: 500;
  color: var(--text-primary);
  line-height: 1.35;
}

.cell-sub {
  font-size: 11.5px;
  color: var(--text-muted);
  line-height: 1.35;
}

:deep(.el-table__row) {
  cursor: pointer;
}

@media (max-width: 1260px) {
  .filter-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .charts-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .chart-carrier {
    grid-column: 1 / -1;
  }
}

@media (max-width: 900px) {
  .kpi-strip {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .kpi-cell:nth-child(2) {
    border-right: 0;
  }

  .kpi-cell:nth-child(1),
  .kpi-cell:nth-child(2) {
    border-bottom: 1px solid var(--border-divider);
  }

  .filter-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .filter-grid,
  .charts-grid,
  .kpi-strip {
    grid-template-columns: minmax(0, 1fr);
  }

  .kpi-cell {
    border-right: 0;
    border-bottom: 1px solid var(--border-divider);
  }

  .kpi-cell:last-child {
    border-bottom: 0;
  }
}
</style>
