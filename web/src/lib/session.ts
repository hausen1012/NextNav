import { api } from './api'
import { clearSessionCache } from './query'

let signingOut = false

// 退出登录期间管理端跳过鉴权重定向，避免先跳登录页再回前台。
export function isSigningOut() {
  return signingOut
}

// 退出登录：注销服务端会话、清理本地缓存后整页返回前台。
export async function signOut() {
  signingOut = true
  try {
    await api.logout()
  } catch (err) {
    // 会话可能已失效，忽略失败并继续清理本地状态。
    console.warn('退出登录请求失败', err)
  }
  try {
    await clearSessionCache()
  } catch (err) {
    console.warn('清理会话缓存失败', err)
  }
  window.location.replace('/')
}
