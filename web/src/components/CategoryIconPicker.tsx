import { useEffect, useMemo, useState } from 'react'
import { ImageIcon, Search, Shapes, Smile, X } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { CategoryIcon } from '@/components/CategoryIcon'
import {
  CATEGORY_EMOJI_GROUPS,
  CATEGORY_ICON_GROUPS,
  isEmojiIcon,
  isImageIcon,
  normalizeIconName,
} from '@/lib/category-icons'
import { cn } from '@/lib/utils'

type PickerTab = 'icon' | 'emoji' | 'image'

const TABS: { id: PickerTab; label: string; Icon: typeof Shapes }[] = [
  { id: 'icon', label: '图标', Icon: Shapes },
  { id: 'emoji', label: 'Emoji', Icon: Smile },
  { id: 'image', label: '图片', Icon: ImageIcon },
]

interface CategoryIconPickerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 当前分类图标值（图标名 / Emoji / 图片地址）。 */
  value?: string | null
  onSelect: (icon: string) => void
}

/** 分类图标选择弹窗：内置图标、Emoji 与图片地址三类来源。 */
export function CategoryIconPicker({ open, onOpenChange, value, onSelect }: CategoryIconPickerProps) {
  const [tab, setTab] = useState<PickerTab>('icon')
  const [keyword, setKeyword] = useState('')
  const [imageUrl, setImageUrl] = useState('')

  const current = value?.trim() ?? ''

  useEffect(() => {
    if (!open) return
    setKeyword('')
    setImageUrl(isImageIcon(current) ? current : '')
    setTab(isImageIcon(current) ? 'image' : isEmojiIcon(current) ? 'emoji' : 'icon')
  }, [open, current])

  const query = keyword.trim().toLowerCase()

  const iconGroups = useMemo(() => {
    if (!query) return CATEGORY_ICON_GROUPS
    return CATEGORY_ICON_GROUPS.map((group) => ({
      ...group,
      icons: group.icons.filter(
        (option) => option.name.includes(query) || option.label.toLowerCase().includes(query),
      ),
    })).filter((group) => group.icons.length > 0)
  }, [query])

  const emojiGroups = useMemo(() => {
    if (!query) return CATEGORY_EMOJI_GROUPS
    return CATEGORY_EMOJI_GROUPS.map((group) => ({
      ...group,
      emojis: group.emojis.filter((option) => option.label.toLowerCase().includes(query)),
    })).filter((group) => group.emojis.length > 0)
  }, [query])

  function pick(icon: string) {
    onSelect(icon)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-xl'>
        <DialogHeader>
          <DialogTitle>选择图标</DialogTitle>
          <DialogDescription>内置图标、Emoji 与图片地址，点选即应用。</DialogDescription>
        </DialogHeader>

        <div className='flex items-center gap-2'>
          {tab !== 'image' ? (
            <div className='relative flex-1'>
              <Search className='absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground' />
              <Input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder={tab === 'icon' ? '搜索场景，如 数据库、图表' : '搜索场景，如 音乐、团队'}
                className='h-9 pl-8 pr-8 text-sm'
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.preventDefault()
                }}
              />
              {keyword && (
                <button
                  type='button'
                  onClick={() => setKeyword('')}
                  aria-label='清空搜索'
                  className='absolute right-2 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground transition-colors hover:text-foreground'
                >
                  <X className='size-3.5' />
                </button>
              )}
            </div>
          ) : (
            <div className='flex-1' />
          )}

          <div className='flex shrink-0 items-center gap-0.5 rounded-md bg-muted p-0.5'>
            {TABS.map(({ id, label, Icon }) => (
              <button
                key={id}
                type='button'
                onClick={() => setTab(id)}
                aria-pressed={tab === id}
                className={cn(
                  'inline-flex h-7 items-center gap-1 rounded-sm px-2 text-xs transition-colors',
                  tab === id
                    ? 'bg-background font-medium text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className='size-3.5' />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        {tab === 'icon' && (
          <div className='max-h-[46vh] min-h-56 space-y-3 overflow-y-auto pr-1'>
            {iconGroups.length === 0 ? (
              <p className='py-10 text-center text-xs text-muted-foreground'>未找到匹配的图标</p>
            ) : (
              iconGroups.map((group) => (
                <div key={group.id} className='space-y-1.5'>
                  <p className='text-[11px] font-medium text-muted-foreground'>{group.label}</p>
                  <div className='grid grid-cols-8 gap-1 sm:grid-cols-10'>
                    {group.icons.map((option) => {
                      const active = normalizeIconName(current) === normalizeIconName(option.name)
                      return (
                        <button
                          key={option.name}
                          type='button'
                          onClick={() => pick(option.name)}
                          title={`${option.label}（${option.name}）`}
                          className={cn(
                            'flex size-8 items-center justify-center rounded-md transition-colors',
                            active
                              ? 'bg-primary/10 text-primary ring-1 ring-primary/30'
                              : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                          )}
                        >
                          <option.Icon className='size-4' />
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'emoji' && (
          <div className='max-h-[46vh] min-h-56 space-y-3 overflow-y-auto pr-1'>
            {emojiGroups.length === 0 ? (
              <p className='py-10 text-center text-xs text-muted-foreground'>未找到匹配的 Emoji</p>
            ) : (
              emojiGroups.map((group) => (
                <div key={group.id} className='space-y-1.5'>
                  <p className='text-[11px] font-medium text-muted-foreground'>{group.label}</p>
                  <div className='grid grid-cols-8 gap-1 sm:grid-cols-10'>
                    {group.emojis.map((option) => {
                      const active = current === option.char
                      return (
                        <button
                          key={option.char}
                          type='button'
                          onClick={() => pick(option.char)}
                          title={option.label}
                          className={cn(
                            'flex size-8 items-center justify-center rounded-md text-lg leading-none transition-colors',
                            active ? 'bg-primary/10 ring-1 ring-primary/30' : 'hover:bg-accent',
                          )}
                        >
                          {option.char}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'image' && (
          <div className='min-h-56 space-y-3'>
            <div className='flex items-center gap-2'>
              <div className='flex size-10 shrink-0 items-center justify-center rounded-md border bg-muted/40'>
                <CategoryIcon icon={imageUrl} isRoot className='size-5 text-primary' />
              </div>
              <Input
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder='https://example.com/icon.svg'
                className='flex-1'
                autoFocus
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return
                  e.preventDefault()
                  if (imageUrl.trim()) pick(imageUrl.trim())
                }}
              />
            </div>
            <p className='text-xs text-muted-foreground'>
              支持 http(s) 图片、站内路径（/icons/xxx.svg）与 data:image 数据地址。
            </p>
            <div className='flex justify-end'>
              <Button type='button' size='sm' disabled={!imageUrl.trim()} onClick={() => pick(imageUrl.trim())}>
                使用该地址
              </Button>
            </div>
          </div>
        )}

        <DialogFooter className='gap-2'>
          <Button type='button' variant='ghost' onClick={() => pick('')} disabled={!current}>
            清除图标
          </Button>
          <Button type='button' variant='outline' onClick={() => onOpenChange(false)}>
            取消
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
