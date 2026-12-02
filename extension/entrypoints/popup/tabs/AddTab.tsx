import { Link2, Loader2, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, Card, Field, Input, Select, Textarea } from '../../../components/ui'
import { errorText } from '../../../lib/api'
import { createAuthorizedApi } from '../../../lib/client'
import { buildLinkInput, categoryOptions, groupCategoryOptions, isSavableUrl } from '../../../lib/nav'
import { isConfigured, type ExtensionSettings } from '../../../lib/settings'
import { restoreAddDraft } from '../../../lib/drafts'
import { clearAddDraft, readAddDraft, writeAddDraft } from '../../../lib/storage'
import type { GroupDTO, MetaResult } from '../../../lib/types'

type Feedback = { kind: 'ok' | 'error'; text: string }

interface AddTabProps {
  settings: ExtensionSettings | null
  groups: GroupDTO[]
  pageUrl: string
  pageTitle: string
  onSaved: () => void
  onConfigure: () => void
}

export function AddTab({ settings, groups, pageUrl, pageTitle, onSaved, onConfigure }: AddTabProps) {
  const savable = isSavableUrl(pageUrl)
  const prefilledUrl = savable ? pageUrl : ''
  const prefilledTitle = savable ? pageTitle : ''
  const [url, setUrl] = useState(prefilledUrl)
  const [title, setTitle] = useState(prefilledTitle)
  const [description, setDescription] = useState('')
  const [categoryId, setCategoryId] = useState<number | null>(null)
  const [isPrivate, setIsPrivate] = useState(false)
  const [saving, setSaving] = useState(false)
  const [enriching, setEnriching] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [hydrated, setHydrated] = useState(false)
  // 抓取结果与网址绑定：记录自动写入的标题与描述，改地址时只回退这些字段。
  const enrichRef = useRef<{
    url: string
    title: string
    description: string
    iconPath: string | null
  } | null>(null)

  const options = useMemo(() => categoryOptions(groups), [groups])
  const preferred = settings?.defaultCategoryId ?? null

  useEffect(() => {
    setCategoryId(previous =>
      previous && options.some(option => option.id === previous)
        ? previous
        : preferred && options.some(option => option.id === preferred)
          ? preferred
          : (options[0]?.id ?? null),
    )
  }, [options, preferred])

  // 弹窗关闭或切换标签页时保留未提交的输入；换了页面则重新带入当前页信息。
  useEffect(() => {
    let cancelled = false
    void (async () => {
      const draft = await readAddDraft()
      if (cancelled) return
      if (draft) {
        if (draft.categoryId) setCategoryId(draft.categoryId)
        setIsPrivate(draft.isPrivate)
        if (restoreAddDraft(draft, prefilledUrl) === 'restore') {
          setUrl(draft.url)
          setTitle(draft.title)
          setDescription(draft.description)
        }
      }
      setHydrated(true)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!hydrated) return
    const timer = window.setTimeout(() => {
      void writeAddDraft({
        url,
        title,
        description,
        categoryId,
        isPrivate,
        prefillUrl: prefilledUrl,
        prefillTitle: prefilledTitle,
      })
    }, 300)
    return () => window.clearTimeout(timer)
  }, [hydrated, url, title, description, categoryId, prefilledUrl, prefilledTitle])

  // 网址与抓取结果不再对应时，仅回退由抓取写入且未被用户改动的字段。
  function handleUrlChange(next: string) {
    setUrl(next)
    setFeedback(null)
    const enrich = enrichRef.current
    if (!enrich || enrich.url === next.trim()) return
    setTitle(previous => (previous === enrich.title ? '' : previous))
    setDescription(previous => (previous === enrich.description ? '' : previous))
    enrichRef.current = null
  }

  function fillFromCurrentPage() {
    handleUrlChange(prefilledUrl)
    setTitle(prefilledTitle)
    setDescription('')
  }

  if (!settings || !isConfigured(settings)) {
    return (
      <Card>
        <p className='text-[14px] font-medium'>尚未连接导航站</p>
        <p className='mt-1 text-[12px] text-muted-foreground'>连接后可把任意网页收藏到指定分类。</p>
        <Button className='mt-3 w-full' onClick={onConfigure}>
          去设置
        </Button>
      </Card>
    )
  }

  async function fetchMeta(target: string): Promise<MetaResult | null> {
    const current = settings
    if (!current) return null
    const api = await createAuthorizedApi(current)
    return api.fetchMeta(target)
  }

  async function handleEnrich() {
    const target = url.trim()
    if (!isSavableUrl(target)) {
      setFeedback({ kind: 'error', text: '请先填写 http 或 https 网址' })
      return
    }
    setEnriching(true)
    setFeedback(null)
    try {
      const meta = await fetchMeta(target)
      if (meta?.title) setTitle(meta.title)
      if (meta?.description) setDescription(meta.description)
      enrichRef.current = {
        url: target,
        title: meta?.title ?? '',
        description: meta?.description ?? '',
        iconPath: meta?.iconPath ?? null,
      }
      setFeedback({ kind: 'ok', text: '已补全标题、描述与图标' })
    } catch (error) {
      setFeedback({ kind: 'error', text: errorText(error) })
    } finally {
      setEnriching(false)
    }
  }

  async function handleSubmit() {
    const current = settings
    if (!current) return
    const target = url.trim()
    if (!isSavableUrl(target)) {
      setFeedback({ kind: 'error', text: '请填写 http 或 https 网址' })
      return
    }
    if (!categoryId) {
      setFeedback({ kind: 'error', text: '请选择分类' })
      return
    }

    setSaving(true)
    setFeedback(null)
    try {
      const cached = enrichRef.current?.url === target ? enrichRef.current : null
      let meta: MetaResult | null = null
      if (!cached) {
        // 未手动抓取过就静默抓一次，取到本地图标即随链接保存。
        try {
          meta = await fetchMeta(target)
        } catch {
          meta = null
        }
        enrichRef.current = {
          url: target,
          title: '',
          description: '',
          iconPath: meta?.iconPath ?? null,
        }
      }
      const api = await createAuthorizedApi(current)
      await api.createLink(
        buildLinkInput(
          { categoryId, url: target, title, description, iconPath: cached?.iconPath ?? null, isPrivate },
          cached ? null : meta,
        ),
      )
      await clearAddDraft()
      enrichRef.current = null
      // 提交成功后回到当前页面信息，避免下次打开还留着上一条。
      setUrl(prefilledUrl)
      setTitle(prefilledTitle)
      setDescription('')
      setIsPrivate(false)
      setFeedback({ kind: 'ok', text: '已收藏' })
      onSaved()
    } catch (error) {
      setFeedback({ kind: 'error', text: errorText(error) })
    } finally {
      setSaving(false)
    }
  }

  const optionGroups = groupCategoryOptions(options)

  return (
    <Card className='space-y-3'>
      <Field label='网址' htmlFor='add-url' required>
        <Input
          id='add-url'
          icon={<Link2 className='size-3.5' />}
          value={url}
          onChange={event => handleUrlChange(event.target.value)}
          placeholder='https://'
          autoComplete='off'
          spellCheck={false}
        />
        {prefilledUrl && url !== prefilledUrl ? (
          <button
            type='button'
            onClick={fillFromCurrentPage}
            className='text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline'
          >
            使用当前页面
          </button>
        ) : null}
      </Field>

      <Field label='标题' htmlFor='add-title'>
        <Input
          id='add-title'
          value={title}
          onChange={event => setTitle(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter') void handleSubmit()
          }}
          placeholder='留空则使用域名'
        />
      </Field>

      <Field label='描述' htmlFor='add-description'>
        <Textarea
          id='add-description'
          value={description}
          onChange={event => setDescription(event.target.value)}
          placeholder='可选，抓取信息会自动填入'
          rows={2}
        />
      </Field>

      <Field label='分类' htmlFor='add-category' required>
        <Select
          id='add-category'
          value={categoryId ?? ''}
          onChange={event => setCategoryId(Number(event.target.value))}
          disabled={!optionGroups.length}
        >
          {optionGroups.length ? null : <option value=''>暂无分类</option>}
          {optionGroups.map(group => (
            <optgroup key={group.id} label={group.name}>
              {group.items.map(option => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
        <label className='flex cursor-pointer items-center gap-2 pt-0.5 text-[12px] text-muted-foreground select-none'>
          <input
            type='checkbox'
            checked={isPrivate}
            onChange={event => setIsPrivate(event.target.checked)}
            className='size-3.5 rounded border-input accent-primary'
          />
          设为私有，仅登录后可见
        </label>
      </Field>

      <div className='flex gap-2 pt-1'>
        <Button
          className='flex-1'
          size='sm'
          variant='outline'
          onClick={handleEnrich}
          disabled={saving || enriching}
        >
          {enriching ? <Loader2 className='size-3.5 animate-spin' /> : <Sparkles className='size-3.5' />}
          抓取信息
        </Button>
        <Button className='flex-1' size='sm' onClick={handleSubmit} disabled={saving || enriching}>
          {saving ? <Loader2 className='size-3.5 animate-spin' /> : null}
          收藏
        </Button>
      </div>

      {feedback ? (
        <p
          className={
            feedback.kind === 'ok'
              ? 'text-[12px] text-emerald-600 dark:text-emerald-400'
              : 'text-[12px] text-destructive'
          }
        >
          {feedback.text}
        </p>
      ) : null}

      <p className='text-[11px] leading-5 text-muted-foreground'>
        收藏会写入所选分类；右键菜单与 Alt+Shift+S 直接写入默认分类。
      </p>
    </Card>
  )
}
