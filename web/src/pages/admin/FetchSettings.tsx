import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, type FetchSettingsDTO } from '@/lib/api'
import { notifyError, notifySuccess } from '@/lib/toast'
import { useFetchSettings } from '@/lib/query'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Field, FieldHint } from '@/components/Field'
import { Check } from 'lucide-react'

function bytesToMB(bytes?: number): string {
  if (bytes === undefined || bytes === null || bytes <= 0) return ''
  const mb = bytes / (1024 * 1024)
  return String(Number(mb.toFixed(2)))
}

function mbToBytes(val: string): number {
  const n = parseFloat(val)
  if (isNaN(n) || n <= 0) return 0
  return Math.round(n * 1024 * 1024)
}

const defaultRequestUserAgent =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0'

const checkIntervalOptions = [
  { value: 'off', label: '关闭' },
  { value: '6h', label: '每 6 小时' },
  { value: '12h', label: '每 12 小时' },
  { value: '1d', label: '每天' },
  { value: '3d', label: '每 3 天' },
  { value: '7d', label: '每 7 天' },
]

/** 兼容自定义时长配置：非预设值时追加为独立选项。 */
function intervalOptions(current: string) {
  if (checkIntervalOptions.some((o) => o.value === current)) return checkIntervalOptions
  return [...checkIntervalOptions, { value: current, label: current }]
}

const privateAccessOptions = [
  { value: 'none', label: '仅公网' },
  { value: 'health', label: '仅健康检测' },
  { value: 'all', label: '全部允许' },
] as const

export function AdminFetchSettingsPage() {
  const { data } = useFetchSettings()
  const qc = useQueryClient()

  const [settings, setSettings] = useState<FetchSettingsDTO | null>(null)
  const [htmlMaxMB, setHtmlMaxMB] = useState('')
  const [iconMaxMB, setIconMaxMB] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (data?.fetch) {
      setSettings(data.fetch)
      setHtmlMaxMB(bytesToMB(data.fetch.htmlMaxBytes))
      setIconMaxMB(bytesToMB(data.fetch.iconMaxBytes))
    }
  }, [data])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!settings) return
    setSaving(true)
    try {
      const res = await api.updateFetchSettings(settings)
      qc.setQueryData(['fetch-settings'], res)
      notifySuccess('保存成功')
    } catch (err) {
      notifyError(err, '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className='max-w-2xl space-y-6'>
      <h2 className='text-lg font-semibold tracking-tight'>网络请求</h2>

      <form onSubmit={save} className='space-y-6'>
        <Card className='shadow-xs'>
          <CardHeader>
            <CardTitle>出站网络</CardTitle>
            <CardDescription>抓取、图标回源、健康检测与检查更新共用。</CardDescription>
          </CardHeader>
          <CardContent className='space-y-4'>
            <Field
              label='代理地址'
              htmlFor='fetch-proxy-url'
              hint='支持 http、https、socks5、socks5h 代理，可含用户名密码；留空则直连。'
            >
              <Input
                id='fetch-proxy-url'
                value={settings?.proxyUrl ?? ''}
                placeholder='http://host.docker.internal:7890'
                onChange={(e) => setSettings((prev) => prev && { ...prev, proxyUrl: e.target.value })}
              />
            </Field>

            <div className='flex items-center gap-2'>
              <input
                type='checkbox'
                id='fetch-insecure-skip-verify'
                checked={settings?.insecureSkipVerify ?? true}
                onChange={(e) => setSettings((prev) => prev && { ...prev, insecureSkipVerify: e.target.checked })}
                className='size-4 rounded border-input text-primary focus:ring-ring'
              />
              <label
                htmlFor='fetch-insecure-skip-verify'
                className='text-sm text-foreground select-none cursor-pointer'
              >
                忽略 HTTPS 证书校验
              </label>
            </div>

            <Field
              label={
                <>
                  内网访问
                  <FieldHint>
                    仅健康检测：内网链接照常巡检，不抓取标题与图标；全部允许：一并抓取，站点图标接口随之外露内网访问能力。
                  </FieldHint>
                </>
              }
            >
              <div className='flex flex-wrap items-center gap-x-4 gap-y-2'>
                {privateAccessOptions.map((option) => (
                  <label key={option.value} className='flex cursor-pointer items-center gap-1.5 text-sm'>
                    <input
                      type='radio'
                      name='private-access'
                      value={option.value}
                      checked={(settings?.privateAccess ?? 'health') === option.value}
                      onChange={() => setSettings((prev) => prev && { ...prev, privateAccess: option.value })}
                      className='size-4 border-input text-primary focus:ring-ring'
                    />
                    <span>{option.label}</span>
                  </label>
                ))}
              </div>
            </Field>
          </CardContent>
        </Card>

        <Card className='shadow-xs'>
          <CardHeader>
            <CardTitle>网页元信息</CardTitle>
            <CardDescription>添加链接时自动获取标题与描述。</CardDescription>
          </CardHeader>
          <CardContent className='space-y-4'>
            <Field label='网页请求 UA' htmlFor='fetch-html-ua'>
              <Textarea
                id='fetch-html-ua'
                rows={2}
                placeholder={defaultRequestUserAgent}
                value={settings?.htmlUserAgent ?? ''}
                onChange={(e) => setSettings((prev) => prev && { ...prev, htmlUserAgent: e.target.value })}
              />
            </Field>

            <div className='grid grid-cols-1 sm:grid-cols-2 gap-4'>
              <Field label='自动获取超时 (ms)' htmlFor='fetch-meta-timeout'>
                <Input
                  id='fetch-meta-timeout'
                  type='number'
                  min={100}
                  max={120000}
                  placeholder='默认 10000'
                  value={settings?.metaTimeoutMs || ''}
                  onChange={(e) =>
                    setSettings((prev) =>
                      prev && { ...prev, metaTimeoutMs: e.target.value === '' ? 0 : Number(e.target.value) },
                    )
                  }
                />
              </Field>

              <Field label='HTML 读取上限 (MB)' htmlFor='fetch-html-max-mb'>
                <Input
                  id='fetch-html-max-mb'
                  type='number'
                  min={0.1}
                  max={10}
                  step={0.1}
                  placeholder='默认 2'
                  value={htmlMaxMB}
                  onChange={(e) => {
                    const val = e.target.value
                    setHtmlMaxMB(val)
                    setSettings((prev) => prev && { ...prev, htmlMaxBytes: mbToBytes(val) })
                  }}
                />
              </Field>
            </div>
          </CardContent>
        </Card>

        <Card className='shadow-xs'>
          <CardHeader>
            <CardTitle>站点图标</CardTitle>
            <CardDescription>图标抓取参数与访问来源白名单。</CardDescription>
          </CardHeader>
          <CardContent className='space-y-4'>
            <Field label='图标请求 UA' htmlFor='fetch-icon-ua'>
              <Textarea
                id='fetch-icon-ua'
                rows={2}
                placeholder={defaultRequestUserAgent}
                value={settings?.iconUserAgent ?? ''}
                onChange={(e) => setSettings((prev) => prev && { ...prev, iconUserAgent: e.target.value })}
              />
            </Field>

            <Field
              label='Favicon 来源白名单'
              htmlFor='fetch-favicon-domains'
              hint='逗号或换行分隔；仅这些域名可访问，example.com 精确匹配，*.example.com 含主域及子域，* 允许任意来源；留空仅本站可用。'
            >
              <Textarea
                id='fetch-favicon-domains'
                rows={2}
                value={settings?.faviconAllowedDomains ?? ''}
                onChange={(e) => setSettings((prev) => prev && { ...prev, faviconAllowedDomains: e.target.value })}
              />
            </Field>

            <Field
              label='兜底图标服务'
              htmlFor='fetch-favicon-fallbacks'
              hint='内置图标接口直连站点失败后并发请求，任一成功即采用；每行一个地址，支持 {domain} 占位符，留空使用内置服务。'
            >
              <Textarea
                id='fetch-favicon-fallbacks'
                rows={3}
                placeholder={'https://www.google.com/s2/favicons?domain={domain}&sz=64'}
                value={settings?.faviconFallbacks ?? ''}
                onChange={(e) => setSettings((prev) => prev && { ...prev, faviconFallbacks: e.target.value })}
              />
            </Field>

            <div className='grid grid-cols-1 sm:grid-cols-2 gap-4'>
              <Field label='图标回源超时 (ms)' htmlFor='fetch-favicon-timeout'>
                <Input
                  id='fetch-favicon-timeout'
                  type='number'
                  min={100}
                  max={120000}
                  placeholder='默认 10000'
                  value={settings?.faviconTimeoutMs || ''}
                  onChange={(e) =>
                    setSettings((prev) =>
                      prev && { ...prev, faviconTimeoutMs: e.target.value === '' ? 0 : Number(e.target.value) },
                    )
                  }
                />
              </Field>

              <Field label='图标读取上限 (MB)' htmlFor='fetch-icon-max-mb'>
                <Input
                  id='fetch-icon-max-mb'
                  type='number'
                  min={0.1}
                  max={10}
                  step={0.1}
                  placeholder='默认 1'
                  value={iconMaxMB}
                  onChange={(e) => {
                    const val = e.target.value
                    setIconMaxMB(val)
                    setSettings((prev) => prev && { ...prev, iconMaxBytes: mbToBytes(val) })
                  }}
                />
              </Field>
            </div>
          </CardContent>
        </Card>

        <Card className='shadow-xs'>
          <CardHeader>
            <CardTitle>健康检测</CardTitle>
            <CardDescription>全站定时巡检与连通性检测的请求参数。</CardDescription>
          </CardHeader>
          <CardContent className='space-y-4'>
            <Field
              label='定时检测频率'
              htmlFor='fetch-check-interval'
            >
              <select
                id='fetch-check-interval'
                value={settings?.checkInterval ?? '1d'}
                onChange={(e) => setSettings((prev) => prev && { ...prev, checkInterval: e.target.value })}
                className='flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30'
              >
                {intervalOptions(settings?.checkInterval ?? '1d').map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>

            <Field label='健康检测 UA' htmlFor='fetch-health-ua'>
              <Textarea
                id='fetch-health-ua'
                rows={2}
                placeholder={defaultRequestUserAgent}
                value={settings?.healthUserAgent ?? ''}
                onChange={(e) => setSettings((prev) => prev && { ...prev, healthUserAgent: e.target.value })}
              />
            </Field>

            <div className='grid grid-cols-1 sm:grid-cols-2 gap-4'>
              <Field label='健康检查超时 (ms)' htmlFor='fetch-health-timeout'>
                <Input
                  id='fetch-health-timeout'
                  type='number'
                  min={100}
                  max={120000}
                  placeholder='默认 60000'
                  value={settings?.healthTimeoutMs || ''}
                  onChange={(e) =>
                    setSettings((prev) =>
                      prev && { ...prev, healthTimeoutMs: e.target.value === '' ? 0 : Number(e.target.value) },
                    )
                  }
                />
              </Field>

              <Field label='健康检查并发数' htmlFor='fetch-health-concurrency'>
                <Input
                  id='fetch-health-concurrency'
                  type='number'
                  min={1}
                  max={50}
                  placeholder='默认 5'
                  value={settings?.healthConcurrency || ''}
                  onChange={(e) =>
                    setSettings((prev) =>
                      prev && { ...prev, healthConcurrency: e.target.value === '' ? 0 : Number(e.target.value) },
                    )
                  }
                />
              </Field>
            </div>
          </CardContent>
        </Card>

        <div className='flex items-center gap-3 pt-2'>
          <Button type='submit' disabled={saving || !settings} className='gap-2'>
            <Check className='size-4' />
            <span>{saving ? '保存中...' : '保存更改'}</span>
          </Button>
          <span className='text-xs text-muted-foreground'>
            留空或填 0 恢复默认值。
          </span>
        </div>
      </form>
    </div>
  )
}
