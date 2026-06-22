// 候选站点（未验证）
export interface CandidateSite {
  id: string
  url: string           // 完整 URL
  domain: string        // 域名
  source: string        // 来源（搜索引擎/友链/手动输入）
  status: 'pending' | 'validating' | 'valid' | 'invalid'
  error?: string        // 失败原因
}

// 已验证的站点
export interface ValidatedSite {
  id: string
  url: string
  domain: string
  name: string           // 从接口返回中提取的站点名
  movieCount: number     // total 字段的值
  latency: number        // 响应延迟(ms)
  sampleMovies: string[] // 影片名样本（前5个）
  hasDetail: boolean     // 是否有 detail 字段
  checkedAt: string      // 验证时间
}

// 导出用的 config.json 片段
export interface ExportConfig {
  [key: string]: {
    api: string
    name: string
    detail?: string
  }
}

// 搜索渠道配置
export interface SearchChannel {
  id: string
  name: string
  keyword: string
  enabled: boolean
}

// 验证进度
export interface ValidateProgress {
  total: number
  completed: number
  valid: number
  invalid: number
  validating: number
}

// 搜索策略
export interface SearchStrategy {
  id: string
  label: string
  query: string
  description: string
}

// 友链爬取结果
export interface FriendLink {
  url: string
  text: string
  source: string
}

// 暗色模式
export type ThemeMode = 'light' | 'dark' | 'system'

// 搜索状态
export type SearchStatus = 'idle' | 'searching' | 'done' | 'error'
