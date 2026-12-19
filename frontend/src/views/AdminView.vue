<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { mshdApi } from '../api/mshd'
import { useAuthStore } from '../stores/auth'
import { ALL_ROLES, ROLE_META, type Account, type ApiError, type Role } from '../types/mshd'

const auth = useAuthStore()

const carriers = [
  { code: '0', name: '文字', spec: '纯文本' },
  { code: '1', name: '图像', spec: 'PNG / JPEG' },
  { code: '2', name: '音频', spec: 'MP3' },
  { code: '3', name: '视频', spec: 'MP4' },
  { code: '4', name: '其他', spec: 'PDF' },
]

const retentionDays = reactive<Record<string, number>>({
  '0': 30,
  '1': 30,
  '2': 30,
  '3': 30,
  '4': 30,
})
const originalDays = reactive<Record<string, number>>({
  '0': 30,
  '1': 30,
  '2': 30,
  '3': 30,
  '4': 30,
})

const savingCarrier = ref<string | null>(null)
const cleaning = ref(false)
const lastCleanupCount = ref<number | null>(null)
const loadingUsers = ref(false)
const users = ref<Account[]>([])

function isDirty(carrierCode: string): boolean {
  return Number(retentionDays[carrierCode]) !== Number(originalDays[carrierCode])
}

async function loadAll() {
  loadingUsers.value = true
  try {
    const [policies, userList] = await Promise.all([
      Promise.all(carriers.map((c) => mshdApi.getRetention(c.code))),
      mshdApi.listUsers(),
    ])
    carriers.forEach((c, idx) => {
      retentionDays[c.code] = policies[idx].days
      originalDays[c.code] = policies[idx].days
    })
    users.value = userList
  } catch (err) {
    ElMessage.error((err as ApiError).message || '系统配置加载失败')
  } finally {
    loadingUsers.value = false
  }
}

async function saveRetention(carrierCode: string) {
  const days = Number(retentionDays[carrierCode])
  if (!Number.isInteger(days) || days < 1 || days > 36500) {
    ElMessage.warning('保留天数应为 1 至 36500 的正整数')
    return
  }
  savingCarrier.value = carrierCode
  try {
    await mshdApi.setRetention(carrierCode, days)
    originalDays[carrierCode] = days
    const label = carriers.find((c) => c.code === carrierCode)?.name || carrierCode
    ElMessage.success(`${label}载体保留期已更新为 ${days} 天`)
  } catch (err) {
    ElMessage.error((err as ApiError).message || '保存失败')
  } finally {
    savingCarrier.value = null
  }
}

async function runCleanup() {
  try {
    await ElMessageBox.confirm(
      '将按服务端当前时刻分批删除已到期的灾情记录及其附件（每批最多 100 条），是否立即执行？',
      '确认执行过期清理',
      {
        confirmButtonText: '确认清理',
        cancelButtonText: '取消',
        type: 'warning',
      },
    )
  } catch {
    return
  }

  cleaning.value = true
  try {
    const res = await mshdApi.cleanup()
    lastCleanupCount.value = res.deleted
    ElMessage.success(`清理完成，已删除 ${res.deleted} 条过期记录`)
  } catch (err) {
    ElMessage.error((err as ApiError).message || '清理失败')
  } finally {
    cleaning.value = false
  }
}

async function handleRoleChange(account: Account, nextRole: Role) {
  if (nextRole === account.role) return
  try {
    await ElMessageBox.confirm(
      `确认将账户“${account.username}”的角色调整为“${ROLE_META[nextRole].label}”？变更后该账户的旧会话将立即失效。`,
      '变更账户角色',
      {
        confirmButtonText: '确认变更',
        cancelButtonText: '取消',
        type: 'warning',
      },
    )
  } catch {
    return
  }

  try {
    const updated = await mshdApi.changeUserRole(account.id, nextRole, auth.username)
    const idx = users.value.findIndex((u) => u.id === account.id)
    if (idx >= 0) users.value[idx] = updated
    ElMessage.success(`已将 ${updated.username} 更新为${ROLE_META[updated.role].label}`)
  } catch (err) {
    ElMessage.error((err as ApiError).message || '角色更新失败')
  }
}

onMounted(loadAll)
</script>

<template>
  <div class="admin-console">
    <!-- Section 1: Compact Single-Row Retention Policy Matrix -->
    <section class="carto-panel">
      <div class="panel-header-strip">
        <div class="head-left">
          <span class="panel-heading">载体数据保留期</span>
          <span class="panel-subnote">到期时间 = 接收时间 + 保留天数（1–36,500 天，调整仅对新记录生效）</span>
        </div>
        <el-button size="small" @click="loadAll">刷新配置</el-button>
      </div>

      <div class="retention-matrix">
        <div v-for="c in carriers" :key="c.code" class="ret-cell" :class="{ dirty: isDirty(c.code) }">
          <div class="ret-top">
            <span class="ret-name">{{ c.name }} <small class="mono">({{ c.code }})</small></span>
            <span class="ret-spec">{{ c.spec }}</span>
          </div>

          <div class="ret-inline">
            <el-input-number
              v-model="retentionDays[c.code]"
              :min="1"
              :max="36500"
              :step="1"
              controls-position="right"
              size="small"
              class="ret-num"
            />
            <span class="ret-unit">天</span>
            <el-button
              size="small"
              :type="isDirty(c.code) ? 'primary' : 'default'"
              :plain="!isDirty(c.code)"
              :disabled="!isDirty(c.code)"
              :loading="savingCarrier === c.code"
              class="ret-save-btn"
              @click="saveRetention(c.code)"
            >
              保存
            </el-button>
          </div>
        </div>
      </div>
    </section>

    <!-- Section 2: Manual Expired Cleanup -->
    <section class="carto-panel cleanup-panel">
      <div class="cleanup-left">
        <div class="cleanup-head">
          <span class="panel-heading">过期数据手动清理</span>
          <span v-if="lastCleanupCount !== null" class="status-chip ok">
            上次已清理 <span class="mono">{{ lastCleanupCount }}</span> 条
          </span>
        </div>
        <p class="cleanup-desc">
          系统每小时自动分批（每批最多 100 条）淘汰过期记录与级联附件；点击右侧按钮可按当前时刻立即执行一次清理。
        </p>
      </div>
      <el-button type="danger" plain size="small" :loading="cleaning" @click="runCleanup">
        立即执行过期清理
      </el-button>
    </section>

    <!-- Section 3: Account & Role Management -->
    <section class="carto-panel users-panel">
      <div class="panel-header-strip">
        <div class="head-left">
          <span class="panel-heading">用户账户与角色授权</span>
          <span class="panel-subnote">变更角色将立即使旧会话失效；管理员不能更改自身角色</span>
        </div>
        <span class="panel-subnote">共 <strong class="mono">{{ users.length }}</strong> 个账户</span>
      </div>

      <div class="table-stage" :class="{ 'is-refreshing': loadingUsers }">
        <el-table :data="users">
          <el-table-column prop="id" label="编号" width="76">
            <template #default="{ row }">
              <span class="mono">{{ row.id }}</span>
            </template>
          </el-table-column>

          <el-table-column prop="username" label="账户名" min-width="160">
            <template #default="{ row }">
              <span class="mono uname">{{ row.username }}</span>
              <span v-if="row.username === auth.username" class="self-tag">当前</span>
            </template>
          </el-table-column>

          <el-table-column label="角色分配" min-width="200">
            <template #default="{ row }">
              <el-select
                :model-value="row.role"
                :disabled="row.username === auth.username"
                size="small"
                style="width: 176px"
                @update:model-value="(val: Role) => handleRoleChange(row, val)"
              >
                <el-option
                  v-for="r in ALL_ROLES"
                  :key="r"
                  :label="ROLE_META[r].label"
                  :value="r"
                />
              </el-select>
            </template>
          </el-table-column>

          <el-table-column label="权限说明" min-width="250">
            <template #default="{ row }">
              <span class="perm-text">{{ ROLE_META[row.role as Role]?.description }}</span>
            </template>
          </el-table-column>

          <el-table-column label="账户状态" width="108">
            <template #default="{ row }">
              <span class="ttl-plain" :class="row.enabled ? 'valid' : 'disabled-dot'">
                {{ row.enabled ? '正常' : '禁用' }}
              </span>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </section>
  </div>
</template>

<style scoped>
.admin-console {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.head-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
}

.retention-matrix {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
}

.ret-cell {
  padding: 13px 14px;
  border-right: 1px solid var(--border-divider);
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: var(--bg-surface);
  transition: background-color var(--dur-fast) var(--ease-smooth);
}

.ret-cell.dirty {
  background: #f8fbfe;
}

.ret-cell:last-child {
  border-right: 0;
}

.ret-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
}

.ret-name {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
}

.ret-name small {
  font-size: 11.5px;
  font-weight: 500;
  color: var(--text-muted);
}

.ret-spec {
  font-size: 11px;
  color: var(--text-muted);
}

.ret-inline {
  display: flex;
  align-items: center;
  gap: 6px;
}

.ret-num {
  flex: 1;
  min-width: 82px;
  max-width: 112px;
}

.ret-unit {
  font-size: 12px;
  color: var(--text-secondary);
  flex-shrink: 0;
}

.ret-save-btn {
  flex-shrink: 0;
  padding-left: 10px;
  padding-right: 10px;
}

.ret-save-btn.is-disabled {
  color: var(--text-muted) !important;
  border-color: var(--border-divider) !important;
  background: var(--bg-panel-muted) !important;
}

/* Cleanup Bar with natural inset left indicator */
.cleanup-panel {
  position: relative;
  padding: 15px 18px 15px 22px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.cleanup-panel::before {
  content: '';
  position: absolute;
  top: 12px;
  bottom: 12px;
  left: 0;
  width: 4px;
  border-radius: 0 4px 4px 0;
  background: var(--signal-danger);
}

.cleanup-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.cleanup-desc {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--text-secondary);
}

.table-stage {
  transition: opacity var(--dur-fast) var(--ease-smooth);
}

.uname {
  font-weight: 600;
  color: var(--text-primary);
}

.self-tag {
  margin-left: 6px;
  padding: 1px 7px;
  border: 1px solid #b6c8dc;
  border-radius: var(--radius-xs);
  background: var(--brand-primary-soft);
  color: var(--brand-primary);
  font-size: 11px;
  font-weight: 500;
}

.perm-text {
  font-size: 12.5px;
  color: var(--text-secondary);
}

.disabled-dot {
  color: var(--text-muted);
}

.disabled-dot::before {
  background: #94a3b8;
}

@media (max-width: 1120px) {
  .retention-matrix {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .ret-cell {
    border-bottom: 1px solid var(--border-divider);
  }
}

@media (max-width: 780px) {
  .retention-matrix {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 520px) {
  .retention-matrix {
    grid-template-columns: minmax(0, 1fr);
  }

  .ret-cell {
    border-right: 0;
  }
}
</style>
