// Theme handling. Templates use `.dark` on <html>; we drive it from a stored
// preference and rewrite the root element synchronously before React mounts
// (see index.html) so there is no flash.

export type Theme = 'light' | 'dark'

export interface ThemeInputs {
  siteDefault: string | null | undefined
  saved: string | null | undefined
  prefersDark: boolean
}

const KEY = 'nn-theme'

// 按本地覆盖、站点默认、系统偏好的顺序解析最终主题。
export function resolveTheme({ siteDefault, saved, prefersDark }: ThemeInputs): Theme {
  if (saved === 'light' || saved === 'dark') return saved
  if (siteDefault === 'light' || siteDefault === 'dark') return siteDefault
  return prefersDark ? 'dark' : 'light'
}

export function getTheme(): Theme {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

export function applyTheme(theme: Theme, persist = true) {
  const root = document.documentElement
  root.classList.toggle('dark', theme === 'dark')
  root.style.colorScheme = theme

  // Keep the data attribute in sync: it is what index.html and any
  // CSS-selector-based theming reads.
  root.setAttribute('data-theme', theme)
  if (persist) {
    try {
      localStorage.setItem(KEY, theme)
    } catch {
      /* private mode */
    }
  }
}

// 读取本机主题选择；存储不可用时返回空。
export function readSavedTheme(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

export function toggleTheme() {
  applyTheme(getTheme() === 'dark' ? 'light' : 'dark')
}

// 清除本机主题选择，恢复由站点默认与系统偏好决定。
export function resetTheme() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* 隐私模式 */
  }
}