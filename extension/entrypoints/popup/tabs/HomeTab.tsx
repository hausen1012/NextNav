import { Loader2, RefreshCw, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { SiteIcon } from '../../../components/SiteIcon'
import { Button, Card, Input } from '../../../components/ui'
import { searchLinks } from '../../../lib/nav'
import type { GroupDTO, LinkDTO } from '../../../lib/types'

interface HomeTabProps {
  status: 'loading' | 'unconfigured' | 'ready' | 'error'
  groups: GroupDTO[]
  baseUrl: string
  error: string
  refreshing: boolean
  onRetry: () => void
  onConfigure: () => void
  onOpen: (url: string) => void
}

export function HomeTab({
  status,
  groups,
  baseUrl,
  error,
  refreshing,
  onRetry,
  onConfigure,
  onOpen,
}: HomeTabProps) {
  const [keyword, setKeyword] = useState('')
  const hits = useMemo(() => searchLinks(groups, keyword), [groups, keyword])

  if (status === 'loading') {
    return (
      <div className='grid h-40 place-items-center'>
        <Loader2 className='size-5 animate-spin text-muted-foreground' />
      </div>
    )
  }

  if (status === 'unconfigured') {
    return (
      <Card>
        <p className='text-[14px] font-medium'>尚未连接导航站</p>
        <p className='mt-1 text-[12px] text-muted-foreground'>填写服务地址与 API 令牌后即可浏览和收藏。</p>
        <Button className='mt-3 w-full' onClick={onConfigure}>
          去设置
        </Button>
      </Card>
    )
  }

  if (status === 'error') {
    return (
      <Card className='space-y-2'>
        <p className='text-[14px] font-medium'>无法读取导航数据</p>
        <p className='text-[12px] break-all text-muted-foreground'>{error}</p>
        <div className='flex gap-2 pt-1'>
          <Button className='flex-1' variant='outline' onClick={onRetry} disabled={refreshing}>
            重试
          </Button>
          <Button className='flex-1' onClick={onConfigure}>
            检查设置
          </Button>
        </div>
      </Card>
    )
  }

  return (
    <div className='space-y-3'>
      <Input
        icon={<Search />}
        value={keyword}
        onChange={event => setKeyword(event.target.value)}
        placeholder='搜索链接'
        aria-label='搜索链接'
      />

      {error ? (
        <p className='rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-[11px] text-destructive'>
          {error}
        </p>
      ) : null}

      {keyword.trim() ? (
        hits.length ? (
          <div className='overflow-hidden rounded-xl border bg-card shadow-sm'>
            {hits.map(hit => (
              <button
                key={`${hit.link.categoryId}-${hit.link.id}`}
                type='button'
                onClick={() => onOpen(hit.link.url)}
                title={hit.link.url}
                className='flex w-full items-center gap-2 border-b border-border px-3 py-2 text-left last:border-b-0 hover:bg-accent'
              >
                <SiteIcon name={hit.link.title} iconUrl={hit.link.iconUrl} baseUrl={baseUrl} size={16} />
                <span className='min-w-0 flex-1 truncate text-[13px]'>{hit.link.title}</span>
                <span className='shrink-0 text-[11px] text-muted-foreground'>{hit.categoryName}</span>
              </button>
            ))}
          </div>
        ) : (
          <p className='py-8 text-center text-[12px] text-muted-foreground'>没有匹配的链接</p>
        )
      ) : groups.length ? (
        groups.map(group => (
          <section key={group.id} className='rounded-xl border bg-card p-3 shadow-sm'>
            <h3 className='mb-2 text-[13px] font-semibold text-foreground'>{group.name}</h3>
            {group.links.length ? (
              <div className='grid grid-cols-2 gap-1'>
                {group.links.map(link => (
                  <LinkChip key={link.id} link={link} baseUrl={baseUrl} onOpen={onOpen} />
                ))}
              </div>
            ) : null}
            {group.categories
              .filter(category => category.links.length)
              .map(category => (
                <div key={category.id} className='mt-2.5'>
                  <h4 className='mb-1.5 text-[12px] text-muted-foreground'>{category.name}</h4>
                  <div className='grid grid-cols-2 gap-1'>
                    {category.links.map(link => (
                      <LinkChip key={link.id} link={link} baseUrl={baseUrl} onOpen={onOpen} />
                    ))}
                  </div>
                </div>
              ))}
          </section>
        ))
      ) : (
        <p className='py-8 text-center text-[12px] text-muted-foreground'>暂无链接</p>
      )}

      <div className='flex items-center justify-between px-1 pb-1 text-[11px] text-muted-foreground'>
        <span>{groups.length} 个分组</span>
        <button
          type='button'
          onClick={onRetry}
          disabled={refreshing}
          className='inline-flex items-center gap-1 hover:text-foreground'
        >
          <RefreshCw className={refreshing ? 'size-3 animate-spin' : 'size-3'} />
          刷新
        </button>
      </div>
    </div>
  )
}

function LinkChip({
  link,
  baseUrl,
  onOpen,
}: {
  link: LinkDTO
  baseUrl: string
  onOpen: (url: string) => void
}) {
  return (
    <button
      type='button'
      onClick={() => onOpen(link.url)}
      title={link.url}
      className='flex h-8 items-center gap-1.5 rounded-md bg-secondary px-2 text-left transition-colors hover:bg-accent'
    >
      <SiteIcon name={link.title} iconUrl={link.iconUrl} baseUrl={baseUrl} size={14} />
      <span className='min-w-0 flex-1 truncate text-[12px]'>{link.title}</span>
    </button>
  )
}
