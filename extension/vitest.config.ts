import { defineConfig } from 'vitest/config'

// 只覆盖 lib 下的纯逻辑，不引入扩展运行时，避免测试依赖浏览器 API。
export default defineConfig({
  test: {
    environment: 'node',
    include: ['lib/**/*.test.ts'],
  },
})
