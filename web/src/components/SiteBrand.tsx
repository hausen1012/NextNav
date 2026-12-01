import type { ReactNode } from 'react'
import type { LogoMode } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Logo } from '@/components/Logo'

interface SiteBrandProps {
  name: string
  logoUrl?: string | null
  logoMode?: LogoMode
  className?: string
  logoClassName?: string
  children?: ReactNode
}

/** 纯文字仅展示名称，图标加文字展示标识与名称，图片模式仅展示已上传的 Logo。 */
export function SiteBrand({ name, logoUrl, logoMode = 'text', className, logoClassName, children }: SiteBrandProps) {
  const imageOnly = logoMode === 'image' && !!logoUrl
  const textOnly = logoMode === 'text_only'

  return (
    <div className={cn('flex min-w-0 items-center justify-center gap-2.5', className)}>
      {!textOnly && (
        <Logo
          src={logoUrl}
          alt={name}
          className={cn(imageOnly ? 'h-8 w-auto max-w-full object-contain' : 'size-10', logoClassName)}
        />
      )}
      {!imageOnly && children}
    </div>
  )
}
