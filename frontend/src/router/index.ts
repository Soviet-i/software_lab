import { createRouter, createWebHistory } from 'vue-router'
import { canAccessRoute, defaultRouteForRole, useAuthStore } from '../stores/auth'
import { useDictionaryStore } from '../stores/dictionaries'
import type { Role } from '../types/mshd'

declare module 'vue-router' {
  interface RouteMeta {
    title?: string
    subtitle?: string
    roles?: Role[]
    public?: boolean
  }
}

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('../views/LoginView.vue'),
      meta: { title: '登录', public: true },
    },
    {
      path: '/',
      component: () => import('../layouts/ConsoleLayout.vue'),
      children: [
        {
          path: '',
          name: 'root',
          redirect: () => {
            const auth = useAuthStore()
            return auth.role ? defaultRouteForRole(auth.role) : '/login'
          },
        },
        {
          path: 'dashboard',
          name: 'dashboard',
          component: () => import('../views/DashboardView.vue'),
          meta: {
            title: '统计看板',
            subtitle: '灾情分布总览与分组下钻',
            roles: ['ANALYST', 'DECISION'],
          },
        },
        {
          path: 'records',
          name: 'records',
          component: () => import('../views/RecordsView.vue'),
          meta: {
            title: '灾情检索与溯源',
            subtitle: '按编码与多维条件核查有效记录及原件',
            roles: ['ANALYST', 'DECISION', 'READER'],
          },
        },
        {
          path: 'report',
          name: 'report',
          component: () => import('../views/ReportView.vue'),
          meta: {
            title: '灾情数据报送',
            subtitle: '36 位统一编码校验与文字/多媒体接入',
            roles: ['REPORTER'],
          },
        },
        {
          path: 'dictionaries',
          name: 'dictionaries',
          component: () => import('../views/DictionariesView.vue'),
          meta: {
            title: '编码字典',
            subtitle: '六类标准码表查询、维护与解码校验',
            roles: ['REPORTER', 'ANALYST', 'DECISION', 'READER', 'CODER', 'ADMIN'],
          },
        },
        {
          path: 'admin',
          name: 'admin',
          component: () => import('../views/AdminView.vue'),
          meta: {
            title: '系统管理',
            subtitle: '载体保留期、过期清理与账户角色授权',
            roles: ['ADMIN'],
          },
        },
      ],
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ],
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  const dicts = useDictionaryStore()
  await auth.ensureBootVerified()

  if (to.meta.public) {
    if (auth.isAuthenticated && auth.role) {
      return defaultRouteForRole(auth.role)
    }
    return true
  }

  if (!auth.isAuthenticated || !auth.role) {
    return { path: '/login' }
  }

  if (!canAccessRoute(auth.role, to.meta.roles)) {
    return defaultRouteForRole(auth.role)
  }

  // Warm dictionaries in background for decoding labels
  dicts.ensureLoaded().catch(() => undefined)
  return true
})

router.afterEach((to) => {
  const base = 'MSHD 2.0'
  document.title = to.meta.title ? `${to.meta.title} · ${base}` : `${base} · 地震灾情数据管理台`
})

export default router
