import { storage } from 'wxt/utils/storage'
import {
  isEmptyAddDraft,
  isEmptySettingsDraft,
  parseAddDraft,
  parseSettingsDraft,
  type AddDraft,
} from './drafts'
import { DEFAULT_SETTINGS, parseSettings, type ExtensionSettings } from './settings'
import type { HomeResponse } from './types'

export interface HomeCache {
  fetchedAt: number
  data: HomeResponse
}

const settingsItem = storage.defineItem<ExtensionSettings>('local:settings', {
  fallback: DEFAULT_SETTINGS,
})

const homeCacheItem = storage.defineItem<unknown>('local:homeCache', {
  fallback: null,
})

// 未提交的表单放 session 区：弹窗关闭后仍在，浏览器退出即清空。
const settingsDraftItem = storage.defineItem<unknown>('session:settingsDraft', {
  fallback: null,
})

const addDraftItem = storage.defineItem<unknown>('session:addDraft', {
  fallback: null,
})

const activeTabItem = storage.defineItem<unknown>('session:activeTab', {
  fallback: null,
})

export async function readSettings(): Promise<ExtensionSettings> {
  return parseSettings(await settingsItem.getValue())
}

export async function saveSettings(next: ExtensionSettings): Promise<void> {
  await settingsItem.setValue(parseSettings(next))
}

export async function readHomeCache(): Promise<HomeCache | null> {
  const value = await homeCacheItem.getValue()
  return isHomeCache(value) ? value : null
}

export async function writeHomeCache(data: HomeResponse): Promise<void> {
  await homeCacheItem.setValue({ fetchedAt: Date.now(), data } satisfies HomeCache)
}

export async function readSettingsDraft(): Promise<ExtensionSettings | null> {
  const draft = parseSettingsDraft(await settingsDraftItem.getValue())
  return draft && !isEmptySettingsDraft(draft) ? draft : null
}

export async function writeSettingsDraft(draft: ExtensionSettings): Promise<void> {
  await settingsDraftItem.setValue(draft)
}

export async function clearSettingsDraft(): Promise<void> {
  await settingsDraftItem.setValue(null)
}

export async function readAddDraft(): Promise<AddDraft | null> {
  const draft = parseAddDraft(await addDraftItem.getValue())
  return draft && !isEmptyAddDraft(draft) ? draft : null
}

export async function writeAddDraft(draft: AddDraft): Promise<void> {
  await addDraftItem.setValue(draft)
}

export async function clearAddDraft(): Promise<void> {
  await addDraftItem.setValue(null)
}

export async function readActiveTab(): Promise<string | null> {
  const value = await activeTabItem.getValue()
  return typeof value === 'string' && value !== '' ? value : null
}

export async function writeActiveTab(tab: string): Promise<void> {
  await activeTabItem.setValue(tab)
}

function isHomeCache(value: unknown): value is HomeCache {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<HomeCache>
  return typeof candidate.fetchedAt === 'number' && Array.isArray(candidate.data?.groups)
}
