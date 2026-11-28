/** 图标服务预设：内置项与管理员自定义项的读写工具。 */

export interface FaviconPreset {
  name: string
  url: string
}

export const BUILTIN_FAVICON_PRESETS: readonly FaviconPreset[] = [
  { name: '内置服务', url: '/api/favicon/{domain}.png' },
  { name: 'Favicon.im', url: 'https://a.favicon.im/{domain}' },
  { name: 'Google', url: 'https://www.google.com/s2/favicons?domain={domain}&sz=64' },
  { name: 'DuckDuckGo', url: 'https://icons.duckduckgo.com/ip3/{domain}.ico' },
  { name: 'Icon Horse', url: 'https://icon.horse/icon/{domain}' },
  { name: 'favicon.run', url: 'https://favicon.run/favicon?domain={domain}&sz=64' },
  { name: 'Yandex', url: 'https://favicon.yandex.net/favicon/{domain}' },
  { name: 'Unavatar', url: 'https://unavatar.io/{domain}' },
  { name: '酷猫 ICO', url: 'https://ico.kucat.cn/get.php?url={domain}' },
]

const STORAGE_KEY = 'nn-favicon-presets'
export const MAX_FAVICON_PRESETS = 20
const MAX_NAME_LENGTH = 24
const MAX_URL_LENGTH = 300

/** 归一化单个预设，非法输入返回 null。 */
export function normalizeFaviconPreset(input: { name: string; url: string }): FaviconPreset | null {
  const name = input.name.trim()
  const url = input.url.trim()
  if (
    !name ||
    name.length > MAX_NAME_LENGTH ||
    !url ||
    url.length > MAX_URL_LENGTH ||
    /[\r\n]/.test(name + url)
  ) {
    return null
  }
  return { name, url }
}

function collectPresets(values: readonly unknown[]): FaviconPreset[] {
  const seen = new Set<string>()
  const result: FaviconPreset[] = []
  for (const value of values) {
    if (!value || typeof value !== 'object') continue
    const { name, url } = value as Record<string, unknown>
    if (typeof name !== 'string' || typeof url !== 'string') continue
    const preset = normalizeFaviconPreset({ name, url })
    if (!preset) continue
    const key = preset.url.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(preset)
    if (result.length >= MAX_FAVICON_PRESETS) break
  }
  return result
}

/** 解析本地存储的 JSON，丢弃无效与重复项。 */
export function parseFaviconPresets(raw: string | null): FaviconPreset[] {
  if (!raw) return []
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return []
  }
  return Array.isArray(value) ? collectPresets(value) : []
}

/** 地址是否已在给定预设列表中（忽略大小写与首尾空格）。 */
export function hasFaviconPreset(presets: readonly FaviconPreset[], url: string): boolean {
  const key = url.trim().toLowerCase()
  return presets.some((preset) => preset.url.toLowerCase() === key)
}

/** 读取管理员自定义预设；存储不可用或内容损坏时返回空列表。 */
export function loadFaviconPresets(): FaviconPreset[] {
  try {
    return parseFaviconPresets(localStorage.getItem(STORAGE_KEY))
  } catch {
    return []
  }
}

/** 保存自定义预设，返回实际写入的归一化列表。 */
export function saveFaviconPresets(presets: readonly FaviconPreset[]): FaviconPreset[] {
  const normalized = collectPresets(presets)
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized))
  } catch {
    /* 隐私模式下忽略写入失败 */
  }
  return normalized
}
