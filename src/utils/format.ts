import type { ValidatedSite, ExportConfig } from '@/types'
import { generateKey } from './validator'

/**
 * 格式化延迟时间
 */
export function formatLatency(ms: number): string {
  if (ms < 1000) return `${ms}ms`
  return `${(ms / 1000).toFixed(1)}s`
}

/**
 * 格式化影片数量
 */
export function formatCount(count: number): string {
  if (count >= 10000) return `${(count / 10000).toFixed(1)}万`
  if (count >= 1000) return `${(count / 1000).toFixed(1)}k`
  return count.toString()
}

/**
 * 生成导出用的 JSON 配置（可直接粘贴到 config.json）
 */
export function generateExportConfig(sites: ValidatedSite[]): string {
  const config: ExportConfig = {}
  sites.forEach(site => {
    const key = generateKey(site.domain)
    config[key] = {
      api: site.url,
      name: site.name
    }
    if (site.hasDetail) {
      config[key].detail = site.url.replace('/provide/vod', '/provide/vod/detail')
    }
  })
  return JSON.stringify(config, null, 2)
}

/**
 * 生成 CSV 格式导出内容
 */
export function generateCSV(sites: ValidatedSite[]): string {
  const header = '域名,站点名,影片数,延迟(ms),验证时间,接口地址'
  const rows = sites.map(site =>
    `${site.domain},"${site.name}",${site.movieCount},${site.latency},${site.checkedAt},${site.url}`
  )
  return [header, ...rows].join('\n')
}

/**
 * 下载文件
 */
export function downloadFile(content: string, filename: string, mimeType = 'application/json') {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

/**
 * 复制到剪贴板
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // 降级方案
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    try {
      document.execCommand('copy')
      return true
    } finally {
      document.body.removeChild(textarea)
    }
  }
}

/**
 * 从 localStorage 安全读取 JSON
 */
export function loadFromStorage<T>(key: string, defaultValue: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (raw) return JSON.parse(raw) as T
  } catch { /* ignore */ }
  return defaultValue
}

/**
 * 安全写入 localStorage
 */
export function saveToStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch { /* ignore */ }
}
