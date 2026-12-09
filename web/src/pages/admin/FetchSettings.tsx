import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, type FetchSettingsDTO } from '@/lib/api'
import { notifyError, notifySuccess } from '@/lib/toast'
import { useFetchSettings } from '@/lib/query'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Field, FieldHint } from '@/components/Field'
import { NativeSelect, OptionGroup, SettingsCard, SettingsToolbar, Toggle } from '@/components/admin/SettingsForm'

const SECTIONS = [
  { id: 'network', label: '出站网络' },
  { id: 'meta', label: '网页元信息' },
  { id: 'favicon', label: '站点图标' },
  { id: 'health', label: '健康检测' },
] as const

type SectionId = (typeof SECTIONS)[number]['id']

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

const privateAccessOptions: { value: FetchSettingsDTO['privateAccess']; label: string }[] = [
  { value: 'none', label: '仅公网' },
  { value: 'health', label: '仅健康检测' },
  { value: 'all', label: '全部允许' },
]

export function AdminFetchSettingsPage() {
  const { data } = useFetchSettings()
  const qc = useQueryClient()

  const [section, setSection] = useState<SectionId>('network')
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

  function patch(partial: Partial<FetchSettingsDTO>) {
    setSettings((prev) => (prev ? { ...prev, ...partial } : prev))
  }

  // 与已保存数据逐字段比较，决定保存按钮是否可用。
  const saved = data?.fetch
  const dirty =
    !!settings &&
    !!saved &&
    (Object.keys(saved) as (keyof FetchSettingsDTO)[]).some((key) => settings[key] !== saved[key])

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
    <div className='max-w-3xl'>
      <form onSubmit={save} className='space-y-6'>
        <SettingsToolbar
          title='网络请求'
          sections={SECTIONS}
          active={section}
          onSelect={setSection}
          dirty={dirty}
          saving={saving}
        />

        {section === 'network' && (
          <SettingsCard title='出站网络' description='抓取、图标回源、健康检测与检查更新共用。'>
            <Field
              label='代理地址'
              htmlFor='fetch-proxy-url'
              hint='支持 http、https、socks5、socks5h 代理，可含用户名密码；留空则直连。'
            >
              <Input
                id='fetch-proxy-url'
                value={settings?.proxyUrl ?? ''}
                placeholder='http://host.docker.internal:7890'
                onChange={(e) => patch({ proxyUrl: e.target.value })}
              />
            </Field>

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
              <OptionGroup
                label='内网访问'
                value={settings?.privateAccess ?? 'health'}
                options={privateAccessOptions}
                onChange={(value) => patch({ privateAccess: value })}
              />
            </Field>

            <Toggle
              id='fetch-insecure-skip-verify'
              checked={settings?.insecureSkipVerify ?? true}
              onChange={(checked) => patch({ insecureSkipVerify: checked })}
              label='忽略 HTTPS 证书校验'
            />
          </SettingsCard>
        )}

        {section === 'meta' && (
          <SettingsCard title='网页元信息' description='添加链接时自动获取标题与描述。'>
            <Field label='网页请求 UA' htmlFor='fetch-html-ua'>
              <Textarea
                id='fetch-html-ua'
                rows={2}
                placeholder={defaultRequestUserAgent}
                value={settings?.htmlUserAgent ?? ''}
                onChange={(e) => patch({ htmlUserAgent: e.target.value })}
              />
            </Field>

            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
              <Field label='自动获取超时 (ms)' htmlFor='fetch-meta-timeout'>
                <Input
                  id='fetch-meta-timeout'
                  type='number'
                  min={100}
                  max={120000}
                  placeholder='默认 10000'
                  value={settings?.metaTimeoutMs || ''}
                  onChange={(e) => patch({ metaTimeoutMs: e.target.value === '' ? 0 : Number(e.target.value) })}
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
                    patch({ htmlMaxBytes: mbToBytes(val) })
                  }}
                />
              </Field>
            </div>
          </SettingsCard>
        )}

        {section === 'favicon' && (
          <SettingsCard title='站点图标' description='图标抓取参数与访问来源白名单。'>
            <Field label='图标请求 UA' htmlFor='fetch-icon-ua'>
              <Textarea
                id='fetch-icon-ua'
                rows={2}
                placeholder={defaultRequestUserAgent}
                value={settings?.iconUserAgent ?? ''}
                onChange={(e) => patch({ iconUserAgent: e.target.value })}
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
                onChange={(e) => patch({ faviconAllowedDomains: e.target.value })}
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
                placeholder='https://www.google.com/s2/favicons?domain={domain}&sz=64'
                value={settings?.faviconFallbacks ?? ''}
                onChange={(e) => patch({ faviconFallbacks: e.target.value })}
              />
            </Field>

            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
              <Field label='图标回源超时 (ms)' htmlFor='fetch-favicon-timeout'>
                <Input
                  id='fetch-favicon-timeout'
                  type='number'
                  min={100}
                  max={120000}
                  placeholder='默认 10000'
                  value={settings?.faviconTimeoutMs || ''}
                  onChange={(e) => patch({ faviconTimeoutMs: e.target.value === '' ? 0 : Number(e.target.value) })}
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
                    patch({ iconMaxBytes: mbToBytes(val) })
                  }}
                />
              </Field>
            </div>
          </SettingsCard>
        )}

        {section === 'health' && (
          <SettingsCard title='健康检测' description='全站定时巡检与连通性检测的请求参数。'>
            <Field label='定时检测频率' htmlFor='fetch-check-interval'>
              <NativeSelect
                id='fetch-check-interval'
                value={settings?.checkInterval ?? '1d'}
                options={intervalOptions(settings?.checkInterval ?? '1d')}
                onChange={(value) => patch({ checkInterval: value })}
              />
            </Field>

            <Field label='健康检测 UA' htmlFor='fetch-health-ua'>
              <Textarea
                id='fetch-health-ua'
                rows={2}
                placeholder={defaultRequestUserAgent}
                value={settings?.healthUserAgent ?? ''}
                onChange={(e) => patch({ healthUserAgent: e.target.value })}
              />
            </Field>

            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
              <Field label='健康检查超时 (ms)' htmlFor='fetch-health-timeout'>
                <Input
                  id='fetch-health-timeout'
                  type='number'
                  min={100}
                  max={120000}
                  placeholder='默认 60000'
                  value={settings?.healthTimeoutMs || ''}
                  onChange={(e) => patch({ healthTimeoutMs: e.target.value === '' ? 0 : Number(e.target.value) })}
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
                  onChange={(e) => patch({ healthConcurrency: e.target.value === '' ? 0 : Number(e.target.value) })}
                />
              </Field>
            </div>
          </SettingsCard>
        )}

        {section !== 'network' && (
          <p className='text-xs text-muted-foreground'>数值留空或填 0 使用默认值。</p>
        )}
      </form>
    </div>
  )
}
