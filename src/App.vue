<script setup lang="ts">
import { ref, watch } from 'vue'
import {
  NConfigProvider, NLayout, NLayoutHeader, NLayoutContent,
  NSpace, NButton, NTag, NMessageProvider,
  darkTheme, useOsTheme
} from 'naive-ui'
import SearchPanel from '@/components/SearchPanel.vue'
import ResultTable from '@/components/ResultTable.vue'
import ValidateProgress from '@/components/ValidateProgress.vue'
import ExportPanel from '@/components/ExportPanel.vue'
import SiteDetail from '@/components/SiteDetail.vue'
import LogPanel from '@/components/LogPanel.vue'
import { useSearch } from '@/composables/useSearch'
import { useExport } from '@/composables/useExport'
import type { ValidatedSite } from '@/types'

// 使用合并后的搜索+验证 composable
const {
  candidates,
  validatedSites,
  progress,
  isValidating,
  passRate,
  concurrency,
  timeoutMs,
  timeoutSec,
  searchStatus,
  strategies,
  enabledStrategies,
  customKeywords,
  searchHistory,
  activeStrategies,
  toggleStrategy,
  addCustomKeyword,
  removeCustomKeyword,
  performSearch,
  addManualUrls,
  clearCandidates,
  validateAll,
  removeValidated,
  clearValidated,
  setConcurrency,
  setTimeoutMs,
  KNOWN_SITES
} = useSearch()

const {
  copySuccess,
  copyMessage,
  copyJsonConfig,
  exportJSON,
  exportCSV
} = useExport()

// 站点详情弹窗
const showDetail = ref(false)
const selectedSite = ref<ValidatedSite | null>(null)

// 暗色模式
const osTheme = useOsTheme()
const darkMode = ref(osTheme.value === 'dark')

watch(osTheme, (v) => { darkMode.value = v === 'dark' })

function toggleDark() {
  darkMode.value = !darkMode.value
}

// 开始搜索并验证
async function handleStartSearch() {
  const results = await performSearch()
  if (results.length > 0) {
    await validateAll()
  }
}

// 仅验证已有
async function handleValidateOnly() {
  await validateAll()
}

// 加载已知站点
function handleLoadKnown() {
  const urls = KNOWN_SITES.map(s => s.url).join('\n')
  const added = addManualUrls(urls)
  // 立即验证
  if (added.length > 0) {
    validateAll()
  }
}

// 显示站点详情
function handleShowDetail(site: ValidatedSite) {
  selectedSite.value = site
  showDetail.value = true
}
</script>

<template>
  <n-config-provider :theme="darkMode ? darkTheme : undefined">
    <n-message-provider>
      <n-layout style="min-height: 100vh; background: transparent;">
        <!-- 顶部标题栏 -->
        <n-layout-header style="padding: 12px 24px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--n-border-color);">
          <n-space align="center">
            <h2 style="margin: 0; font-size: 20px;">🎬 GymTV 资源站采集器</h2>
            <n-tag size="small" type="info">苹果CMS V10</n-tag>
          </n-space>
          <n-space>
            <n-tag size="small">并发: {{ concurrency }}</n-tag>
            <n-tag size="small">超时: {{ timeoutSec }}s</n-tag>
            <n-button size="small" quaternary @click="toggleDark">
              {{ darkMode ? '☀️ 亮色' : '🌙 暗色' }}
            </n-button>
          </n-space>
        </n-layout-header>

        <n-layout-content style="padding: 16px 24px 32px;">
          <div style="max-width: 1400px; margin: 0 auto;">
            <!-- 搜索面板 -->
            <SearchPanel
              :strategies="strategies"
              :enabled-strategies="enabledStrategies"
              :custom-keywords="customKeywords"
              :search-status="searchStatus"
              :candidates-count="candidates.length"
              :concurrency="concurrency"
              :timeout-ms="timeoutMs"
              :timeout-sec="timeoutSec"
              @toggle-strategy="(id: string) => toggleStrategy(id)"
              @add-keyword="(kw: string) => addCustomKeyword(kw)"
              @remove-keyword="(i: number) => removeCustomKeyword(i)"
              @set-concurrency="(n: number) => setConcurrency(n)"
              @set-timeout-ms="(ms: number) => setTimeoutMs(ms)"
              @start-search="handleStartSearch"
              @start-validate="handleValidateOnly"
              @add-manual-urls="(urls: string) => addManualUrls(urls)"
              @load-known-sites="handleLoadKnown"
            />

            <!-- 验证进度 -->
            <ValidateProgress
              :progress="progress"
              :is-validating="isValidating"
              :pass-rate="passRate"
            />

            <!-- 结果表格 -->
            <ResultTable
              :candidates="candidates"
              :validated-sites="validatedSites"
              :is-validating="isValidating"
              @remove-validated="(id: string) => removeValidated(id)"
              @clear-validated="clearValidated"
              @show-detail="handleShowDetail"
            />

            <!-- 导出面板 -->
            <ExportPanel
              :validated-sites="validatedSites"
              @copy-json="() => copyJsonConfig(validatedSites)"
              @export-json="() => exportJSON(validatedSites)"
              @export-csv="() => exportCSV(validatedSites)"
            />

            <!-- 后台日志面板 -->
            <LogPanel />

            <!-- 复制成功提示 -->
            <n-tag
              v-if="copySuccess"
              type="success"
              style="position: fixed; bottom: 24px; right: 24px; z-index: 9999;"
            >
              {{ copyMessage }}
            </n-tag>
          </div>
        </n-layout-content>
      </n-layout>
    </n-message-provider>
  </n-config-provider>
</template>

<style>
body {
  margin: 0;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
  transition: background-color 0.3s;
}

@media (prefers-color-scheme: dark) {
  body {
    background-color: #1a1a1a;
    color: #e0e0e0;
  }
}

@media (max-width: 768px) {
  .n-layout-header {
    flex-direction: column !important;
    gap: 8px !important;
  }
}
</style>
