<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import RecordInspectorPane from '../components/RecordInspectorPane.vue'
import { mshdApi } from '../api/mshd'
import { canAccessRoute, defaultRouteForRole, useAuthStore } from '../stores/auth'
import { useDictionaryStore } from '../stores/dictionaries'
import { ALL_ROLES, ROLE_META, type Role } from '../types/mshd'
import { parseCode } from '../utils/code'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const dicts = useDictionaryStore()

const quickCode = ref('')
const traceOpen = ref(false)
const traceCode = ref<string | null>(null)
const healthState = ref<'up' | 'demo' | 'down'>('up')

interface NavItem {
  path: string
  label: string
  code: string
  roles: Role[]
}

const navItems: NavItem[] = [
  { path: '/dashboard', label: '统计研判', code: '01', roles: ['ANALYST', 'DECISION'] },
  { path: '/records', label: '灾情检索', code: '02', roles: ['ANALYST', 'DECISION', 'READER'] },
  { path: '/report', label: '数据报送', code: '03', roles: ['REPORTER'] },
  {
    path: '/dictionaries',
    label: '编码字典',
    code: '04',
    roles: ['REPORTER', 'ANALYST', 'DECISION', 'READER', 'CODER', 'ADMIN'],
  },
  { path: '/admin', label: '系统管理', code: '05', roles: ['ADMIN'] },
]

const visibleNav = computed(() =>
  auth.role ? navItems.filter((item) => canAccessRoute(auth.role!, item.roles)) : [],
)

async function checkHealth() {
  if (auth.demoMode) {
    healthState.value = 'demo'
    return
  }
  try {
    const h = await mshdApi.health()
    healthState.value = h.status === 'UP' && h.database === 'UP' ? 'up' : 'down'
  } catch {
    healthState.value = 'down'
  }
}

onMounted(checkHealth)

function handleQuickTrace() {
  const cleaned = quickCode.value.trim()
  if (!cleaned) return
  const parsed = parseCode(cleaned)
  if (!parsed.ok) {
    ElMessage.warning(parsed.error.errorMessage)
    return
  }
  traceCode.value = parsed.data.value
  traceOpen.value = true
}

function handleSwitchDemoRole(nextRole: Role) {
  auth.enterDemo(nextRole)
  dicts.ensureLoaded(true).catch(() => undefined)
  ElMessage.success(`演示角色：${ROLE_META[nextRole].label}`)
  router.push(defaultRouteForRole(nextRole))
}

async function handleLogout() {
  await auth.logout()
  dicts.reset()
  router.push('/login')
}
</script>

<template>
  <div class="carto-shell">
    <!-- Strict 48px Minimalist Top Task Bar (No Sidebar) -->
    <header class="task-topbar">
      <div class="topbar-inner">
        <!-- Brand + Primary Navigation -->
        <div class="bar-left">
          <router-link to="/" class="brand-emblem">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M2 13h4l2.5-7 4 12 2.8-8 1.7 3H22" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" stroke-linejoin="miter" />
            </svg>
            <span class="mono brand-code">MSHD<span class="ver">2.0</span></span>
          </router-link>

          <span class="bar-divider" aria-hidden="true" />

          <nav class="top-nav" aria-label="任务导航">
            <router-link
              v-for="item in visibleNav"
              :key="item.path"
              :to="item.path"
              class="top-nav-link"
              :class="{ active: route.path === item.path }"
            >
              <span class="nav-idx mono">{{ item.code }}</span>
              <span>{{ item.label }}</span>
            </router-link>
          </nav>
        </div>

        <!-- Right Controls: Quick Trace, Demo Switcher, Health, Role Plate, Logout -->
        <div class="bar-right">
          <form v-if="auth.canQuery" class="quick-trace" @submit.prevent="handleQuickTrace">
            <input
              v-model="quickCode"
              type="text"
              maxlength="36"
              class="trace-input mono"
              placeholder="36位编码直达溯源..."
              aria-label="输入 36 位编码直达溯源"
            />
            <button type="submit" class="trace-btn mono">TRACE</button>
          </form>

          <div v-if="auth.demoMode" class="demo-select-wrap">
            <el-select
              :model-value="auth.role ?? undefined"
              size="small"
              style="width: 146px"
              @update:model-value="handleSwitchDemoRole"
            >
              <el-option
                v-for="r in ALL_ROLES"
                :key="r"
                :label="`${ROLE_META[r].shortLabel} · ${r}`"
                :value="r"
              />
            </el-select>
          </div>

          <span
            class="status-chip mono health-chip"
            :class="healthState === 'up' ? 'ok' : healthState === 'demo' ? 'warn' : 'danger'"
          >
            {{ healthState === 'up' ? 'ONLINE' : healthState === 'demo' ? 'DEMO' : 'OFFLINE' }}
          </span>

          <span v-if="auth.role" class="role-plate" :title="ROLE_META[auth.role].label">
            {{ auth.role }} · {{ auth.username }}
          </span>

          <button type="button" class="exit-btn mono" title="退出登录" @click="handleLogout">
            EXIT
          </button>
        </div>
      </div>

      <!-- Mobile secondary nav strip (only shown <= 760px) -->
      <nav class="mobile-subnav" aria-label="移动端任务导航">
        <router-link
          v-for="item in visibleNav"
          :key="item.path"
          :to="item.path"
          class="mobile-nav-link"
          :class="{ active: route.path === item.path }"
        >
          <span class="mono">{{ item.code }}</span>
          <span>{{ item.label }}</span>
        </router-link>
      </nav>
    </header>

    <!-- Full-Width Role-Customized Workspace -->
    <main class="workspace-canvas">
      <router-view v-slot="{ Component }">
        <transition name="route-fade" mode="out-in">
          <component :is="Component" />
        </transition>
      </router-view>
    </main>

    <!-- Unmasked side drawer for topbar quick-trace -->
    <RecordInspectorPane
      mode="drawer"
      :open="traceOpen"
      :code="traceCode"
      @close="traceOpen = false"
    />
  </div>
</template>

<style scoped>
.carto-shell {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  overflow-x: clip;
}

.task-topbar {
  position: sticky;
  top: 0;
  z-index: 40;
  background: var(--bg-surface);
  border-bottom: 1px solid var(--border-strong);
}

.topbar-inner {
  height: var(--topbar-height);
  max-width: 1640px;
  margin: 0 auto;
  padding: 0 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.bar-left {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 100%;
  min-width: 0;
}

.brand-emblem {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--text-primary);
  text-decoration: none;
  flex-shrink: 0;
}

.brand-emblem:hover {
  text-decoration: none;
}

.brand-code {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.brand-code .ver {
  margin-left: 3px;
  padding: 0 4px;
  background: var(--brand-primary);
  color: #ffffff;
  font-size: 10.5px;
  border-radius: 2px;
}

.bar-divider {
  width: 1px;
  height: 20px;
  background: var(--border-subtle);
  flex-shrink: 0;
}

.top-nav {
  display: flex;
  align-items: stretch;
  gap: 2px;
  height: 100%;
}

.top-nav-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0 11px;
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
  border-bottom: 2px solid transparent;
  white-space: nowrap;
  transition: color var(--dur-fast) var(--ease-sharp), border-color var(--dur-fast) var(--ease-sharp);
}

.top-nav-link:hover {
  color: var(--text-primary);
  background: var(--bg-panel-muted);
  text-decoration: none;
}

.top-nav-link.active {
  color: var(--brand-primary);
  font-weight: 600;
  border-bottom-color: var(--brand-primary);
}

.nav-idx {
  font-size: 10.5px;
  color: var(--text-muted);
}

.top-nav-link.active .nav-idx {
  color: var(--brand-primary);
}

.bar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.quick-trace {
  display: flex;
  align-items: center;
}

.trace-input {
  width: 224px;
  height: 28px;
  padding: 0 8px;
  border: 1px solid var(--border-subtle);
  border-right: 0;
  border-radius: 2px 0 0 2px;
  background: var(--bg-panel-muted);
  color: var(--text-primary);
  font-size: 11.5px;
}

.trace-input:focus {
  outline: none;
  border-color: var(--brand-primary);
  background: var(--bg-surface);
}

.trace-btn {
  height: 28px;
  padding: 0 9px;
  border: 1px solid var(--brand-primary);
  border-radius: 0 2px 2px 0;
  background: var(--brand-primary);
  color: #ffffff;
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.04em;
  cursor: pointer;
}

.trace-btn:hover {
  background: var(--brand-primary-hover);
}

.health-chip {
  font-size: 10.5px;
  padding: 2px 7px;
}

.exit-btn {
  height: 26px;
  padding: 0 8px;
  border: 1px solid var(--border-subtle);
  border-radius: 2px;
  background: var(--bg-surface);
  color: var(--text-secondary);
  font-size: 10.5px;
  font-weight: 600;
  cursor: pointer;
}

.exit-btn:hover {
  border-color: var(--signal-danger);
  color: var(--signal-danger);
  background: var(--signal-danger-soft);
}

.mobile-subnav {
  display: none;
  border-top: 1px solid var(--border-subtle);
  background: var(--bg-panel-muted);
  padding: 0 10px;
  overflow-x: auto;
  gap: 4px;
}

.mobile-nav-link {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 8px 10px;
  font-size: 12.5px;
  color: var(--text-secondary);
  border-bottom: 2px solid transparent;
  white-space: nowrap;
  text-decoration: none;
}

.mobile-nav-link.active {
  color: var(--brand-primary);
  font-weight: 600;
  border-bottom-color: var(--brand-primary);
}

.workspace-canvas {
  width: 100%;
  max-width: 1640px;
  margin: 0 auto;
  padding: 16px 18px 28px;
  min-width: 0;
  flex: 1;
}

@media (max-width: 1180px) {
  .quick-trace {
    display: none;
  }
}

@media (max-width: 860px) {
  .role-plate,
  .health-chip {
    display: none;
  }
}

@media (max-width: 760px) {
  .topbar-inner {
    padding: 0 12px;
  }

  .top-nav,
  .bar-divider {
    display: none;
  }

  .mobile-subnav {
    display: flex;
  }

  .workspace-canvas {
    padding: 12px 12px 24px;
  }
}
</style>
