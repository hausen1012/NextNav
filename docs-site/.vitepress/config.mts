import { defineConfig } from 'vitepress'

export default defineConfig({
  base: '/NextNav/',
  lang: 'zh-CN',
  title: 'NextNav',
  description: '自托管个人网站导航站的安装、配置与使用文档',
  lastUpdated: true,
  themeConfig: {
    nav: [
      { text: '指南', link: '/guide/getting-started', activeMatch: '/guide/' },
      { text: '功能', link: '/features' },
      { text: 'API', link: '/api' },
      { text: '数据模型', link: '/data-model' },
    ],
    sidebar: [
      {
        text: '指南',
        items: [
          { text: '快速开始', link: '/guide/getting-started' },
          { text: '部署', link: '/guide/deployment' },
          { text: '配置', link: '/guide/configuration' },
        ],
      },
      {
        text: '参考',
        items: [
          { text: '功能说明', link: '/features' },
          { text: 'API 契约', link: '/api' },
          { text: '数据模型', link: '/data-model' },
        ],
      },
    ],
    search: {
      provider: 'local',
    },
    socialLinks: [
      { icon: 'github', link: 'https://github.com/hausen1012/NextNav' },
    ],
    outline: { label: '本页目录' },
    lastUpdated: { text: '最后更新' },
    docFooter: { prev: '上一篇', next: '下一篇' },
    footer: {
      message: '基于 VitePress 构建',
      copyright: 'Copyright © 2026 NextNav',
    },
  },
})
