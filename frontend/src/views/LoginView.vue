<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import CodeRibbon from '../components/CodeRibbon.vue'
import { mshdApi } from '../api/mshd'
import { defaultRouteForRole, useAuthStore } from '../stores/auth'
import { useDictionaryStore } from '../stores/dictionaries'
import { ALL_ROLES, ROLE_META, type ApiError, type Role } from '../types/mshd'
import { SAMPLE_QINGHAI_CODE } from '../utils/code'

const router = useRouter()
const auth = useAuthStore()
const dicts = useDictionaryStore()

const username = ref('')
const password = ref('')
const submitting = ref(false)
const errorMsg = ref('')
const healthState = ref<'checking' | 'up' | 'down'>('checking')

async function checkBackend() {
  healthState.value = 'checking'
  try {
    const h = await mshdApi.health()
    healthState.value = h.status === 'UP' && h.database === 'UP' ? 'up' : 'down'
  } catch {
    healthState.value = 'down'
  }
}

onMounted(checkBackend)

async function handleSubmit() {
  if (!username.value.trim() || !password.value) {
    errorMsg.value = '请输入用户名与密码'
    return
  }
  submitting.value = true
  errorMsg.value = ''
  try {
    const session = await auth.login(username.value.trim(), password.value)
    await dicts.ensureLoaded(true).catch(() => undefined)
    ElMessage.success(`欢迎回来，${ROLE_META[session.role].label}`)
    router.push(defaultRouteForRole(session.role))
  } catch (err) {
    const apiErr = err as ApiError
    errorMsg.value = apiErr.message || '登录失败，请核对账号与密码'
  } finally {
    submitting.value = false
  }
}

async function enterDemoRole(role: Role) {
  auth.enterDemo(role)
  await dicts.ensureLoaded(true).catch(() => undefined)
  ElMessage.success(`已进入离线演示模式：${ROLE_META[role].label}`)
  router.push(defaultRouteForRole(role))
}
</script>

<template>
  <div class="login-page">
    <div class="login-frame surface-card">
      <!-- Left: Domain Anatomy Panel -->
      <section class="anatomy-panel">
        <div class="brand-row">
          <div class="brand-mark" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path d="M2 13h4l2.5-6 4 11 2.8-8 1.7 3H22" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </div>
          <div>
            <div class="brand-title">MSHD <span class="ver">2.0</span></div>
            <div class="brand-desc">地震灾情数据管理台</div>
          </div>
        </div>

        <h1 class="hero-heading">从 36 位统一编码，<br />直达每一条原始灾情。</h1>
        <p class="hero-copy">
          面向采集员、分析人员、应急决策用户与管理员的统一工作台。四段式编码将地震事件、报送来源、载体类型与具体指标紧凑关联，支持快速检索、统计下钻与原件溯源。
        </p>

        <div class="sample-block">
          <div class="sample-head">
            <span class="section-label">标准编码示例 · 青海玛多</span>
            <span class="mono sample-len">36 DIGITS</span>
          </div>
          <CodeRibbon :code="SAMPLE_QINGHAI_CODE" :copyable="false" />
          <div class="segment-breakdown">
            <div class="seg-row">
              <span class="seg-pill event">1–26</span>
              <span class="seg-desc">青海省玛多县 · 2021-05-22 02:04:00</span>
            </div>
            <div class="seg-row">
              <span class="seg-pill source">27–29</span>
              <span class="seg-desc">101 · 后方地震应急指挥部</span>
            </div>
            <div class="seg-row">
              <span class="seg-pill carrier">30</span>
              <span class="seg-desc">0 · 文字载体</span>
            </div>
            <div class="seg-row">
              <span class="seg-pill disaster">31–36</span>
              <span class="seg-desc">302001 · 房屋破坏 · 砖木 · 一般损坏面积</span>
            </div>
          </div>
        </div>
      </section>

      <!-- Right: Sign-In Form -->
      <section class="form-panel">
        <div class="form-head">
          <div>
            <h2 class="form-title">账户登录</h2>
            <p class="form-sub">请使用分配的角色账户进入对应工作台</p>
          </div>
          <button
            type="button"
            class="health-pill"
            :class="healthState"
            title="点击重新检测后端连通性"
            @click="checkBackend"
          >
            <i class="dot" />
            <span>
              {{
                healthState === 'up'
                  ? '后端就绪'
                  : healthState === 'checking'
                    ? '检测中'
                    : '后端未连'
              }}
            </span>
          </button>
        </div>

        <el-form label-position="top" class="login-form" @submit.prevent="handleSubmit">
          <el-form-item label="用户名">
            <el-input
              v-model="username"
              size="large"
              autocomplete="username"
              placeholder="例如：decision / analyst / reporter"
              @keyup.enter="handleSubmit"
            />
          </el-form-item>

          <el-form-item label="密码">
            <el-input
              v-model="password"
              type="password"
              size="large"
              show-password
              autocomplete="current-password"
              placeholder="请输入账户密码"
              @keyup.enter="handleSubmit"
            />
          </el-form-item>

          <el-alert
            v-if="errorMsg"
            :title="errorMsg"
            type="error"
            :closable="false"
            show-icon
            class="form-error"
          />

          <el-button
            type="primary"
            size="large"
            class="submit-btn"
            :loading="submitting"
            native-type="submit"
          >
            登录工作台
          </el-button>
        </el-form>

        <div class="demo-section">
          <div class="demo-divider">
            <span>离线演示模式（无需后端快速体验）</span>
          </div>
          <div class="role-grid">
            <button
              v-for="r in ALL_ROLES"
              :key="r"
              type="button"
              class="role-pill"
              @click="enterDemoRole(r)"
            >
              <span class="rp-label">{{ ROLE_META[r].shortLabel }}</span>
              <span class="rp-desc">{{ ROLE_META[r].label }}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.login-page {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 28px 20px;
  overflow-x: clip;
  background:
    radial-gradient(circle at 12% 18%, rgba(31, 110, 122, 0.08) 0, transparent 38%),
    radial-gradient(circle at 88% 82%, rgba(200, 75, 49, 0.06) 0, transparent 34%),
    var(--bg-canvas);
}

.login-frame {
  width: min(1040px, 100%);
  max-width: 100%;
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  overflow: hidden;
  border-radius: var(--radius-xl);
  box-shadow: 0 18px 48px rgba(20, 27, 36, 0.07);
}

.anatomy-panel {
  min-width: 0;
  padding: 38px 36px;
  background: #f0eee8;
  border-right: 1px solid var(--border-hairline);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 24px;
}

.brand-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.brand-mark {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 10px;
  background: var(--ink-primary);
  color: #f6f5f1;
}

.brand-title {
  font-size: 18px;
  font-weight: 700;
  color: var(--ink-primary);
  letter-spacing: -0.01em;
}

.brand-title .ver {
  color: var(--accent-signal);
  font-size: 13px;
}

.brand-desc {
  font-size: 12px;
  color: var(--ink-muted);
}

.hero-heading {
  font-size: 28px;
  font-weight: 700;
  line-height: 1.28;
  letter-spacing: -0.025em;
  color: var(--ink-primary);
}

.hero-copy {
  font-size: 14px;
  color: var(--ink-secondary);
  line-height: 1.65;
}

.sample-block {
  padding: 16px;
  background: var(--bg-surface);
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-lg);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.sample-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.sample-len {
  font-size: 11px;
  color: var(--ink-muted);
}

.segment-breakdown {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding-top: 4px;
}

.seg-row {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 12.5px;
}

.seg-pill {
  min-width: 48px;
  text-align: center;
  padding: 1px 6px;
  border-radius: 4px;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 600;
}

.seg-pill.event {
  background: var(--seg-event-bg);
  color: var(--seg-event);
}

.seg-pill.source {
  background: var(--seg-source-bg);
  color: var(--seg-source);
}

.seg-pill.carrier {
  background: var(--seg-carrier-bg);
  color: var(--seg-carrier);
}

.seg-pill.disaster {
  background: var(--seg-disaster-bg);
  color: var(--seg-disaster);
}

.seg-desc {
  color: var(--ink-secondary);
}

.form-panel {
  min-width: 0;
  padding: 38px 36px;
  background: var(--bg-surface);
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.form-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 24px;
}

.form-title {
  font-size: 22px;
  font-weight: 650;
  color: var(--ink-primary);
}

.form-sub {
  margin-top: 4px;
  font-size: 13px;
  color: var(--ink-muted);
}

.health-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--border-hairline);
  background: #faf9f5;
  font-size: 12px;
  font-weight: 500;
  color: var(--ink-secondary);
  cursor: pointer;
  white-space: nowrap;
}

.health-pill .dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--ink-muted);
}

.health-pill.up {
  color: var(--accent-emerald);
  background: var(--accent-emerald-soft);
  border-color: rgba(31, 122, 82, 0.2);
}

.health-pill.up .dot {
  background: var(--accent-emerald);
}

.health-pill.down {
  color: var(--accent-amber);
  background: var(--accent-amber-soft);
  border-color: rgba(180, 83, 9, 0.2);
}

.health-pill.down .dot {
  background: var(--accent-amber);
}

.login-form {
  display: flex;
  flex-direction: column;
}

.form-error {
  margin-bottom: 14px;
}

.submit-btn {
  width: 100%;
  margin-top: 4px;
}

.demo-section {
  margin-top: 26px;
}

.demo-divider {
  position: relative;
  text-align: center;
  margin-bottom: 12px;
}

.demo-divider::before {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  top: 50%;
  height: 1px;
  background: var(--border-hairline);
}

.demo-divider span {
  position: relative;
  padding: 0 10px;
  background: var(--bg-surface);
  font-size: 12px;
  color: var(--ink-muted);
}

.role-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.role-pill {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 8px 10px;
  border: 1px solid var(--border-hairline);
  border-radius: var(--radius-md);
  background: #faf9f5;
  cursor: pointer;
  text-align: left;
  transition: border-color var(--dur-fast) var(--ease-out), background-color var(--dur-fast) var(--ease-out);
}

.role-pill:hover {
  border-color: var(--accent-primary);
  background: var(--accent-primary-soft);
}

.rp-label {
  font-size: 12.5px;
  font-weight: 650;
  color: var(--ink-primary);
}

.rp-desc {
  font-size: 11px;
  color: var(--ink-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}

@media (max-width: 860px) {
  .login-page {
    padding: 14px 12px;
  }

  .login-frame {
    grid-template-columns: minmax(0, 1fr);
  }

  .anatomy-panel {
    border-right: 0;
    border-bottom: 1px solid var(--border-hairline);
    padding: 26px 22px;
  }

  .hero-heading {
    font-size: 22px;
  }

  .form-panel {
    padding: 26px 22px;
  }

  .role-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
