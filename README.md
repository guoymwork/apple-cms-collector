# GymTV 资源站采集器

苹果 CMS V10 视频资源站采集接口自动发现与验证工具

## 功能特性

- 🔍 **自动搜索**: 使用多组关键词自动从搜索引擎发现候选资源站
- ✅ **接口验证**: 并发验证候选URL，检查返回是否为合法苹果CMS JSON
- 📊 **结果展示**: 表格展示域名、站点名、影片数、延迟等信息
- 📤 **一键导出**: 复制JSON配置、导出CSV/JSON文件
- 🌙 **暗色模式**: 跟随系统或手动切换
- 📱 **响应式**: 桌面端完整布局，移动端自适应
- 💾 **本地存储**: 搜索历史和验证结果保存在localStorage

## 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 启动开发服务器

```bash
# 同时启动前端(Vite)和后端(搜索代理)
npm run dev

# 或分别启动
npm run dev:client  # 前端 (端口 5173)
npm run dev:server  # 后端 (端口 3002)
```

### 3. 使用

1. 打开浏览器访问 `http://localhost:5173`
2. 选择搜索渠道（默认全选）
3. 点击"开始搜索 & 验证"
4. 等待验证完成，查看有效资源站
5. 点击"复制JSON配置"获取可直接使用的配置

## 项目结构

```
src/
├── App.vue                  # 主布局
├── main.ts                  # 入口文件
├── components/
│   ├── SearchPanel.vue      # 搜索配置面板
│   ├── ResultTable.vue      # 结果表格
│   ├── ValidateProgress.vue # 验证进度条
│   ├── ExportPanel.vue      # 导出面板
│   └── SiteDetail.vue       # 站点详情弹窗
├── composables/
│   ├── useSearch.ts         # 搜索逻辑
│   ├── useValidate.ts       # 接口验证逻辑（并发控制）
│   └── useExport.ts         # 导出逻辑
├── types/
│   └── index.ts             # TypeScript 类型定义
├── utils/
│   ├── validator.ts         # URL/接口校验函数
│   └── format.ts            # 格式化工具
└── server/
    └── search.ts            # Node.js 后端搜索代理
```

## 搜索策略

工具内置6组搜索策略：

| 策略 | 关键词 | 说明 |
|------|--------|------|
| 接口路径直搜 | `api.php/provide/vod 苹果CMS` | 直接搜索接口路径 |
| 中文组合搜索 | `苹果CMS 采集接口 api.php` | 中文+接口路径组合 |
| 精确匹配搜索 | `"api.php/provide/vod" "vod_id"` | 精确匹配JSON key |
| 活跃站搜索 | `采集站 api.php/provide/vod 2024` | 年份限定找活跃站 |
| 播放地址倒推 | `vod_play_url api.php 苹果cms` | 从播放地址倒推 |
| GitHub公开列表 | `site:github.com 苹果CMS 接口` | GitHub公开采集列表 |

## 自定义搜索

在搜索面板中添加自定义关键词，工具会将其加入搜索队列。

## 后端搜索代理

由于浏览器同源策略，前端无法直接调用搜索引擎API，因此需要后端代理：

- **方案A（默认）**: 使用 cheerio 抓取必应搜索结果页
- **方案B**: 调用 SearXNG 自建搜索聚合（需要Docker）
- **方案C**: 调用 Google/Bing Search API（需要API Key）

当前实现为方案A，免费但可能受反爬限制。

### 替换为方案C（推荐）

编辑 `src/server/search.ts`，在 `/api/search` 接口中替换为：

```typescript
// 使用 Bing Search API
const url = `https://api.bing.microsoft.com/v7.0/search?q=${query}`
const resp = await axios.get(url, {
  headers: { 'Ocp-Apim-Subscription-Key': 'YOUR_API_KEY' }
})
const urls = resp.data.webPages.value.map((r: any) => r.url)
```

## 验证标准

对每个候选URL进行以下检查：

1. HTTP状态码是否为200
2. 响应是否为合法JSON
3. `code` 字段是否为1
4. `list` 是否为数组且长度>0
5. `list[0]` 是否包含 `vod_id` 和 `vod_name`

全部通过 → ✅ 有效资源站

## 导出格式

"复制JSON配置"输出的格式可直接粘贴到 `config.json`：

```json
{
  "bfzyapi": {
    "api": "https://bfzyapi.com/api.php/provide/vod",
    "name": "暴风资源"
  },
  "360zy": {
    "api": "https://360zy.com/api.php/provide/vod",
    "name": "360资源",
    "detail": "https://360zy.com/api.php/provide/vod/detail"
  }
}
```

## 已知问题

- 搜索引擎抓取可能受反爬限制，建议配置API Key
- 部分资源站可能屏蔽跨域请求，需要后端代理转发
- 验证并发数过高可能触发站点限流

## 技术栈

- Vue 3 (Composition API + `<script setup>`)
- Vite 5
- TypeScript (严格模式)
- Naive UI（UI组件库）
- Express（后端搜索代理）
- cheerio（HTML解析）

## License

MIT
