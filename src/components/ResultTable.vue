<script setup lang="ts">
import { ref } from 'vue'
import { NCard, NTable, NTag, NButton, NSpace, NSpin, NCollapse, NCollapseItem, NEmpty, NPopover } from 'naive-ui'
import type { ValidatedSite, CandidateSite } from '@/types'

const props = defineProps<{
  candidates: CandidateSite[]
  validatedSites: ValidatedSite[]
  isValidating: boolean
}>()

const emit = defineEmits<{
  removeValidated: [id: string]
  clearValidated: []
  showDetail: [site: ValidatedSite]
}>()

function getStatusTag(status: string) {
  const map: Record<string, { type: string; text: string }> = {
    'pending': { type: 'default', text: '等待中' },
    'validating': { type: 'info', text: '验证中' },
    'valid': { type: 'success', text: '有效' },
    'invalid': { type: 'error', text: '无效' }
  }
  return map[status] || { type: 'default', text: status }
}

function formatLatency(ms: number): string {
  if (ms < 1000) return `${ms}ms`
  return `${(ms / 1000).toFixed(1)}s`
}

function formatCount(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1)}万`
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
  return n.toString()
}
</script>

<template>
  <n-card style="margin-top: 16px;">
    <!-- 有效资源站 -->
    <template #header>
      <span>✅ 有效资源站 ({{ validatedSites.length }})</span>
    </template>

    <n-empty v-if="validatedSites.length === 0" description="暂无已验证的站点" />

    <n-table v-else :single-line="false" striped>
      <thead>
        <tr>
          <th style="width: 200px;">域名</th>
          <th style="width: 120px;">站点名</th>
          <th style="width: 80px; text-align: center;">片数</th>
          <th style="width: 80px; text-align: center;">延迟</th>
          <th style="width: 100px;">验证时间</th>
          <th style="width: 120px;">操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="site in validatedSites" :key="site.id">
          <td>
            <n-button text type="primary" @click="emit('showDetail', site)">
              {{ site.domain }}
            </n-button>
          </td>
          <td>{{ site.name }}</td>
          <td style="text-align: center;">{{ formatCount(site.movieCount) }}</td>
          <td style="text-align: center;">
            <n-tag :type="site.latency < 500 ? 'success' : site.latency < 1500 ? 'warning' : 'error'" size="small">
              {{ formatLatency(site.latency) }}
            </n-tag>
          </td>
          <td>{{ new Date(site.checkedAt).toLocaleString() }}</td>
          <td>
            <n-space size="small">
              <n-button size="tiny" quaternary @click="emit('showDetail', site)">详情</n-button>
              <n-button size="tiny" type="error" quaternary @click="emit('removeValidated', site.id)">移除</n-button>
            </n-space>
          </td>
        </tr>
      </tbody>
    </n-table>

    <!-- 未通过 / 验证中 -->
    <n-collapse :default-expanded-names="['invalid']" style="margin-top: 16px;">
      <n-collapse-item title="未通过 / 验证中 ({{ candidates.filter(c => c.status === 'invalid' || c.status === 'validating' || c.status === 'pending').length }})" name="invalid">
        <n-empty v-if="candidates.filter(c => c.status === 'invalid' || c.status === 'validating' || c.status === 'pending').length === 0" description="暂无待处理站点" />

        <n-table v-else :single-line="false" striped size="small">
          <thead>
            <tr>
              <th>域名</th>
              <th>来源</th>
              <th>状态</th>
              <th>错误信息</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in candidates.filter(c => c.status === 'invalid' || c.status === 'validating' || c.status === 'pending')" :key="c.id">
              <td>{{ c.domain }}</td>
              <td>{{ c.source }}</td>
              <td>
                <n-space size="small" align="center">
                  <n-spin v-if="c.status === 'validating'" size="small" />
                  <n-tag :type="getStatusTag(c.status).type" size="small">
                    {{ getStatusTag(c.status).text }}
                  </n-tag>
                </n-space>
              </td>
              <td style="color: var(--n-error-color); font-size: 12px;">{{ c.error || '-' }}</td>
            </tr>
          </tbody>
        </n-table>
      </n-collapse-item>
    </n-collapse>

    <n-space v-if="validatedSites.length > 0" style="margin-top: 12px;">
      <n-button size="small" @click="emit('clearValidated')">清空已验证</n-button>
    </n-space>
  </n-card>
</template>
