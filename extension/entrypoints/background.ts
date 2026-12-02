import { defineBackground } from 'wxt/utils/define-background'
import { browser } from 'wxt/browser'
import { ApiError, createApi } from '../lib/api'
import { buildLinkInput, isSavableUrl } from '../lib/nav'
import { isConfigured } from '../lib/settings'
import { readSettings } from '../lib/storage'
import type { MetaResult } from '../lib/types'

const MENU_ID = 'nextnav-save-page'

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(() => {
    void (async () => {
      await browser.contextMenus.removeAll()
      await browser.contextMenus.create({
        id: MENU_ID,
        title: '收藏到 NextNav',
        contexts: ['page', 'link', 'selection'],
      })
    })()
  })

  browser.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId !== MENU_ID) return
    void savePage(info.linkUrl ?? info.pageUrl ?? tab?.url, tab?.title)
  })

  browser.commands.onCommand.addListener(command => {
    if (command !== 'save-current-page') return
    void (async () => {
      const [tab] = await browser.tabs.query({ active: true, currentWindow: true })
      await savePage(tab?.url, tab?.title)
    })()
  })
})

// 工具栏角标即操作结果：✓ 收藏成功（含已存在），! 失败或需配置。
async function savePage(url: string | undefined, title: string | undefined): Promise<void> {
  const settings = await readSettings()
  if (!isConfigured(settings)) {
    await flashBadge('!', '#ef4444')
    await browser.runtime.openOptionsPage()
    return
  }
  if (!isSavableUrl(url)) {
    await flashBadge('!', '#f59e0b')
    return
  }
  if (!settings.defaultCategoryId) {
    await flashBadge('!', '#f59e0b')
    await browser.runtime.openOptionsPage()
    return
  }

  try {
    const api = createApi({ baseUrl: settings.baseUrl, token: settings.token })
    let meta: MetaResult | null = null
    try {
      meta = await api.fetchMeta(url)
    } catch {
      // 抓取失败不阻塞收藏，图标留空由站点图标服务兜底。
      meta = null
    }
    await api.createLink(
      buildLinkInput({ categoryId: settings.defaultCategoryId, url, title }, meta),
    )
    await flashBadge('✓', '#16a34a')
  } catch (error) {
    if (error instanceof ApiError && error.code === 'duplicate_link') {
      await flashBadge('✓', '#16a34a')
      return
    }
    await flashBadge('!', '#ef4444')
  }
}

async function flashBadge(text: string, color: string): Promise<void> {
  await browser.action.setBadgeBackgroundColor({ color })
  await browser.action.setBadgeText({ text })
  setTimeout(() => {
    void browser.action.setBadgeText({ text: '' })
  }, 2500)
}
