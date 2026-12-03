import { useHome } from '@/lib/query'

/** 全站注入管理端配置的自定义样式；管理端不注入，避免自定义样式影响操作。 */
export function CustomCode() {
  if (window.location.pathname.startsWith('/admin')) return null
  return <CustomStyles />
}

function CustomStyles() {
  const { data } = useHome()
  const css = data?.site.customCss ?? ''
  if (!css) return null
  return <style>{css}</style>
}
