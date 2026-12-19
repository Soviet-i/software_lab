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
import { buildCarrierDonutOption, buildHorizontalBarOption } from '../utils/echartsTheme'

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

// Chart click synchronizes directly with top shared filters (toggle on/off)
function handleChartSelect(field: 'category' | 'source' | 'carrier', ev: { data: unknown }) {
  const code = (ev.data as { code?: string } | null)?.code
  if (!code) return
  filters[field] = filters[field] === code ? '' : code
  loadData()
}

const activeChips = computed(() => {
  const list: Array<{ key: keyof typeof filters | 'dateRange'; label: string }> = []
  if (filters.region.trim()) list.push({ key: 'region', label: `地理前缀 ${filters.region.trim()}` })
  if (filters.eventCode.trim()) list.push({ key: 'eventCode', label: `震情码 ${filters.eventCode.trim()}` })
  if (filters.category) {
    list.push({
      key: 'category',
      label: `大类 ${filters.category}·${dicts.resolveLabel('class', filters.category) || ''}`,
    })
  }
  if (filters.source) {
    list.push({
      key: 'source',
      label: `来源 ${filters.source}·${dicts.resolveLabel('source', filters.source) || ''}`,
    })
  }
  if (filters.carrier) {
    list.push({
      key: 'carrier',
      label: `载体 ${filters.carrier}·${dicts.resolveLabel('carrier', filters.carrier) || ''}`,
    })
  }
  if (dateRange.value && dateRange.value.length === 2) {
    list.push({
      key: 'dateRange',
      label: `接收 ${formatDateTime(dateRange.value[0].toISOString(), false)} → ${formatDateTime(dateRange.value[1].toISOString(), false)}`,
    })
  }
  return list
})

const topCarrier = computed(() => {
  if (stats.value.carriers.length === 0) return '—'
  const sorted = [...stats.value.carriers].sort((a, b) => b.count - a.count)
  return `${sorted[0].name} (${sorted[0].count})`
})

const categoryChartOption = computed(() =>
  buildHorizontalBarOption(stats.value.categories, {
    barColor: '#0F2942',
    activeCode: filters.category,
    usePalette: true,
    labelWidth: 112,
  }),
)

const sourceChartOption = computed(() =>
  buildHorizontalBarOption(
    [...stats.value.sources].sort((a, b) => b.count - a.count).slice(0, 8),
    {
      barColor: '#0F766E',
      activeCode: filters.source,
      labelWidth: 124,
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
    <!-- Top Shared Filter & Command Strip -->
    <section class="carto-panel-strong filter-panel">
      <div class="panel-header-strip">
        <div class="head-meta">
          <span class="kicker">SITUATION STATISTICS // SHARED FILTER</span>
          <span class="head-hint">图表分组点击实时联动下方有效记录与顶部筛选条件</span>
        </div>
        <div class="head-btns">
          <el-button size="small" @click="openInRecords">转至分屏检索台 →</el-button>
          <el-button size="small" type="primary" :loading="loading" @click="loadData">刷新统计</el-button>
        </div>
      </div>

      <div class="filter-body">
        <div class="filter-grid">
          <el-input
            v-model="filters.region"
            size="small"
            clearable
            class="mono-input"
            placeholder="地理前缀 (2/4/6/9/12位)"
            @keyup.enter="loadData"
          />
          <el-input
            v-model="filters.eventCode"
            size="small"
            clearable
            class="mono-input"
            placeholder="震情码 (26位)"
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
            range-separator="→"
            start-placeholder="接收起始"
            end-placeholder="接收截止"
            @change="loadData"
          />
        </div>

        <div class="filter-status-row">
          <div class="chips-strip">
            <span class="mono count-readout">VALID TOTAL = <strong>{{ stats.total }}</strong></span>
            <span v-for="chip in activeChips" :key="chip.key" class="filter-chip mono">
              <span>{{ chip.label }}</span>
              <button type="button" class="chip-x" :aria-label="`移除 ${chip.label}`" @click="removeChip(chip.key)">×</button>
            </span>
          </div>
          <div class="filter-ops">
            <el-button size="small" @click="resetFilters">清空</el-button>
            <el-button size="small" type="primary" @click="loadData">执行查询</el-button>
          </div>
        </div>
      </div>
    </section>

    <!-- 4-Cell Crisp KPI Strip (Border Grid, Zero Shadow) -->
    <section class="carto-panel kpi-strip" v-loading="loading">
      <div class="kpi-cell">
        <span class="kicker">VALID RECORDS</span>
        <strong class="kpi-num mono">{{ stats.total }}</strong>
        <span class="kpi-sub">有效期内记录总计</span>
      </div>
      <div class="kpi-cell">
        <span class="kicker">DISASTER CLASSES</span>
        <strong class="kpi-num mono">{{ stats.categories.length }}<span class="kpi-denom">/5</span></strong>
        <span class="kpi-sub">已上报灾害大类覆盖</span>
      </div>
      <div class="kpi-cell">
        <span class="kicker">ACTIVE SOURCES</span>
        <strong class="kpi-num mono">{{ stats.sources.length }}</strong>
        <span class="kpi-sub">活跃报送机构与感知源</span>
      </div>
      <div class="kpi-cell">
        <span class="kicker">PRIMARY CARRIER</span>
        <strong class="kpi-num kpi-num-sm mono">{{ topCarrier }}</strong>
        <span class="kpi-sub">共 {{ stats.carriers.length }} 类标准载体</span>
      </div>
    </section>

    <!-- 3 ECharts Analysis Panels -->
    <section class="charts-grid">
      <article class="carto-panel chart-panel">
        <div class="panel-header-strip">
          <span class="chart-title">灾害大类分布</span>
          <span class="kicker">CLICK TO FILTER</span>
        </div>
        <div class="chart-body">
          <EChartBox
            v-if="stats.categories.length > 0"
            :option="categoryChartOption"
            height="248px"
            @select="(e) => handleChartSelect('category', e)"
          />
          <div v-else class="empty-chart mono">NO VALID DATA</div>
        </div>
      </article>

      <article class="carto-panel chart-panel">
        <div class="panel-header-strip">
          <span class="chart-title">报送来源分布 (TOP 8)</span>
          <span class="kicker">CLICK TO FILTER</span>
        </div>
        <div class="chart-body">
          <EChartBox
            v-if="stats.sources.length > 0"
            :option="sourceChartOption"
            height="248px"
            @select="(e) => handleChartSelect('source', e)"
          />
          <div v-else class="empty-chart mono">NO VALID DATA</div>
        </div>
      </article>

      <article class="carto-panel chart-panel chart-carrier">
        <div class="panel-header-strip">
          <span class="chart-title">载体类型构成</span>
          <span class="kicker">CLICK TO FILTER</span>
        </div>
        <div class="chart-body">
          <EChartBox
            v-if="stats.carriers.length > 0"
            :option="carrierChartOption"
            height="248px"
            @select="(e) => handleChartSelect('carrier', e)"
          />
          <div v-else class="empty-chart mono">NO VALID DATA</div>
        </div>
      </article>
    </section>

    <!-- Linked Valid Records Preview Table -->
    <section class="carto-panel ledger-panel">
      <div class="panel-header-strip">
        <div class="head-meta">
          <span class="chart-title">联动有效报文列表</span>
          <span class="head-hint">点击任意行在右侧无遮罩抽屉展开五段编码与原件</span>
        </div>
        <el-button size="small" link type="primary" @click="openInRecords">
          查看全部 {{ stats.total }} 条记录 →
        </el-button>
      </div>

      <el-table
        :data="recent"
        empty-text="当前筛选条件下无有效记录"
        :row-class-name="rowClassName"
        @row-click="(row: DisasterReport) => inspectRow(row.code)"
      >
        <el-table-column label="36 位统一编码（五段色标）" min-width="368">
          <template #default="{ row }">
            <CodeAnatomyBar :code="row.code" compact />
          </template>
        </el-table-column>

        <el-table-column label="行政区划 / 发震时刻" min-width="200">
          <template #default="{ row }">
            <div class="cell-main">{{ row.region.name }}</div>
            <div class="cell-sub mono">{{ formatDateTime(row.occurredAt, false) }}</div>
          </template>
        </el-table-column>

        <el-table-column label="灾害分类 / 指标" min-width="180">
          <template #default="{ row }">
            <div class="cell-main">{{ row.category.name }} · {{ row.subtype.name }}</div>
            <div class="cell-sub">{{ row.indicator.name }}</div>
          </template>
        </el-table-column>

        <el-table-column label="载体" width="84">
          <template #default="{ row }">
            <span class="carrier-badge mono">{{ row.carrier.code }}·{{ row.carrier.name }}</span>
          </template>
        </el-table-column>

        <el-table-column label="有效期状态" width="164">
          <template #default="{ row }">
            <span
              class="status-chip"
              :class="
                computeValidity(row.receivedAt, row.expiresAt).status === 'valid'
                  ? 'ok'
                  : computeValidity(row.receivedAt, row.expiresAt).status === 'expiring'
                    ? 'warn'
                    : 'danger'
              "
            >
              {{ computeValidity(row.receivedAt, row.expiresAt).remainingLabel }}
            </span>
          </template>
        </el-table-column>

        <el-table-column label="操作" width="74" align="right">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click.stop="inspectRow(row.code)">
              溯源
            </el-button>
          </template>
        </el-table-column>
      </el-table>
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

.head-hint {
  font-size: 12px;
  color: var(--text-muted);
}

.head-btns {
  display: flex;
  align-items: center;
  gap: 8px;
}

.filter-body {
  padding: 12px 14px;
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
  border-top: 1px solid #e2e8f0;
}

.chips-strip {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.count-readout {
  font-size: 12px;
  color: var(--text-secondary);
  margin-right: 4px;
}

.count-readout strong {
  color: var(--text-primary);
  font-size: 13px;
}

.filter-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 6px;
  border: 1px solid var(--brand-primary);
  border-radius: 2px;
  background: var(--brand-primary-soft);
  color: var(--brand-primary);
  font-size: 11px;
  font-weight: 600;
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

/* KPI Strip */
.kpi-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  overflow: hidden;
}

.kpi-cell {
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  border-right: 1px solid var(--border-subtle);
}

.kpi-cell:last-child {
  border-right: 0;
}

.kpi-num {
  font-size: 26px;
  font-weight: 700;
  line-height: 1.2;
  color: var(--text-primary);
}

.kpi-num-sm {
  font-size: 18px;
  padding: 4px 0 3px;
}

.kpi-denom {
  font-size: 15px;
  font-weight: 500;
  color: var(--text-muted);
}

.kpi-sub {
  font-size: 12px;
  color: var(--text-muted);
}

/* Charts */
.charts-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
  min-width: 0;
}

.chart-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-primary);
}

.chart-body {
  padding: 12px 12px 8px;
  min-width: 0;
}

.empty-chart {
  height: 248px;
  display: grid;
  place-items: center;
  font-size: 12px;
  color: var(--text-muted);
}

/* Table Cells */
.ledger-panel {
  overflow: hidden;
}

.cell-main {
  font-weight: 500;
  color: var(--text-primary);
  line-height: 1.3;
}

.cell-sub {
  font-size: 11.5px;
  color: var(--text-muted);
  line-height: 1.3;
}

.carrier-badge {
  display: inline-block;
  padding: 2px 6px;
  border: 1px solid var(--seg-carrier-border);
  border-radius: 2px;
  background: var(--seg-carrier-bg);
  color: var(--seg-carrier-text);
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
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
    border-bottom: 1px solid var(--border-subtle);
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
    border-bottom: 1px solid var(--border-subtle);
  }

  .kpi-cell:last-child {
    border-bottom: 0;
  }
}
</style>
