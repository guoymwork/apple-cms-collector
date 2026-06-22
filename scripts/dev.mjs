#!/usr/bin/env node
/**
 * 开发脚本：同时启动 Vite 前端和后端搜索服务
 * 使用方式: node scripts/dev.mjs 或 npm run dev
 */

import { spawn } from 'child_process'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)
const root = join(__dirname, '..')

let viteProc = null
let serverProc = null

function startVite() {
  console.log('[dev] 启动 Vite 前端服务...')
  viteProc = spawn('npx', ['vite'], {
    cwd: root,
    stdio: 'inherit',
    shell: true
  })
}

function startServer() {
  console.log('[dev] 启动后端搜索服务...')
  serverProc = spawn('npx', ['tsx', 'src/server/search.ts'], {
    cwd: root,
    stdio: 'inherit',
    shell: true
  })
}

function cleanup() {
  console.log('\n[dev] 关闭服务...')
  if (viteProc) viteProc.kill()
  if (serverProc) serverProc.kill()
  process.exit(0)
}

process.on('SIGINT', cleanup)
process.on('SIGTERM', cleanup)

// 启动服务
startServer()
// 等待2秒让后端先启动
setTimeout(() => {
  startVite()
}, 2000)

// 保持进程运行
process.stdin.resume()
