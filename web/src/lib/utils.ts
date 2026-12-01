import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Deterministic hue in [0, 360) derived from a string. */
export function hashHue(input: string): number {
  let h = 0
  for (let i = 0; i < input.length; i++) {
    h = (h * 31 + input.charCodeAt(i)) % 360
  }
  return h
}

/** First character of a title, uppercased; `?` when empty. */
export function initialOf(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) return '?'
  return Array.from(trimmed)[0].toUpperCase()
}

/** 解析二级分类当前选中项：优先指定项，缺省或失效时回退第一个。 */
export function resolveActiveSubCategory<T extends { id: number }>(
  categories: T[],
  selectedId?: number,
): T | undefined {
  return categories.find((c) => c.id === selectedId) ?? categories[0]
}

/** Host without a leading `www.`; falls back to the raw input. */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

/** 补齐协议后解析 URL，无法解析时返回 null */
function parseRawUrl(rawUrl: string): URL | null {
  const trimmed = rawUrl.trim()
  if (!trimmed) return null
  try {
    return new URL(trimmed.startsWith('http://') || trimmed.startsWith('https://')
      ? trimmed
      : `https://${trimmed}`)
  } catch {
    return null
  }
}

/** 提取 URL 的主机名与端口（如 www.amjun.com:8080），忽略协议与路径，默认端口自动省略 */
export function extractDomain(rawUrl: string): string {
  return parseRawUrl(rawUrl)?.host ?? ''
}

/** 根据全局 Favicon 服务模板与目标网页 URL 生成最终图标地址 */
export function formatFaviconUrl(template?: string | null, rawUrl?: string | null): string | null {
  if (!template || !rawUrl) return null
  const tmpl = template.trim()
  const parsed = parseRawUrl(rawUrl)
  if (!tmpl || !parsed) return null
  // 本站图标代理支持端口，公共图标服务只认主机名
  const domain = tmpl.includes('/api/favicon/') ? parsed.host : parsed.hostname
  if (!domain) return null

  if (tmpl.includes('{domain}')) {
    return tmpl.replace('{domain}', domain)
  }
  if (tmpl.endsWith('/')) {
    return `${tmpl}${domain}`
  }
  return `${tmpl}/${domain}`
}

/** 链接是否命中检索词：标题、地址、主机名与描述。检索词需已小写并去空白。 */
export function matchLink(
  link: { title: string; url: string; description?: string | null },
  query: string,
): boolean {
  if (!query) return true
  return (
    link.title.toLowerCase().includes(query) ||
    link.url.toLowerCase().includes(query) ||
    hostOf(link.url).toLowerCase().includes(query) ||
    Boolean(link.description && link.description.toLowerCase().includes(query))
  )
}