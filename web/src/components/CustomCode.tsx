import { useSettings } from '@/lib/query'

/** 全站注入管理端配置的自定义样式；管理端不注入，避免自定义样式影响操作。 */
export function CustomCode() {
  const { data } = useSettings()
  const css = data?.site.customCss ?? ''
  const enabled = !window.location.pathname.startsWith('/admin')

  if (!enabled || !css) return null
  return <style>{css}</style>
}
