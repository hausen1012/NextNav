import { useEffect, useState } from 'react'
import { ImageOff, Search } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { iconPreviewUrl, type IconFileDTO } from '@/lib/api'
import { filterBuiltinIcons, filterFaviconIcons } from '@/lib/builtin-icons'
import { filterBrandIcons } from '@/lib/brand-icons'
import { useIcons } from '@/lib/query'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 60

interface IconLibraryPickerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** 当前图标相对路径，用于高亮选中项。 */
  value?: string | null
  onSelect: (path: string) => void
}

interface PickerTile {
  path: string
  src: string
  label: string
  title: string
}

interface IconTileProps {
  tile: PickerTile
  active: boolean
  broken: boolean
  onSelect: (path: string) => void
  onError: () => void
}

function IconTile({ tile, active, broken, onSelect, onError }: IconTileProps) {
  return (
    <button
      type='button'
      onClick={() => onSelect(tile.path)}
      title={tile.title}
      className={cn(
        'flex flex-col items-center gap-1 rounded-md border p-1.5 transition-colors',
        active
          ? 'border-primary/50 bg-primary/10'
          : 'border-transparent hover:border-border hover:bg-accent',
      )}
    >
      <span className='flex size-7 items-center justify-center'>
        {broken ? (
          <ImageOff className='size-4 text-muted-foreground' />
        ) : (
          <img src={tile.src} alt='' className='size-6 object-contain' loading='lazy' onError={onError} />
        )}
      </span>
      <span className='w-full truncate text-[11px] text-muted-foreground'>{tile.label}</span>
    </button>
  )
}

function itemLabel(item: IconFileDTO): string {
  return item.refs[0]?.name ?? '未引用'
}

/** 图标库选择弹窗：内置图标与已上传图标并列选择。 */
export function IconLibraryPicker(props: IconLibraryPickerProps) {
  if (!props.open) return null
  return <IconLibraryDialog {...props} />
}

function IconLibraryDialog({ onOpenChange, value, onSelect }: IconLibraryPickerProps) {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<'builtin' | 'uploaded'>('builtin')
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(1)
  const [broken, setBroken] = useState<string[]>([])

  // 打开时若列表来自缓存，重新扫描以包含最近上传的文件。
  useEffect(() => {
    void queryClient.invalidateQueries({ queryKey: ['icons'] })
  }, [queryClient])

  const { data, isLoading, isError } = useIcons({
    page,
    pageSize: PAGE_SIZE,
    keyword,
    kind: 'icon',
    usage: 'all',
  })

  const iconTiles = (icons: readonly { name: string; path: string }[]): PickerTile[] =>
    icons.map((icon) => ({
      path: icon.path,
      src: icon.path,
      label: icon.name,
      title: icon.name,
    }))
  const faviconTiles = iconTiles(filterFaviconIcons(keyword))
  const brandTiles = iconTiles(filterBrandIcons(keyword))
  const builtinTiles = iconTiles(filterBuiltinIcons(keyword))
  const uploadedTiles: PickerTile[] = (data?.items ?? []).map((item) => ({
    path: item.path,
    src: iconPreviewUrl(item.path),
    label: itemLabel(item),
    title: `${item.path}\n引用：${item.refs.map((ref) => ref.name).join('、') || '未引用'}`,
  }))
  const isBuiltin = tab === 'builtin'
  const tiles = isBuiltin ? [...brandTiles, ...faviconTiles, ...builtinTiles] : uploadedTiles
  const total = data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const sections = isBuiltin
    ? [
        { label: '互联网', items: brandTiles },
        { label: '实心图标', items: faviconTiles },
        { label: '空心图标', items: builtinTiles },
      ].filter((section) => section.items.length > 0)
    : []
  const renderGrid = (items: PickerTile[]) => (
    <div className='grid grid-cols-6 gap-2 sm:grid-cols-8'>
      {items.map((tile) => (
        <IconTile
          key={tile.path}
          tile={tile}
          active={value === tile.path}
          broken={broken.includes(tile.path)}
          onSelect={onSelect}
          onError={() =>
            setBroken((prev) => (prev.includes(tile.path) ? prev : [...prev, tile.path]))
          }
        />
      ))}
    </div>
  )

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle>从图标库选择</DialogTitle>
        </DialogHeader>

        <div className='flex gap-1 rounded-md bg-muted/60 p-1'>
          {(
            [
              ['builtin', '内置图标'],
              ['uploaded', '我的图标'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type='button'
              onClick={() => setTab(key)}
              className={cn(
                'flex-1 rounded px-2 py-1.5 text-xs transition-colors',
                tab === key ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className='relative'>
          <Search className='absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground' />
          <Input
            value={keyword}
            onChange={(e) => {
              setKeyword(e.target.value)
              setPage(1)
            }}
            placeholder='搜索图标名称或路径'
            className='h-9 pl-8 text-sm'
            autoFocus
          />
        </div>

        <div className='max-h-[46vh] min-h-40 overflow-y-auto pr-1'>
          {isBuiltin ? (
            tiles.length === 0 ? (
              <p className='py-10 text-center text-xs text-muted-foreground'>没有匹配的内置图标</p>
            ) : (
              <div className='space-y-4'>
                {sections.map((section) => (
                  <div key={section.label}>
                    <p className='mb-2 text-[11px] font-medium text-muted-foreground'>{section.label}</p>
                    {renderGrid(section.items)}
                  </div>
                ))}
              </div>
            )
          ) : isLoading ? (
            <p className='py-10 text-center text-xs text-muted-foreground'>正在读取图标...</p>
          ) : isError ? (
            <p className='py-10 text-center text-xs text-muted-foreground'>读取图标列表失败，请稍后重试</p>
          ) : tiles.length === 0 ? (
            <p className='py-10 text-center text-xs text-muted-foreground'>
              图标库暂无文件，上传图标后即可在这里复用
            </p>
          ) : (
            renderGrid(tiles)
          )}
        </div>

        <DialogFooter className='items-center justify-between gap-2 sm:justify-between'>
          <span className='text-xs text-muted-foreground'>
            {isBuiltin ? `共 ${tiles.length} 个内置图标` : `共 ${total} 个图标 · 第 ${page}/${pageCount} 页`}
          </span>
          {tab === 'uploaded' && (
            <div className='flex items-center gap-2'>
              <Button
                type='button'
                variant='outline'
                size='sm'
                disabled={page <= 1}
                onClick={() => setPage((prev) => prev - 1)}
              >
                上一页
              </Button>
              <Button
                type='button'
                variant='outline'
                size='sm'
                disabled={page >= pageCount}
                onClick={() => setPage((prev) => prev + 1)}
              >
                下一页
              </Button>
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
