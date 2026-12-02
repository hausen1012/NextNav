import { browser } from 'wxt/browser'

interface BadgeApi {
  setBadgeText(details: { text: string }): Promise<void>
  setBadgeBackgroundColor(details: { color: string }): Promise<void>
  setTitle(details: { title: string }): Promise<void>
}

// MV3 使用 browser.action，Firefox MV2 的工具栏 API 为 browser.browserAction。
export function badgeAction(): BadgeApi | null {
  const api = browser as unknown as { action?: BadgeApi; browserAction?: BadgeApi }
  return api.action ?? api.browserAction ?? null
}
