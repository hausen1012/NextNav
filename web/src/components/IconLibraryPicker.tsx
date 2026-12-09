import { useEffect, useState } from 'react'
import { ImageOff, Search } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { iconPreviewUrl, type IconFileDTO } from '@/lib/api'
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

function itemLabel(item: IconFileDTO): string {
  return item.refs[0]?.name ?? '未引用'
}

/** 图标库选择弹窗：从已上传的图标文件中挑选，返回 icons/asset 下的相对路径。 */
export function IconLibraryPicker(props: IconLibraryPickerProps) {
  if (!props.open) return null
  return <IconLibraryDialog {...props} />
}

function IconLibraryDialog({ onOpenChange, value, onSelect }: IconLibraryPickerProps) {
  const queryClient = useQueryClient()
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

  const items = data?.items ?? []
  const total = data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-lg'>
        <DialogHeader>
          <DialogTitle>从图标库选择</DialogTitle>
        </DialogHeader>

        <div className='relative'>
          <Search className='absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground' />
          <Input
            value={keyword}
            onChange={(e) => {
              setKeyword(e.target.value)
              setPage(1)
            }}
            placeholder='搜索引用名称或文件路径'
            className='h-9 pl-8 text-sm'
            autoFocus
          />
        </div>

        <div className='max-h-[46vh] min-h-40 overflow-y-auto pr-1'>
          {isLoading ? (
            <p className='py-10 text-center text-xs text-muted-foreground'>正在读取图标...</p>
          ) : isError ? (
            <p className='py-10 text-center text-xs text-muted-foreground'>读取图标列表失败，请稍后重试</p>
          ) : items.length === 0 ? (
            <p className='py-10 text-center text-xs text-muted-foreground'>
              图标库暂无文件，上传图标后即可在这里复用
            </p>
          ) : (
            <div className='grid grid-cols-5 gap-2 sm:grid-cols-6'>
              {items.map((item) => (
                <button
                  key={item.path}
                  type='button'
                  onClick={() => onSelect(item.path)}
                  title={`${item.path}\n引用：${item.refs.map((ref) => ref.name).join('、') || '未引用'}`}
                  className={cn(
                    'flex flex-col items-center gap-1 rounded-md border p-1.5 transition-colors',
                    value === item.path
                      ? 'border-primary/50 bg-primary/10'
                      : 'border-transparent hover:border-border hover:bg-accent',
                  )}
                >
                  <span className='flex size-10 items-center justify-center overflow-hidden rounded bg-muted/40'>
                    {broken.includes(item.path) ? (
                      <ImageOff className='size-4 text-muted-foreground' />
                    ) : (
                      <img
                        src={iconPreviewUrl(item.path)}
                        alt=''
                        className='size-full object-contain'
                        loading='lazy'
                        onError={() => setBroken((prev) => [...prev, item.path])}
                      />
                    )}
                  </span>
                  <span className='w-full truncate text-[11px] text-muted-foreground'>
                    {itemLabel(item)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <DialogFooter className='items-center justify-between gap-2 sm:justify-between'>
          <span className='text-xs text-muted-foreground'>
            共 {total} 个图标 · 第 {page}/{pageCount} 页
          </span>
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
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
