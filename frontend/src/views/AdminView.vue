<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { mshdApi } from '../api/mshd'
import { useAuthStore } from '../stores/auth'
import { ALL_ROLES, ROLE_META, type Account, type ApiError, type Role } from '../types/mshd'

const auth = useAuthStore()

const carriers = [
  { code: '0', name: '文字', spec: 'TEXT' },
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
const savingCarrier = ref<string | null>(null)
const cleaning = ref(false)
const lastCleanupCount = ref<number | null>(null)
const loadingUsers = ref(false)
const users = ref<Account[]>([])

async function loadAll() {
  loadingUsers.value = true
  try {
    const [policies, userList] = await Promise.all([
      Promise.all(carriers.map((c) => mshdApi.getRetention(c.code))),
      mshdApi.listUsers(),
    ])
    carriers.forEach((c, idx) => {
      retentionDays[c.code] = policies[idx].days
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
    ElMessage.success(`载体 ${carrierCode} 保留期已更新为 ${days} 天`)
  } catch (err) {
    ElMessage.error((err as ApiError).message || '保存失败')
  } finally {
    savingCarrier.value = null
  }
}

async function runCleanup() {
  try {
    await ElMessageBox.confirm(
      '将按服务端当前时刻分批删除到期灾情及级联附件（每批最多 100 条），是否立即执行？',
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
    ElMessage.success(`清理完成，删除 ${res.deleted} 条过期记录`)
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
      `确认将账户 ${account.username} 的角色改为 ${nextRole}（${ROLE_META[nextRole].label}）？变更后旧会话立即失效。`,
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
    ElMessage.success(`已更新 ${updated.username} → ${updated.role}`)
  } catch (err) {
    ElMessage.error((err as ApiError).message || '角色更新失败')
  }
}

onMounted(loadAll)
</script>

<template>
  <div class="admin-console">
    <!-- Section 1: Retention Policy Matrix -->
    <section class="carto-panel-strong">
      <div class="panel-header-strip">
        <div class="head-left">
          <span class="kicker">RETENTION POLICY // BY CARRIER</span>
          <span class="head-note">expiresAt = receivedAt + days（1–36500 天，仅对新记录生效）</span>
        </div>
        <el-button size="small" @click="loadAll">刷新配置</el-button>
      </div>

      <div class="retention-matrix">
        <div v-for="c in carriers" :key="c.code" class="ret-cell">
          <div class="ret-top">
            <span class="ret-tag mono">CARRIER {{ c.code }}</span>
            <span class="ret-spec mono">{{ c.spec }}</span>
          </div>
          <div class="ret-name">{{ c.name }}</div>
          <div class="ret-input-row">
            <el-input-number
              v-model="retentionDays[c.code]"
              :min="1"
              :max="36500"
              :step="1"
              controls-position="right"
              size="small"
              style="width: 112px"
            />
            <span class="ret-unit mono">DAYS</span>
          </div>
          <el-button
            size="small"
            type="primary"
            plain
            :loading="savingCarrier === c.code"
            class="ret-btn"
            @click="saveRetention(c.code)"
          >
            保存策略
          </el-button>
        </div>
      </div>
    </section>

    <!-- Section 2: Manual Expired Cleanup (Signal Action) -->
    <section class="carto-panel cleanup-panel">
      <div class="cleanup-left">
        <div class="cleanup-head">
          <span class="kicker">RETENTION CLEANUP // BATCH=100</span>
          <span v-if="lastCleanupCount !== null" class="status-chip ok mono">
            DELETED={{ lastCleanupCount }}
          </span>
        </div>
        <p class="cleanup-desc">
          定时任务每小时自动淘汰过期数据；点击右侧按钮立即按服务端当前时刻执行分批删除与级联附件清理。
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
          <span class="kicker">ACCOUNTS & ROLES // SESSION VERSIONING</span>
          <span class="head-note">变更角色将使该账户当前会话立即失效；管理员不可修改自身角色</span>
        </div>
        <span class="mono count-readout">USERS={{ users.length }}</span>
      </div>

      <el-table :data="users" v-loading="loadingUsers">
        <el-table-column prop="id" label="ID" width="72">
          <template #default="{ row }">
            <span class="mono">#{{ row.id }}</span>
          </template>
        </el-table-column>

        <el-table-column prop="username" label="账户名" min-width="160">
          <template #default="{ row }">
            <span class="mono uname">{{ row.username }}</span>
            <span v-if="row.username === auth.username" class="self-tag mono">SELF</span>
          </template>
        </el-table-column>

        <el-table-column label="角色分配" min-width="230">
          <template #default="{ row }">
            <el-select
              :model-value="row.role"
              :disabled="row.username === auth.username"
              size="small"
              style="width: 210px"
              @update:model-value="(val: Role) => handleRoleChange(row, val)"
            >
              <el-option
                v-for="r in ALL_ROLES"
                :key="r"
                :label="`${r} · ${ROLE_META[r].label}`"
                :value="r"
              />
            </el-select>
          </template>
        </el-table-column>

        <el-table-column label="权限范围" min-width="240">
          <template #default="{ row }">
            <span class="perm-text">{{ ROLE_META[row.role as Role]?.description }}</span>
          </template>
        </el-table-column>

        <el-table-column label="账户状态" width="110">
          <template #default="{ row }">
            <span class="status-chip" :class="row.enabled ? 'ok' : 'muted'">
              {{ row.enabled ? '启用' : '禁用' }}
            </span>
          </template>
        </el-table-column>
      </el-table>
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

.head-note {
  font-size: 12px;
  color: var(--text-muted);
}

.retention-matrix {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
}

.ret-cell {
  padding: 14px;
  border-right: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: var(--bg-surface);
}

.ret-cell:last-child {
  border-right: 0;
}

.ret-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.ret-tag {
  font-size: 10.5px;
  font-weight: 700;
  color: var(--seg-carrier-text);
  background: var(--seg-carrier-bg);
  border: 1px solid var(--seg-carrier-border);
  padding: 1px 5px;
  border-radius: 2px;
}

.ret-spec {
  font-size: 10.5px;
  color: var(--text-muted);
}

.ret-name {
  font-size: 15px;
  font-weight: 700;
  color: var(--text-primary);
}

.ret-input-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.ret-unit {
  font-size: 11px;
  color: var(--text-muted);
  font-weight: 600;
}

.ret-btn {
  width: 100%;
}

/* Cleanup Bar */
.cleanup-panel {
  padding: 14px 16px;
  border-left: 3px solid var(--signal-danger);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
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

.count-readout {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-secondary);
}

.uname {
  font-weight: 600;
  color: var(--text-primary);
}

.self-tag {
  margin-left: 6px;
  padding: 1px 5px;
  border: 1px solid var(--brand-primary);
  border-radius: 2px;
  background: var(--brand-primary-soft);
  color: var(--brand-primary);
  font-size: 10px;
  font-weight: 700;
}

.perm-text {
  font-size: 12.5px;
  color: var(--text-secondary);
}

@media (max-width: 1180px) {
  .retention-matrix {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .ret-cell {
    border-bottom: 1px solid var(--border-subtle);
  }
}

@media (max-width: 720px) {
  .retention-matrix {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 480px) {
  .retention-matrix {
    grid-template-columns: minmax(0, 1fr);
  }

  .ret-cell {
    border-right: 0;
  }
}
</style>
