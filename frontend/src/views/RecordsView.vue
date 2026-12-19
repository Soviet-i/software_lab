<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import CodeRibbon from '../components/CodeRibbon.vue'
import RecordDetailDrawer from '../components/RecordDetailDrawer.vue'
import { mshdApi } from '../api/mshd'
import { useAuthStore } from '../stores/auth'
import { useDictionaryStore } from '../stores/dictionaries'
import type { ApiError, DisasterReport, ReportFilter } from '../types/mshd'
import { computeValidity, formatDateTime, formatIsoBeijing, parseCode } from '../utils/code'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const dicts = useDictionaryStore()

const loading = ref(false)
const items = ref<DisasterReport[]>([])
const total = ref(0)
const page = ref(1)
const size = ref(20)
const exactCode = ref('')
const dateRange = ref<[Date, Date] | null>(null)
const drawerOpen = ref(false)
const drawerCode = ref<string | null>(null)

const filters = reactive({
  eventCode: '',
  region: '',
  source: '',
  carrier: '',
  category: '',
})

function hydrateFromRoute() {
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
  page.value = Math.max(1, Number(route.query.page || 1) || 1)
  size.value = [10, 20, 50, 100].includes(Number(route.query.size)) ? Number(route.query.size) : 20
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

function syncRoute(resetPage = false) {
  if (resetPage) page.value = 1
  const query: Record<string, string> = {}
  const f = buildFilter()
  for (const [k, v] of Object.entries(f)) {
    if (v) query[k] = String(v)
  }
  if (page.value > 1) query.page = String(page.value)
  if (size.value !== 20) query.size = String(size.value)
  router.replace({ path: '/records', query })
}

async function fetchList() {
  loading.value = true
  try {
    const data = await mshdApi.listReports(buildFilter(), page.value, size.value)
    items.value = data.items
    total.value = data.total
  } catch (err) {
    const apiErr = err as ApiError
    ElMessage.error(apiErr.message || '查询失败')
  } finally {
    loading.value = false
  }
}

function applySearch() {
  syncRoute(true)
}

function clearFilters() {
  filters.eventCode = ''
  filters.region = ''
  filters.source = ''
  filters.carrier = ''
  filters.category = ''
  dateRange.value = null
  exactCode.value = ''
  syncRoute(true)
}

function removeChip(key: keyof typeof filters | 'dateRange') {
  if (key === 'dateRange') dateRange.value = null
  else filters[key] = ''
  syncRoute(true)
}

function handleExactLookup() {
  const cleaned = exactCode.value.trim()
  if (!cleaned) return
  const parsed = parseCode(cleaned)
  if (!parsed.ok) {
    ElMessage.warning(parsed.error.errorMessage)
    return
  }
  openDetail(parsed.data.value)
}

function openDetail(code: string) {
  drawerCode.value = code
  drawerOpen.value = true
}

function goBackToStats() {
  const f = buildFilter()
  const query: Record<string, string> = {}
  for (const [k, v] of Object.entries(f)) {
    if (v) query[k] = String(v)
  }
  router.push({ path: '/dashboard', query })
}

const activeChips = computed(() => {
  const list: Array<{ key: keyof typeof filters | 'dateRange'; label: string }> = []
  if (filters.region.trim()) {
    list.push({ key: 'region', label: `地区前缀：${filters.region.trim()}` })
  }
  if (filters.eventCode.trim()) {
    list.push({ key: 'eventCode', label: `震情码：${filters.eventCode.trim()}` })
  }
  if (filters.category) {
    const name = dicts.resolveLabel('class', filters.category) || filters.category
    list.push({ key: 'category', label: `大类：${name}` })
  }
  if (filters.source) {
    const name = dicts.resolveLabel('source', filters.source) || filters.source
    list.push({ key: 'source', label: `来源：${name}` })
  }
  if (filters.carrier) {
    const name = dicts.resolveLabel('carrier', filters.carrier) || filters.carrier
    list.push({ key: 'carrier', label: `载体：${name}` })
  }
  if (dateRange.value && dateRange.value.length === 2) {
    list.push({
      key: 'dateRange',
      label: `接收：${formatDateTime(dateRange.value[0].toISOString(), false)} 至 ${formatDateTime(dateRange.value[1].toISOString(), false)}`,
    })
  }
  return list
})

watch(
  () => route.query,
  () => {
    hydrateFromRoute()
    fetchList()
  },
)

onMounted(async () => {
  hydrateFromRoute()
  await dicts.ensureLoaded().catch(() => undefined)
  await fetchList()
})
</script>

<template>
  <div class="records-page">
    <div class="page-header">
      <div>
        <h1 class="page-title">灾情检索与溯源</h1>
        <p class="page-subtitle">支持按 36 位统一编码直达原件，或组合震情、地区、来源、载体、大类与接收时段查询有效数据。</p>
      </div>
      <div class="header-actions">
        <el-button v-if="auth.canStats" @click="goBackToStats">在看板中查看</el-button>
        <el-button type="primary" :loading="loading" @click="fetchList">刷新列表</el-button>
      </div>
    </div>

    <!-- Exact 36-digit Lookup -->
    <section class="lookup-card surface-card">
      <div class="lookup-label">精确编码直达</div>
      <form class="lookup-form" @submit.prevent="handleExactLookup">
        <el-input
          v-model="exactCode"
          class="mono-input"
          maxlength="36"
          clearable
          placeholder="输入 36 位统一编码（例如 632626200206202105220204001010302001）"
        />
        <el-button type="primary" native-type="submit">解码并查看详情</el-button>
      </form>
    </section>

    <!-- Multi-condition Filter Bar -->
    <section class="filter-card surface-card">
      <div class="filter-grid">
        <el-input
          v-model="filters.region"
          clearable
          placeholder="地区前缀（2/4/6/9/12位）"
          @keyup.enter="applySearch"
        />
        <el-input
          v-model="filters.eventCode"
          clearable
          placeholder="震情码（26位）"
          @keyup.enter="applySearch"
        />
        <el-select v-model="filters.category" clearable placeholder="灾害大类" @change="applySearch">
          <el-option
            v-for="item in dicts.map.class"
            :key="item.code"
            :label="`${item.code} · ${item.name}`"
            :value="item.code"
          />
        </el-select>
        <el-select v-model="filters.source" clearable filterable placeholder="报送来源" @change="applySearch">
          <el-option
            v-for="item in dicts.map.source"
            :key="item.code"
            :label="`${item.code} · ${item.name}`"
            :value="item.code"
          />
        </el-select>
        <el-select v-model="filters.carrier" clearable placeholder="载体类型" @change="applySearch">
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
          @change="applySearch"
        />
      </div>

      <div class="filter-footer">
        <div class="chips-area">
          <span class="total-badge">共 <strong class="tabular-nums">{{ total }}</strong> 条有效记录</span>
          <el-tag
            v-for="chip in activeChips"
            :key="chip.key"
            closable
            size="small"
            type="info"
            @close="removeChip(chip.key)"
          >
            {{ chip.label }}
          </el-tag>
        </div>
        <div class="filter-btns">
          <el-button size="small" @click="clearFilters">重置</el-button>
          <el-button size="small" type="primary" @click="applySearch">查询</el-button>
        </div>
      </div>
    </section>

    <!-- Ledger Table -->
    <section class="table-card surface-card" v-loading="loading">
      <el-table :data="items" stripe empty-text="当前条件下无有效灾情记录" @row-click="(row: DisasterReport) => openDetail(row.code)">
        <el-table-column label="36 位统一编码" min-width="356">
          <template #default="{ row }">
            <CodeRibbon :code="row.code" compact />
          </template>
        </el-table-column>

        <el-table-column label="震情与地点" min-width="206">
          <template #default="{ row }">
            <div class="cell-primary">{{ row.region.name }}</div>
            <div class="cell-sub mono">发震 {{ formatDateTime(row.occurredAt, false) }}</div>
          </template>
        </el-table-column>

        <el-table-column label="灾害分类与指标" min-width="180">
          <template #default="{ row }">
            <div class="cell-primary">{{ row.category.name }} · {{ row.subtype.name }}</div>
            <div class="cell-sub">{{ row.indicator.name }}</div>
          </template>
        </el-table-column>

        <el-table-column label="来源与载体" min-width="180">
          <template #default="{ row }">
            <div class="cell-primary">{{ row.source.name }}</div>
            <div class="cell-sub">
              <span class="carrier-mini">{{ row.carrier.name }}</span>
              <span v-if="row.content" class="content-snippet">{{ row.content }}</span>
              <span v-else-if="row.file" class="content-snippet mono">{{ row.file.name.slice(-10) }}</span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="有效状态" width="150">
          <template #default="{ row }">
            <span class="validity-pill" :class="computeValidity(row.receivedAt, row.expiresAt).status">
              {{ computeValidity(row.receivedAt, row.expiresAt).remainingLabel }}
            </span>
            <div class="cell-sub mono mt-2">接收 {{ formatDateTime(row.receivedAt, false).slice(5) }}</div>
          </template>
        </el-table-column>

        <el-table-column label="操作" width="84" align="right" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click.stop="openDetail(row.code)">
              溯源详情
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-row">
        <el-pagination
          v-model:current-page="page"
          v-model:page-size="size"
          :total="total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next"
          background
          @current-change="() => syncRoute(false)"
          @size-change="() => syncRoute(true)"
        />
      </div>
    </section>

    <RecordDetailDrawer v-model="drawerOpen" :code="drawerCode" @expired="fetchList" />
  </div>
</template>

<style scoped>
.records-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.header-actions {
  display: flex;
  gap: 10px;
}

.lookup-card {
  padding: 14px 16px;
  display: flex;
  align-items: center;
  gap: 14px;
}

.lookup-label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ink-secondary);
  white-space: nowrap;
}

.lookup-form {
  flex: 1;
  display: flex;
  gap: 10px;
  min-width: 0;
}

.filter-card {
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

.filter-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-top: 4px;
  border-top: 1px solid var(--border-hairline);
}

.chips-area {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.total-badge {
  font-size: 12.5px;
  color: var(--ink-secondary);
}

.total-badge strong {
  color: var(--ink-primary);
  font-weight: 700;
}

.filter-btns {
  display: flex;
  gap: 8px;
}

.table-card {
  overflow: hidden;
}

.cell-primary {
  font-weight: 500;
  color: var(--ink-primary);
  line-height: 1.35;
}

.cell-sub {
  margin-top: 2px;
  font-size: 12px;
  color: var(--ink-muted);
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.mt-2 {
  margin-top: 4px;
}

.carrier-mini {
  padding: 0 5px;
  border-radius: 3px;
  background: var(--seg-carrier-bg);
  color: var(--seg-carrier);
  font-size: 11px;
  font-weight: 600;
  flex-shrink: 0;
}

.content-snippet {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 140px;
}

.validity-pill {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
}

.validity-pill.valid {
  background: var(--accent-emerald-soft);
  color: var(--accent-emerald);
}

.validity-pill.expiring {
  background: var(--accent-amber-soft);
  color: var(--accent-amber);
}

.validity-pill.expired {
  background: var(--accent-signal-soft);
  color: var(--accent-signal);
}

.pagination-row {
  display: flex;
  justify-content: flex-end;
  padding: 14px 16px;
  border-top: 1px solid var(--border-hairline);
}

:deep(.el-table__row) {
  cursor: pointer;
}

@media (max-width: 900px) {
  .filter-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .lookup-card {
    flex-direction: column;
    align-items: stretch;
  }
}

@media (max-width: 640px) {
  .filter-grid {
    grid-template-columns: 1fr;
  }

  .lookup-form {
    flex-direction: column;
  }

  .pagination-row {
    justify-content: center;
    overflow-x: auto;
  }
}
</style>
