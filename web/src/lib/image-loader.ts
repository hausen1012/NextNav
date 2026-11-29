// 内存中已成功加载的图片缓存集合，避免同会话重复加载闪烁
const loadedImageUrls = new Set<string>()

// 会话内加载失败（含超时）的图片集合，避免对无法获取的图片反复发起请求
const failedImageUrls = new Set<string>()

/** 图标加载超时时间：超时后按失败处理，由调用方降级为默认图标 */
export const IMAGE_LOAD_TIMEOUT_MS = 30_000

/**
 * 检查图片 URL 是否已在当前会话中成功加载过
 */
export function isImageCached(url: string | null | undefined): boolean {
  if (!url) return false
  return loadedImageUrls.has(url)
}

/**
 * 检查图片 URL 是否已在当前会话中加载失败
 */
export function isImageFailed(url: string | null | undefined): boolean {
  if (!url) return false
  return failedImageUrls.has(url)
}

/**
 * 将图片标记为已缓存
 */
export function markImageCached(url: string): void {
  if (url) loadedImageUrls.add(url)
}

/**
 * 清除图片缓存（会话切换时重置，以及测试使用）
 */
export function clearImageCache(): void {
  loadedImageUrls.clear()
  failedImageUrls.clear()
}

/**
 * 异步预加载图片；超时或加载失败后记入失败缓存，后续不再重复请求
 */
export function preloadImage(url: string, timeoutMs = IMAGE_LOAD_TIMEOUT_MS): Promise<string> {
  if (!url) {
    return Promise.reject(new Error('Empty image URL'))
  }

  if (loadedImageUrls.has(url)) {
    return Promise.resolve(url)
  }
  if (failedImageUrls.has(url)) {
    return Promise.reject(new Error(`Image previously failed: ${url}`))
  }

  return new Promise((resolve, reject) => {
    // 兼容非浏览器环境（如服务端或测试环境）
    if (typeof window === 'undefined' || typeof Image === 'undefined') {
      loadedImageUrls.add(url)
      resolve(url)
      return
    }

    const img = new Image()
    let timer: ReturnType<typeof setTimeout> | undefined

    const fail = (reason: unknown) => {
      if (timer !== undefined) clearTimeout(timer)
      img.onload = null
      img.onerror = null
      failedImageUrls.add(url)
      reject(reason)
    }

    img.decoding = 'async'
    img.referrerPolicy = 'no-referrer'
    img.onload = () => {
      if (timer !== undefined) clearTimeout(timer)
      loadedImageUrls.add(url)
      resolve(url)
    }
    img.onerror = (err) => fail(err)
    if (timeoutMs > 0) {
      timer = setTimeout(() => fail(new Error(`Image load timeout: ${url}`)), timeoutMs)
    }
    img.src = url
  })
}
