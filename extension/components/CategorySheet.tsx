import { Loader2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { errorText } from '../lib/api'
import { createAuthorizedApi } from '../lib/client'
import { categoryMoveOptions, groupCategoryOptions, type CategoryTarget } from '../lib/nav'
import type { ExtensionSettings } from '../lib/settings'
import type { GroupDTO } from '../lib/types'
import { Button, Input } from './ui'

interface CategorySheetProps {
  target: CategoryTarget | null
  groups: GroupDTO[]
  settings: ExtensionSettings
  onClose: () => void
  onChanged: () => void
}

// 首页分类的操作面板：重命名、切换私有，以及带链接处理的删除。
export function CategorySheet({ target, groups, settings, onClose, onChanged }: CategorySheetProps) {
  const [name, setName] = useState('')
  const [isPrivate, setIsPrivate] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [linkAction, setLinkAction] = useState<'move' | 'delete'>('move')
  const [moveToId, setMoveToId] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const moveGroups = useMemo(
    () => (target ? groupCategoryOptions(categoryMoveOptions(groups, target)) : []),
    [groups, target],
  )
  const moveTargetId = moveToId ?? moveGroups[0]?.items[0]?.id ?? null

  useEffect(() => {
    if (!target) return
    setName(target.name)
    setIsPrivate(target.isPrivate)
    setConfirming(false)
    setLinkAction('move')
    setMoveToId(null)
    setBusy(false)
    setError('')
  }, [target?.id])

  if (!target) return null

  const handleSave = async () => {
    const trimmed = name.trim()
    if (!trimmed) {
      setError('分类名称不能为空')
      return
    }
    setBusy(true)
    setError('')
    try {
      const api = await createAuthorizedApi(settings)
      await api.updateCategory(target.id, { name: trimmed, isPrivate })
      onChanged()
      onClose()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async () => {
    if (target.linkCount > 0 && linkAction === 'move' && !moveTargetId) {
      setError('请选择接收链接的分类')
      return
    }
    setBusy(true)
    setError('')
    try {
      const api = await createAuthorizedApi(settings)
      await api.deleteCategory(target.id, {
        links: target.linkCount > 0 ? linkAction : 'delete',
        moveToCategoryId: linkAction === 'move' ? (moveTargetId ?? undefined) : undefined,
      })
      onChanged()
      onClose()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className='fixed inset-0 z-50 flex flex-col justify-end bg-black/30' onClick={onClose}>
      <section
        className='max-h-[85%] overflow-y-auto rounded-t-xl border-t bg-card p-4 shadow-lg'
        onClick={event => event.stopPropagation()}
      >
        <header className='mb-3 flex items-center justify-between gap-2'>
          <h2 className='text-sm font-semibold'>{confirming ? '删除分类' : '分类设置'}</h2>
          <button
            type='button'
            onClick={onClose}
            aria-label='关闭'
            className='rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground'
          >
            <X className='size-4' />
          </button>
        </header>

        {confirming ? (
          <div className='space-y-3'>
            <p className='text-[12px] leading-5 text-muted-foreground'>
              删除「{target.name}」
              {target.isRoot && target.familyIds.length > 1 ? '及其子分类' : ''}后不可恢复。
              {target.linkCount > 0 ? `其中 ${target.linkCount} 个链接需要处理：` : ''}
            </p>

            {target.linkCount > 0 ? (
              <div className='space-y-2'>
                <label className='flex cursor-pointer items-center gap-2 text-[12px]'>
                  <input
                    type='radio'
                    name='link-action'
                    checked={linkAction === 'move'}
                    onChange={() => setLinkAction('move')}
                    className='size-3.5 accent-primary'
                  />
                  移动到其他分类
                </label>
                <select
                  value={moveTargetId ?? ''}
                  onChange={event => setMoveToId(Number(event.target.value))}
                  disabled={linkAction !== 'move' || !moveGroups.length}
                  className='h-8 w-full rounded-md border border-input bg-transparent px-2 text-[12px] shadow-xs outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30'
                >
                  {moveGroups.length ? null : <option value=''>没有其他分类</option>}
                  {moveGroups.map(group => (
                    <optgroup key={group.id} label={group.name}>
                      {group.items.map(item => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>

                <label className='flex cursor-pointer items-center gap-2 text-[12px]'>
                  <input
                    type='radio'
                    name='link-action'
                    checked={linkAction === 'delete'}
                    onChange={() => setLinkAction('delete')}
                    className='size-3.5 accent-primary'
                  />
                  一并删除这些链接
                </label>
              </div>
            ) : null}

            {error ? <p className='text-[12px] text-destructive'>{error}</p> : null}

            <div className='flex gap-2 pt-1'>
              <Button className='flex-1' size='sm' variant='outline' onClick={() => setConfirming(false)} disabled={busy}>
                返回
              </Button>
              <Button
                className='flex-1 bg-destructive text-white hover:bg-destructive/90'
                size='sm'
                onClick={handleDelete}
                disabled={busy}
              >
                {busy ? <Loader2 className='size-3.5 animate-spin' /> : null}
                确认删除
              </Button>
            </div>
          </div>
        ) : (
          <div className='space-y-3'>
            <div className='space-y-1.5'>
              <label htmlFor='category-name' className='text-sm font-medium leading-none'>
                名称
              </label>
              <Input
                id='category-name'
                value={name}
                onChange={event => setName(event.target.value)}
                placeholder='分类名称'
                autoComplete='off'
              />
            </div>

            <label className='flex cursor-pointer items-center gap-2 text-[12px] text-muted-foreground select-none'>
              <input
                type='checkbox'
                checked={isPrivate}
                onChange={event => setIsPrivate(event.target.checked)}
                className='size-3.5 rounded border-input accent-primary'
              />
              设为私有，仅登录后可见
            </label>

            {error ? <p className='text-[12px] text-destructive'>{error}</p> : null}

            <button
              type='button'
              onClick={() => setConfirming(true)}
              className='text-[12px] text-destructive underline-offset-2 hover:underline'
            >
              删除此分类
            </button>

            <div className='flex gap-2 pt-1'>
              <Button className='flex-1' size='sm' variant='outline' onClick={onClose} disabled={busy}>
                取消
              </Button>
              <Button className='flex-1' size='sm' onClick={handleSave} disabled={busy}>
                {busy ? <Loader2 className='size-3.5 animate-spin' /> : null}
                保存
              </Button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
