import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, type SiteDTO } from '@/lib/api'
import { notifyError, notifySuccess } from '@/lib/toast'
import { useRefreshHomeData, useSettings } from '@/lib/query'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Field } from '@/components/Field'
import { Check, Trash2, Upload } from 'lucide-react'
import { Logo } from '@/components/Logo'
import { FaviconPresetPicker } from '@/components/admin/FaviconPresetPicker'
import { useConfirm } from '@/components/ui/confirm-dialog'

export function AdminSiteSettingsPage() {
  const { data: settings } = useSettings()
  const qc = useQueryClient()
  const refreshHome = useRefreshHomeData()
  const confirm = useConfirm()

  const [name, setName] = useState('')
  const [subtitle, setSubtitle] = useState('')
  const [description, setDescription] = useState('')
  const [faviconServiceUrl, setFaviconServiceUrl] = useState('')
  const [openInNewTab, setOpenInNewTab] = useState(true)
  const [requireLogin, setRequireLogin] = useState(false)

  const [saving, setSaving] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (settings) {
      setName(settings.site.name)
      setSubtitle(settings.site.subtitle ?? '')
      setDescription(settings.site.description)
      setFaviconServiceUrl(settings.site.faviconServiceUrl || '')
      setOpenInNewTab(settings.site.openInNewTab ?? true)
      setRequireLogin(settings.site.requireLogin ?? false)
    }
  }, [settings])

  async function handleLogoFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadingLogo(true)
    try {
      const res = await api.uploadLogo(file)
      qc.setQueryData<{ site: SiteDTO }>(['settings'], (old) =>
        old ? { site: { ...old.site, logoUrl: res.logoUrl } } : old,
      )
      void refreshHome()
      notifySuccess('Logo 已成功更新')
    } catch (err) {
      notifyError(err, 'Logo 上传失败')
    } finally {
      setUploadingLogo(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function handleLogoRemove() {
    if (!(await confirm({
      title: '恢复默认 Logo',
      description: '当前上传的 Logo 将被移除。',
      confirmText: '确认恢复',
    }))) return
    setUploadingLogo(true)
    try {
      await api.removeLogo()
      qc.setQueryData<{ site: SiteDTO }>(['settings'], (old) =>
        old ? { site: { ...old.site, logoUrl: null } } : old,
      )
      void refreshHome()
      notifySuccess('已恢复为默认 Logo')
    } catch (err) {
      notifyError(err, '清除 Logo 失败')
    } finally {
      setUploadingLogo(false)
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await api.updateSettings({
        name,
        subtitle,
        description,
        faviconServiceUrl,
        openInNewTab,
        requireLogin,
      })
      qc.setQueryData(['settings'], res)
      void refreshHome()
      notifySuccess('保存成功')
    } catch (err) {
      notifyError(err, '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className='max-w-2xl space-y-6'>
      <h2 className='text-lg font-semibold tracking-tight'>基础设置</h2>

      <form onSubmit={save} className='space-y-6'>
        <Card className='shadow-xs'>
          <CardHeader>
            <CardTitle>站点信息</CardTitle>
          </CardHeader>
          <CardContent className='space-y-4'>
            <Field label='站点图标 / Logo' htmlFor='site-logo'>
              <div className='flex items-center gap-4 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 p-4'>
                <div className='flex size-14 shrink-0 items-center justify-center rounded-xl border bg-muted/30 shadow-2xs overflow-hidden'>
                  <Logo src={settings?.site.logoUrl} className='size-10' />
                </div>
                <div className='space-y-1.5 flex-1'>
                  <div className='flex items-center gap-2'>
                    <input
                      type='file'
                      ref={fileInputRef}
                      onChange={handleLogoFileChange}
                      accept='image/png,image/jpeg,image/webp'
                      className='hidden'
                      id='logo-file-input'
                    />
                    <Button
                      type='button'
                      variant='outline'
                      size='sm'
                      disabled={uploadingLogo}
                      onClick={() => fileInputRef.current?.click()}
                      className='gap-1.5 text-xs'
                    >
                      <Upload className='size-3.5' />
                      <span>{uploadingLogo ? '上传中...' : '上传新 Logo'}</span>
                    </Button>
                    {settings?.site.logoUrl && (
                      <Button
                        type='button'
                        variant='ghost'
                        size='sm'
                        disabled={uploadingLogo}
                        onClick={handleLogoRemove}
                        className='gap-1.5 text-xs text-destructive hover:text-destructive'
                      >
                        <Trash2 className='size-3.5' />
                        <span>恢复默认</span>
                      </Button>
                    )}
                  </div>
                  <p className='text-xs text-muted-foreground'>
                    支持 PNG、JPEG、WebP 格式。
                  </p>
                </div>
              </div>
            </Field>

            <Field label='站点标题' htmlFor='site-name'>
              <Input
                id='site-name'
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={64}
                required
              />
            </Field>

            <Field label='站点副标题' htmlFor='site-subtitle' hint='显示在站点名称旁'>
              <Input
                id='site-subtitle'
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                maxLength={64}
                placeholder='例如：极简个人导航系统'
              />
            </Field>

            <Field label='站点描述' htmlFor='site-desc' hint='用于搜索引擎展示'>
              <Textarea
                id='site-desc'
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={200}
                rows={3}
                placeholder='例如：我的个人常用导航站'
              />
            </Field>

          </CardContent>
        </Card>

        <Card className='shadow-xs'>
          <CardHeader>
            <CardTitle>图标服务</CardTitle>
          </CardHeader>
          <CardContent>
            <FaviconPresetPicker
              id='site-favicon-service'
              value={faviconServiceUrl}
              onChange={setFaviconServiceUrl}
            />
          </CardContent>
        </Card>

        <Card className='shadow-xs'>
          <CardHeader>
            <CardTitle>访问偏好</CardTitle>
          </CardHeader>
          <CardContent className='space-y-3'>
            <div className='flex items-center gap-2'>
              <input
                type='checkbox'
                id='site-open-tab'
                checked={openInNewTab}
                onChange={(e) => setOpenInNewTab(e.target.checked)}
                className='size-4 rounded border-input text-primary focus:ring-ring'
              />
              <label htmlFor='site-open-tab' className='text-sm text-foreground select-none cursor-pointer'>
                点击链接默认在新标签页打开
              </label>
            </div>

            <div className='flex items-center gap-2'>
              <input
                type='checkbox'
                id='site-require-login'
                checked={requireLogin}
                onChange={(e) => setRequireLogin(e.target.checked)}
                className='size-4 rounded border-input text-primary focus:ring-ring'
              />
              <label htmlFor='site-require-login' className='text-sm text-foreground select-none cursor-pointer'>
                整站内容仅登录后可见
              </label>
            </div>
          </CardContent>
        </Card>

        <div className='flex items-center gap-3 pt-2'>
          <Button type='submit' disabled={saving} className='gap-2'>
            <Check className='size-4' />
            <span>{saving ? '保存中...' : '保存更改'}</span>
          </Button>
        </div>
      </form>
    </div>
  )
}
