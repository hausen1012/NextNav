export interface ExtensionSettings {
  baseUrl: string
  token: string
  defaultCategoryId: number | null
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  baseUrl: '',
  token: '',
  defaultCategoryId: null,
}

// 归一化服务地址：补齐协议、去掉末尾斜杠与查询串；非法地址返回空串。
// 保留路径部分，兼容反向代理下的子路径部署。
export function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return ''

  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`
  let url: URL
  try {
    url = new URL(withScheme)
  } catch {
    return ''
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return ''
  if (!url.hostname) return ''

  return `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, '')}`
}

// 主机权限匹配模式。浏览器匹配模式不含端口，同一主机的所有端口都覆盖。
export function permissionOrigin(baseUrl: string): string | null {
  const base = normalizeBaseUrl(baseUrl)
  if (!base) return null
  const url = new URL(base)
  return `${url.protocol}//${url.hostname}/*`
}

export function isConfigured(settings: ExtensionSettings): boolean {
  return normalizeBaseUrl(settings.baseUrl) !== '' && settings.token.trim() !== ''
}

// 读取存量数据时做一次收敛，避免手改存储或旧版本数据导致运行时异常。
export function parseSettings(raw: unknown): ExtensionSettings {
  const value = (raw ?? {}) as Record<string, unknown>
  const categoryId = Number(value.defaultCategoryId)
  return {
    baseUrl: typeof value.baseUrl === 'string' ? normalizeBaseUrl(value.baseUrl) : '',
    token: typeof value.token === 'string' ? value.token.trim() : '',
    defaultCategoryId: Number.isInteger(categoryId) && categoryId > 0 ? categoryId : null,
  }
}

// 拼接接口地址，参数为已归一化的 baseUrl 与以 / 开头的路径。
export function apiUrl(baseUrl: string, path: string): string {
  return `${normalizeBaseUrl(baseUrl)}${path.startsWith('/') ? path : `/${path}`}`
}

export interface ParsedConfig {
  baseUrl: string
  token: string
}

const URL_PATTERN = /https?:\/\/[^\s"'<>，,；;。！!）)】\]}]+/i
const TOKEN_PATTERN = /[A-Za-z0-9_-]{16,}/g

// 从剪贴板文本中提取服务地址与令牌，兼容「地址 + 令牌」整段复制或单项复制。
export function parseConfigText(text: string): ParsedConfig {
  const trimmed = text.trim()
  if (!trimmed) return { baseUrl: '', token: '' }

  const urlMatch = trimmed.match(URL_PATTERN)
  const rest = urlMatch ? trimmed.replace(urlMatch[0], ' ') : trimmed
  const candidates = rest.match(TOKEN_PATTERN) ?? []
  const token = candidates.reduce((longest, item) => (item.length > longest.length ? item : longest), '')

  return { baseUrl: urlMatch ? normalizeBaseUrl(urlMatch[0]) : '', token }
}
