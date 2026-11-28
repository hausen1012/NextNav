import { useMemo, useState } from 'react'
import { HardDrive, ImageOff, RefreshCw, Search, Trash2 } from 'lucide-react'
import { api, iconPreviewUrl, type IconFileDTO } from '@/lib/api'
import { useIcons } from '@/lib/query'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { DataTableColumnHeader } from '@/components/admin/DataTableColumnHeader'
import { TablePagination } from '@/components/admin/TablePagination'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Notice } from '@/components/Field'
import { cn } from '@/lib/utils'

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}

function refLabel(ref: IconFileDTO['refs'][number]): string {
  if (ref.kind === 'link') return `链接：${ref.name}`
  if (ref.kind === 'category') return `分类：${ref.name}`
  return '站点 Logo'
}

export function AdminIconsPage() {
  const { data, isLoading, refetch } = useIcons()

  const [keyword, setKeyword] = useState('')
  const [kind, setKind] = useState<'all' | 'icon' | 'favicon'>('all')
  const [usage, setUsage] = useState<'all' | 'orphan' | 'referenced'>('all')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [deleting, setDeleting] = useState<IconFileDTO | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [broken, setBroken] = useState<Set<string>>(new Set())

  const items = data?.items ?? []
  const icons = data?.icons ?? { files: 0, bytes: 0, orphanFiles: 0, orphanBytes: 0 }
  const cache = data?.faviconCache ?? { files: 0, bytes: 0, orphanFiles: 0, orphanBytes: 0 }
  const reclaimable = icons.orphanBytes + cache.orphanBytes

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return items.filter((item) => {
      if (kind !== 'all' && item.kind !== kind) return false
      if (usage === 'orphan' && item.refs.length > 0) return false
      if (usage === 'referenced' && item.refs.length === 0) return false
      return !q || item.path.toLowerCase().includes(q) || item.refs.some((ref) => ref.name.toLowerCase().includes(q))
    })
  }, [items, keyword, kind, usage])

  const paged = useMemo(() => filtered.slice((page - 1) * pageSize, page * pageSize), [filtered, page, pageSize])

  async function refresh() {
    await refetch()
  }

  async function handlePurge() {
    setBusy(true)
    setNotice(null)
    setError(null)
    try {
      const r = await api.purgeIcons()
      setNotice(`已清理 ${r.removed} 个未引用图标，释放 ${formatBytes(r.bytes)}`)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '清理未引用图标失败')
    } finally {
      setBusy(false)
    }
  }

  async function handlePurgeCache() {
    if (!window.confirm(`清空 ${cache.files} 个 Favicon 缓存文件？访问网站时会重新抓取。`)) return
    setBusy(true)
    setNotice(null)
    setError(null)
    try {
      const r = await api.purgeFaviconCache()
      setNotice(`已清理 ${r.removed} 个缓存文件，释放 ${formatBytes(r.bytes)}`)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '清理 Favicon 缓存失败')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete() {
    if (!deleting) return
    setBusy(true)
    setError(null)
    try {
      const r = await api.deleteIcon(deleting.path)
      setNotice(`已删除图标文件，释放 ${formatBytes(r.bytes)}`)
      setDeleting(null)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除图标文件失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className='space-y-5'>
      <div className='flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between'>
        <div>
          <h1 className='text-xl font-bold tracking-tight'>图标管理</h1>
          <p className='mt-0.5 text-xs text-muted-foreground'>查看本地图标占用，清理未使用文件与缓存。</p>
        </div>
        <Button
          variant='outline'
          size='sm'
          className='h-8 gap-1.5 text-xs'
          onClick={() => void refresh()}
          disabled={isLoading}
        >
          <RefreshCw className='size-3.5' />
          <span>重新扫描</span>
        </Button>
      </div>

      {notice && <Notice kind='success'>{notice}</Notice>}
      {error && <Notice kind='error'>{error}</Notice>}

      <div className='grid gap-3 sm:grid-cols-3'>
        <Card className='gap-2 py-4'>
          <CardContent className='space-y-1'>
            <p className='text-xs text-muted-foreground'>链接与分类图标</p>
            <p className='text-2xl font-semibold tracking-tight'>{formatBytes(icons.bytes)}</p>
            <p className='text-xs text-muted-foreground'>
              {icons.files} 个文件 · {icons.orphanFiles} 个未引用
            </p>
          </CardContent>
        </Card>
        <Card className='gap-2 py-4'>
          <CardContent className='space-y-1'>
            <p className='text-xs text-muted-foreground'>Favicon 缓存</p>
            <p className='text-2xl font-semibold tracking-tight'>{formatBytes(cache.bytes)}</p>
            <p className='text-xs text-muted-foreground'>{cache.files} 个域名缓存文件</p>
          </CardContent>
        </Card>
        <Card className='gap-2 py-4'>
          <CardContent className='space-y-1'>
            <p className='text-xs text-muted-foreground'>可回收空间</p>
            <p className='text-2xl font-semibold tracking-tight text-primary'>{formatBytes(reclaimable)}</p>
            <div className='flex flex-wrap gap-2 pt-1'>
              <Button
                variant='outline'
                size='sm'
                className='h-7 gap-1 text-xs'
                onClick={() => void handlePurge()}
                disabled={busy || icons.orphanFiles === 0}
              >
                <Trash2 className='size-3' />
                清理未引用
              </Button>
              <Button
                variant='outline'
                size='sm'
                className='h-7 gap-1 text-xs'
                onClick={() => void handlePurgeCache()}
                disabled={busy || cache.files === 0}
              >
                <HardDrive className='size-3' />
                清空缓存
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className='flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between'>
        <div className='flex flex-1 flex-wrap items-center gap-2'>
          <div className='relative w-full sm:w-64'>
            <Search className='absolute left-2.5 top-2.5 size-3.5 text-muted-foreground' />
            <Input
              placeholder='搜索路径或引用名称...'
              value={keyword}
              onChange={(e) => {
                setKeyword(e.target.value)
                setPage(1)
              }}
              className='h-8 pl-8 text-xs'
            />
          </div>
          <select
            value={kind}
            onChange={(e) => {
              setKind(e.target.value as typeof kind)
              setPage(1)
            }}
            className='h-8 rounded-md border border-input bg-background px-2.5 text-xs shadow-2xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring'
          >
            <option value='all'>全部类型</option>
            <option value='icon'>图标文件</option>
            <option value='favicon'>Favicon 缓存</option>
          </select>
          <select
            value={usage}
            onChange={(e) => {
              setUsage(e.target.value as typeof usage)
              setPage(1)
            }}
            className='h-8 rounded-md border border-input bg-background px-2.5 text-xs shadow-2xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring'
          >
            <option value='all'>全部状态</option>
            <option value='referenced'>使用中</option>
            <option value='orphan'>未引用 / 缓存</option>
          </select>
        </div>
        <span className='text-xs text-muted-foreground'>共 {filtered.length} 个文件</span>
      </div>

      <div className='overflow-hidden rounded-md border bg-card shadow-xs'>
        <Table>
          <TableHeader>
            <TableRow className='hover:bg-transparent'>
              <TableHead className='w-16 text-center'>
                <DataTableColumnHeader title='预览' canSort={false} align='center' />
              </TableHead>
              <TableHead className='min-w-[240px]'>
                <DataTableColumnHeader title='文件路径' canSort={false} />
              </TableHead>
              <TableHead className='w-28'>
                <DataTableColumnHeader title='类型' canSort={false} />
              </TableHead>
              <TableHead className='w-24 text-right'>
                <DataTableColumnHeader title='大小' canSort={false} align='right' />
              </TableHead>
              <TableHead className='min-w-[180px]'>
                <DataTableColumnHeader title='引用' canSort={false} />
              </TableHead>
              <TableHead className='w-20 text-right'>
                <DataTableColumnHeader title='操作' canSort={false} align='right' />
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className='h-28 text-center text-xs text-muted-foreground'>
                  正在扫描图标目录...
                </TableCell>
              </TableRow>
            ) : paged.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className='h-28 text-center text-xs text-muted-foreground'>
                  没有符合条件的图标文件
                </TableCell>
              </TableRow>
            ) : (
              paged.map((item) => (
                <TableRow key={item.path}>
                  <TableCell className='text-center'>
                    <div className='mx-auto flex size-8 items-center justify-center overflow-hidden rounded bg-muted/60'>
                      {broken.has(item.path) ? (
                        <ImageOff className='size-3.5 text-muted-foreground' />
                      ) : (
                        <img
                          src={iconPreviewUrl(item.path)}
                          alt=''
                          className='size-full object-contain'
                          loading='lazy'
                          onError={() => setBroken((prev) => new Set(prev).add(item.path))}
                        />
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <span
                      className='block max-w-[320px] truncate font-mono text-xs text-foreground'
                      title={item.path}
                    >
                      {item.path}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className='text-xs text-muted-foreground'>
                      {item.kind === 'icon' ? '图标文件' : 'Favicon 缓存'}
                    </span>
                  </TableCell>
                  <TableCell className='text-right'>
                    <span className='font-mono text-xs text-muted-foreground'>{formatBytes(item.size)}</span>
                  </TableCell>
                  <TableCell>
                    {item.refs.length === 0 ? (
                      <span className='text-xs text-muted-foreground'>
                        {item.kind === 'favicon' ? '可重建缓存' : '未引用'}
                      </span>
                    ) : (
                      <span
                        className='block max-w-[220px] truncate text-xs text-foreground'
                        title={item.refs.map(refLabel).join('、')}
                      >
                        {refLabel(item.refs[0])}
                        {item.refs.length > 1 && (
                          <span className='text-muted-foreground'> 等 {item.refs.length} 处</span>
                        )}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className='text-right'>
                    <Button
                      variant='ghost'
                      size='icon'
                      className={cn(
                        'size-7',
                        item.refs.length > 0
                          ? 'text-muted-foreground/40'
                          : 'text-destructive hover:text-destructive'
                      )}
                      disabled={item.refs.length > 0}
                      title={item.refs.length > 0 ? '仍被引用，请先移除引用' : '删除文件'}
                      onClick={() => setDeleting(item)}
                    >
                      <Trash2 className='size-3.5' />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {filtered.length > 0 && (
        <TablePagination
          page={page}
          pageSize={pageSize}
          total={filtered.length}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          pageSizeOptions={[20, 50, 100]}
        />
      )}

      <Dialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className='sm:max-w-md'>
          <DialogHeader>
            <DialogTitle className='text-destructive'>删除图标文件</DialogTitle>
            <DialogDescription>
              确认删除 <span className='break-all font-mono text-xs text-foreground'>{deleting?.path}</span>？
              释放 {formatBytes(deleting?.size ?? 0)}，此操作不可撤销。
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className='pt-2'>
            <Button variant='outline' onClick={() => setDeleting(null)}>
              取消
            </Button>
            <Button variant='destructive' disabled={busy} onClick={() => void handleDelete()}>
              {busy ? '删除中...' : '确认删除'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
