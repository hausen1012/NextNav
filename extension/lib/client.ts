import { browser } from 'wxt/browser'
import { ApiError, createApi } from './api'
import { permissionOrigin } from './settings'

// 创建 API 客户端前校验主机权限：权限被撤销时给出可操作的提示，而非误报网络故障。
export async function createAuthorizedApi(config: { baseUrl: string; token: string }) {
  const origin = permissionOrigin(config.baseUrl)
  if (origin) {
    let granted = true
    try {
      granted = await browser.permissions.contains({ origins: [origin] })
    } catch {
      // 权限 API 不可用时交给请求本身处理。
    }
    if (!granted) {
      throw new ApiError(0, 'missing_permission', '缺少站点访问权限，请到设置页重新保存连接')
    }
  }
  return createApi(config)
}
