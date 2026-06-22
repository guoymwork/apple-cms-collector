<script setup lang="ts">
import { NModal, NCard, NDescriptions, NDescriptionsItem, NList, NListItem, NThing, NTag, NSpace, NButton } from 'naive-ui'
import type { ValidatedSite } from '@/types'

const props = defineProps<{
  show: boolean
  site: ValidatedSite | null
}>()

const emit = defineEmits<{
  close: []
}>()

function formatLatency(ms: number): string {
  if (ms < 1000) return `${ms}ms`
  return `${(ms / 1000).toFixed(1)}s`
}
</script>

<template>
  <n-modal
    :show="show"
    @update:show="(v: boolean) => !v && emit('close')"
    preset="card"
    style="max-width: 600px;"
    title="站点详情"
  >
    <template v-if="site">
      <n-descriptions :column="2" bordered>
        <n-descriptions-item label="域名">
          <a :href="site.url" target="_blank">{{ site.domain }}</a>
        </n-descriptions-item>
        <n-descriptions-item label="站点名">{{ site.name }}</n-descriptions-item>
        <n-descriptions-item label="影片数量">{{ site.movieCount }}</n-descriptions-item>
        <n-descriptions-item label="响应延迟">
          <n-tag :type="site.latency < 500 ? 'success' : site.latency < 1500 ? 'warning' : 'error'">
            {{ formatLatency(site.latency) }}
          </n-tag>
        </n-descriptions-item>
        <n-descriptions-item label="接口地址" :span="2">
          {{ site.url }}
        </n-descriptions-item>
        <n-descriptions-item label="验证时间" :span="2">
          {{ new Date(site.checkedAt).toLocaleString() }}
        </n-descriptions-item>
        <n-descriptions-item label="有详情接口">
          <n-tag :type="site.hasDetail ? 'success' : 'default'">
            {{ site.hasDetail ? '是' : '否' }}
          </n-tag>
        </n-descriptions-item>
      </n-descriptions>

      <!-- 样本影片列表 -->
      <div style="margin-top: 16px; font-weight: 500;">样本影片（前{{ site.sampleMovies.length }}部）</div>
      <n-list hoverable>
        <n-list-item v-for="(name, i) in site.sampleMovies" :key="i">
          <n-thing :title="`${i + 1}. ${name}`" />
        </n-list-item>
      </n-list>
    </template>

    <template #footer>
      <n-space justify="end">
        <n-button @click="emit('close')">关闭</n-button>
      </n-space>
    </template>
  </n-modal>
</template>
