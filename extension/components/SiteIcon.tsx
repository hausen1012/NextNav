import { useEffect, useState } from 'react'
import { cn } from '../lib/cn'
import { resolveIcon } from '../lib/nav'

interface SiteIconProps {
  name: string
  iconUrl: string | null
  baseUrl: string
  size?: number
  className?: string
}

// 优先展示图标图片，加载失败或仅有占位字符时降级为首字母。
export function SiteIcon({ name, iconUrl, baseUrl, size = 16, className }: SiteIconProps) {
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
  }, [iconUrl])

  const icon = resolveIcon(baseUrl, iconUrl)
  if (icon?.kind === 'image' && !failed) {
    return (
      <img
        src={icon.value}
        alt=''
        width={size}
        height={size}
        loading='lazy'
        referrerPolicy='no-referrer'
        decoding='async'
        className={cn('shrink-0 rounded-sm object-contain', className)}
        style={{ width: size, height: size }}
        onError={() => setFailed(true)}
      />
    )
  }

  const text = icon?.kind === 'text' ? icon.value : (Array.from(name.trim())[0] ?? '?').toUpperCase()
  return (
    <span
      aria-hidden='true'
      className={cn(
        'grid shrink-0 place-items-center rounded-sm bg-muted font-semibold text-muted-foreground',
        className,
      )}
      style={{ width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.6)) }}
    >
      {text}
    </span>
  )
}
