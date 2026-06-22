import { ref, reactive, computed } from 'vue'
import type { CandidateSite, ValidatedSite, SearchStrategy } from '@/types'
import { normalizeApiUrl, extractDomain, matchesApiPath, deduplicateCandidates } from '@/utils/validator'
import { loadFromStorage, saveToStorage } from '@/utils/format'
import { validateApiEndpoint } from '@/utils/validator'

// ─────────────────────────────────────────────
// 搜索策略
// ─────────────────────────────────────────────
const SEARCH_STRATEGIES: SearchStrategy[] = [
  { id: 's1', label: '接口路径直搜', query: 'api.php/provide/vod 苹果CMS', description: '直接搜索接口路径' },
  { id: 's2', label: '中文组合搜索', query: '苹果CMS 采集接口 api.php', description: '中文+接口路径组合' },
  { id: 's3', label: '精确匹配搜索', query: '"api.php/provide/vod" "vod_id"', description: '精确匹配JSON key' },
  { id: 's4', label: '活跃站搜索', query: '采集站 api.php/provide/vod 2024', description: '年份限定找活跃站' },
  { id: 's5', label: '播放地址倒推', query: 'vod_play_url api.php 苹果cms', description: '从播放地址倒推' },
  { id: 's6', label: 'GitHub公开列表', query: 'site:github.com 苹果CMS 接口', description: 'GitHub公开采集列表' },
]

const KNOWN_SITES: { url: string; name: string }[] = [
  { url: 'http://caiji.dyttzyapi.com/api.php/provide/vod', name: '电影天堂资源' },
  { url: 'https://json.heimuer.xyz/api.php/provide/vod', name: '黑木耳' },
  { url: 'https://bfzyapi.com/api.php/provide/vod', name: '暴风资源' },
  { url: 'https://360zy.com/api.php/provide/vod', name: '360资源' },
  { url: 'https://cj.lziapi.com/api.php/provide/vod', name: '量子资源站' },
  { url: 'https://bfzy.me/api.php/provide/vod', name: '暴风备用' },
  { url: 'https://suoniapi.com/api.php/provide/vod', name: '索尼资源' },
  { url: 'https://yuan.apishequ.com/api.php/provide/vod', name: '猿资源' },
  { url: 'https://api.tyaipy.com/api.php/provide/vod', name: '天雁' },
  { url: 'https://api.510ype.com/api.php/provide/vod', name: '我要排' },
  { url: 'https://api.ffzy5.com/api.php/provide/vod', name: '非凡资源' },
  { url: 'https://api-jk.cc/api.php/provide/vod', name: 'JK资源' },
  { url: 'https://api.web.li/api.php/provide/vod', name: '微栗资源' },
  { url: 'https://cj.ys4k.net/api.php/provide/vod', name: '4K影视' },
  { url: 'https://api.pptvsp.com/api.php/provide/vod', name: 'PPTV资源' },
  { url: 'https://cj.yingziyun.com/api.php/provide/vod', name: '影自云' },
  { url: 'https://api.884888.xyz/api.php/provide/vod', name: '8848资源' },
  { url: 'https://cj.haoliku.com/api.php/provide/vod', name: '好利库' },
  { url: 'https://api.zdzw.cc/api.php/provide/vod', name: '最大中文' },
  { url: 'https://coveova.com/api.php/provide/vod', name: 'CoveOVA' },
]

// 排除的域名（正版大牌/不需要检测的）
const EXCLUDE_DOMAINS = new Set([
  'youtube.com',
  'bilibili.com',
  'bilibili.tv',
  'netflix.com',
  'iqiyi.com',
  'youku.com',
  'tencent.com',
  'weibo.com',
  'douyin.com',
  'qq.com',
  'apple.com',
  'microsoft.com',
  'github.com',
  'baidu.com',
  'google.com',
  'bing.com',
  'duckduckgo.com',
])

// 域名 → 站点名称映射
const DOMAIN_NAME_MAP: Record<string, string> = {
  'caiji.dyttzyapi.com': '电影天堂',
  'dyttzyapi.com':           '电影天堂',
  'json.heimuer.xyz':       '黑木耳',
  'heimuer.xyz':             '黑木耳',
  'bfzyapi.com':             '暴风资源',
  '360zy.com':               '360资源',
  'cj.lziapi.com':          '量子资源',
  'lziapi.com':              '量子资源',
  'bfzy.me':                 '暴风',
  'suoniapi.com':            '索尼资源',
  'yuan.apishequ.com':      '猿资源',
  'api.tyaipy.com':          '天雁',
  'api.510ype.com':         '我要排',
  'api.ffzy5.com':          '非凡资源',
  'api-jk.cc':              'JK资源',
  'api.web.li':             '微栗资源',
  'cj.ys4k.net':            '4K影视',
  'api.pptvsp.com':         'PPTV资源',
}

export function domainToName(domain: string): string {
  if (DOMAIN_NAME_MAP[domain]) return DOMAIN_NAME_MAP[domain]
  const parts = domain.split('.')
  if (parts.length > 2) {
    const mainDomain = parts.slice(-2).join('.')
    if (DOMAIN_NAME_MAP[mainDomain]) return DOMAIN_NAME_MAP[mainDomain]
  }
  return domain
    .replace(/^www\./, '')
    .replace(/\.(com|cc|xyz|tv|me|hk|net|org|info|top|ink|cfd|fun)$/, '')
    .replace(/\./g, '-')
}

// ─────────────────────────────────────────────
// 合并后的主 Composable
// ─────────────────────────────────────────────
export function useSearch() {
  const strategies = ref<SearchStrategy[]>([...SEARCH_STRATEGIES])
  const enabledStrategies = ref<string[]>(
    SEARCH_STRATEGIES.map(s => s.id)
  )
  const customKeywords = ref<string[]>(loadFromStorage<string[]>('customKeywords', []))
  const searchStatus = ref<'idle' | 'searching' | 'done' | 'error'>('idle')
  const searchError = ref('')
  const candidates = ref<CandidateSite[]>([])
  const searchHistory = ref<string[]>(loadFromStorage<string[]>('searchHistory', []))

  // 验证状态
  const concurrency = ref(loadFromStorage<number>('concurrency', 10))
  const timeoutMs = ref(loadFromStorage<number>('timeout', 8000))
  const validatedSites = ref<ValidatedSite[]>(loadFromStorage<ValidatedSite[]>('validatedSites', []))
  syncSiteNames(validatedSites.value)
  const progress = reactive<ValidateProgress>({
    total: 0, completed: 0, valid: 0, invalid: 0, validating: 0
  })
  const isValidating = ref(false)
  const validationErrors = ref<{ url: string; error: string }[]>([])

  // 计算属性
  const activeStrategies = computed(() =>
    strategies.value.filter(s => enabledStrategies.value.includes(s.id))
  )
  const passRate = computed(() =>
    progress.completed === 0 ? 0 : Math.round((progress.valid / progress.completed) * 100)
  )
  const progressPercent = computed(() =>
    progress.total === 0 ? 0 : Math.round((progress.completed / progress.total) * 100)
  )
  // 超时秒数（供模板使用，避免 NaN）
  const timeoutSec = computed(() => Math.round(timeoutMs.value / 1000))

  // ── 搜索策略控制 ──

  function toggleStrategy(id: string) {
    const idx = enabledStrategies.value.indexOf(id)
    if (idx !== -1) {
      enabledStrategies.value.splice(idx, 1)
    } else {
      enabledStrategies.value.push(id)
    }
    enabledStrategies.value = [...enabledStrategies.value]
  }

  function addCustomKeyword(keyword: string) {
    const kw = keyword.trim()
    if (kw && !customKeywords.value.includes(kw)) {
      customKeywords.value.push(kw)
      saveToStorage('customKeywords', customKeywords.value)
    }
  }

  function removeCustomKeyword(index: number) {
    customKeywords.value.splice(index, 1)
    saveToStorage('customKeywords', customKeywords.value)
  }

  // ── 后端搜索 ──

  async function searchWithBackend(query: string): Promise<string[]> {
    try {
      const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`, {
        signal: AbortSignal.timeout(15000)
      })
      if (!response.ok) throw new Error(`搜索失败: ${response.status}`)
      const data = await response.json()
      return (data.urls || []).filter((u: string) => {
        const domain = extractDomain(u)
        return !EXCLUDE_DOMAINS.has(domain)
      })
    } catch (err) {
      console.warn(`[搜索] 失败 (${query}):`, err)
      return []
    }
  }

  // ── 主搜索 ──

  async function performSearch(): Promise<CandidateSite[]> {
    searchStatus.value = 'searching'
    searchError.value = ''
    const results: CandidateSite[] = []

    try {
      const promises = activeStrategies.value.map(async (s) => {
        const urls = await searchWithBackend(s.query)
        return urls.map(url => normalizeApiUrl(url))
      })

      for (const kw of customKeywords.value) {
        promises.push(
          searchWithBackend(kw).then(urls => urls.map(url => normalizeApiUrl(url)))
        )
      }

      const allUrlGroups = await Promise.allSettled(promises)
      const allUrls: string[] = []
      for (const r of allUrlGroups) {
        if (r.status === 'fulfilled') allUrls.push(...r.value)
      }

      for (const url of allUrls) {
        if (matchesApiPath(url)) {
          const domain = extractDomain(url)
          if (EXCLUDE_DOMAINS.has(domain)) continue
          results.push({
            id: `candidate_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
            url,
            domain,
            source: '搜索引擎',
            status: 'pending'
          })
        }
      }

      // 保底：无搜索结果时用已知站点
      if (results.length === 0) {
        for (const site of KNOWN_SITES) {
          results.push({
            id: `known_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            url: site.url,
            domain: extractDomain(site.url),
            source: '已知站点',
            status: 'pending'
          })
        }
      }

      const deduped = deduplicateCandidates(results)
      candidates.value = deduped

      const timestamp = new Date().toLocaleString()
      searchHistory.value.unshift(timestamp)
      if (searchHistory.value.length > 20) searchHistory.value.pop()
      saveToStorage('searchHistory', searchHistory.value)

      searchStatus.value = 'done'
      return deduped
    } catch (err) {
      searchError.value = err instanceof Error ? err.message : '搜索失败'
      searchStatus.value = 'error'

      const fallback = KNOWN_SITES.map(site => ({
        id: `fallback_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        url: site.url,
        domain: extractDomain(site.url),
        source: '已知站点（保底）',
        status: 'pending' as const
      }))
      candidates.value = fallback
      return fallback
    }
  }

  // ── 友链爬取 ──

  async function crawlFriendLinks(sourceUrl: string): Promise<CandidateSite[]> {
    try {
      const response = await fetch(`/api/friends?url=${encodeURIComponent(sourceUrl)}`, {
        signal: AbortSignal.timeout(10000)
      })
      if (!response.ok) throw new Error('友链爬取失败')
      const data = await response.json()
      const links: { url: string; source: string }[] = data.links || []

      const results: CandidateSite[] = []
      for (const link of links) {
        const url = normalizeApiUrl(link.url)
        if (matchesApiPath(url)) {
          const domain = extractDomain(url)
          if (EXCLUDE_DOMAINS.has(domain)) continue
          results.push({
            id: `friend_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
            url,
            domain,
            source: `友链(${link.source})`,
            status: 'pending'
          })
        }
      }

      const deduped = deduplicateCandidates([...candidates.value, ...results])
      candidates.value = deduped
      return results
    } catch (err) {
      console.warn('[友链] 失败:', err)
      return []
    }
  }

  // ── 手动添加 ──

  function addManualUrls(urlText: string): CandidateSite[] {
    const urls = urlText.split('\n').map(u => u.trim()).filter(Boolean)
    const results: CandidateSite[] = []

    for (const rawUrl of urls) {
      const url = normalizeApiUrl(rawUrl)
      const domain = extractDomain(url)
      if (EXCLUDE_DOMAINS.has(domain)) continue
      results.push({
        id: `manual_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
        url,
        domain,
        source: '手动输入',
        status: 'pending'
      })
    }

    const deduped = deduplicateCandidates([...candidates.value, ...results])
    candidates.value = deduped
    return results
  }

  function clearCandidates() {
    candidates.value = []
  }

  // ====== 验证逻辑 ======

  async function validateSingle(candidateId: string): Promise<ValidatedSite | null> {
    const candidate = candidates.value.find(c => c.id === candidateId)
    if (!candidate) return null

    candidate.status = 'validating'
    progress.validating++

    try {
      const result = await validateApiEndpoint(candidate.url, timeoutMs.value)

      if (result.valid) {
        if (result.site) {
          result.site.name = domainToName(result.site.domain)
        }
        candidate.status = 'valid'
        progress.valid++
        validatedSites.value.push(result.site)
        return result.site
      } else {
        candidate.status = 'invalid'
        candidate.error = result.error
        progress.invalid++
        validationErrors.value.push({ url: candidate.url, error: result.error })
        return null
      }
    } catch (err) {
      candidate.status = 'invalid'
      candidate.error = err instanceof Error ? err.message : '未知错误'
      progress.invalid++
      validationErrors.value.push({ url: candidate.url, error: candidate.error })
      return null
    } finally {
      progress.validating--
      progress.completed++
    }
  }

  /**
   * 批量验证（修复版并发控制）
   * 使用固定数量的 worker，每个 worker 用 for 循环串行处理自己的任务队列
   * 单个失败不影响其他 worker
   */
  async function validateBatch(targets: CandidateSite[]): Promise<ValidatedSite[]> {
    isValidating.value = true
    progress.total = targets.length
    progress.completed = 0
    progress.valid = 0
    progress.invalid = 0
    progress.validating = 0
    validationErrors.value = []

    const results: ValidatedSite[] = []
    let nextIdx = 0
    const total = targets.length
    const conc = Math.min(Math.max(concurrency.value, 1), 50)

    // 每个 worker 处理一个任务槽位
    async function worker(): Promise<void> {
      while (true) {
        const i = nextIdx++
        if (i >= total) break
        const candidate = targets[i]
        try {
          const result = await validateSingle(candidate.id)
          if (result) results.push(result)
        } catch (err) {
          console.warn('[validateBatch] 单个验证异常:', candidate.url, err)
        }
        // 每个任务之间延迟 300ms，避免请求过快被封
        if (nextIdx < total) {
          await new Promise(r => setTimeout(r, 300))
        }
      }
    }

    // 启动并发 worker
    const workers: Promise<void>[] = []
    for (let w = 0; w < conc; w++) {
      workers.push(worker())
    }

    // 用 allSettled 保证单个 reject 不影响其他
    const settled = await Promise.allSettled(workers)
    for (const [i, s] of settled.entries()) {
      if (s.status === 'rejected') {
        console.error(`[validateBatch] Worker ${i} 异常退出:`, (s as PromiseRejectedResult).reason)
      }
    }

    syncSiteNames(validatedSites.value)
    saveToStorage('validatedSites', validatedSites.value)
    isValidating.value = false

    console.log(`[验证完成] 成功${progress.valid}/${progress.total}，失败${progress.invalid}`)
    return results
  }

  async function validateAll(): Promise<ValidatedSite[]> {
    const pending = candidates.value.filter(
      c => c.status === 'pending' || c.status === 'invalid'
    )
    if (pending.length === 0) return []
    return validateBatch(pending)
  }

  async function validateOnly(urls: string[]): Promise<ValidatedSite[]> {
    const targets: CandidateSite[] = []
    for (const url of urls) {
      const normalized = normalizeApiUrl(url)
      const domain = extractDomain(normalized)
      if (EXCLUDE_DOMAINS.has(domain)) continue
      const existing = candidates.value.find(c => c.domain === domain)
      if (existing) {
        existing.status = 'pending'
        targets.push(existing)
      } else {
        const newCandidate: CandidateSite = {
          id: `manual_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
          url: normalized,
          domain,
          source: '手动输入',
          status: 'pending'
        }
        candidates.value.push(newCandidate)
        targets.push(newCandidate)
      }
    }
    return validateBatch(targets)
  }

  // ── 验证结果管理 ──

  function removeValidated(id: string) {
    const idx = validatedSites.value.findIndex(s => s.id === id)
    if (idx !== -1) {
      const domain = validatedSites.value[idx].domain
      validatedSites.value.splice(idx, 1)
      saveToStorage('validatedSites', validatedSites.value)
      const c = candidates.value.find(c => c.domain === domain)
      if (c) c.status = 'pending'
    }
  }

  function clearValidated() {
    validatedSites.value = []
    validationErrors.value = []
    saveToStorage('validatedSites', [])
    for (const c of candidates.value) {
      if (c.status === 'valid') c.status = 'pending'
    }
  }

  // ── 并发/超时设置 ──

  function setConcurrency(n: number) {
    concurrency.value = Math.max(1, Math.min(50, n))
    saveToStorage('concurrency', concurrency.value)
  }

  function setTimeoutMs(ms: number) {
    timeoutMs.value = Math.max(3000, Math.min(60000, ms))
    saveToStorage('timeout', timeoutMs.value)
  }

  // ====== 返回 ======
  return {
    // 搜索状态
    strategies,
    enabledStrategies,
    customKeywords,
    searchStatus,
    searchError,
    candidates,
    searchHistory,
    activeStrategies,

    // 验证状态
    concurrency,
    timeoutMs,
    timeoutSec,
    validatedSites,
    progress,
    isValidating,
    validationErrors,
    passRate,
    progressPercent,

    // 搜索方法
    toggleStrategy,
    addCustomKeyword,
    removeCustomKeyword,
    performSearch,
    crawlFriendLinks,
    addManualUrls,
    clearCandidates,

    // 验证方法
    validateAll,
    validateOnly,
    removeValidated,
    clearValidated,
    setConcurrency,
    setTimeoutMs,

    // 常量
    KNOWN_SITES
  }
}

/**
 * 批量同步 validatedSites 中的 name 字段为友好名称
 */
function syncSiteNames(sites: ValidatedSite[]) {
  for (const site of sites) {
    site.name = domainToName(site.domain)
  }
}
