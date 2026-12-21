import { defineConfig } from 'vitest/config'
import type { ProxyOptions } from 'vite'
import react from '@vitejs/plugin-react'

// 开发代理让浏览器请求保持同源，避免前端端口回退（如 5173 被占用改用 5174）时
// 转发的 Origin 不在后端 CORS 白名单内而被拒绝。
function backendProxy(): ProxyOptions {
  return {
    target: process.env.VITE_PROXY_TARGET || 'http://localhost:8080',
    configure(proxy) {
      proxy.on('proxyReq', (proxyReq) => {
        proxyReq.removeHeader('origin')
      })
    },
  }
}

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': backendProxy(),
      '/uploads': backendProxy(),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
