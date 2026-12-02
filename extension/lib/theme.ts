// 跟随系统深浅色：模板通过 <html class="dark"> 切换令牌。
export function applySystemTheme(): void {
  const query = window.matchMedia('(prefers-color-scheme: dark)')
  const sync = () => {
    document.documentElement.classList.toggle('dark', query.matches)
    document.documentElement.style.colorScheme = query.matches ? 'dark' : 'light'
  }
  sync()
  query.addEventListener('change', sync)
}
