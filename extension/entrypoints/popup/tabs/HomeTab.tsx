import { Loader2, Lock, MoreHorizontal, RefreshCw, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { CategorySheet } from '../../../components/CategorySheet'
import { LinkSheet } from '../../../components/LinkSheet'
import { SiteIcon } from '../../../components/SiteIcon'
import { Button, Card, Input } from '../../../components/ui'
import { findCategoryTarget, findLink, searchLinks } from '../../../lib/nav'
import type { ExtensionSettings } from '../../../lib/settings'
import type { GroupDTO, LinkDTO } from '../../../lib/types'

interface HomeTabProps {
  status: 'loading' | 'unconfigured' | 'ready' | 'error'
  groups: GroupDTO[]
  settings: ExtensionSettings | null
  error: string
  refreshing: boolean
  onRetry: () => void
  onConfigure: () => void
  onOpen: (url: string) => void
}

export function HomeTab({
  status,
  groups,
  settings,
  error,
  refreshing,
  onRetry,
  onConfigure,
  onOpen,
}: HomeTabProps) {
  const [keyword, setKeyword] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editingLinkId, setEditingLinkId] = useState<number | null>(null)
  const hits = useMemo(() => searchLinks(groups, keyword), [groups, keyword])
  const editing = useMemo(() => (editingId ? findCategoryTarget(groups, editingId) : null), [groups, editingId])
  const editingLink = useMemo(
    () => (editingLinkId ? findLink(groups, editingLinkId) : null),
    [groups, editingLinkId],
  )
  const baseUrl = settings?.baseUrl ?? ''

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
              <div
                key={`${hit.link.categoryId}-${hit.link.id}`}
                className='group flex items-center border-b border-border last:border-b-0 hover:bg-accent'
              >
                <button
                  type='button'
                  onClick={() => onOpen(hit.link.url)}
                  title={hit.link.url}
                  className='flex min-w-0 flex-1 items-center gap-2 px-3 py-2 text-left'
                >
                  <SiteIcon name={hit.link.title} iconUrl={hit.link.iconUrl} baseUrl={baseUrl} size={16} />
                  <span className='min-w-0 flex-1 truncate text-[13px]'>{hit.link.title}</span>
                  <span className='shrink-0 text-[11px] text-muted-foreground'>{hit.categoryName}</span>
                </button>
                <button
                  type='button'
                  onClick={() => setEditingLinkId(hit.link.id)}
                  aria-label={`编辑链接 ${hit.link.title}`}
                  className='mr-1.5 shrink-0 rounded p-0.5 text-muted-foreground/60 group-hover:text-muted-foreground hover:bg-background/60 hover:text-foreground'
                >
                  <MoreHorizontal className='size-3.5' />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className='py-8 text-center text-[12px] text-muted-foreground'>没有匹配的链接</p>
        )
      ) : groups.length ? (
        groups.map(group => (
          <section key={group.id} className='rounded-xl border bg-card p-3 shadow-sm'>
            <SectionHeader
              title={group.name}
              isGroup
              isPrivate={group.isPrivate}
              onEdit={() => setEditingId(group.id)}
            />
            {group.links.length ? (
              <div className='grid grid-cols-2 gap-1'>
                {group.links.map(link => (
                  <LinkChip
                    key={link.id}
                    link={link}
                    baseUrl={baseUrl}
                    onOpen={onOpen}
                    onEdit={() => setEditingLinkId(link.id)}
                  />
                ))}
              </div>
            ) : null}
            {group.categories.map(category => (
              <div key={category.id} className='mt-2.5'>
                <SectionHeader
                  title={category.name}
                  isPrivate={category.isPrivate}
                  onEdit={() => setEditingId(category.id)}
                />
                {category.links.length ? (
                  <div className='grid grid-cols-2 gap-1'>
                    {category.links.map(link => (
                      <LinkChip
                    key={link.id}
                    link={link}
                    baseUrl={baseUrl}
                    onOpen={onOpen}
                    onEdit={() => setEditingLinkId(link.id)}
                  />
                    ))}
                  </div>
                ) : (
                  <p className='text-[11px] text-muted-foreground'>暂无链接</p>
                )}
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

      {settings ? (
        <CategorySheet
          target={editing}
          groups={groups}
          settings={settings}
          onClose={() => setEditingId(null)}
          onChanged={onRetry}
        />
      ) : null}

      {settings ? (
        <LinkSheet
          link={editingLink}
          groups={groups}
          settings={settings}
          onClose={() => setEditingLinkId(null)}
          onChanged={onRetry}
        />
      ) : null}
    </div>
  )
}

function SectionHeader({
  title,
  isGroup = false,
  isPrivate = false,
  onEdit,
}: {
  title: string
  isGroup?: boolean
  isPrivate?: boolean
  onEdit: () => void
}) {
  return (
    <div className={isGroup ? 'mb-2 flex items-center justify-between gap-2' : 'mb-1.5 flex items-center justify-between gap-2'}>
      <span className='flex min-w-0 items-center gap-1'>
        {isPrivate ? (
          <Lock className='size-3 shrink-0 text-muted-foreground' aria-label='仅登录可见' />
        ) : null}
        {isGroup ? (
          <h3 className='min-w-0 truncate text-[13px] font-semibold text-foreground'>{title}</h3>
        ) : (
          <h4 className='min-w-0 truncate text-[12px] text-muted-foreground'>{title}</h4>
        )}
      </span>
      <button
        type='button'
        onClick={onEdit}
        aria-label={`编辑分类 ${title}`}
        className='shrink-0 rounded p-0.5 text-muted-foreground/70 transition-colors hover:bg-accent hover:text-foreground'
      >
        <MoreHorizontal className='size-3.5' />
      </button>
    </div>
  )
}

function LinkChip({
  link,
  baseUrl,
  onOpen,
  onEdit,
}: {
  link: LinkDTO
  baseUrl: string
  onOpen: (url: string) => void
  onEdit: () => void
}) {
  return (
    <div className='group flex h-8 items-center rounded-md bg-secondary pr-0.5 pl-2 transition-colors hover:bg-accent'>
      <button
        type='button'
        onClick={() => onOpen(link.url)}
        title={link.url}
        className='flex min-w-0 flex-1 items-center gap-1.5 text-left'
      >
        <SiteIcon name={link.title} iconUrl={link.iconUrl} baseUrl={baseUrl} size={14} />
        <span className='min-w-0 flex-1 truncate text-[12px]'>{link.title}</span>
        {link.isPrivate ? (
          <Lock className='size-3 shrink-0 text-muted-foreground' aria-label='仅登录可见' />
        ) : null}
      </button>
      <button
        type='button'
        onClick={onEdit}
        aria-label={`编辑链接 ${link.title}`}
        className='shrink-0 rounded p-0.5 text-muted-foreground/60 transition-colors group-hover:text-muted-foreground hover:bg-background/60 hover:text-foreground'
      >
        <MoreHorizontal className='size-3' />
      </button>
    </div>
  )
}
