import { KeyRound, Link2, Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { browser } from 'wxt/browser'
import { ApiError, errorText } from '../lib/api'
import { createAuthorizedApi } from '../lib/client'
import { categoryOptions, groupCategoryOptions, type CategoryOption } from '../lib/nav'
import {
  isConfigured,
  normalizeBaseUrl,
  parseConfigText,
  permissionOrigin,
  type ExtensionSettings,
} from '../lib/settings'
import {
  clearSettingsDraft,
  readSettings,
  readSettingsDraft,
  saveSettings,
  writeSettingsDraft,
} from '../lib/storage'
import { Button, Card, Field, Input, Select } from './ui'

type Feedback = { kind: 'ok' | 'error'; text: string }
type Busy = 'paste' | 'test' | 'save' | 'reset' | null

interface SettingsPanelProps {
  onSaved?: (settings: ExtensionSettings) => void
}

export function SettingsPanel({ onSaved }: SettingsPanelProps) {
  const [baseUrl, setBaseUrl] = useState('')
  const [token, setToken] = useState('')
  const [defaultCategoryId, setDefaultCategoryId] = useState<number | null>(null)
  const [options, setOptions] = useState<CategoryOption[]>([])
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [busy, setBusy] = useState<Busy>(null)
  const [hydrated, setHydrated] = useState(false)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const [stored, draft] = await Promise.all([readSettings(), readSettingsDraft()])
      if (cancelled) return
      // 草稿优先：弹窗关闭再去复制令牌时，已填写的地址不会丢。
      fillForm(draft ?? stored)
      setHydrated(true)
      if (!isConfigured(stored)) return
      try {
        const items = await loadCategories(stored.baseUrl, stored.token)
        if (!cancelled) setOptions(items)
      } catch {
        // 连接失败时保留已保存的配置，由用户点击「测试」定位问题。
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!hydrated) return
    const timer = window.setTimeout(() => {
      void writeSettingsDraft({ baseUrl, token, defaultCategoryId })
    }, 300)
    return () => window.clearTimeout(timer)
  }, [hydrated, baseUrl, token, defaultCategoryId])

  function fillForm(current: ExtensionSettings) {
    setBaseUrl(current.baseUrl)
    setToken(current.token)
    setDefaultCategoryId(current.defaultCategoryId)
  }

  // 站点域名因部署而异，权限在使用时按需申请；已授权时 request 会直接返回 true。
  async function requestSiteAccess(normalized: string): Promise<boolean> {
    const origin = permissionOrigin(normalized)
    if (!origin) return false
    return browser.permissions.request({ origins: [origin] })
  }

  // 切换站点后回收旧主机权限，避免长期保留不再使用的访问权。
  async function dropStaleOrigin(previousBaseUrl: string, nextBaseUrl: string): Promise<void> {
    const previousOrigin = permissionOrigin(previousBaseUrl)
    if (!previousOrigin || previousOrigin === permissionOrigin(nextBaseUrl)) return
    try {
      await browser.permissions.remove({ origins: [previousOrigin] })
    } catch {
      // 权限回收失败不影响配置保存。
    }
  }

  async function handlePaste() {
    setBusy('paste')
    setFeedback(null)
    try {
      const text = await navigator.clipboard.readText()
      const parsed = parseConfigText(text)
      if (!parsed.baseUrl && !parsed.token) {
        setFeedback({ kind: 'error', text: '剪贴板中没有识别到地址或令牌' })
        return
      }
      if (parsed.baseUrl) setBaseUrl(parsed.baseUrl)
      if (parsed.token) setToken(parsed.token)
      setFeedback({ kind: 'ok', text: '已粘贴，请核对后保存' })
    } catch {
      setFeedback({ kind: 'error', text: '无法读取剪贴板，请手动填写' })
    } finally {
      setBusy(null)
    }
  }

  async function handleTest() {
    const normalized = normalizeBaseUrl(baseUrl)
    if (!normalized) {
      setFeedback({ kind: 'error', text: '服务地址格式不正确' })
      return
    }
    if (!token.trim()) {
      setFeedback({ kind: 'error', text: '请填写 API 令牌' })
      return
    }

    setBusy('test')
    setFeedback(null)
    try {
      if (!(await requestSiteAccess(normalized))) {
        setFeedback({ kind: 'error', text: '未获得该站点访问权限，无法读取数据' })
        return
      }
      const items = await loadCategories(normalized, token)
      setOptions(items)
      setDefaultCategoryId(previous =>
        previous && items.some(option => option.id === previous) ? previous : (items[0]?.id ?? null),
      )
      setFeedback({ kind: 'ok', text: `连接成功，共 ${items.length} 个分类` })
    } catch (error) {
      setFeedback({ kind: 'error', text: errorText(error) })
    } finally {
      setBusy(null)
    }
  }

  async function handleSave() {
    const normalized = normalizeBaseUrl(baseUrl)
    if (!normalized) {
      setFeedback({ kind: 'error', text: '服务地址格式不正确' })
      return
    }
    if (!token.trim()) {
      setFeedback({ kind: 'error', text: '请填写 API 令牌' })
      return
    }

    setBusy('save')
    setFeedback(null)
    try {
      if (!(await requestSiteAccess(normalized))) {
        setFeedback({ kind: 'error', text: '未获得该站点访问权限，无法读取数据' })
        return
      }
      const items = await loadCategories(normalized, token)
      const preferred =
        defaultCategoryId && items.some(option => option.id === defaultCategoryId)
          ? defaultCategoryId
          : (items[0]?.id ?? null)

      const next: ExtensionSettings = {
        baseUrl: normalized,
        token: token.trim(),
        defaultCategoryId: preferred,
      }
      const previous = await readSettings()
      await saveSettings(next)
      await clearSettingsDraft()
      await dropStaleOrigin(previous.baseUrl, next.baseUrl)
      fillForm(next)
      setOptions(items)
      setFeedback({ kind: 'ok', text: '已保存' })
      onSaved?.(next)
    } catch (error) {
      setFeedback({ kind: 'error', text: errorText(error) })
    } finally {
      setBusy(null)
    }
  }

  async function handleReset() {
    setBusy('reset')
    setFeedback(null)
    try {
      const stored = await readSettings()
      fillForm(stored)
      await clearSettingsDraft()
      // 分类列表与已保存的站点保持一致，避免显示上一站点的分类。
      setOptions([])
      if (isConfigured(stored)) {
        setOptions(await loadCategories(stored.baseUrl, stored.token))
      }
      setFeedback({ kind: 'ok', text: '已恢复为保存的配置' })
    } catch (error) {
      setFeedback({ kind: 'error', text: errorText(error) })
    } finally {
      setBusy(null)
    }
  }

  const optionGroups = groupCategoryOptions(options)
  const disabled = busy !== null

  return (
    <Card title='API 设置' className='space-y-3'>
      <Field label='服务地址' htmlFor='api-base-url' required>
        <Input
          id='api-base-url'
          icon={<Link2 className='size-3.5' />}
          value={baseUrl}
          onChange={event => setBaseUrl(event.target.value)}
          placeholder='https://nav.example.com'
          autoComplete='off'
          spellCheck={false}
        />
      </Field>

      <Field
        label='API 令牌'
        htmlFor='api-token'
        required
        hint='在管理端「设置 → 账户安全 → API 访问令牌」生成'
      >
        <Input
          id='api-token'
          type='password'
          icon={<KeyRound className='size-3.5' />}
          value={token}
          onChange={event => setToken(event.target.value)}
          placeholder='32 位令牌'
          autoComplete='off'
          spellCheck={false}
        />
      </Field>

      <Field label='默认分类' htmlFor='api-default-category' hint='右键菜单与快捷键收藏时使用'>
        <Select
          id='api-default-category'
          value={defaultCategoryId ?? ''}
          onChange={event => setDefaultCategoryId(Number(event.target.value))}
          disabled={!optionGroups.length}
        >
          {optionGroups.length ? null : <option value=''>测试连接后可选</option>}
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
      </Field>

      <div className='flex gap-2 pt-1'>
        <Button className='flex-1' size='sm' variant='outline' onClick={handlePaste} disabled={disabled}>
          {busy === 'paste' ? <Loader2 className='size-3.5 animate-spin' /> : null}
          一键粘贴
        </Button>
        <Button className='flex-1' size='sm' variant='outline' onClick={handleTest} disabled={disabled}>
          {busy === 'test' ? <Loader2 className='size-3.5 animate-spin' /> : null}
          测试
        </Button>
        <Button className='flex-1' size='sm' onClick={handleSave} disabled={disabled}>
          {busy === 'save' ? <Loader2 className='size-3.5 animate-spin' /> : null}
          保存
        </Button>
        <Button className='flex-1' size='sm' variant='ghost' onClick={handleReset} disabled={disabled}>
          {busy === 'reset' ? <Loader2 className='size-3.5 animate-spin' /> : null}
          重置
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
    </Card>
  )
}

async function loadCategories(baseUrl: string, token: string): Promise<CategoryOption[]> {
  const api = await createAuthorizedApi({ baseUrl, token })
  const me = await api.me()
  if (me.auth !== 'admin') {
    throw new ApiError(403, 'not_admin', '该令牌没有管理权限，请重新生成')
  }
  const home = await api.home()
  return categoryOptions(home.groups)
}
