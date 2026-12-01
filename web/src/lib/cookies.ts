/** 基于 document.cookie 的读写工具。 */

const DEFAULT_MAX_AGE = 60 * 60 * 24 * 7 // 7 days

/** 按名称读取 Cookie，不存在时返回 undefined。 */
export function getCookie(name: string): string | undefined {
  if (typeof document === 'undefined') return undefined

  const value = `; ${document.cookie}`
  const parts = value.split(`; ${name}=`)
  if (parts.length === 2) {
    const cookieValue = parts.pop()?.split(';').shift()
    return cookieValue
  }
  return undefined
}

/** 写入 Cookie，默认有效期 7 天。 */
export function setCookie(
  name: string,
  value: string,
  maxAge: number = DEFAULT_MAX_AGE
): void {
  if (typeof document === 'undefined') return

  document.cookie = `${name}=${value}; path=/; max-age=${maxAge}`
}

