/**
 * 后端搜索代理服务
 * 启动: npx tsx src/server/search.ts
 * 端口: 3002
 *
 * 功能:
 * 1. GET  /api/search?q=关键词  → 返回搜索结果中的候选URL（DuckDuckGo，无需API key）
 * 2. GET  /api/friends?url=站点URL → 返回该站点页面的友链URL
 * 3. POST /api/validate        → 服务端验证苹果CMS接口（解决CORS问题）
 * 4. GET  /api/logs           → 拉取最近后台日志（轮询）
 * 5. GET  /api/logs/stream    → SSE 实时推送后台日志
 */

import express from 'express'
import cors from 'cors'
import axios from 'axios'
import * as cheerio from 'cheerio'

const app = express()
const PORT = 3002

app.use(cors())
app.use(express.json())

// ─────────────────────────────────────────────
// 后台日志系统（内存环形缓冲）
// ─────────────────────────────────────────────

interface LogEntry {
  time: string
  level: 'info' | 'warn' | 'error'
  tag: string
  message: string
  detail?: string
}

const MAX_LOGS = 500
const logBuffer: LogEntry[] = []
let logIdCounter = 0

function addLog(entry: Omit<LogEntry, 'time'>): void {
  const full: LogEntry = {
    ...entry,
    time: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
  }
  logBuffer.push(full)
  if (logBuffer.length > MAX_LOGS) logBuffer.shift()
  const prefix = `[${full.time}] [${full.level.toUpperCase()}] [${full.tag}]`
  if (full.level === 'error') console.error(prefix, full.message, full.detail || '')
  else if (full.level === 'warn') console.warn(prefix, full.message, full.detail || '')
  else console.log(prefix, full.message, full.detail || '')
}

// SSE 客户端列表
const sseClients = new Set<express.Response>()

function broadcastLog(entry: LogEntry): void {
  const data = JSON.stringify(entry)
  for (const res of sseClients) {
    try { res.write(`data: ${data}\n\n`) } catch { sseClients.delete(res) }
  }
}

// ─────────────────────────────────────────────
// 已知资源站列表（保底数据，持续更新）
// ─────────────────────────────────────────────

const KNOWN_SITES = [
  'http://caiji.dyttzyapi.com/api.php/provide/vod',
  'https://json.heimuer.xyz/api.php/provide/vod',
  'https://bfzyapi.com/api.php/provide/vod',
  'https://360zy.com/api.php/provide/vod',
  'https://cj.lziapi.com/api.php/provide/vod',
  'https://bfzy.me/api.php/provide/vod',
  'https://suoniapi.com/api.php/provide/vod',
  'https://yuan.apishequ.com/api.php/provide/vod',
  'https://api.tyaipy.com/api.php/provide/vod',
  'https://api.510ype.com/api.php/provide/vod',
  'https://api.ffzy5.com/api.php/provide/vod',
  'https://api-jk.cc/api.php/provide/vod',
  'https://api.web.li/api.php/provide/vod',
  'https://cj.ys4k.net/api.php/provide/vod',
  'https://api.pptvsp.com/api.php/provide/vod',
  'https://cj.yingziyun.com/api.php/provide/vod',
  'https://api.884888.xyz/api.php/provide/vod',
  'https://cj.haoliku.com/api.php/provide/vod',
  'https://api.zdzw.cc/api.php/provide/vod',
  'https://coveova.com/api.php/provide/vod',
]

// 排除的域名（正版大牌，不需要检测）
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

// ─────────────────────────────────────────────
// 工具函数
// ─────────────────────────────────────────────

function extractDomain(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return url
  }
}

// ─────────────────────────────────────────────
// DuckDuckGo 搜索引擎（无需 API key）
// ─────────────────────────────────────────────

async function searchDuckDuckGo(query: string): Promise<string[]> {
  try {
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}&kl=zh-cn&kp=-2`
    const resp = await axios.get(url, {
      timeout: 15000,
      maxContentLength: 10 * 1024 * 1024,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'zh-CN,zh;q=0.9',
      },
      validateStatus: () => true,
    })

    if (resp.status !== 200) {
      addLog({ level: 'warn', tag: '搜索', message: `DuckDuckGo 主版返回 ${resp.status}，尝试 Lite 版` })
      return await searchDuckDuckGoLite(query)
    }

    const html: string = typeof resp.data === 'string' ? resp.data : String(resp.data)
    const $ = cheerio.load(html)
    const domainSet = new Set<string>()

    // 方法1：从搜索结果链接中提取域名
    $('a.result__a').each((_, el) => {
      try {
        const href = $(el).attr('href') || ''
        const match = href.match(/uddg=(https?%3A%2F%2F[^&]+)/)
        if (match) {
          const decoded = decodeURIComponent(match[1])
          const d = new URL(decoded).hostname
          if (d && !EXCLUDE_DOMAINS.has(d)) domainSet.add(d)
        } else if (href.startsWith('http')) {
          const d = new URL(href).hostname
          if (d && !EXCLUDE_DOMAINS.has(d)) domainSet.add(d)
        }
      } catch {}
    })

    // 方法2：从 snippet 里提取 URL
    $('.result__snippet').each((_, el) => {
      const text = $(el).text()
      const m = text.match(/https?:\/\/[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g)
      if (m) {
        for (const u of m) {
          try {
            const d = new URL(u).hostname
            if (d && !EXCLUDE_DOMAINS.has(d)) domainSet.add(d)
          } catch {}
        }
      }
    })

    // 方法3：正则直接从 HTML 提取包含 api.php/provide/vod 的 URL
    const apiPattern = /https?:\/\/[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:\/[^\s"'<>)]*?)?\/api\.php\/provide\/vod/gi
    for (const m of html.match(apiPattern) || []) {
      try {
        const d = new URL(m).hostname
        if (d && !EXCLUDE_DOMAINS.has(d)) domainSet.add(d)
      } catch {}
    }

    // 拼成完整接口地址
    const API_KEYWORDS = ['api', 'cj', 'caiji', 'zy', 'resource', 'collect', 'vod']
    const results: string[] = []
    for (const domain of domainSet) {
      const lower = domain.toLowerCase()
      const isLikely = API_KEYWORDS.some(kw => lower.includes(kw)) ||
        /\.(com|cc|xyz|tv|me|hk|net|org|top|ink|fun|cfd)$/.test(lower)
      if (isLikely) {
        const full = `https://${domain}/api.php/provide/vod`
        if (!results.includes(full)) results.push(full)
      }
    }

    if (results.length > 0) {
      addLog({ level: 'info', tag: '搜索', message: `DuckDuckGo"${query}"找到${results.length}个候选URL`, detail: results.slice(0, 5).join(' | ') })
      return results.slice(0, 30)
    }

    addLog({ level: 'info', tag: '搜索', message: `DuckDuckGo 主版无结果，尝试 Lite 版` })
    return await searchDuckDuckGoLite(query)

  } catch (err: any) {
    addLog({ level: 'warn', tag: '搜索', message: `DuckDuckGo 搜索失败`, detail: err.message })
    return []
  }
}

/** DuckDuckGo Lite 版（更轻量，更易解析） */
async function searchDuckDuckGoLite(query: string): Promise<string[]> {
  try {
    const url = `https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(query)}&kl=zh-cn`
    const resp = await axios.get(url, {
      timeout: 15000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
        'Accept': 'text/html',
      },
      validateStatus: () => true,
    })

    if (resp.status !== 200) return []

    const html: string = typeof resp.data === 'string' ? resp.data : String(resp.data)
    const $ = cheerio.load(html)
    const domainSet = new Set<string>()

    $('a').each((_, el) => {
      try {
        const href = $(el).attr('href') || ''
        if (href.startsWith('http')) {
          const d = new URL(href).hostname
          if (d && !EXCLUDE_DOMAINS.has(d)) domainSet.add(d)
        }
      } catch {}
    })

    const API_KEYWORDS = ['api', 'cj', 'caiji', 'zy', 'resource', 'collect']
    const results: string[] = []
    for (const domain of domainSet) {
      const lower = domain.toLowerCase()
      if (API_KEYWORDS.some(kw => lower.includes(kw))) {
        const full = `https://${domain}/api.php/provide/vod`
        if (!results.includes(full)) results.push(full)
      }
    }

    addLog({ level: 'info', tag: '搜索', message: `DuckDuckGo Lite"${query}"找到${results.length}个候选URL` })
    return results.slice(0, 30)
  } catch (err: any) {
    addLog({ level: 'warn', tag: '搜索', message: `DuckDuckGo Lite 失败`, detail: err.message })
    return []
  }
}

// ─────────────────────────────────────────────
// 友链爬取
// ─────────────────────────────────────────────

async function crawlFriendLinks(siteUrl: string): Promise<{ url: string; text: string; source: string }[]> {
  try {
    const resp = await axios.get(siteUrl, {
      timeout: 8000,
      maxContentLength: 5 * 1024 * 1024,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept': 'text/html',
      },
      validateStatus: () => true,
    })

    if (resp.status !== 200) return []

    const body: string = typeof resp.data === 'string' ? resp.data : String(resp.data)
    const urlPattern = /https?:\/\/[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:\/[^\s"'<>]*)?/g
    const matches = body.match(urlPattern) || []

    const links: { url: string; text: string; source: string }[] = []
    for (const href of [...new Set(matches)].slice(0, 30)) {
      const cleaned = href.replace(/[)"'>]+$/, '')
      if (!cleaned.startsWith('#') && !cleaned.startsWith('javascript')) {
        const domain = extractDomain(cleaned)
        if (!EXCLUDE_DOMAINS.has(domain)) {
          links.push({ url: cleaned, text: cleaned, source: siteUrl })
        }
      }
    }
    addLog({ level: 'info', tag: '友链', message: `爬取${siteUrl}找到${links.length}个链接` })
    return links
  } catch (err: any) {
    addLog({ level: 'warn', tag: '友链', message: `爬取失败: ${siteUrl}`, detail: err.message })
    return []
  }
}

// ─────────────────────────────────────────────
// 苹果CMS接口验证（服务端执行，无CORS问题）
// ─────────────────────────────────────────────

interface ServerValidateResult {
  valid: boolean
  site?: {
    id: string
    url: string
    domain: string
    name: string
    movieCount: number
    latency: number
    sampleMovies: string[]
    hasDetail: boolean
    checkedAt: string
  }
  error?: string
}

async function validateAppleCMS(url: string, timeout = 8000): Promise<ServerValidateResult> {
  const startTime = Date.now()
  const domain = extractDomain(url)
  addLog({ level: 'info', tag: '验证', message: `开始验证: ${url}` })

  try {
    const response = await axios.get(url, {
      timeout,
      maxContentLength: 50 * 1024 * 1024,
      maxBodyLength: 50 * 1024 * 1024,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/json,text/plain,*/*',
        'Accept-Encoding': 'identity',
        'Connection': 'close',
      },
      validateStatus: () => true,
      responseType: 'text',
    })

    const latency = Date.now() - startTime

    if (response.status !== 200) {
      const msg = `HTTP ${response.status}`
      addLog({ level: 'warn', tag: '验证', message: `${domain} ❌ ${msg}` })
      return { valid: false, error: msg }
    }

    const text: string = typeof response.data === 'string'
      ? response.data
      : String(response.data ?? '')

    if (!text || text.trim().length === 0) {
      addLog({ level: 'warn', tag: '验证', message: `${domain} ❌ 响应体为空` })
      return { valid: false, error: '响应体为空' }
    }

    addLog({ level: 'info', tag: '验证', message: `${domain} 响应大小: ${(text.length / 1024).toFixed(1)}KB` })

    let data: any
    try {
      data = JSON.parse(text)
    } catch (parseErr: any) {
      const snippet = text.substring(0, 200).replace(/\n/g, ' ')
      addLog({ level: 'warn', tag: '验证', message: `${domain} ❌ JSON解析失败`, detail: `${parseErr.message}, 响应前200字: ${snippet}` })
      return { valid: false, error: `非标准JSON响应: ${parseErr.message}` }
    }

    const code = data.code
    if (code !== 1 && code !== '1') {
      addLog({ level: 'warn', tag: '验证', message: `${domain} ❌ code不为1`, detail: `code=${code}` })
      return { valid: false, error: `code字段不为1，实际值: ${code}` }
    }

    const list = data.list
    if (!Array.isArray(list)) {
      addLog({ level: 'warn', tag: '验证', message: `${domain} ❌ list不是数组`, detail: `list类型: ${typeof list}` })
      return { valid: false, error: 'list字段不是数组' }
    }
    if (list.length === 0) {
      addLog({ level: 'warn', tag: '验证', message: `${domain} ❌ list为空` })
      return { valid: false, error: 'list数组为空' }
    }

    const firstItem = list[0]
    if (!(firstItem && 'vod_id' in firstItem)) {
      addLog({ level: 'warn', tag: '验证', message: `${domain} ❌ 缺少vod_id`, detail: `首元素key: ${(firstItem ? Object.keys(firstItem) : []).join(',')}` })
      return { valid: false, error: '缺少vod_id字段' }
    }
    if (!('vod_name' in firstItem)) {
      return { valid: false, error: '缺少vod_name字段' }
    }

    const total = typeof data.total === 'number' ? data.total : list.length
    const sampleMovies: string[] = []
    for (let i = 0; i < Math.min(5, list.length); i++) {
      if (list[i]?.vod_name) sampleMovies.push(String(list[i].vod_name))
    }

    const site = {
      id: `site_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
      url,
      domain,
      name: domain,
      movieCount: total,
      latency,
      sampleMovies,
      hasDetail: !!(firstItem.vod_content || firstItem.vod_pic),
      checkedAt: new Date().toISOString(),
    }

    addLog({ level: 'info', tag: '验证', message: `${domain} ✅ 通过`, detail: `${total}部影片, ${latency}ms, 样本: ${sampleMovies.slice(0, 2).join('、')}` })
    return { valid: true, site }
  } catch (err: any) {
    const latency = Date.now() - startTime
    let msg = err.message || '未知错误'

    if (err.code === 'ECONNABORTED' || msg.includes('timeout')) {
      msg = `连接超时（${timeout}ms）`
    } else if (err.code === 'ENOTFOUND') {
      msg = '域名解析失败'
    } else if (err.code === 'ECONNREFUSED') {
      msg = '连接被拒绝'
    } else if (err.response) {
      msg = `HTTP ${err.response.status}`
    }

    addLog({ level: 'warn', tag: '验证', message: `${domain} ❌ ${msg}`, detail: `耗时: ${latency}ms` })
    return { valid: false, error: msg }
  }
}

// ─────────────────────────────────────────────
// API 路由
// ─────────────────────────────────────────────

/**
 * GET /api/search?q=关键词
 */
app.get('/api/search', async (req, res) => {
  const query = (req.query['q'] as string) || ''

  if (!query) {
    addLog({ level: 'info', tag: '搜索', message: '无关键词，返回已知站点列表' })
    return res.json({ urls: KNOWN_SITES })
  }

  try {
    const urls = await searchDuckDuckGo(query)
    const results = urls.length > 0 ? urls : KNOWN_SITES
    res.json({ urls: results })
  } catch (err: any) {
    addLog({ level: 'error', tag: '搜索', message: '搜索异常', detail: err.message })
    res.json({ urls: KNOWN_SITES })
  }
})

/**
 * GET /api/friends?url=站点URL
 */
app.get('/api/friends', async (req, res) => {
  const url = (req.query['url'] as string) || ''

  if (!url) {
    return res.status(400).json({ error: '缺少url参数' })
  }

  try {
    const links = await crawlFriendLinks(url)
    res.json({ links })
  } catch (err: any) {
    res.status(500).json({ error: err.message || '爬取失败' })
  }
})

/**
 * POST /api/validate
 * Body: { url: string, timeout?: number }
 */
app.post('/api/validate', async (req, res) => {
  const { url, timeout = 8000 } = req.body

  if (!url) {
    return res.status(400).json({ valid: false, error: '缺少url参数' })
  }

  try {
    const result = await validateAppleCMS(url, timeout)
    res.json(result)
  } catch (err: any) {
    addLog({ level: 'error', tag: '验证', message: `验证异常: ${url}`, detail: err.message })
    res.status(500).json({ valid: false, error: err.message || '验证异常' })
  }
})

/**
 * GET /api/logs?after=日志ID
 * 拉取 after 之后的新日志（轮询方式，简单可靠）
 */
app.get('/api/logs', (req, res) => {
  const after = parseInt((req.query['after'] as string) || '0', 10)
  const entries = logBuffer.filter((_, i) => i >= after)
  res.json({ total: logBuffer.length, entries })
})

/**
 * GET /api/logs/stream
 * SSE 实时推送后台日志
 */
app.get('/api/logs/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.flushHeaders()

  for (const entry of logBuffer) {
    res.write(`data: ${JSON.stringify(entry)}\n\n`)
  }

  sseClients.add(res)

  req.on('close', () => {
    sseClients.delete(res)
  })
})

/**
 * 健康检查
 */
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() })
})

app.listen(PORT, () => {
  addLog({ level: 'info', tag: '系统', message: `后端服务启动成功: http://localhost:${PORT}` })
  addLog({ level: 'info', tag: '系统', message: `搜索接口: GET  http://localhost:${PORT}/api/search?q=关键词（DuckDuckGo）` })
  addLog({ level: 'info', tag: '系统', message: `验证接口: POST http://localhost:${PORT}/api/validate` })
  addLog({ level: 'info', tag: '系统', message: `日志接口: GET  http://localhost:${PORT}/api/logs` })
})
