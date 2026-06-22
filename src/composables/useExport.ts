import { ref } from 'vue'
import type { ValidatedSite, ExportConfig } from '@/types'
import {
  generateExportConfig,
  generateCSV,
  downloadFile,
  copyToClipboard
} from '@/utils/format'

export function useExport() {
  const isExporting = ref(false)
  const copySuccess = ref(false)
  const copyMessage = ref('')

  /**
   * 复制 JSON 配置到剪贴板
   */
  async function copyJsonConfig(sites: ValidatedSite[]): Promise<boolean> {
    const json = generateExportConfig(sites)
    const success = await copyToClipboard(json)
    copySuccess.value = success
    copyMessage.value = success ? 'JSON配置已复制到剪贴板！' : '复制失败，请手动复制'
    setTimeout(() => { copySuccess.value = false; copyMessage.value = '' }, 3000)
    return success
  }

  /**
   * 导出 JSON 文件
   */
  function exportJSON(sites: ValidatedSite[]) {
    const json = generateExportConfig(sites)
    const timestamp = new Date().toISOString().split('T')[0]
    downloadFile(json, `apple-cms-config-${timestamp}.json`, 'application/json')
  }

  /**
   * 导出 CSV 文件
   */
  function exportCSV(sites: ValidatedSite[]) {
    const csv = generateCSV(sites)
    const timestamp = new Date().toISOString().split('T')[0]
    downloadFile('\ufeff' + csv, `apple-cms-sites-${timestamp}.csv`, 'text/csv;charset=utf-8')
  }

  /**
   * 生成可直接粘贴的 config.json 片段（纯文本）
   */
  function generateConfigSnippet(sites: ValidatedSite[]): string {
    return generateExportConfig(sites)
  }

  return {
    isExporting,
    copySuccess,
    copyMessage,
    copyJsonConfig,
    exportJSON,
    exportCSV,
    generateConfigSnippet
  }
}
