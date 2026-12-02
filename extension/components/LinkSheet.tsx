import { Link2, Loader2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { errorText } from '../lib/api'
import { createAuthorizedApi } from '../lib/client'
import { categoryOptions, groupCategoryOptions, isSavableUrl } from '../lib/nav'
import type { ExtensionSettings } from '../lib/settings'
import type { GroupDTO, LinkDTO } from '../lib/types'
import { Button, Input, Textarea } from './ui'

interface LinkSheetProps {
  link: LinkDTO | null
  groups: GroupDTO[]
  settings: ExtensionSettings
  onClose: () => void
  onChanged: () => void
}

// 首页链接的编辑面板：名称、网址、描述、所属分类、私有与删除。
export function LinkSheet({ link, groups, settings, onClose, onChanged }: LinkSheetProps) {
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [description, setDescription] = useState('')
  const [categoryId, setCategoryId] = useState<number | null>(null)
  const [isPrivate, setIsPrivate] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const optionGroups = useMemo(() => groupCategoryOptions(categoryOptions(groups)), [groups])

  useEffect(() => {
    if (!link) return
    setTitle(link.title)
    setUrl(link.url)
    setDescription(link.description ?? '')
    setCategoryId(link.categoryId)
    setIsPrivate(link.isPrivate)
    setConfirming(false)
    setBusy(false)
    setError('')
  }, [link?.id])

  if (!link) return null

  const handleSave = async () => {
    const trimmed = title.trim()
    if (!trimmed) {
      setError('链接名称不能为空')
      return
    }
    const target = url.trim()
    if (!isSavableUrl(target)) {
      setError('请填写 http 或 https 网址')
      return
    }
    if (!categoryId) {
      setError('请选择所属分类')
      return
    }
    setBusy(true)
    setError('')
    try {
      const api = await createAuthorizedApi(settings)
      await api.updateLink(link.id, {
        title: trimmed,
        url: target,
        description: description.trim() || null,
        categoryId,
        isPrivate,
      })
      onChanged()
      onClose()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async () => {
    setBusy(true)
    setError('')
    try {
      const api = await createAuthorizedApi(settings)
      await api.deleteLink(link.id)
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
          <h2 className='text-sm font-semibold'>{confirming ? '删除链接' : '编辑链接'}</h2>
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
            <p className='text-[12px] leading-5 text-muted-foreground'>删除「{link.title}」后不可恢复。</p>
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
              <label htmlFor='link-name' className='text-sm font-medium leading-none'>
                名称
              </label>
              <Input
                id='link-name'
                value={title}
                onChange={event => setTitle(event.target.value)}
                placeholder='链接名称'
                autoComplete='off'
              />
            </div>

            <div className='space-y-1.5'>
              <label htmlFor='link-url' className='text-sm font-medium leading-none'>
                网址
              </label>
              <Input
                id='link-url'
                icon={<Link2 className='size-3.5' />}
                value={url}
                onChange={event => setUrl(event.target.value)}
                placeholder='https://'
                autoComplete='off'
                spellCheck={false}
              />
            </div>

            <div className='space-y-1.5'>
              <label htmlFor='link-description' className='text-sm font-medium leading-none'>
                描述
              </label>
              <Textarea
                id='link-description'
                value={description}
                onChange={event => setDescription(event.target.value)}
                placeholder='可选'
                rows={2}
              />
            </div>

            <div className='space-y-1.5'>
              <label htmlFor='link-category' className='text-sm font-medium leading-none'>
                所属分类
              </label>
              <select
                id='link-category'
                value={categoryId ?? ''}
                onChange={event => setCategoryId(Number(event.target.value))}
                className='h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm shadow-xs outline-none dark:bg-input/30'
              >
                {optionGroups.map(group => (
                  <optgroup key={group.id} label={group.name}>
                    {group.items.map(item => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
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
              删除此链接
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
