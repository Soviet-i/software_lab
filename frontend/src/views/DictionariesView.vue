<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import CodeRibbon from '../components/CodeRibbon.vue'
import { mshdApi } from '../api/mshd'
import { useAuthStore } from '../stores/auth'
import { useDictionaryStore } from '../stores/dictionaries'
import type { ApiError, DictionaryEntry, DictionaryKind } from '../types/mshd'
import { SAMPLE_QINGHAI_CODE, parseCode, validateRegionPrefix } from '../utils/code'

const auth = useAuthStore()
const dicts = useDictionaryStore()

const activeKind = ref<DictionaryKind>('region')
const categoryFilter = ref<string>('')
const keyword = ref('')
const loading = ref(false)
const testCode = ref(SAMPLE_QINGHAI_CODE)

const tabs: Array<{ kind: DictionaryKind; label: string; editable: boolean; hint: string }> = [
  { kind: 'region', label: '行政区划', editable: true, hint: '前缀长度 2、4、6、9 或 12 位数字' },
  { kind: 'source', label: '报送来源', editable: true, hint: '3 位数字（1位大类 + 2位子类）' },
  { kind: 'carrier', label: '载体类型', editable: false, hint: '系统固定 5 种载体' },
  { kind: 'class', label: '灾害大类', editable: false, hint: '系统固定 5 大类' },
  { kind: 'subtype', label: '灾害子类', editable: false, hint: '按大类区分（大类 + 2位子类）' },
  { kind: 'indicator', label: '灾情指标', editable: true, hint: '4 位数字（1位大类 + 3位指标码）' },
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

watch(activeKind, () => {
  categoryFilter.value = ''
  keyword.value = ''
})

// Modal for add/edit
const dialogOpen = ref(false)
const isNew = ref(true)
const saving = ref(false)
const form = reactive({
  key: '',
  name: '',
  enabled: true,
})
const formError = ref('')

function openCreate() {
  isNew.value = true
  form.key = ''
  form.name = ''
  form.enabled = true
  formError.value = ''
  dialogOpen.value = true
}

function openEdit(entry: DictionaryEntry) {
  isNew.value = false
  form.key = entry.code
  form.name = entry.name
  form.enabled = entry.enabled
  formError.value = ''
  dialogOpen.value = true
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
    formError.value = '指标键必须为 4 位数字（1位大类 + 3位指标码）'
    return
  }

  saving.value = true
  try {
    await mshdApi.saveDictionary(activeKind.value, key, { name, enabled: form.enabled })
    await dicts.loadKind(activeKind.value)
    ElMessage.success(isNew.value ? '已新增字典条目' : '已更新字典条目')
    dialogOpen.value = false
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
    ElMessage.success(`${entry.name} 已${entry.enabled ? '停用' : '启用'}`)
  } catch (err) {
    ElMessage.error((err as ApiError).message || '状态更新失败')
  }
}

// Live code verifier strip
const verifiedCode = computed(() => {
  const raw = testCode.value.trim()
  if (!raw) return null
  const parsed = parseCode(raw)
  if (!parsed.ok) return { ok: false as const, message: parsed.error.errorMessage }
  const d = parsed.data
  return {
    ok: true as const,
    text: `${dicts.resolveRegion(d.regionCode)} · ${d.occurredAtDisplay} · ${dicts.resolveLabel('source', d.sourceCode) || d.sourceCode} · ${dicts.resolveLabel('carrier', d.carrierCode) || d.carrierCode} · ${dicts.resolveLabel('class', d.categoryCode) || d.categoryCode}/${dicts.resolveLabel('subtype', d.fullSubtypeCode) || d.fullSubtypeCode}/${dicts.resolveLabel('indicator', d.fullIndicatorCode) || d.fullIndicatorCode}`,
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
  <div class="dict-page">
    <div class="page-header">
      <div>
        <h1 class="page-title">编码字典</h1>
        <p class="page-subtitle">
          {{ auth.canEditDict ? '编码管理员可新增、编辑与启停地区、来源和灾情指标；已引用编码仅停用不删除。' : '查看系统六类标准码表与启用状态（当前角色为只读模式）。' }}
        </p>
      </div>
      <div class="header-actions">
        <el-button @click="reloadCurrent">刷新</el-button>
        <el-button v-if="canEditCurrent" type="primary" @click="openCreate">
          新增{{ currentTabMeta.label }}
        </el-button>
      </div>
    </div>

    <!-- Main Dictionary Panel -->
    <section class="surface-card dict-card">
      <el-tabs v-model="activeKind" class="dict-tabs">
        <el-tab-pane v-for="tab in tabs" :key="tab.kind" :name="tab.kind" :label="tab.label" />
      </el-tabs>

      <div class="toolbar">
        <div class="toolbar-left">
          <el-input
            v-model="keyword"
            clearable
            placeholder="搜索编码或名称…"
            style="width: 240px"
          />
          <el-select
            v-if="activeKind === 'subtype' || activeKind === 'indicator'"
            v-model="categoryFilter"
            clearable
            placeholder="按灾害大类筛选"
            style="width: 180px"
          >
            <el-option
              v-for="c in dicts.map.class"
              :key="c.code"
              :label="`${c.code} · ${c.name}`"
              :value="c.code"
            />
          </el-select>
        </div>
        <div class="toolbar-right">
          <span class="meta-hint">{{ currentTabMeta.hint }}</span>
          <span class="edit-pill" :class="currentTabMeta.editable && auth.canEditDict ? 'editable' : 'readonly'">
            {{ currentTabMeta.editable && auth.canEditDict ? '可维护' : '只读' }}
          </span>
        </div>
      </div>

      <el-table :data="filteredEntries" v-loading="loading" stripe empty-text="暂无匹配条目">
        <el-table-column prop="code" label="编码" width="160">
          <template #default="{ row }">
            <span class="mono code-badge">{{ row.code }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="name" label="标准名称" min-width="260" />
        <el-table-column label="状态" width="110">
          <template #default="{ row }">
            <span class="status-dot" :class="row.enabled ? 'on' : 'off'">
              {{ row.enabled ? '已启用' : '已停用' }}
            </span>
          </template>
        </el-table-column>
        <el-table-column v-if="canEditCurrent" label="操作" width="150" align="right">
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
    </section>

    <!-- Live 36-digit Code Decoder Tester -->
    <section class="surface-card tester-card">
      <div class="tester-head">
        <span class="section-label">编码实时解码测试</span>
        <span class="tester-sub">使用当前已加载字典校验任意 36 位统一编码</span>
      </div>
      <div class="tester-row">
        <el-input
          v-model="testCode"
          maxlength="36"
          clearable
          class="mono-input"
          placeholder="输入 36 位编码…"
        />
      </div>
      <div v-if="verifiedCode" class="tester-result" :class="verifiedCode.ok ? 'ok' : 'bad'">
        <CodeRibbon v-if="verifiedCode.ok" :code="testCode.trim()" compact :copyable="false" />
        <p class="tester-text">
          {{ verifiedCode.ok ? verifiedCode.text : verifiedCode.message }}
        </p>
      </div>
    </section>

    <!-- Add / Edit Dialog -->
    <el-dialog
      v-model="dialogOpen"
      :title="`${isNew ? '新增' : '编辑'}${currentTabMeta.label}`"
      width="440px"
    >
      <el-form label-position="top" @submit.prevent="saveEntry">
        <el-form-item label="编码键">
          <el-input
            v-model="form.key"
            :disabled="!isNew"
            class="mono-input"
            :placeholder="currentTabMeta.hint"
          />
        </el-form-item>
        <el-form-item label="标准名称">
          <el-input v-model="form.name" maxlength="128" placeholder="请输入中文名称" />
        </el-form-item>
        <el-form-item label="启用状态">
          <el-switch v-model="form.enabled" active-text="启用" inactive-text="停用" />
        </el-form-item>
        <el-alert v-if="formError" :title="formError" type="error" :closable="false" show-icon />
      </el-form>
      <template #footer>
        <el-button @click="dialogOpen = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveEntry">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.dict-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.header-actions {
  display: flex;
  gap: 10px;
}

.dict-card {
  overflow: hidden;
}

.dict-tabs {
  padding: 6px 20px 0;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 6px 20px 14px;
}

.toolbar-left {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.toolbar-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.meta-hint {
  font-size: 12px;
  color: var(--ink-muted);
}

.edit-pill {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
}

.edit-pill.editable {
  background: var(--accent-primary-soft);
  color: var(--accent-primary);
}

.edit-pill.readonly {
  background: var(--bg-subtle);
  color: var(--ink-secondary);
}

.code-badge {
  display: inline-block;
  padding: 2px 7px;
  border-radius: 4px;
  background: #f3f1ec;
  color: var(--ink-primary);
  font-size: 12.5px;
  font-weight: 600;
}

.status-dot {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 500;
}

.status-dot::before {
  content: '';
  width: 6px;
  height: 6px;
  border-radius: 50%;
}

.status-dot.on {
  color: var(--accent-emerald);
}

.status-dot.on::before {
  background: var(--accent-emerald);
}

.status-dot.off {
  color: var(--ink-muted);
}

.status-dot.off::before {
  background: var(--border-strong);
}

.tester-card {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.tester-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.tester-sub {
  font-size: 12px;
  color: var(--ink-muted);
}

.tester-result {
  padding: 12px 14px;
  border-radius: var(--radius-md);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.tester-result.ok {
  background: #faf9f5;
  border: 1px solid var(--border-hairline);
}

.tester-result.bad {
  background: var(--accent-signal-soft);
  border: 1px solid rgba(200, 75, 49, 0.25);
}

.tester-text {
  font-size: 13px;
  color: var(--ink-primary);
  line-height: 1.5;
}

.tester-result.bad .tester-text {
  color: var(--accent-signal);
  font-weight: 500;
}
</style>
