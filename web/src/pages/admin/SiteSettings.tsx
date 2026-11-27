import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, ApiError, type SiteDTO } from '@/lib/api'
import { useRefreshHomeData, useSettings } from '@/lib/query'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Field, Notice } from '@/components/Field'
import { Check, Trash2, Upload } from 'lucide-react'
import { Logo } from '@/components/Logo'

export function AdminSiteSettingsPage() {
  const { data: settings } = useSettings()
  const qc = useQueryClient()
  const refreshHome = useRefreshHomeData()

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [brandText, setBrandText] = useState('')
  const [backgroundLight, setBackgroundLight] = useState('')
  const [backgroundDark, setBackgroundDark] = useState('')
  const [faviconServiceUrl, setFaviconServiceUrl] = useState('')
  const [openInNewTab, setOpenInNewTab] = useState(true)

  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (settings) {
      setName(settings.site.name)
      setDescription(settings.site.description)
      setBrandText(settings.site.brandText)
      setBackgroundLight(settings.site.backgroundLight)
      setBackgroundDark(settings.site.backgroundDark)
      setFaviconServiceUrl(settings.site.faviconServiceUrl || '')
      setOpenInNewTab(settings.site.openInNewTab ?? true)
    }
  }, [settings])

  async function handleLogoFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 1024 * 1024) {
      setError('文件大小不能超过 1MB')
      return
    }
    setUploadingLogo(true)
    setError(null)
    setNotice(null)
    try {
      const res = await api.uploadLogo(file)
      qc.setQueryData<{ site: SiteDTO }>(['settings'], (old) =>
        old ? { site: { ...old.site, logoUrl: res.logoUrl } } : old,
      )
      void refreshHome()
      setNotice('Logo 已成功更新')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Logo 上传失败')
    } finally {
      setUploadingLogo(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function handleLogoRemove() {
    if (!confirm('确定恢复为默认罗盘 Logo 吗？')) return
    setUploadingLogo(true)
    setError(null)
    setNotice(null)
    try {
      await api.removeLogo()
      qc.setQueryData<{ site: SiteDTO }>(['settings'], (old) =>
        old ? { site: { ...old.site, logoUrl: null } } : old,
      )
      void refreshHome()
      setNotice('已恢复为默认 Logo')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '清除 Logo 失败')
    } finally {
      setUploadingLogo(false)
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setNotice(null)
    setError(null)
    try {
      const res = await api.updateSettings({
        name,
        description,
        brandText,
        backgroundLight,
        backgroundDark,
        faviconServiceUrl,
        openInNewTab,
      })
      qc.setQueryData(['settings'], res)
      void refreshHome()
      setNotice('站点设置已成功保存')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className='max-w-2xl space-y-6'>
      <div>
        <h1 className='text-xl font-semibold tracking-tight'>基础设置</h1>
        <p className='text-sm text-muted-foreground'>
          配置站点基本信息、图标服务、展示风格与访问偏好。
        </p>
      </div>

      <form onSubmit={save} className='space-y-6'>
        {notice && <Notice kind='success'>{notice}</Notice>}
        {error && <Notice kind='error'>{error}</Notice>}

        {/* 1. 站点信息 */}
        <Card className='shadow-xs'>
          <CardHeader>
            <CardTitle>站点信息</CardTitle>
            <CardDescription>站点的基本标识与描述，用于页面顶部展示与浏览器元信息。</CardDescription>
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
                    支持 PNG、JPEG、WebP 格式，文件大小不超过 1MB。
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

            <Field label='站点副标题 / 描述' htmlFor='site-desc'>
              <Input
                id='site-desc'
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder='例如：我的个人常用导航站'
              />
            </Field>

            <Field
              label='登录页品牌文案'
              htmlFor='site-brand-text'
              hint='与站点标题组合显示在登录页底部，留空则只显示站点标题'
            >
              <Input
                id='site-brand-text'
                value={brandText}
                onChange={(e) => setBrandText(e.target.value)}
                maxLength={64}
                placeholder='例如：极简个人导航系统'
              />
            </Field>
          </CardContent>
        </Card>

        {/* 2. 图标服务 */}
        <Card className='shadow-xs'>
          <CardHeader>
            <CardTitle>图标服务</CardTitle>
            <CardDescription>配置未单独设置图标的链接所使用的图标来源。</CardDescription>
          </CardHeader>
          <CardContent>
            <Field
              label='全局图标服务 (Favicon)'
              htmlFor='site-favicon-service'
              hint='未单独设置图标的链接将由此自动拼接获取。支持 {domain} 占位符或直接以前缀/结尾（留空则不启用）。'
            >
              <div className='space-y-2'>
                <Input
                  id='site-favicon-service'
                  value={faviconServiceUrl}
                  onChange={(e) => setFaviconServiceUrl(e.target.value)}
                  placeholder='例如：https://a.favicon.im/ 或 /api/favicon/{domain}.png'
                />
                <div className='flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground'>
                  <span>常用预设：</span>
                  <button
                    type='button'
                    onClick={() => setFaviconServiceUrl('/api/favicon/{domain}.png')}
                    className='rounded border border-border px-1.5 py-0.5 hover:bg-muted transition text-foreground'
                  >
                    内置服务 (/api/favicon/{'{domain}'}.png)
                  </button>
                  <button
                    type='button'
                    onClick={() => setFaviconServiceUrl('https://a.favicon.im/')}
                    className='rounded border border-border px-1.5 py-0.5 hover:bg-muted transition text-foreground'
                  >
                    Favicon.im (https://a.favicon.im/)
                  </button>
                  {faviconServiceUrl && (
                    <button
                      type='button'
                      onClick={() => setFaviconServiceUrl('')}
                      className='rounded border border-border px-1.5 py-0.5 hover:bg-muted transition text-muted-foreground'
                    >
                      清空
                    </button>
                  )}
                </div>
              </div>
            </Field>
          </CardContent>
        </Card>

        {/* 3. 显示设置 */}
        <Card className='shadow-xs'>
          <CardHeader>
            <CardTitle>显示设置</CardTitle>
            <CardDescription>自定义全局背景色彩，亮色与暗色分别设置。</CardDescription>
          </CardHeader>
          <CardContent className='space-y-4'>
            <Field
              label='亮色背景'
              htmlFor='site-bg-light'
              hint='支持 HEX 或 CSS 颜色值，留空使用默认背景'
            >
              <div className='flex items-center gap-3'>
                <Input
                  id='site-bg-light'
                  value={backgroundLight}
                  onChange={(e) => setBackgroundLight(e.target.value)}
                  placeholder='#f4f5f7'
                />
                {backgroundLight && (
                  <div
                    className='size-9 shrink-0 rounded-md border shadow-2xs'
                    style={{ backgroundColor: backgroundLight }}
                    title='颜色预览'
                  />
                )}
              </div>
            </Field>

            <Field
              label='暗色背景'
              htmlFor='site-bg-dark'
              hint='支持 HEX 或 CSS 颜色值，留空使用默认背景'
            >
              <div className='flex items-center gap-3'>
                <Input
                  id='site-bg-dark'
                  value={backgroundDark}
                  onChange={(e) => setBackgroundDark(e.target.value)}
                  placeholder='#0f1114'
                />
                {backgroundDark && (
                  <div
                    className='size-9 shrink-0 rounded-md border shadow-2xs'
                    style={{ backgroundColor: backgroundDark }}
                    title='颜色预览'
                  />
                )}
              </div>
            </Field>
          </CardContent>
        </Card>

        {/* 4. 访问偏好 */}
        <Card className='shadow-xs'>
          <CardHeader>
            <CardTitle>访问偏好</CardTitle>
            <CardDescription>配置链接的默认打开方式。</CardDescription>
          </CardHeader>
          <CardContent>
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
