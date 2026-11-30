import { useState, useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, ApiError } from '@/lib/api'
import { useApiToken, useMe, useSecuritySettings } from '@/lib/query'
import { startPrivateSession } from '@/lib/pwa-cache'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Field, Notice } from '@/components/Field'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { ShieldCheck, Key, Clock, Copy, Check, Trash2, Plus, Eye, EyeOff } from 'lucide-react'

export function AdminAccountSettingsPage() {
  const qc = useQueryClient()
  const { data: me } = useMe()
  const { data: securitySettings } = useSecuritySettings()
  const confirm = useConfirm()

  const [username, setUsername] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [sessionTtlHours, setSessionTtlHours] = useState('720')
  const [sessionSaving, setSessionSaving] = useState(false)

  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const { data: token, isLoading: tokenLoading } = useApiToken()
  const [tokenOperating, setTokenOperating] = useState(false)
  const [tokenCopied, setTokenCopied] = useState(false)
  const [tokenVisible, setTokenVisible] = useState(false)

  useEffect(() => {
    if (securitySettings) setSessionTtlHours(String(securitySettings.sessionTtlHours))
  }, [securitySettings])

  async function handleSessionUpdate(e: React.FormEvent) {
    e.preventDefault()
    setNotice(null)
    setError(null)
    const hours = Number(sessionTtlHours)
    if (!Number.isInteger(hours) || hours < 1 || hours > 8760) {
      setError('会话有效期需为 1–8760 小时')
      return
    }
    setSessionSaving(true)
    try {
      const res = await api.updateSecuritySettings({ sessionTtlHours: hours })
      qc.setQueryData(['security-settings'], res)
      setSessionTtlHours(String(res.security.sessionTtlHours))
      setNotice('会话有效期已更新，新登录后生效')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存会话设置失败')
    } finally {
      setSessionSaving(false)
    }
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault()
    setNotice(null)
    setError(null)

    if (newPassword && newPassword !== confirmPassword) {
      setError('两次输入的新密码不一致')
      return
    }

    setSaving(true)
    try {
      const res = await api.updateAccount({
        currentPassword,
        username: username.trim() || undefined,
        newPassword: newPassword || undefined,
      })
      if (res.expiresAt) await startPrivateSession(res.expiresAt)
      qc.setQueryData(['me'], (current: typeof me) => current
        ? { ...current, username: res.username, expiresAt: res.expiresAt ?? current.expiresAt }
        : current)
      setNotice('账户与密码已成功更新')
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '更新账户失败，请检查当前密码是否正确')
    } finally {
      setSaving(false)
    }
  }

  async function handleCreateToken() {
    if (token && !(await confirm({
      title: '重新生成 API 令牌',
      description: '现有令牌将立即失效。',
      confirmText: '确认生成',
    }))) return
    setTokenOperating(true)
    setError(null)
    try {
      const res = await api.createToken()
      qc.setQueryData(['api-token'], { token: res.token })
      setTokenVisible(true)
      setNotice('API 访问令牌已生成')
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '生成令牌失败')
    } finally {
      setTokenOperating(false)
    }
  }

  async function handleDeleteToken() {
    if (!(await confirm({
      title: '撤回 API 令牌',
      description: '撤回后外部调用将立即失效。',
      confirmText: '确认撤回',
    }))) return
    setTokenOperating(true)
    setError(null)
    try {
      await api.deleteToken()
      qc.setQueryData(['api-token'], { token: null })
      setNotice('API 访问令牌已撤回')
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '撤回令牌失败')
    } finally {
      setTokenOperating(false)
    }
  }

  const copyToken = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setTokenCopied(true)
      setTimeout(() => setTokenCopied(false), 2000)
    } catch {
      setError('复制令牌失败，请重试')
    }
  }

  return (
    <div className='max-w-3xl space-y-6'>
      <div>
        <h1 className='text-xl font-semibold tracking-tight'>账户与令牌</h1>
        <p className='text-sm text-muted-foreground'>
          修改管理员账户凭据与外部 API 访问令牌。
        </p>
      </div>

      {notice && <Notice kind='success'>{notice}</Notice>}
      {error && <Notice kind='error'>{error}</Notice>}

      <Card className='shadow-xs'>
        <CardHeader>
          <CardTitle className='flex items-center gap-2'>
            <ShieldCheck className='size-5 text-primary' />
            <span>管理员凭据</span>
          </CardTitle>
          <CardDescription>
            当前管理员账号: <strong className='text-foreground'>{me?.username || 'admin'}</strong>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleUpdate} className='space-y-4'>
            <Field label='新用户名' htmlFor='acc-username' hint='留空保持当前用户名不变'>
              <Input
                id='acc-username'
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={me?.username || 'admin'}
              />
            </Field>

            <Field label='当前密码' htmlFor='acc-curr-pwd'>
              <Input
                id='acc-curr-pwd'
                type='password'
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
              />
            </Field>

            <Field label='新密码' htmlFor='acc-new-pwd' hint='至少 8 位字符，不修改请留空'>
              <Input
                id='acc-new-pwd'
                type='password'
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={8}
              />
            </Field>

            {newPassword && (
              <Field label='确认新密码' htmlFor='acc-confirm-pwd'>
                <Input
                  id='acc-confirm-pwd'
                  type='password'
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </Field>
            )}

            <div className='pt-2'>
              <Button type='submit' disabled={saving}>
                {saving ? '保存中...' : '更新安全凭据'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className='shadow-xs'>
        <CardHeader>
          <CardTitle className='flex items-center gap-2'>
            <Clock className='size-5 text-primary' />
            <span>会话有效期</span>
          </CardTitle>
          <CardDescription>设置管理员登录会话的有效时长，到期后需重新登录。</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSessionUpdate} className='space-y-4'>
            <Field label='有效期（小时）' htmlFor='acc-session-ttl' hint='范围 1–8760 小时；修改后仅对新登录生效'>
              <Input
                id='acc-session-ttl'
                type='number'
                min={1}
                max={8760}
                step={1}
                value={sessionTtlHours}
                onChange={(e) => setSessionTtlHours(e.target.value)}
                required
              />
            </Field>
            <Button type='submit' disabled={sessionSaving}>
              {sessionSaving ? '保存中...' : '保存会话设置'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className='shadow-xs'>
        <CardHeader>
          <CardTitle className='flex items-center gap-2'>
            <Key className='size-5 text-primary' />
            <span>API 访问令牌</span>
          </CardTitle>
          <CardDescription>
            用于浏览器插件、自动化脚本或外部系统调用 REST API（通过 Authorization: Bearer &lt;token&gt; 鉴权）。
          </CardDescription>
        </CardHeader>
        <CardContent className='space-y-4'>
          {tokenLoading ? (
            <p className='text-xs text-muted-foreground'>正在读取令牌配置...</p>
          ) : token ? (
            <div className='flex items-center gap-2 rounded-md border bg-muted/20 p-2.5'>
              <code className='min-w-0 flex-1 break-all font-mono text-xs font-semibold text-primary select-all'>
                {tokenVisible ? token : '•'.repeat(token.length)}
              </code>
              <Button
                variant='ghost'
                size='icon'
                className='size-7 shrink-0'
                onClick={() => setTokenVisible(v => !v)}
                title={tokenVisible ? '隐藏令牌' : '显示令牌'}
              >
                {tokenVisible ? <EyeOff className='size-3.5' /> : <Eye className='size-3.5' />}
              </Button>
              <Button
                variant='ghost'
                size='icon'
                className='size-7 shrink-0'
                onClick={() => copyToken(token)}
                title='复制令牌'
              >
                {tokenCopied ? <Check className='size-3.5 text-emerald-600' /> : <Copy className='size-3.5' />}
              </Button>
              <Button
                variant='outline'
                size='sm'
                onClick={handleCreateToken}
                disabled={tokenOperating}
                className='h-7 shrink-0 text-xs'
              >
                重新生成
              </Button>
              <Button
                variant='destructive'
                size='sm'
                onClick={handleDeleteToken}
                disabled={tokenOperating}
                className='h-7 shrink-0 gap-1 text-xs'
              >
                <Trash2 className='size-3' />
                <span>撤回</span>
              </Button>
            </div>
          ) : (
            <div className='flex items-center justify-between rounded-lg border border-dashed p-4 text-xs'>
              <p className='text-muted-foreground'>当前未配置 API 访问令牌。</p>
              <Button
                size='sm'
                onClick={handleCreateToken}
                disabled={tokenOperating}
                className='h-7 gap-1 text-xs'
              >
                <Plus className='size-3.5' />
                <span>生成访问令牌</span>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
