import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { notifyError, notifySuccess } from '@/lib/toast'
import { useRefreshHomeData, useSettings } from '@/lib/query'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Field } from '@/components/Field'
import { Check } from 'lucide-react'
import { FaviconPresetPicker } from '@/components/admin/FaviconPresetPicker'

export function AdminSiteSettingsPage() {
  const { data: settings } = useSettings()
  const qc = useQueryClient()
  const refreshHome = useRefreshHomeData()

  const [name, setName] = useState('')
  const [subtitle, setSubtitle] = useState('')
  const [description, setDescription] = useState('')
  const [faviconServiceUrl, setFaviconServiceUrl] = useState('')
  const [openInNewTab, setOpenInNewTab] = useState(true)
  const [requireLogin, setRequireLogin] = useState(false)
  const [hideLoginIcon, setHideLoginIcon] = useState(false)

  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (settings) {
      setName(settings.site.name)
      setSubtitle(settings.site.subtitle ?? '')
      setDescription(settings.site.description)
      setFaviconServiceUrl(settings.site.faviconServiceUrl || '')
      setOpenInNewTab(settings.site.openInNewTab ?? true)
      setRequireLogin(settings.site.requireLogin ?? false)
      setHideLoginIcon(settings.site.hideLoginIcon ?? false)
    }
  }, [settings])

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
        hideLoginIcon,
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
                onChange={(e) => {
                  setRequireLogin(e.target.checked)
                  if (e.target.checked) setHideLoginIcon(false)
                }}
                className='size-4 rounded border-input text-primary focus:ring-ring'
              />
              <label htmlFor='site-require-login' className='text-sm text-foreground select-none cursor-pointer'>
                整站内容仅登录后可见
              </label>
            </div>

            <div className='flex items-center gap-2'>
              <input
                type='checkbox'
                id='site-hide-login-icon'
                checked={hideLoginIcon}
                disabled={requireLogin}
                onChange={(e) => setHideLoginIcon(e.target.checked)}
                className='size-4 rounded border-input text-primary focus:ring-ring disabled:opacity-50'
              />
              <label
                htmlFor='site-hide-login-icon'
                className={`text-sm text-foreground select-none ${requireLogin ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
              >
                隐藏前台右下角登录入口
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
