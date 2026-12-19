<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import RecordDetailDrawer from '../components/RecordDetailDrawer.vue'
import { mshdApi } from '../api/mshd'
import { canAccessRoute, defaultRouteForRole, useAuthStore } from '../stores/auth'
import { useDictionaryStore } from '../stores/dictionaries'
import { ALL_ROLES, ROLE_META, type Role } from '../types/mshd'
import { parseCode } from '../utils/code'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const dicts = useDictionaryStore()

const mobileNavOpen = ref(false)
const quickCode = ref('')
const traceOpen = ref(false)
const traceCode = ref<string | null>(null)
const healthState = ref<'up' | 'demo' | 'down'>('up')

interface NavItem {
  path: string
  label: string
  roles: Role[]
  icon: 'dashboard' | 'records' | 'report' | 'dict' | 'admin'
}

const navItems: NavItem[] = [
  { path: '/dashboard', label: '统计看板', roles: ['ANALYST', 'DECISION'], icon: 'dashboard' },
  { path: '/records', label: '灾情检索', roles: ['ANALYST', 'DECISION', 'READER'], icon: 'records' },
  { path: '/report', label: '数据报送', roles: ['REPORTER'], icon: 'report' },
  {
    path: '/dictionaries',
    label: '编码字典',
    roles: ['REPORTER', 'ANALYST', 'DECISION', 'READER', 'CODER', 'ADMIN'],
    icon: 'dict',
  },
  { path: '/admin', label: '系统管理', roles: ['ADMIN'], icon: 'admin' },
]

const visibleNav = computed(() =>
  auth.role ? navItems.filter((item) => canAccessRoute(auth.role!, item.roles)) : [],
)

const roleLabel = computed(() => (auth.role ? ROLE_META[auth.role].label : ''))

const pageTitle = computed(() => route.meta.title || 'MSHD 2.0')

watch(
  () => route.path,
  () => {
    mobileNavOpen.value = false
  },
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

onMounted(() => {
  checkHealth()
})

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
  ElMessage.success(`已切换至演示角色：${ROLE_META[nextRole].label}`)
  router.push(defaultRouteForRole(nextRole))
}

async function handleLogout() {
  await auth.logout()
  dicts.reset()
  router.push('/login')
}
</script>

<template>
  <div class="console-shell">
    <!-- Mobile Backdrop -->
    <div
      v-if="mobileNavOpen"
      class="rail-backdrop"
      aria-hidden="true"
      @click="mobileNavOpen = false"
    />

    <!-- Left Navigation Rail -->
    <aside class="nav-rail" :class="{ open: mobileNavOpen }" aria-label="主导航">
      <div class="brand-block">
        <div class="brand-mark" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <path d="M2 13h4l2.5-6 4 11 2.8-8 1.7 3H22" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </div>
        <div class="brand-text">
          <span class="brand-name">MSHD <small>2.0</small></span>
          <span class="brand-sub">震情编码档案台</span>
        </div>
      </div>

      <nav class="nav-list">
        <router-link
          v-for="item in visibleNav"
          :key="item.path"
          :to="item.path"
          class="nav-item"
          :class="{ active: route.path === item.path }"
        >
          <svg v-if="item.icon === 'dashboard'" class="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="3" width="7" height="9" rx="1.5" />
            <rect x="14" y="3" width="7" height="5" rx="1.5" />
            <rect x="14" y="12" width="7" height="9" rx="1.5" />
            <rect x="3" y="16" width="7" height="5" rx="1.5" />
          </svg>
          <svg v-else-if="item.icon === 'records'" class="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
            <path d="M8 11h6M11 8v6" opacity="0.55" />
          </svg>
          <svg v-else-if="item.icon === 'report'" class="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 16V4" />
            <path d="m7 9 5-5 5 5" />
            <path d="M4 20h16" />
          </svg>
          <svg v-else-if="item.icon === 'dict'" class="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
            <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
            <path d="M9 7h7M9 11h5" opacity="0.65" />
          </svg>
          <svg v-else class="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
          <span>{{ item.label }}</span>
        </router-link>
      </nav>

      <div class="rail-footer">
        <div v-if="auth.demoMode" class="demo-switcher">
          <div class="demo-title">离线演示角色</div>
          <el-select
            :model-value="auth.role ?? undefined"
            size="small"
            placeholder="切换角色"
            @update:model-value="handleSwitchDemoRole"
          >
            <el-option
              v-for="r in ALL_ROLES"
              :key="r"
              :label="ROLE_META[r].label"
              :value="r"
            />
          </el-select>
        </div>

        <div class="health-line">
          <span class="pulse-dot" :class="healthState" />
          <span>
            {{
              healthState === 'up'
                ? '后端与数据库就绪'
                : healthState === 'demo'
                  ? '离线演示数据模式'
                  : '后端服务未连通'
            }}
          </span>
        </div>

        <div class="user-card">
          <div class="avatar">{{ (auth.username || 'U').slice(0, 1).toUpperCase() }}</div>
          <div class="user-meta">
            <div class="user-name">{{ auth.username }}</div>
            <div class="user-role">{{ roleLabel }}</div>
          </div>
          <button type="button" class="logout-btn" title="退出登录" aria-label="退出登录" @click="handleLogout">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
          </button>
        </div>
      </div>
    </aside>

    <!-- Main Workspace -->
    <div class="workspace">
      <header class="topbar">
        <div class="topbar-left">
          <button
            type="button"
            class="mobile-menu-btn"
            aria-label="打开导航菜单"
            @click="mobileNavOpen = true"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
              <line x1="4" y1="7" x2="20" y2="7" />
              <line x1="4" y1="12" x2="20" y2="12" />
              <line x1="4" y1="17" x2="20" y2="17" />
            </svg>
          </button>
          <span class="topbar-title">{{ pageTitle }}</span>
          <span v-if="auth.demoMode" class="demo-badge">演示模式</span>
        </div>

        <form v-if="auth.canQuery" class="quick-trace" @submit.prevent="handleQuickTrace">
          <input
            v-model="quickCode"
            type="text"
            class="quick-input mono"
            maxlength="36"
            placeholder="输入 36 位统一编码直接溯源…"
            aria-label="快速溯源 36 位统一编码"
          />
          <button type="submit" class="quick-submit">溯源</button>
        </form>
      </header>

      <main class="main-canvas">
        <router-view v-slot="{ Component }">
          <transition name="page-fade" mode="out-in">
            <component :is="Component" />
          </transition>
        </router-view>
      </main>
    </div>

    <RecordDetailDrawer v-model="traceOpen" :code="traceCode" />
  </div>
</template>

<style scoped>
.console-shell {
  min-height: 100vh;
  display: flex;
  background: var(--bg-canvas);
  overflow-x: clip;
}

.nav-rail {
  position: fixed;
  top: 0;
  left: 0;
  bottom: 0;
  width: var(--rail-width);
  display: flex;
  flex-direction: column;
  padding: 18px 14px 16px;
  background: var(--bg-rail);
  border-right: 1px solid var(--border-hairline);
  z-index: 40;
  transition: transform var(--dur-base) var(--ease-out);
}

.brand-block {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 8px 18px;
  border-bottom: 1px solid var(--border-hairline);
}

.brand-mark {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 9px;
  background: var(--ink-primary);
  color: #f6f5f1;
  flex-shrink: 0;
}

.brand-text {
  display: flex;
  flex-direction: column;
  line-height: 1.2;
}

.brand-name {
  font-size: 16px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--ink-primary);
}

.brand-name small {
  font-size: 12px;
  font-weight: 600;
  color: var(--accent-signal);
}

.brand-sub {
  margin-top: 2px;
  font-size: 11px;
  color: var(--ink-muted);
}

.nav-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 16px;
  flex: 1;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  color: var(--ink-secondary);
  font-size: 14px;
  font-weight: 500;
  text-decoration: none;
  transition: background-color var(--dur-fast) var(--ease-out), color var(--dur-fast) var(--ease-out);
}

.nav-item:hover {
  background: rgba(20, 27, 36, 0.05);
  color: var(--ink-primary);
  text-decoration: none;
}

.nav-item.active {
  background: var(--bg-surface);
  color: var(--accent-primary);
  font-weight: 600;
  box-shadow: var(--shadow-xs);
  border: 1px solid var(--border-hairline);
}

.nav-icon {
  flex-shrink: 0;
}

.rail-footer {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 12px;
  border-top: 1px solid var(--border-hairline);
}

.demo-switcher {
  padding: 8px 10px;
  border-radius: var(--radius-md);
  background: var(--bg-surface);
  border: 1px solid var(--border-hairline);
}

.demo-title {
  font-size: 11px;
  font-weight: 600;
  color: var(--ink-muted);
  margin-bottom: 6px;
}

.health-line {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 2px 6px;
  font-size: 12px;
  color: var(--ink-secondary);
}

.pulse-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.pulse-dot.up {
  background: var(--accent-emerald);
  box-shadow: 0 0 0 3px rgba(31, 122, 82, 0.16);
}

.pulse-dot.demo {
  background: var(--accent-amber);
  box-shadow: 0 0 0 3px rgba(180, 83, 9, 0.18);
}

.pulse-dot.down {
  background: var(--accent-signal);
  box-shadow: 0 0 0 3px rgba(200, 75, 49, 0.18);
}

.user-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: var(--radius-md);
  background: rgba(255, 255, 255, 0.7);
  border: 1px solid var(--border-hairline);
}

.avatar {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 7px;
  background: var(--accent-primary-soft);
  color: var(--accent-primary);
  font-size: 13px;
  font-weight: 700;
  flex-shrink: 0;
}

.user-meta {
  flex: 1;
  min-width: 0;
}

.user-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--ink-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-role {
  font-size: 11.5px;
  color: var(--ink-muted);
}

.logout-btn {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--ink-muted);
  cursor: pointer;
  transition: background-color var(--dur-fast) var(--ease-out), color var(--dur-fast) var(--ease-out);
}

.logout-btn:hover {
  background: var(--accent-signal-soft);
  color: var(--accent-signal);
}

.workspace {
  flex: 1;
  min-width: 0;
  margin-left: var(--rail-width);
  display: flex;
  flex-direction: column;
}

.topbar {
  position: sticky;
  top: 0;
  z-index: 30;
  height: var(--topbar-height);
  padding: 0 28px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  background: rgba(246, 245, 241, 0.88);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid var(--border-hairline);
}

.topbar-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.mobile-menu-btn {
  display: none;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border: 1px solid var(--border-hairline);
  border-radius: 8px;
  background: var(--bg-surface);
  color: var(--ink-primary);
  cursor: pointer;
}

.topbar-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--ink-primary);
  white-space: nowrap;
}

.demo-badge {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--accent-amber-soft);
  color: var(--accent-amber);
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
}

.quick-trace {
  display: flex;
  align-items: center;
  gap: 6px;
  max-width: 410px;
  width: 100%;
}

.quick-input {
  flex: 1;
  min-width: 0;
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-md);
  background: var(--bg-surface);
  color: var(--ink-primary);
  font-size: 12px;
  transition: border-color var(--dur-fast) var(--ease-out);
}

.quick-input:focus {
  outline: none;
  border-color: var(--accent-primary);
  box-shadow: 0 0 0 3px rgba(31, 110, 122, 0.12);
}

.quick-submit {
  height: 34px;
  padding: 0 12px;
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-md);
  background: var(--bg-surface);
  color: var(--accent-primary);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color var(--dur-fast) var(--ease-out), border-color var(--dur-fast) var(--ease-out);
}

.quick-submit:hover {
  background: var(--accent-primary-soft);
  border-color: rgba(31, 110, 122, 0.35);
}

.main-canvas {
  width: 100%;
  max-width: 1440px;
  min-width: 0;
  margin: 0 auto;
  padding: 24px 28px 40px;
  overflow-x: clip;
}

.rail-backdrop {
  display: none;
}

@media (max-width: 960px) {
  .nav-rail {
    transform: translateX(-100%);
    box-shadow: var(--shadow-drawer);
  }

  .nav-rail.open {
    transform: translateX(0);
  }

  .rail-backdrop {
    display: block;
    position: fixed;
    inset: 0;
    background: rgba(20, 27, 36, 0.32);
    z-index: 35;
  }

  .workspace {
    margin-left: 0;
  }

  .mobile-menu-btn {
    display: inline-flex;
  }

  .topbar {
    padding: 0 16px;
  }

  .quick-trace {
    display: none;
  }

  .main-canvas {
    padding: 18px 16px 32px;
  }
}
</style>
