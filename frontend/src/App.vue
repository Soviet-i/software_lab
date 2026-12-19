<script setup lang="ts">
import { onMounted, ref } from 'vue'
import axios from 'axios'

interface Health {
  status: string
  database: string
  application: string
  time: string
}

const health = ref<Health | null>(null)
const error = ref('')
const loading = ref(false)

async function loadHealth() {
  loading.value = true
  error.value = ''
  try {
    const { data } = await axios.get<Health>('/api/health', { timeout: 5000 })
    health.value = data
  } catch (e) {
    health.value = null
    error.value = e instanceof Error ? e.message : '请求失败'
  } finally {
    loading.value = false
  }
}

onMounted(loadHealth)
</script>

<template>
  <main class="page">
    <el-card class="status-card" shadow="never">
      <p class="eyebrow">MSHD 课程演示版</p>
      <h1>开发环境状态</h1>
      <p class="subtitle">用于确认 Nginx、Spring Boot 与 MySQL 已经连通，业务页面从这里开始开发。</p>

      <div class="state-row">
        <span>环境状态</span>
        <el-tag v-if="health" type="success" effect="dark">全部就绪</el-tag>
        <el-tag v-else-if="loading" type="info">检查中...</el-tag>
        <el-tag v-else type="danger">未连通</el-tag>
      </div>

      <dl v-if="health" class="details">
        <div>
          <dt>后端服务</dt>
          <dd>{{ health.application }} / {{ health.status }}</dd>
        </div>
        <div>
          <dt>数据库</dt>
          <dd>{{ health.database }}</dd>
        </div>
        <div>
          <dt>服务器时间</dt>
          <dd>{{ health.time }}</dd>
        </div>
      </dl>

      <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon />

      <el-button type="primary" :loading="loading" @click="loadHealth">重新检查</el-button>
    </el-card>
  </main>
</template>

<style scoped>
:global(body) {
  margin: 0;
  color: #1f2937;
  background: #eef4f8;
  font-family: "Segoe UI", "Microsoft YaHei", sans-serif;
}

.page {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px;
  box-sizing: border-box;
  background:
    radial-gradient(circle at 15% 20%, #d6e9f8 0, transparent 35%),
    radial-gradient(circle at 85% 80%, #d9f1ea 0, transparent 35%),
    #eef4f8;
}

.status-card {
  width: min(620px, 100%);
  border: 0;
  border-radius: 18px;
}

.eyebrow {
  margin: 0 0 12px;
  color: #1677a8;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.12em;
}

h1 {
  margin: 0 0 10px;
  font-size: 30px;
}

.subtitle {
  margin: 0 0 28px;
  color: #64748b;
  line-height: 1.7;
}

.state-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 18px;
  border-radius: 12px;
  background: #f5f9fc;
  font-weight: 600;
}

.details {
  margin: 18px 0;
}

.details div {
  display: flex;
  justify-content: space-between;
  gap: 20px;
  padding: 10px 0;
  border-bottom: 1px solid #e5edf4;
}

.details dt {
  color: #64748b;
}

.details dd {
  margin: 0;
  font-weight: 600;
}

.el-alert {
  margin-bottom: 16px;
}
</style>
