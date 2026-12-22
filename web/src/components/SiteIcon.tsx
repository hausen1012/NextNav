import { useState, useEffect } from 'react'
import { useLazyImage } from '@/hooks/useLazyImage'
import { hashHue, hostOf, initialOf } from '@/lib/utils'

type Props = {
  name: string
  url?: string
  iconUrl: string | null
  size?: number
  /** circle 为圆形图标，squircle 为圆角方形图标（移动端磁贴使用）。 */
  shape?: 'circle' | 'squircle'
  className?: string
}

export function SiteIcon({ name, url = '', iconUrl, size = 40, shape = 'circle', className = '' }: Props) {
  const { ref, status } = useLazyImage({ src: iconUrl })
  const [hasError, setHasError] = useState(false)
  const radiusClass = shape === 'squircle' ? 'rounded-xl' : 'rounded-full'

  // 当 iconUrl 改变时重置错误状态
  useEffect(() => {
    setHasError(false)
  }, [iconUrl])

  // 1. 如果已加载成功且无错误，展示目标图标
  if (iconUrl && !hasError && status === 'loaded') {
    return (
      <img
        ref={ref}
        src={iconUrl}
        alt=''
        width={size}
        height={size}
        decoding='async'
        draggable={false}
        referrerPolicy='no-referrer'
        onError={() => setHasError(true)}
        className={`shrink-0 ${radiusClass} object-contain pointer-events-none select-none ${className}`}
        style={{ width: size, height: size }}
      />
    )
  }

  // 2. 如果滑动到可视区且正在下载，展示 loading 图片
  if (iconUrl && !hasError && status === 'loading') {
    const loadingIconSize = Math.max(16, Math.round(size * 0.6))
    return (
      <div
        ref={ref}
        className={`flex shrink-0 items-center justify-center ${radiusClass} bg-zinc-100/80 dark:bg-zinc-800/50 ${className}`}
        style={{ width: size, height: size }}
      >
        <img
          src='/loading.svg'
          alt=''
          width={loadingIconSize}
          height={loadingIconSize}
          className='object-contain select-none pointer-events-none'
          style={{ width: loadingIconSize, height: loadingIconSize }}
        />
      </div>
    )
  }

  // 3. 如果尚未滑动到可视区，保持轻量占位，绝不发送网络请求
  if (iconUrl && !hasError && status === 'idle') {
    return (
      <div
        ref={ref}
        aria-hidden='true'
        className={`shrink-0 ${radiusClass} bg-zinc-100/80 dark:bg-zinc-800/50 ${className}`}
        style={{ width: size, height: size }}
      />
    )
  }

  // 4. 无图标或加载失败，展示基于域名确定的彩色文字头像
  const hue = hashHue(url || name)
  return (
    <span
      ref={ref}
      aria-hidden='true'
      className={`flex shrink-0 items-center justify-center ${radiusClass} font-semibold text-white select-none ${className}`}
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.45),
        backgroundColor: `hsl(${hue} 55% 45%)`,
      }}
    >
      {initialOf(hostOf(url) || name)}
    </span>
  )
}
