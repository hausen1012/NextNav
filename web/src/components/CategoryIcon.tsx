import { Folder, FolderTree } from 'lucide-react'
import { cn } from '@/lib/utils'
import { isEmojiIcon, isImageIcon, resolveCategoryIcon } from '@/lib/category-icons'
import { LazyImage } from '@/components/LazyImage'

interface CategoryIconProps {
  icon?: string | null
  isRoot?: boolean
  className?: string
  size?: number
}

export function CategoryIcon({ icon, isRoot = false, className, size }: CategoryIconProps) {
  const trimmed = icon?.trim()

  if (trimmed) {
    // 1. External image or relative path (支持懒加载)
    if (isImageIcon(trimmed)) {
      return (
        <LazyImage
          src={trimmed}
          alt=''
          className={cn('rounded object-contain shrink-0', className)}
          style={size ? { width: size, height: size } : undefined}
          width={size}
          height={size}
          fallback={
            isRoot ? (
              <FolderTree className={cn('shrink-0', className)} style={size ? { width: size, height: size } : undefined} />
            ) : (
              <Folder className={cn('shrink-0', className)} style={size ? { width: size, height: size } : undefined} />
            )
          }
        />
      )
    }

    // 2. Unicode Emoji
    if (isEmojiIcon(trimmed)) {
      return (
        <span
          className={cn('inline-flex items-center justify-center leading-none select-none shrink-0', className)}
          style={size ? { fontSize: size } : undefined}
        >
          {trimmed}
        </span>
      )
    }

    // 3. 内置图标名
    const IconComponent = resolveCategoryIcon(trimmed)
    if (IconComponent) {
      return <IconComponent className={cn('shrink-0', className)} style={size ? { width: size, height: size } : undefined} />
    }
  }

  // 4. Fallback default icon
  if (isRoot) {
    return <FolderTree className={cn('shrink-0', className)} style={size ? { width: size, height: size } : undefined} />
  }
  return <Folder className={cn('shrink-0', className)} style={size ? { width: size, height: size } : undefined} />
}
