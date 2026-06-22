import type { CandidateSite, ValidatedSite } from '@/types'

/**
 * 检查 URL 是否符合苹果CMS接口路径规则
 */
export function matchesApiPath(url: string): boolean {
  try {
    const parsed = new URL(url)
    const path = parsed.pathname.toLowerCase()
    return path.includes('/api.php/provide/vod')
  } catch {
    return false
  }
}

/**
 * 从完整 URL 中提取域名
 */
export function extractDomain(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return url
  }
}

/**
 * 标准化接口 URL（确保以 /api.php/provide/vod 结尾）
 */
export function normalizeApiUrl(url: string): string {
  url = url.trim()
  if (!url.startsWith('http')) {
    url = 'https://' + url
  }
  try {
    const parsed = new URL(url)
    if (!parsed.pathname.includes('/api.php/provide/vod')) {
      parsed.pathname = '/api.php/provide/vod'
    }
    return parsed.toString()
  } catch {
    return url
  }
}

/**
 * 调用后端 /api/validate 接口验证苹果CMS接口
 * 由服务端完成验证，彻底解决浏览器CORS问题
 */
export async function validateApiEndpoint(
  url: string,
  timeout = 8000
): Promise<{ valid: true; site: ValidatedSite } | { valid: false; error: string }> {
  try {
    const response = await fetch('/api/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, timeout })
    })

    if (!response.ok) {
      const text = await response.text().catch(() => '')
      return {
        valid: false,
        error: `后端验证接口返回 ${response.status}${text ? ': ' + text.substring(0, 100) : ''}`
      }
    }

    const data = await response.json()
    return data
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : '请求验证服务失败，请确保后端已启动（npm run dev:server）'
    }
  }
}

/**
 * 生成导出配置用的 key（基于域名，可读）
 * 例：bfzyapi.com → bfzyapi，caiji.dyttzyapi.com → dyttzyapi
 */
export function generateKey(domain: string): string {
  const clean = domain.toLowerCase().replace(/^www\./, '')
  // 取主域名（去掉顶级域名）
  const parts = clean.split('.')
  let key: string
  if (parts.length >= 3) {
    // 三级域名：取二级+主域名，如 caiji.dyttzyapi.com → dyttzyapi
    key = parts[parts.length - 2]
  } else {
    key = parts[0] || clean
  }
  // 只保留字母数字
  key = key.replace(/[^a-z0-9]/g, '')
  return key.substring(0, 20) || `site_${Date.now()}`
}

/**
 * 去重候选站点列表（按域名去重）
 */
export function deduplicateCandidates(sites: CandidateSite[]): CandidateSite[] {
  const seen = new Set<string>()
  return sites.filter(site => {
    if (seen.has(site.domain)) return false
    seen.add(site.domain)
    return true
  })
}
