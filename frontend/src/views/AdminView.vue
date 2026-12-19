<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { mshdApi } from '../api/mshd'
import { useAuthStore } from '../stores/auth'
import { ALL_ROLES, ROLE_META, type Account, type ApiError, type Role } from '../types/mshd'

const auth = useAuthStore()

const carriers = [
  { code: '0', name: '文字', ext: '纯文本指标' },
  { code: '1', name: '图像', ext: 'PNG / JPEG' },
  { code: '2', name: '音频', ext: 'MP3' },
  { code: '3', name: '视频', ext: 'MP4' },
  { code: '4', name: '其他', ext: 'PDF' },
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
    ElMessage.error((err as ApiError).message || '管理配置加载失败')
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
    ElMessage.success(`载体 ${carrierCode} 的保留期已更新为 ${days} 天（仅对新记录生效）`)
  } catch (err) {
    ElMessage.error((err as ApiError).message || '保存保留期失败')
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
        confirmButtonText: '立即清理',
        cancelButtonText: '取消',
        type: 'warning',
      },
    )
  } catch {
    return
  }

  cleaning.value = true
  try {
    const result = await mshdApi.cleanup()
    lastCleanupCount.value = result.deleted
    ElMessage.success(`清理完成，本次删除 ${result.deleted} 条过期记录`)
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
      `确认将账户“${account.username}”的角色调整为“${ROLE_META[nextRole].label}”？调整后该账户的旧会话将立即失效。`,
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
    ElMessage.success(`已将 ${updated.username} 角色更新为 ${ROLE_META[updated.role].label}`)
  } catch (err) {
    ElMessage.error((err as ApiError).message || '角色更新失败')
  }
}

onMounted(loadAll)
</script>

<template>
  <div class="admin-page">
    <div class="page-header">
      <div>
        <h1 class="page-title">系统管理</h1>
        <p class="page-subtitle">配置各载体数据保留期、手动执行过期淘汰以及分配账户角色权限。</p>
      </div>
      <el-button @click="loadAll">刷新配置</el-button>
    </div>

    <!-- Section 1: Retention Policy -->
    <section class="surface-card admin-section">
      <div class="section-head">
        <div>
          <h2 class="section-title">载体保留期配置</h2>
          <p class="section-desc">到期时间 = 服务端接收时间 + 对应载体保留天数。修改仅影响新入库记录。</p>
        </div>
        <span class="range-tag mono">1 – 36,500 天</span>
      </div>

      <div class="retention-grid">
        <div v-for="c in carriers" :key="c.code" class="retention-card">
          <div class="ret-head">
            <span class="ret-code mono">载体 {{ c.code }}</span>
            <span class="ret-ext">{{ c.ext }}</span>
          </div>
          <div class="ret-name">{{ c.name }}</div>
          <div class="ret-control">
            <el-input-number
              v-model="retentionDays[c.code]"
              :min="1"
              :max="36500"
              :step="1"
              controls-position="right"
              size="small"
              style="width: 112px"
            />
            <span class="ret-unit">天</span>
          </div>
          <el-button
            size="small"
            type="primary"
            plain
            :loading="savingCarrier === c.code"
            class="ret-save"
            @click="saveRetention(c.code)"
          >
            保存配置
          </el-button>
        </div>
      </div>
    </section>

    <!-- Section 2: Manual Cleanup -->
    <section class="surface-card admin-section cleanup-bar">
      <div>
        <h2 class="section-title">过期数据手动清理</h2>
        <p class="section-desc">
          定时任务每小时自动执行一次；点击右侧按钮可按服务端当前时刻立即分批淘汰过期灾情与级联附件。
        </p>
        <p v-if="lastCleanupCount !== null" class="cleanup-result">
          最近一次手动清理已删除 <strong class="tabular-nums">{{ lastCleanupCount }}</strong> 条记录。
        </p>
      </div>
      <el-button type="danger" plain :loading="cleaning" @click="runCleanup">
        立即执行过期清理
      </el-button>
    </section>

    <!-- Section 3: Account Role Management -->
    <section class="surface-card admin-section">
      <div class="section-head">
        <div>
          <h2 class="section-title">用户账户与角色权限</h2>
          <p class="section-desc">变更角色会递增权限版本并立即使旧会话失效；管理员不能修改自身角色。</p>
        </div>
      </div>

      <el-table :data="users" v-loading="loadingUsers" stripe>
        <el-table-column prop="id" label="ID" width="76">
          <template #default="{ row }">
            <span class="mono">{{ row.id }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="username" label="用户名" min-width="150">
          <template #default="{ row }">
            <span class="user-name">{{ row.username }}</span>
            <span v-if="row.username === auth.username" class="self-tag">当前账户</span>
          </template>
        </el-table-column>
        <el-table-column label="当前角色" min-width="220">
          <template #default="{ row }">
            <el-select
              :model-value="row.role"
              :disabled="row.username === auth.username"
              size="small"
              style="width: 190px"
              @update:model-value="(val: Role) => handleRoleChange(row, val)"
            >
              <el-option
                v-for="r in ALL_ROLES"
                :key="r"
                :label="`${ROLE_META[r].label} (${r})`"
                :value="r"
              />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column label="权限说明" min-width="220">
          <template #default="{ row }">
            <span class="perm-desc">{{ ROLE_META[row.role as Role]?.description }}</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <span class="state-pill" :class="row.enabled ? 'on' : 'off'">
              {{ row.enabled ? '正常' : '禁用' }}
            </span>
          </template>
        </el-table-column>
      </el-table>
    </section>
  </div>
</template>

<style scoped>
.admin-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.admin-section {
  padding: 20px 22px;
}

.section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 16px;
}

.section-title {
  font-size: 16px;
  font-weight: 650;
  color: var(--ink-primary);
}

.section-desc {
  margin-top: 3px;
  font-size: 13px;
  color: var(--ink-muted);
}

.range-tag {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--bg-subtle);
  color: var(--ink-secondary);
  font-size: 11.5px;
}

.retention-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
}

.retention-card {
  padding: 14px;
  background: #faf9f5;
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-md);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ret-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.ret-code {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--seg-carrier);
}

.ret-ext {
  font-size: 11px;
  color: var(--ink-muted);
}

.ret-name {
  font-size: 16px;
  font-weight: 650;
  color: var(--ink-primary);
}

.ret-control {
  display: flex;
  align-items: center;
  gap: 6px;
}

.ret-unit {
  font-size: 12.5px;
  color: var(--ink-secondary);
}

.ret-save {
  width: 100%;
}

.cleanup-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.cleanup-result {
  margin-top: 6px;
  font-size: 12.5px;
  color: var(--accent-emerald);
}

.user-name {
  font-weight: 600;
  color: var(--ink-primary);
}

.self-tag {
  margin-left: 8px;
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--accent-primary-soft);
  color: var(--accent-primary);
  font-size: 11px;
  font-weight: 600;
}

.perm-desc {
  font-size: 12.5px;
  color: var(--ink-secondary);
}

.state-pill {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
}

.state-pill.on {
  background: var(--accent-emerald-soft);
  color: var(--accent-emerald);
}

.state-pill.off {
  background: var(--bg-subtle);
  color: var(--ink-muted);
}

@media (max-width: 1180px) {
  .retention-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  .retention-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 480px) {
  .retention-grid {
    grid-template-columns: 1fr;
  }
}
</style>
