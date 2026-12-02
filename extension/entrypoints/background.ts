import { defineBackground } from 'wxt/utils/define-background'
import { browser } from 'wxt/browser'
import { badgeAction } from '../lib/action'
import { ApiError, errorText } from '../lib/api'
import { createAuthorizedApi } from '../lib/client'
import { buildLinkInput, isSavableUrl } from '../lib/nav'
import { isConfigured } from '../lib/settings'
import { readSettings } from '../lib/storage'
import type { MetaResult } from '../lib/types'

const MENU_ID = 'nextnav-save-page'
const ACTION_TITLE = 'NextNav'
const BADGE_CLEAR_MS = 2500
let badgeTimer: ReturnType<typeof setTimeout> | null = null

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
    // 链接右键时页面标题并非链接标题，交由站点信息抓取决定；Firefox 可提供链接文字。
    const linkText = (info as { linkText?: string }).linkText?.trim()
    const title = info.linkUrl ? linkText || undefined : tab?.title
    void savePage(info.linkUrl ?? info.pageUrl ?? tab?.url, title)
  })

  browser.commands.onCommand.addListener(command => {
    if (command !== 'save-current-page') return
    void (async () => {
      const [tab] = await browser.tabs.query({ active: true, currentWindow: true })
      await savePage(tab?.url, tab?.title)
    })()
  })
})

// 工具栏角标即操作结果：✓ 收藏成功（含已存在），! 失败或需配置；悬停标题给出原因。
async function savePage(url: string | undefined, title: string | undefined): Promise<void> {
  const settings = await readSettings()
  if (!isConfigured(settings)) {
    await flashBadge('!', '#ef4444', '未连接导航站，请先在设置中填写服务地址与令牌')
    await browser.runtime.openOptionsPage()
    return
  }
  if (!isSavableUrl(url)) {
    await flashBadge('!', '#f59e0b', '当前页面不支持收藏')
    return
  }
  if (!settings.defaultCategoryId) {
    await flashBadge('!', '#f59e0b', '请先在设置中选择默认分类')
    await browser.runtime.openOptionsPage()
    return
  }

  try {
    const api = await createAuthorizedApi({ baseUrl: settings.baseUrl, token: settings.token })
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
    const text = errorText(error)
    await flashBadge('!', '#ef4444', `收藏失败：${text.length > 80 ? `${text.slice(0, 80)}…` : text}`)
  }
}

async function flashBadge(text: string, color: string, title?: string): Promise<void> {
  const action = badgeAction()
  if (!action) return
  if (badgeTimer !== null) {
    clearTimeout(badgeTimer)
    badgeTimer = null
  }
  try {
    await action.setBadgeBackgroundColor({ color })
    await action.setBadgeText({ text })
    badgeTimer = setTimeout(() => {
      void action.setBadgeText({ text: '' })
      badgeTimer = null
    }, BADGE_CLEAR_MS)
    await action.setTitle({ title: title ?? ACTION_TITLE })
  } catch {
    // 角标或标题不可用时不影响收藏结果。
  }
}
