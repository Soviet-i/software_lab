<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import CodeAnatomyBar, { type SegmentMeanings } from '../components/CodeAnatomyBar.vue'
import { mshdApi } from '../api/mshd'
import { useAuthStore } from '../stores/auth'
import { useDictionaryStore } from '../stores/dictionaries'
import type { ApiError, DictionaryEntry, DictionaryKind } from '../types/mshd'
import { SAMPLE_QINGHAI_CODE, parseCode, validateRegionPrefix, type CodeSegmentKey } from '../utils/code'

const auth = useAuthStore()
const dicts = useDictionaryStore()

const activeKind = ref<DictionaryKind>('region')
const categoryFilter = ref<string>('')
const keyword = ref('')
const loading = ref(false)
const testCode = ref(SAMPLE_QINGHAI_CODE)

const tabs: Array<{ kind: DictionaryKind; label: string; editable: boolean; hint: string }> = [
  { kind: 'region', label: '行政区划', editable: true, hint: '前缀长度 2、4、6、9 或 12 位数字' },
  { kind: 'source', label: '报送来源', editable: true, hint: '3 位数字（1 位大类 + 2 位子类）' },
  { kind: 'carrier', label: '载体类型', editable: false, hint: '系统固定 5 种载体' },
  { kind: 'class', label: '灾害大类', editable: false, hint: '系统固定 5 大类' },
  { kind: 'subtype', label: '灾害子类', editable: false, hint: '按灾害大类区分（大类 + 2 位子类）' },
  { kind: 'indicator', label: '灾情指标', editable: true, hint: '4 位数字（1 位大类 + 3 位指标码）' },
]

const currentTabMeta = computed(() => tabs.find((t) => t.kind === activeKind.value)!)
const canEditCurrent = computed(() => auth.canEditDict && currentTabMeta.value.editable)

const filteredEntries = computed(() => {
  const list = dicts.map[activeKind.value] || []
  const kw = keyword.value.trim().toLowerCase()
  return list.filter((entry) => {
    if ((activeKind.value === 'subtype' || activeKind.value === 'indicator') && categoryFilter.value) {
      if (!entry.code.startsWith(categoryFilter.value)) return false
    }
    if (kw) {
      return entry.code.toLowerCase().includes(kw) || entry.name.toLowerCase().includes(kw)
    }
    return true
  })
})

async function reloadCurrent() {
  loading.value = true
  try {
    await dicts.loadKind(activeKind.value)
  } catch (err) {
    ElMessage.error((err as ApiError).message || '字典加载失败')
  } finally {
    loading.value = false
  }
}

const editorOpen = ref(false)
const isNew = ref(true)
const saving = ref(false)
const form = reactive({
  key: '',
  name: '',
  enabled: true,
})
const formError = ref('')

watch(activeKind, () => {
  categoryFilter.value = ''
  keyword.value = ''
  editorOpen.value = false
})

function openCreate() {
  isNew.value = true
  form.key = ''
  form.name = ''
  form.enabled = true
  formError.value = ''
  editorOpen.value = true
}

function openEdit(entry: DictionaryEntry) {
  isNew.value = false
  form.key = entry.code
  form.name = entry.name
  form.enabled = entry.enabled
  formError.value = ''
  editorOpen.value = true
}

async function saveEntry() {
  formError.value = ''
  const key = form.key.trim()
  const name = form.name.trim()
  if (!name || name.length > 128) {
    formError.value = '名称长度应为 1 至 128 个字符'
    return
  }
  if (activeKind.value === 'region' && !validateRegionPrefix(key)) {
    formError.value = '行政区前缀必须为 2、4、6、9 或 12 位数字'
    return
  }
  if (activeKind.value === 'source' && !/^[0-9]{3}$/.test(key)) {
    formError.value = '来源码必须为 3 位数字'
    return
  }
  if (activeKind.value === 'indicator' && !/^[0-9]{4}$/.test(key)) {
    formError.value = '指标键必须为 4 位数字（1 位大类 + 3 位指标码）'
    return
  }

  saving.value = true
  try {
    await mshdApi.saveDictionary(activeKind.value, key, { name, enabled: form.enabled })
    await dicts.loadKind(activeKind.value)
    ElMessage.success(isNew.value ? '已新增字典条目' : '已更新字典条目')
    editorOpen.value = false
  } catch (err) {
    formError.value = (err as ApiError).message || '保存失败'
  } finally {
    saving.value = false
  }
}

async function toggleEnabled(entry: DictionaryEntry) {
  try {
    await mshdApi.saveDictionary(activeKind.value, entry.code, {
      name: entry.name,
      enabled: !entry.enabled,
    })
    await dicts.loadKind(activeKind.value)
    ElMessage.success(`${entry.code} 已${entry.enabled ? '停用' : '启用'}`)
  } catch (err) {
    ElMessage.error((err as ApiError).message || '状态更新失败')
  }
}

const verifierState = computed(() => {
  const raw = testCode.value.trim()
  if (!raw) return null
  const parsed = parseCode(raw)
  if (!parsed.ok) {
    return {
      ok: false,
      errorField: parsed.error.errorField,
      errorSegments: [] as CodeSegmentKey[],
      message: parsed.error.errorMessage,
      meanings: null as SegmentMeanings | null,
    }
  }
  const d = parsed.data
  const sEntry = dicts.findEntry('source', d.sourceCode)
  const cEntry = dicts.findEntry('carrier', d.carrierCode)
  const kEntry = dicts.findEntry('class', d.categoryCode)
  const tEntry = dicts.findEntry('subtype', d.fullSubtypeCode)
  const iEntry = dicts.findEntry('indicator', d.fullIndicatorCode)
  const errSegs: CodeSegmentKey[] = []
  if (!sEntry?.enabled) errSegs.push('source')
  if (!cEntry?.enabled) errSegs.push('carrier')
  if (!kEntry?.enabled || !tEntry?.enabled || !iEntry?.enabled) errSegs.push('disaster')

  return {
    ok: errSegs.length === 0,
    errorField: null,
    errorSegments: errSegs,
    message: errSegs.length === 0 ? '全部编码段在当前启用字典中有效' : '存在未定义或已停用的字典段',
    meanings: {
      geo: dicts.resolveRegion(d.regionCode),
      time: d.occurredAtDisplay,
      source: sEntry?.name || '未知或停用',
      carrier: cEntry?.name || '未知或停用',
      disaster: `${kEntry?.name || '?'}·${tEntry?.name || '?'}·${iEntry?.name || '?'}`,
    },
  }
})

onMounted(async () => {
  loading.value = true
  try {
    await dicts.ensureLoaded()
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="dict-console">
    <!-- Dictionary Table Panel -->
    <section class="carto-panel dict-main">
      <div class="panel-header-strip">
        <div class="head-left">
          <span class="panel-heading">标准编码字典</span>
          <span class="status-chip" :class="canEditCurrent ? 'ok' : 'muted'">
            {{ canEditCurrent ? '可维护' : '只读' }}
          </span>
        </div>
        <div class="head-right">
          <el-button size="small" @click="reloadCurrent">刷新</el-button>
          <el-button v-if="canEditCurrent" size="small" type="primary" @click="openCreate">
            新增{{ currentTabMeta.label }}
          </el-button>
        </div>
      </div>

      <div class="tabs-bar">
        <el-tabs v-model="activeKind">
          <el-tab-pane v-for="tab in tabs" :key="tab.kind" :name="tab.kind" :label="tab.label" />
        </el-tabs>
      </div>

      <!-- Inline Non-Modal Editor Bar -->
      <Transition name="panel-expand">
        <div v-if="editorOpen && canEditCurrent" class="inline-editor">
          <div class="editor-head">
            <span class="editor-title">{{ isNew ? '新增' : '编辑' }}{{ currentTabMeta.label }}</span>
            <span class="editor-hint">{{ currentTabMeta.hint }}</span>
          </div>
          <div class="editor-fields">
            <el-input
              v-model="form.key"
              size="small"
              :disabled="!isNew"
              class="mono-input"
              placeholder="编码键"
              style="width: 180px"
            />
            <el-input
              v-model="form.name"
              size="small"
              maxlength="128"
              placeholder="标准中文名称"
              style="flex: 1; min-width: 200px"
            />
            <el-switch v-model="form.enabled" active-text="启用" inactive-text="停用" />
            <div class="editor-actions">
              <el-button size="small" @click="editorOpen = false">取消</el-button>
              <el-button size="small" type="primary" :loading="saving" @click="saveEntry">保存</el-button>
            </div>
          </div>
          <div v-if="formError" class="editor-err">{{ formError }}</div>
        </div>
      </Transition>

      <div class="toolbar">
        <div class="tool-left">
          <el-input v-model="keyword" size="small" clearable placeholder="搜索编码或名称..." style="width: 220px" />
          <el-select
            v-if="activeKind === 'subtype' || activeKind === 'indicator'"
            v-model="categoryFilter"
            size="small"
            clearable
            placeholder="按灾害大类筛选"
            style="width: 170px"
          >
            <el-option
              v-for="c in dicts.map.class"
              :key="c.code"
              :label="`${c.code} · ${c.name}`"
              :value="c.code"
            />
          </el-select>
        </div>
        <div class="tool-right">
          <span>{{ currentTabMeta.hint }}</span>
          <span class="count-tag">共 <strong class="mono">{{ filteredEntries.length }}</strong> 条</span>
        </div>
      </div>

      <div class="table-stage" :class="{ 'is-refreshing': loading }">
        <el-table :data="filteredEntries" empty-text="暂无匹配字典条目">
          <el-table-column prop="code" label="标准编码" width="160">
            <template #default="{ row }">
              <span class="code-cell mono">{{ row.code }}</span>
            </template>
          </el-table-column>
          <el-table-column prop="name" label="标准中文名称" min-width="260" />
          <el-table-column label="启用状态" width="120">
            <template #default="{ row }">
              <span class="ttl-plain" :class="row.enabled ? 'valid' : 'disabled-dot'">
                {{ row.enabled ? '已启用' : '已停用' }}
              </span>
            </template>
          </el-table-column>
          <el-table-column v-if="canEditCurrent" label="维护操作" width="140" align="right">
            <template #default="{ row }">
              <el-button link type="primary" size="small" @click="openEdit(row)">编辑</el-button>
              <el-button
                link
                :type="row.enabled ? 'warning' : 'success'"
                size="small"
                @click="toggleEnabled(row)"
              >
                {{ row.enabled ? '停用' : '启用' }}
              </el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </section>

    <!-- Live 36-digit Verifier Panel -->
    <section class="carto-panel verifier-panel">
      <div class="panel-header-strip">
        <span class="panel-heading">四段式统一编码实时校验</span>
        <span
          v-if="verifierState"
          class="status-chip"
          :class="verifierState.ok ? 'ok' : 'danger'"
        >
          {{ verifierState.message }}
        </span>
      </div>
      <div class="verifier-body">
        <el-input
          v-model="testCode"
          size="small"
          maxlength="36"
          clearable
          class="mono-input"
          placeholder="粘贴任意 36 位统一编码，核对当前字典命中状态..."
        />
        <CodeAnatomyBar
          :code="testCode"
          layout="strip"
          :meanings="verifierState?.meanings ?? null"
          :error-field="verifierState?.errorField ?? null"
          :error-segments="verifierState?.errorSegments ?? []"
        />
      </div>
    </section>
  </div>
</template>

<style scoped>
.dict-console {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.head-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.head-right {
  display: flex;
  gap: 8px;
}

.tabs-bar {
  padding: 2px 16px 0;
  background: var(--bg-surface);
}

.inline-editor {
  padding: 12px 16px;
  background: #f8fafc;
  border-top: 1px solid var(--border-divider);
  border-bottom: 1px solid var(--border-panel);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.editor-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.editor-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
}

.editor-hint {
  font-size: 12px;
  color: var(--text-muted);
}

.editor-fields {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.editor-actions {
  display: flex;
  gap: 6px;
}

.editor-err {
  font-size: 12px;
  color: var(--signal-danger);
  font-weight: 500;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--border-divider);
}

.tool-left {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.tool-right {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12px;
  color: var(--text-muted);
}

.count-tag {
  color: var(--text-secondary);
}

.count-tag strong {
  color: var(--text-primary);
}

.table-stage {
  min-height: 240px;
  transition: opacity var(--dur-fast) var(--ease-smooth);
}

.code-cell {
  display: inline-block;
  padding: 2px 8px;
  border-radius: var(--radius-xs);
  background: var(--bg-code-well);
  border: 1px solid var(--border-divider);
  color: var(--text-primary);
  font-size: 12px;
  font-weight: 600;
}

.disabled-dot {
  color: var(--text-muted);
}

.disabled-dot::before {
  background: #94a3b8;
}

.verifier-body {
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
</style>
