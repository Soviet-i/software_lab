<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import CodeAnatomyBar from '../components/CodeAnatomyBar.vue'
import RecordInspectorPane from '../components/RecordInspectorPane.vue'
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

const selectedCode = ref<string | null>(null)
const drawerOpen = ref(false)
const isWideDesktop = ref(window.innerWidth >= 1180)

function handleResize() {
  isWideDesktop.value = window.innerWidth >= 1180
}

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
    // On desktop split-pane mode, auto-select the first row for immediate inspection
    if (isWideDesktop.value) {
      const stillPresent = selectedCode.value && data.items.some((i) => i.code === selectedCode.value)
      if (!stillPresent) {
        selectedCode.value = data.items[0]?.code ?? null
      }
    }
  } catch (err) {
    ElMessage.error((err as ApiError).message || '灾情列表查询失败')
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

function selectRecord(code: string) {
  selectedCode.value = code
  if (!isWideDesktop.value) {
    drawerOpen.value = true
  }
}

function rowClassName({ row }: { row: DisasterReport }) {
  return row.code === selectedCode.value ? 'is-selected-row' : ''
}

function handleExactLookup() {
  const cleaned = exactCode.value.trim()
  if (!cleaned) return
  const parsed = parseCode(cleaned)
  if (!parsed.ok) {
    ElMessage.warning(parsed.error.errorMessage)
    return
  }
  selectRecord(parsed.data.value)
}

function handleFilterEvent(eventCode: string) {
  filters.eventCode = eventCode
  syncRoute(true)
}

function jumpToDashboard() {
  const f = buildFilter()
  const query: Record<string, string> = {}
  for (const [k, v] of Object.entries(f)) {
    if (v) query[k] = String(v)
  }
  router.push({ path: '/dashboard', query })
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

watch(
  () => route.query,
  () => {
    hydrateFromRoute()
    fetchList()
  },
)

onMounted(async () => {
  window.addEventListener('resize', handleResize)
  hydrateFromRoute()
  await dicts.ensureLoaded().catch(() => undefined)
  await fetchList()
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize)
})
</script>

<template>
  <div class="records-workbench">
    <!-- Top Unified Filter & Exact Lookup Bar -->
    <section class="carto-panel-strong query-panel">
      <div class="panel-header-strip">
        <div class="head-left">
          <span class="kicker">DISASTER LEDGER // SPLIT-PANE TRACE</span>
          <form class="exact-inline" @submit.prevent="handleExactLookup">
            <el-input
              v-model="exactCode"
              size="small"
              maxlength="36"
              clearable
              class="mono-input exact-input"
              placeholder="精确 36 位编码直达解码..."
            />
            <el-button size="small" type="primary" native-type="submit">解码</el-button>
          </form>
        </div>
        <div class="head-right">
          <el-button v-if="auth.canStats" size="small" @click="jumpToDashboard">返回统计研判</el-button>
          <el-button size="small" :loading="loading" @click="fetchList">刷新</el-button>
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
            @keyup.enter="applySearch"
          />
          <el-input
            v-model="filters.eventCode"
            size="small"
            clearable
            class="mono-input"
            placeholder="震情码 (26位)"
            @keyup.enter="applySearch"
          />
          <el-select v-model="filters.category" size="small" clearable placeholder="灾害大类" @change="applySearch">
            <el-option
              v-for="item in dicts.map.class"
              :key="item.code"
              :label="`${item.code} · ${item.name}`"
              :value="item.code"
            />
          </el-select>
          <el-select v-model="filters.source" size="small" clearable filterable placeholder="报送来源" @change="applySearch">
            <el-option
              v-for="item in dicts.map.source"
              :key="item.code"
              :label="`${item.code} · ${item.name}`"
              :value="item.code"
            />
          </el-select>
          <el-select v-model="filters.carrier" size="small" clearable placeholder="载体类型" @change="applySearch">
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
            @change="applySearch"
          />
        </div>

        <div class="filter-bar-foot">
          <div class="chips-strip">
            <span class="mono total-readout">MATCHED = <strong>{{ total }}</strong></span>
            <span v-for="chip in activeChips" :key="chip.key" class="filter-chip mono">
              <span>{{ chip.label }}</span>
              <button type="button" class="chip-x" :aria-label="`移除 ${chip.label}`" @click="removeChip(chip.key)">×</button>
            </span>
          </div>
          <div class="filter-btns">
            <el-button size="small" @click="clearFilters">重置</el-button>
            <el-button size="small" type="primary" @click="applySearch">检索</el-button>
          </div>
        </div>
      </div>
    </section>

    <!-- Left Ledger Table + Right Fixed Split-Pane Inspector (Zero Modal Mask) -->
    <div class="split-workspace" :class="{ 'has-pane': isWideDesktop }">
      <section class="carto-panel ledger-col" v-loading="loading">
        <el-table
          :data="items"
          empty-text="当前条件下无有效灾情记录"
          :row-class-name="rowClassName"
          @row-click="(row: DisasterReport) => selectRecord(row.code)"
        >
          <el-table-column label="36 位统一编码" min-width="314">
            <template #default="{ row }">
              <CodeAnatomyBar :code="row.code" compact />
            </template>
          </el-table-column>

          <el-table-column label="震情地点 / 发震时刻" min-width="162">
            <template #default="{ row }">
              <div class="cell-main">{{ row.region.name }}</div>
              <div class="cell-sub mono">{{ formatDateTime(row.occurredAt, false) }}</div>
            </template>
          </el-table-column>

          <el-table-column label="灾情指标" min-width="148">
            <template #default="{ row }">
              <div class="cell-main">{{ row.category.name }} · {{ row.subtype.name }}</div>
              <div class="cell-sub">{{ row.indicator.name }}</div>
            </template>
          </el-table-column>

          <el-table-column label="载体 / 来源" min-width="148">
            <template #default="{ row }">
              <div class="cell-main-inline">
                <span class="carrier-mini mono">{{ row.carrier.code }}·{{ row.carrier.name }}</span>
                <span class="source-name" :title="row.source.name">{{ row.source.name }}</span>
              </div>
              <div class="cell-sub">
                <span v-if="row.content" class="snippet">{{ row.content }}</span>
                <span v-else-if="row.file" class="snippet mono">{{ row.file.name.slice(-12) }}</span>
              </div>
            </template>
          </el-table-column>

          <el-table-column label="有效期状态" width="142">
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

          <el-table-column v-if="!isWideDesktop" label="操作" width="66" align="right" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" size="small" @click.stop="selectRecord(row.code)">
                溯源
              </el-button>
            </template>
          </el-table-column>
        </el-table>

        <div class="pager-bar">
          <el-pagination
            v-model:current-page="page"
            v-model:page-size="size"
            :total="total"
            :page-sizes="[10, 20, 50, 100]"
            layout="total, sizes, prev, pager, next"
            background
            small
            @current-change="() => syncRoute(false)"
            @size-change="() => syncRoute(true)"
          />
        </div>
      </section>

      <!-- Desktop Fixed Right Split-Pane -->
      <RecordInspectorPane
        v-if="isWideDesktop"
        mode="pane"
        :code="selectedCode"
        @close="selectedCode = null"
        @expired="fetchList"
        @filter-event="handleFilterEvent"
      />
    </div>

    <!-- Mobile / Tablet Unmasked Side Drawer -->
    <RecordInspectorPane
      v-if="!isWideDesktop"
      mode="drawer"
      :open="drawerOpen"
      :code="selectedCode"
      @close="drawerOpen = false"
      @expired="fetchList"
      @filter-event="handleFilterEvent"
    />
  </div>
</template>

<style scoped>
.records-workbench {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.query-panel {
  min-width: 0;
  max-width: 100%;
}

.head-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 16px;
  flex: 1;
  min-width: 0;
}

.exact-inline {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1;
  max-width: 440px;
  min-width: 220px;
}

.exact-input {
  flex: 1;
}

.head-right {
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

.filter-bar-foot {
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

.total-readout {
  font-size: 12px;
  color: var(--text-secondary);
  margin-right: 4px;
}

.total-readout strong {
  color: var(--text-primary);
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

.filter-btns {
  display: flex;
  gap: 6px;
}

/* Split Workspace */
.split-workspace {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 14px;
  align-items: start;
  min-width: 0;
}

.split-workspace.has-pane {
  grid-template-columns: minmax(0, 1fr) 418px;
}

.ledger-col {
  min-width: 0;
  overflow: hidden;
}

.cell-main {
  font-weight: 500;
  color: var(--text-primary);
  line-height: 1.3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cell-main-inline {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.source-name {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cell-sub {
  font-size: 11.5px;
  color: var(--text-muted);
  line-height: 1.3;
  display: flex;
  align-items: center;
  min-width: 0;
}

.carrier-mini {
  padding: 0 5px;
  border: 1px solid var(--seg-carrier-border);
  border-radius: 2px;
  background: var(--seg-carrier-bg);
  color: var(--seg-carrier-text);
  font-size: 10.5px;
  font-weight: 600;
  flex-shrink: 0;
}

.snippet {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 150px;
}

.pager-bar {
  display: flex;
  justify-content: flex-end;
  padding: 10px 14px;
  background: var(--bg-panel-muted);
  border-top: 1px solid var(--border-subtle);
}

:deep(.el-table__row) {
  cursor: pointer;
}

@media (max-width: 1360px) {
  .filter-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .split-workspace.has-pane {
    grid-template-columns: minmax(0, 1fr) 400px;
  }
}

@media (max-width: 860px) {
  .filter-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .query-panel :deep(.panel-header-strip) {
    flex-direction: column;
    align-items: stretch;
  }

  .head-left {
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
  }

  .head-right {
    justify-content: flex-end;
  }

  .exact-inline {
    min-width: 0;
    width: 100%;
    max-width: 100%;
  }
}

@media (max-width: 640px) {
  .filter-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .pager-bar {
    justify-content: center;
    overflow-x: auto;
  }
}
</style>
