/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface Window {
  /** 入口脚本已执行标记，供 index.html 的自愈脚本区分资源加载失败与运行期异常。 */
  __nextnavEntryLoaded?: boolean
}
