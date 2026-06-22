<script setup lang="ts">
import { NCard, NButton, NSpace, NAlert, NInput } from 'naive-ui'
import type { ValidatedSite } from '@/types'

const props = defineProps<{
  validatedSites: ValidatedSite[]
}>()

const emit = defineEmits<{
  copyJson: []
  exportJson: []
  exportCsv: []
}>()

const showConfig = defineModel<boolean>('showConfig', { default: false })
</script>

<template>
  <n-card size="small" style="margin-top: 16px;">
    <template #header>
      <span>导出选项</span>
    </template>

    <n-space v-if="validatedSites.length === 0" vertical>
      <n-alert type="info">
        暂无已验证的站点，请先搜索并验证。
      </n-alert>
    </n-space>

    <n-space v-else vertical>
      <n-space>
        <n-button type="primary" @click="emit('copyJson')">
          复制 JSON 配置
        </n-button>
        <n-button @click="emit('exportJson')">
          导出 JSON 文件
        </n-button>
        <n-button @click="emit('exportCsv')">
          导出 CSV 文件
        </n-button>
      </n-space>

      <!-- 预览配置 -->
      <n-collapse>
        <n-collapse-item title="预览配置内容" name="preview">
          <n-input
            type="textarea"
            :rows="8"
            readonly
            :value="validatedSites.length > 0 ? JSON.stringify(Object.fromEntries(validatedSites.map(s => [s.domain.replace(/\./g, '_'), { api: s.url, name: s.name }])), null, 2) : ''"
          />
        </n-collapse-item>
      </n-collapse>
    </n-space>
  </n-card>
</template>
