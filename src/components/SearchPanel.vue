<script setup lang="ts">
import { ref } from 'vue'
import {
  NCard, NCheckbox, NInput, NButton,
  NSpace, NTag, NDivider, NAlert, NCollapse, NCollapseItem,
  NInputNumber
} from 'naive-ui'

const props = defineProps<{
  strategies: { id: string; label: string; description: string }[]
  enabledStrategies: string[]
  customKeywords: string[]
  searchStatus: string
  candidatesCount: number
  concurrency: number
  timeoutMs: number
  timeoutSec: number
}>()

const emit = defineEmits<{
  toggleStrategy: [id: string]
  addKeyword: [keyword: string]
  removeKeyword: [index: number]
  setConcurrency: [n: number]
  setTimeoutMs: [ms: number]
  startSearch: []
  startValidate: []
  addManualUrls: [urls: string]
  loadKnownSites: []
}>()

const newKeyword = ref('')
const manualUrls = ref('')

function handleAddKeyword() {
  if (newKeyword.value.trim()) {
    emit('addKeyword', newKeyword.value.trim())
    newKeyword.value = ''
  }
}

function handleAddManual() {
  if (manualUrls.value.trim()) {
    emit('addManualUrls', manualUrls.value)
    manualUrls.value = ''
  }
}
</script>

<template>
  <n-card title="搜索配置" size="small">
    <!-- 搜索渠道 -->
    <n-collapse :default-expanded-names="['channels']">
      <n-collapse-item title="搜索渠道" name="channels">
        <n-space vertical>
          <n-checkbox
            v-for="s in strategies"
            :key="s.id"
            :checked="enabledStrategies.includes(s.id)"
            @update:checked="() => emit('toggleStrategy', s.id)"
          >
            <n-tag size="small" :title="s.description">{{ s.label }}</n-tag>
          </n-checkbox>
        </n-space>
      </n-collapse-item>
    </n-collapse>

    <n-divider />

    <!-- 并发数 & 超时 -->
    <n-space justify="space-between" style="margin-bottom: 12px;">
      <div>
        <span style="font-size: 13px; margin-right: 8px;">并发数:</span>
        <n-input-number
          :value="concurrency"
          :min="1"
          :max="50"
          size="small"
          style="width: 80px;"
          @update:value="(v: number) => emit('setConcurrency', v)"
        />
      </div>
      <div>
        <span style="font-size: 13px; margin-right: 8px;">超时:</span>
        <n-input-number
          :value="timeoutSec"
          :min="3"
          :max="60"
          size="small"
          style="width: 80px;"
          @update:value="(v: number) => emit('setTimeoutMs', v * 1000)"
        />
        <span style="font-size: 12px; color: #999; margin-left: 4px;">秒</span>
      </div>
    </n-space>

    <n-divider />

    <!-- 自定义关键词 -->
    <div style="margin-bottom: 8px; font-weight: 500;">自定义关键词</div>
    <n-space vertical style="margin-bottom: 12px;">
      <n-space>
        <n-input
          v-model:value="newKeyword"
          placeholder="输入搜索关键词..."
          style="width: 280px"
          @keyup.enter="handleAddKeyword"
        />
        <n-button size="small" @click="handleAddKeyword">添加</n-button>
      </n-space>
      <n-space v-if="customKeywords.length > 0" size="small">
        <n-tag
          v-for="(kw, i) in customKeywords"
          :key="i"
          closable
          @close="emit('removeKeyword', i)"
        >{{ kw }}</n-tag>
      </n-space>
    </n-space>

    <n-divider />

    <!-- 手动输入URL -->
    <div style="margin-bottom: 8px; font-weight: 500;">手动批量输入URL</div>
    <n-space vertical>
      <n-input
        v-model:value="manualUrls"
        type="textarea"
        placeholder="每行一个URL，支持域名或完整接口地址&#10;例：&#10;bfzyapi.com&#10;https://360zy.com/api.php/provide/vod"
        :rows="4"
      />
      <n-button size="small" @click="handleAddManual">添加并验证</n-button>
    </n-space>

    <n-divider />

    <!-- 操作按钮 -->
    <n-space>
      <n-button
        type="primary"
        :loading="searchStatus === 'searching'"
        @click="emit('startSearch')"
      >开始搜索 & 验证</n-button>
      <n-button
        :disabled="candidatesCount === 0"
        @click="emit('startValidate')"
      >仅验证已有 ({{ candidatesCount }})</n-button>
      <n-button size="small" quaternary @click="emit('loadKnownSites')">加载已知站点</n-button>
    </n-space>

    <n-alert
      v-if="searchStatus === 'error'"
      type="error"
      style="margin-top: 12px;"
    >搜索出错，已自动切换为已知站点保底模式。</n-alert>
  </n-card>
</template>
