<script setup lang="ts">
import { ref, onMounted, onUnmounted, nextTick } from 'vue'

interface LogEntry {
  time: string
  level: 'info' | 'warn' | 'error'
  tag: string
  message: string
  detail?: string
}

const logs = ref<LogEntry[]>([])
const collapsed = ref(false)
const autoScroll = ref(true)
const logContainer = ref<HTMLElement | null>(null)
let evtSource: EventSource | null = null
let pollTimer: ReturnType<typeof setInterval> | null = null

const LEVEL_COLOR: Record<string, string> = {
  info: '#7ec8e3',
  warn: '#ffd666',
  error: '#ff4d4f',
}

const LEVEL_LABEL: Record<string, string> = {
  info: '信息',
  warn: '警告',
  error: '错误',
}

function append(entry: LogEntry) {
  logs.value.push(entry)
  if (logs.value.length > 200) logs.value.shift()
  nextTick(() => {
    if (autoScroll.value && logContainer.value) {
      logContainer.value.scrollTop = logContainer.value.scrollHeight
    }
  })
}

function connectSSE() {
  try {
    evtSource = new EventSource('/api/logs/stream')
    evtSource.onmessage = (ev) => {
      try {
        const entry: LogEntry = JSON.parse(ev.data)
        append(entry)
      } catch { /* ignore */ }
    }
    evtSource.onerror = () => {
      evtSource?.close()
      evtSource = null
      // 降级到轮询
      startPolling()
    }
  } catch {
    startPolling()
  }
}

let pollAfter = 0
function startPolling() {
  if (pollTimer) return
  pollTimer = setInterval(async () => {
    try {
      const res = await fetch(`/api/logs?after=${pollAfter}`)
      const data = await res.json()
      pollAfter = data.total || 0
      for (const entry of data.entries || []) {
        append(entry)
      }
    } catch { /* ignore */ }
  }, 1500)
}

onMounted(() => {
  // 先拉一次历史日志
  fetch('/api/logs')
    .then(r => r.json())
    .then(data => {
      for (const entry of data.entries || []) {
        append(entry)
      }
      pollAfter = data.total || 0
    })
    .catch(() => {})

  connectSSE()
})

onUnmounted(() => {
  evtSource?.close()
  if (pollTimer) clearInterval(pollTimer)
})
</script>

<template>
  <div class="log-panel">
    <div class="log-header" @click="collapsed = !collapsed">
      <span class="log-title">🖥️ 后台日志</span>
      <span class="log-count">{{ logs.length }} 条</span>
      <span class="log-toggle">{{ collapsed ? '▸' : '▾' }}</span>
    </div>

    <div v-show="!collapsed" class="log-body">
      <div class="log-toolbar">
        <label class="log-auto-scroll">
          <input type="checkbox" v-model="autoScroll" /> 自动滚动
        </label>
        <button class="log-clear" @click="logs = []">清空</button>
      </div>
      <div ref="logContainer" class="log-list">
        <div
          v-for="(log, i) in logs"
          :key="i"
          class="log-item"
          :style="{ borderLeftColor: LEVEL_COLOR[log.level] || '#555' }"
        >
          <span class="log-time">{{ log.time }}</span>
          <span class="log-level" :style="{ color: LEVEL_COLOR[log.level] || '#aaa' }">{{ LEVEL_LABEL[log.level] || log.level }}</span>
          <span class="log-tag">[{{ log.tag }}]</span>
          <span class="log-msg">{{ log.message }}</span>
          <span v-if="log.detail" class="log-detail">{{ log.detail }}</span>
        </div>
        <div v-if="logs.length === 0" class="log-empty">等待后台日志...</div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.log-panel {
  margin: 12px 0;
  border: 1px solid #e8e8e8;
  border-radius: 8px;
  overflow: hidden;
  font-size: 13px;
}
[data-theme="dark"] .log-panel {
  border-color: #333;
}

.log-header {
  display: flex;
  align-items: center;
  padding: 8px 14px;
  background: #fafafa;
  cursor: pointer;
  user-select: none;
}
[data-theme="dark"] .log-header {
  background: #1f1f1f;
}
.log-header:hover {
  background: #f0f0f0;
}
[data-theme="dark"] .log-header:hover {
  background: #2a2a2a;
}

.log-title {
  font-weight: 600;
}
.log-count {
  margin-left: 8px;
  color: #999;
  font-size: 12px;
}
.log-toggle {
  margin-left: auto;
  font-size: 14px;
}

.log-body {
  border-top: 1px solid #e8e8e8;
}
[data-theme="dark"] .log-body {
  border-top-color: #333;
}

.log-toolbar {
  display: flex;
  align-items: center;
  padding: 4px 14px;
  background: #f5f5f5;
  font-size: 12px;
  gap: 12px;
}
[data-theme="dark"] .log-toolbar {
  background: #262626;
}
.log-auto-scroll {
  display: flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
}
.log-clear {
  margin-left: auto;
  background: none;
  border: 1px solid #d9d9d9;
  border-radius: 4px;
  padding: 1px 8px;
  cursor: pointer;
  font-size: 12px;
}
[data-theme="dark"] .log-clear {
  border-color: #555;
  color: #ccc;
}

.log-list {
  max-height: 260px;
  overflow-y: auto;
  padding: 6px 0;
  background: #fafafa;
}
[data-theme="dark"] .log-list {
  background: #141414;
}

.log-item {
  padding: 3px 14px;
  border-left: 3px solid #555;
  line-height: 1.6;
  word-break: break-all;
}
.log-item:hover {
  background: rgba(0, 0, 0, 0.03);
}
[data-theme="dark"] .log-item:hover {
  background: rgba(255, 255, 255, 0.04);
}

.log-time {
  color: #999;
  margin-right: 6px;
  font-family: monospace;
  font-size: 12px;
}
.log-level {
  font-weight: 600;
  margin-right: 4px;
  font-size: 12px;
}
.log-tag {
  color: #8c8c8c;
  margin-right: 4px;
  font-size: 12px;
}
.log-msg {
  color: #333;
}
[data-theme="dark"] .log-msg {
  color: #d9d9d9;
}
.log-detail {
  color: #8c8c8c;
  margin-left: 6px;
  font-size: 12px;
}

.log-empty {
  text-align: center;
  color: #bbb;
  padding: 20px;
  font-size: 13px;
}
</style>
