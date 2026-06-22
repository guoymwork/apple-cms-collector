<script setup lang="ts">
import { NCard, NProgress, NSpace, NStatistic, NTag } from 'naive-ui'
import type { ValidateProgress } from '@/types'

const props = defineProps<{
  progress: ValidateProgress
  isValidating: boolean
  passRate: number
}>()
</script>

<template>
  <n-card size="small" style="margin-top: 16px;">
    <template #header>
      <span>验证进度</span>
    </template>

    <n-space vertical>
      <!-- 进度条 -->
      <n-progress
        type="line"
        :percentage="progress.total > 0 ? Math.round((progress.completed / progress.total) * 100) : 0"
        :processing="isValidating"
        :show-indicator="true"
        :height="16"
      />

      <!-- 统计数字 -->
      <n-space justify="space-around">
        <n-statistic label="总数" :value="progress.total" />
        <n-statistic label="已完成" :value="progress.completed" />
        <n-statistic label="验证中" :value="progress.validating">
          <template #prefix v-if="isValidating">
            <span style="display: inline-block; animation: spin 1s linear infinite;">⏳</span>
          </template>
        </n-statistic>
        <n-statistic label="通过" :value="progress.valid">
          <template #prefix>
            <span style="color: var(--n-success-color);">✅</span>
          </template>
        </n-statistic>
        <n-statistic label="失败" :value="progress.invalid">
          <template #prefix>
            <span style="color: var(--n-error-color);">❌</span>
          </template>
        </n-statistic>
        <n-statistic label="通过率" :value="passRate" suffix="%" />
      </n-space>
    </n-space>
  </n-card>
</template>

<style scoped>
@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
</style>
