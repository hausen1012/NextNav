import { useEffect, useRef } from 'react'
import { ArrowUpRight, BookOpen, Github, RefreshCw } from 'lucide-react'
import { useAbout, useCheckUpdate } from '@/lib/query'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

function formatCheckedAt(ts?: number): string {
  if (!ts) return '尚未检查'
  return new Date(ts).toLocaleString('zh-CN', { hour12: false })
}

export function AdminAboutPage() {
  const { data, isError } = useAbout()
  const checkUpdate = useCheckUpdate()
  const update = data?.update
  const repoUrl = data?.repoUrl
  const docsUrl = data?.docsUrl
  const version = update?.currentVersion ?? data?.version ?? '—'
  const checking = checkUpdate.isPending
  const message = checkUpdate.isError
    ? checkUpdate.error.message
    : update?.error ?? ''

  // 首次进入且后台还没检查过时，自动补一次检查。
  const autoChecked = useRef(false)
  useEffect(() => {
    if (autoChecked.current || !data) return
    if (data.update.checkedAt > 0) return
    autoChecked.current = true
    checkUpdate.mutate()
  }, [data, checkUpdate])

  return (
    <div className='space-y-6'>
      <div>
        <h1 className='text-2xl font-bold tracking-tight'>关于项目</h1>
        <p className='text-sm text-muted-foreground'>项目定位、版本状态与更新入口。</p>
      </div>

      <Card className='shadow-xs'>
        <CardHeader>
          <CardTitle className='text-base'>NextNav</CardTitle>
          <CardDescription>
            自托管的个人网站导航站，单用户管理、公开可读、开箱即用。
          </CardDescription>
        </CardHeader>
        <CardContent className='flex flex-wrap gap-2'>
          {repoUrl && (
            <Button variant='outline' size='sm' className='gap-1.5' asChild>
              <a href={repoUrl} target='_blank' rel='noopener noreferrer'>
                <Github className='size-4' />
                <span>源码仓库</span>
              </a>
            </Button>
          )}
          {docsUrl && (
            <Button variant='outline' size='sm' className='gap-1.5' asChild>
              <a href={docsUrl} target='_blank' rel='noopener noreferrer'>
                <BookOpen className='size-4' />
                <span>使用文档</span>
              </a>
            </Button>
          )}
        </CardContent>
      </Card>

      <Card className='shadow-xs'>
        <CardHeader>
          <CardTitle className='text-base'>版本与更新</CardTitle>
          <CardDescription>每天自动检查一次最新发布版本，也可以手动检查。</CardDescription>
          <CardAction>
            <Button
              variant='outline'
              size='sm'
              className='gap-1.5'
              onClick={() => checkUpdate.mutate()}
              disabled={checking}
            >
              <RefreshCw className={`size-4 ${checking ? 'animate-spin' : ''}`} />
              <span>{checking ? '检查中' : '检查更新'}</span>
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className='space-y-4'>
          <dl className='space-y-2.5 text-sm'>
            <div className='flex items-center justify-between gap-4'>
              <dt className='text-muted-foreground'>当前版本</dt>
              <dd className='font-mono font-medium'>{version}</dd>
            </div>
            <div className='flex items-center justify-between gap-4'>
              <dt className='text-muted-foreground'>最新版本</dt>
              <dd className='font-mono'>{update?.latestVersion || '—'}</dd>
            </div>
            <div className='flex items-center justify-between gap-4'>
              <dt className='text-muted-foreground'>上次检查</dt>
              <dd className='text-muted-foreground'>{formatCheckedAt(update?.checkedAt)}</dd>
            </div>
          </dl>

          {message ? (
            <p className='rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive'>
              检查更新失败：{message}
            </p>
          ) : update?.hasUpdate ? (
            <div className='flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-600/20 bg-emerald-500/5 px-3 py-2 text-sm'>
              <span className='text-emerald-700 dark:text-emerald-400'>
                新版本 {update.latestVersion} 可升级
              </span>
              <Button
                variant='ghost'
                size='sm'
                className='h-7 gap-1 px-2 text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300'
                asChild
              >
                <a href={update.releaseUrl} target='_blank' rel='noopener noreferrer'>
                  <span>查看更新</span>
                  <ArrowUpRight className='size-3.5' />
                </a>
              </Button>
            </div>
          ) : !isError && update?.checkedAt ? (
            <p className='text-xs text-muted-foreground'>
              {update.comparable ? '当前已是最新版本。' : '开发构建不参与版本比对。'}
            </p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  )
}
