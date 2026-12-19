<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { mshdApi } from '../api/mshd'
import { canAccessRoute, defaultRouteForRole, useAuthStore } from '../stores/auth'
import { useDictionaryStore } from '../stores/dictionaries'
import { ALL_ROLES, ROLE_META, type Role } from '../types/mshd'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const dicts = useDictionaryStore()

const healthState = ref<'up' | 'down'>('up')

interface NavItem {
  path: string
  label: string
  roles: Role[]
}

const navItems: NavItem[] = [
  { path: '/dashboard', label: '统计研判', roles: ['ANALYST', 'DECISION'] },
  { path: '/records', label: '灾情检索', roles: ['ANALYST', 'DECISION', 'READER'] },
  { path: '/report', label: '数据报送', roles: ['REPORTER'] },
  {
    path: '/dictionaries',
    label: '编码字典',
    roles: ['REPORTER', 'ANALYST', 'DECISION', 'READER', 'CODER', 'ADMIN'],
  },
  { path: '/admin', label: '系统管理', roles: ['ADMIN'] },
]

const visibleNav = computed(() =>
  auth.role ? navItems.filter((item) => canAccessRoute(auth.role!, item.roles)) : [],
)

const currentRoleLabel = computed(() => (auth.role ? ROLE_META[auth.role].label : ''))

async function checkHealth() {
  if (auth.demoMode) return
  try {
    const h = await mshdApi.health()
    healthState.value = h.status === 'UP' && h.database === 'UP' ? 'up' : 'down'
  } catch {
    healthState.value = 'down'
  }
}

onMounted(checkHealth)

function handleSwitchDemoRole(nextRole: Role) {
  auth.enterDemo(nextRole)
  dicts.ensureLoaded(true).catch(() => undefined)
  ElMessage.success({ message: `已切换至${ROLE_META[nextRole].label}`, duration: 1600 })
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
    <!-- 48px Minimalist Top Task Bar -->
    <header class="task-topbar">
      <div class="topbar-inner">
        <div class="bar-left">
          <router-link to="/" class="brand-emblem">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M2 13h4l2.5-7 4 12 2.8-8 1.7 3H22" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            <span class="mono brand-code">MSHD <span class="ver">2.0</span></span>
          </router-link>

          <span class="bar-divider" aria-hidden="true" />

          <nav class="top-nav" aria-label="主导航">
            <router-link
              v-for="item in visibleNav"
              :key="item.path"
              :to="item.path"
              class="top-nav-link"
              :class="{ active: route.path === item.path }"
            >
              {{ item.label }}
            </router-link>
          </nav>
        </div>

        <!-- Streamlined Right Controls: Single Role/Demo Control + Exit -->
        <div class="bar-right">
          <template v-if="auth.demoMode">
            <el-select
              :model-value="auth.role ?? undefined"
              size="small"
              class="demo-role-select"
              aria-label="切换演示角色"
              @update:model-value="handleSwitchDemoRole"
            >
              <el-option
                v-for="r in ALL_ROLES"
                :key="r"
                :label="`演示 · ${ROLE_META[r].label}`"
                :value="r"
              />
            </el-select>
          </template>
          <template v-else>
            <span class="user-readout" :title="healthState === 'up' ? '后端连接正常' : '后端未连接'">
              <i class="live-dot" :class="healthState" />
              <span class="mono">{{ auth.username }}</span>
              <span class="sep">·</span>
              <span>{{ currentRoleLabel }}</span>
            </span>
          </template>

          <button type="button" class="exit-btn" @click="handleLogout">退出</button>
        </div>
      </div>

      <!-- Mobile secondary nav strip -->
      <nav class="mobile-subnav" aria-label="移动端导航">
        <router-link
          v-for="item in visibleNav"
          :key="item.path"
          :to="item.path"
          class="mobile-nav-link"
          :class="{ active: route.path === item.path }"
        >
          {{ item.label }}
        </router-link>
      </nav>
    </header>

    <!-- Full-Width Workspace -->
    <main class="workspace-canvas">
      <router-view v-slot="{ Component }">
        <transition name="route-fade" mode="out-in">
          <component :is="Component" />
        </transition>
      </router-view>
    </main>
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
  border-bottom: 1px solid var(--border-panel);
}

.topbar-inner {
  height: var(--topbar-height);
  max-width: 1640px;
  margin: 0 auto;
  padding: 0 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.bar-left {
  display: flex;
  align-items: center;
  gap: 14px;
  height: 100%;
  min-width: 0;
}

.brand-emblem {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--brand-primary);
  text-decoration: none;
  flex-shrink: 0;
}

.brand-emblem:hover {
  text-decoration: none;
}

.brand-code {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: var(--text-primary);
}

.brand-code .ver {
  padding: 1px 6px;
  background: var(--brand-primary);
  color: #ffffff;
  font-size: 10.5px;
  font-weight: 600;
  border-radius: 5px;
}

.bar-divider {
  width: 1px;
  height: 18px;
  background: var(--border-divider);
  flex-shrink: 0;
}

.top-nav {
  display: flex;
  align-items: stretch;
  gap: 4px;
  height: 100%;
}

.top-nav-link {
  display: inline-flex;
  align-items: center;
  padding: 0 12px;
  color: var(--text-secondary);
  font-size: 13.5px;
  font-weight: 500;
  text-decoration: none;
  border-bottom: 2px solid transparent;
  white-space: nowrap;
  transition: color var(--dur-fast) var(--ease-smooth),
    background-color var(--dur-fast) var(--ease-smooth),
    border-color var(--dur-fast) var(--ease-smooth);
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

.bar-right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.demo-role-select {
  width: 164px;
}

.user-readout {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border: 1px solid var(--border-divider);
  border-radius: var(--radius-sm);
  background: var(--bg-panel-muted);
  font-size: 12.5px;
  color: var(--text-secondary);
  white-space: nowrap;
}

.user-readout .mono {
  color: var(--text-primary);
  font-weight: 600;
}

.user-readout .sep {
  color: var(--border-hover);
}

.live-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.live-dot.up {
  background: #10b981;
}

.live-dot.down {
  background: #d97706;
}

.exit-btn {
  height: 28px;
  padding: 0 12px;
  border: 1px solid var(--border-panel);
  border-radius: var(--radius-sm);
  background: var(--bg-surface);
  color: var(--text-secondary);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color var(--dur-fast) var(--ease-smooth),
    color var(--dur-fast) var(--ease-smooth),
    background-color var(--dur-fast) var(--ease-smooth);
}

.exit-btn:hover {
  border-color: #f3c0c0;
  color: var(--signal-danger);
  background: var(--signal-danger-soft);
}

.mobile-subnav {
  display: none;
  border-top: 1px solid var(--border-divider);
  background: var(--bg-panel-muted);
  padding: 0 12px;
  overflow-x: auto;
  gap: 4px;
}

.mobile-nav-link {
  display: inline-flex;
  align-items: center;
  padding: 8px 10px;
  font-size: 13px;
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
  padding: 16px 20px 28px;
  min-width: 0;
  flex: 1;
}

@media (max-width: 760px) {
  .topbar-inner {
    padding: 0 12px;
  }

  .top-nav,
  .bar-divider,
  .user-readout {
    display: none;
  }

  .demo-role-select {
    width: 148px;
  }

  .mobile-subnav {
    display: flex;
  }

  .workspace-canvas {
    padding: 12px 12px 24px;
  }
}
</style>
