<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import CodeAnatomyBar from '../components/CodeAnatomyBar.vue'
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

const sampleMeanings = {
  geo: '青海省果洛州玛多县',
  time: '2021-05-22 02:04:00',
  source: '后方地震应急指挥部',
  carrier: '文字',
  disaster: '房屋破坏·砖木·一般损坏面积',
}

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
    errorMsg.value = '请输入账户名与密码'
    return
  }
  submitting.value = true
  errorMsg.value = ''
  try {
    const session = await auth.login(username.value.trim(), password.value)
    await dicts.ensureLoaded(true).catch(() => undefined)
    ElMessage.success(`欢迎进入，${ROLE_META[session.role].label}`)
    router.push(defaultRouteForRole(session.role))
  } catch (err) {
    const apiErr = err as ApiError
    errorMsg.value = apiErr.message || '账号或密码错误'
  } finally {
    submitting.value = false
  }
}

async function enterDemoRole(role: Role) {
  auth.enterDemo(role)
  await dicts.ensureLoaded(true).catch(() => undefined)
  router.push(defaultRouteForRole(role))
}
</script>

<template>
  <div class="login-canvas">
    <div class="login-sheet carto-panel">
      <!-- Clean Chinese Masthead -->
      <header class="sheet-masthead">
        <div class="masthead-left">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M2 13h4l2.5-7 4 12 2.8-8 1.7 3H22" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          <span class="masthead-title"><span class="mono">MSHD 2.0</span> · 地震灾情数据管理台</span>
        </div>
        <button
          type="button"
          class="status-chip health-btn"
          :class="healthState === 'up' ? 'ok' : healthState === 'down' ? 'warn' : 'muted'"
          @click="checkBackend"
        >
          {{ healthState === 'up' ? '服务已就绪' : healthState === 'checking' ? '检测服务中' : '后端未连接' }}
        </button>
      </header>

      <!-- Main 2-Column Sheet -->
      <div class="sheet-grid">
        <!-- Left: Code Anatomy Reference -->
        <section class="spec-col">
          <div class="spec-head">
            <span class="section-caption">36 位统一编码规范</span>
            <h1 class="spec-title">地震灾情多源异构数据<br />编码研判与溯源平台</h1>
            <p class="spec-lead">
              基于 36 位定长半角数字编码，将震情时空、报送来源、载体类型与灾情指标关联为唯一键值；查询、统计与附件下载共用同一有效期判定。
            </p>
          </div>

          <div class="anatomy-showcase">
            <div class="showcase-bar">
              <span class="showcase-label">四段式统一编码解析示例 · 青海玛多</span>
              <span class="mono len-tag">36 位 · UTC+8</span>
            </div>
            <CodeAnatomyBar
              :code="SAMPLE_QINGHAI_CODE"
              layout="two-row"
              :meanings="sampleMeanings"
              :copyable="false"
            />
          </div>

          <dl class="spec-metrics">
            <div>
              <dt>支持载体</dt>
              <dd>文字 · 图像（PNG/JPEG）· 音频（MP3）· 视频（MP4）· 其他（PDF）</dd>
            </div>
            <div>
              <dt>适用角色</dt>
              <dd>采集员 · 分析人员 · 应急决策用户 · 外部只读 · 编码管理 · 系统管理</dd>
            </div>
          </dl>
        </section>

        <!-- Right: Credentials & Offline Demo Access -->
        <section class="auth-col">
          <div class="auth-head">
            <h2 class="auth-title">工作台登录</h2>
            <p class="auth-sub">请输入已分配的角色账户与密码</p>
          </div>

          <el-form label-position="top" class="auth-form" @submit.prevent="handleSubmit">
            <el-form-item label="账户名">
              <el-input
                v-model="username"
                class="mono-input"
                autocomplete="username"
                placeholder="例如：decision / analyst / reporter"
                @keyup.enter="handleSubmit"
              />
            </el-form-item>

            <el-form-item label="访问密码">
              <el-input
                v-model="password"
                type="password"
                show-password
                class="mono-input"
                autocomplete="current-password"
                placeholder="请输入密码"
                @keyup.enter="handleSubmit"
              />
            </el-form-item>

            <el-alert
              v-if="errorMsg"
              :title="errorMsg"
              type="error"
              :closable="false"
              show-icon
              class="auth-error"
            />

            <el-button
              type="primary"
              class="login-btn"
              :loading="submitting"
              native-type="submit"
            >
              登录工作台
            </el-button>
          </el-form>

          <div class="demo-block">
            <div class="demo-head">
              <span class="demo-title">离线演示体验</span>
              <span class="demo-note">无需后端 · 按角色直接预览</span>
            </div>
            <div class="demo-grid">
              <button
                v-for="r in ALL_ROLES"
                :key="r"
                type="button"
                class="demo-role-btn"
                @click="enterDemoRole(r)"
              >
                <span class="dr-name">{{ ROLE_META[r].label }}</span>
                <span class="dr-sub">{{ ROLE_META[r].shortLabel }}工作台</span>
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.login-canvas {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px 16px;
  overflow-x: clip;
}

.login-sheet {
  width: min(1080px, 100%);
  max-width: 100%;
  overflow: hidden;
}

.sheet-masthead {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  padding: 11px 20px;
  background: var(--bg-panel-muted);
  border-bottom: 1px solid var(--border-divider);
}

.masthead-left {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--brand-primary);
}

.masthead-title {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text-primary);
}

.health-btn {
  cursor: pointer;
}

.sheet-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
}

.spec-col {
  min-width: 0;
  padding: 28px 26px;
  background: #fafbfc;
  border-right: 1px solid var(--border-divider);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 20px;
}

.section-caption {
  font-size: 12px;
  font-weight: 600;
  color: var(--brand-primary);
}

.spec-title {
  margin-top: 6px;
  font-size: 24px;
  font-weight: 700;
  line-height: 1.32;
  letter-spacing: -0.02em;
  color: var(--text-primary);
}

.spec-lead {
  margin-top: 10px;
  font-size: 13.5px;
  color: var(--text-secondary);
  line-height: 1.65;
}

.anatomy-showcase {
  padding: 14px;
  background: var(--bg-surface);
  border: 1px solid var(--border-panel);
  border-radius: var(--radius-md);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.showcase-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.showcase-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
}

.len-tag {
  font-size: 11px;
  color: var(--text-muted);
}

.spec-metrics {
  margin: 0;
  display: grid;
  grid-template-columns: 1fr;
  gap: 7px;
  padding-top: 12px;
  border-top: 1px solid var(--border-divider);
  font-size: 12px;
}

.spec-metrics div {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
}

.spec-metrics dt {
  width: 60px;
  color: var(--text-muted);
  font-weight: 500;
}

.spec-metrics dd {
  margin: 0;
  color: var(--text-secondary);
}

.auth-col {
  min-width: 0;
  padding: 28px 26px;
  background: var(--bg-surface);
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 18px;
}

.auth-title {
  font-size: 20px;
  font-weight: 700;
  color: var(--text-primary);
}

.auth-sub {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--text-muted);
}

.auth-form {
  display: flex;
  flex-direction: column;
}

.auth-error {
  margin-bottom: 12px;
}

.login-btn {
  width: 100%;
  height: 38px;
}

.demo-block {
  padding-top: 16px;
  border-top: 1px solid var(--border-divider);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.demo-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.demo-title {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-primary);
}

.demo-note {
  font-size: 11.5px;
  color: var(--text-muted);
}

.demo-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 7px;
}

.demo-role-btn {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 9px 11px;
  border: 1px solid var(--border-panel);
  border-radius: var(--radius-md);
  background: var(--bg-panel-muted);
  cursor: pointer;
  text-align: left;
  transition: border-color var(--dur-fast) var(--ease-smooth), background-color var(--dur-fast) var(--ease-smooth);
}

.demo-role-btn:hover {
  border-color: var(--brand-primary);
  background: var(--brand-primary-soft);
}

.dr-name {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--text-primary);
}

.dr-sub {
  font-size: 11px;
  color: var(--text-muted);
}

@media (max-width: 900px) {
  .login-canvas {
    padding: 12px 10px;
  }

  .sheet-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .spec-col {
    border-right: 0;
    border-bottom: 1px solid var(--border-divider);
    padding: 20px 16px;
  }

  .auth-col {
    padding: 20px 16px;
  }

  .spec-title {
    font-size: 20px;
  }
}
</style>
