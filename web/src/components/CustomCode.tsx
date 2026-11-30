import { useEffect } from 'react'
import { useSettings } from '@/lib/query'

// 脚本按代码内容去重：脚本副作用不可撤销，同一段代码每页只执行一次。
const executedScripts = new Set<string>()

/** 全站注入管理端配置的自定义样式与脚本；管理端不注入，避免自定义代码影响操作。 */
export function CustomCode() {
  const { data } = useSettings()
  const css = data?.site.customCss ?? ''
  const js = data?.site.customJs ?? ''
  const enabled = !window.location.pathname.startsWith('/admin')

  useEffect(() => {
    if (!enabled || !js || executedScripts.has(js)) return
    const script = document.createElement('script')
    script.textContent = js
    document.body.appendChild(script)
    executedScripts.add(js)
  }, [enabled, js])

  if (!enabled || !css) return null
  return <style>{css}</style>
}
