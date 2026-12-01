import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, type CardDensity, type DefaultTheme, type SearchEngineDTO, type SubCategoryLayout } from '@/lib/api'
import { notifyError, notifySuccess } from '@/lib/toast'
import { useRefreshHomeData, useSettings } from '@/lib/query'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Field } from '@/components/Field'
import { Check, Plus, Trash2 } from 'lucide-react'

const selectClass =
  'flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30'

export function AdminAppearanceSettingsPage() {
  const { data: settings } = useSettings()
  const qc = useQueryClient()
  const refreshHome = useRefreshHomeData()

  const [defaultTheme, setDefaultTheme] = useState<DefaultTheme>('system')
  const [cardDensity, setCardDensity] = useState<CardDensity>('comfortable')
  const [subCategoryLayout, setSubCategoryLayout] = useState<SubCategoryLayout>('stack')
  const [backgroundLight, setBackgroundLight] = useState('')
  const [backgroundDark, setBackgroundDark] = useState('')
  const [searchEnabled, setSearchEnabled] = useState(true)
  const [searchEngines, setSearchEngines] = useState<SearchEngineDTO[]>([])
  const [searchEngine, setSearchEngine] = useState(0)
  const [announcement, setAnnouncement] = useState('')
  const [footerText, setFooterText] = useState('')
  const [customCss, setCustomCss] = useState('')
  const [customJs, setCustomJs] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (settings) {
      setDefaultTheme(settings.site.defaultTheme ?? 'system')
      setCardDensity(settings.site.cardDensity ?? 'comfortable')
      setSubCategoryLayout(settings.site.subCategoryLayout ?? 'stack')
      setBackgroundLight(settings.site.backgroundLight ?? '')
      setBackgroundDark(settings.site.backgroundDark ?? '')
      setSearchEnabled(settings.site.searchEnabled ?? true)
      setSearchEngines(settings.site.searchEngines ?? [])
      setSearchEngine(settings.site.searchEngine ?? 0)
      setAnnouncement(settings.site.announcement ?? '')
      setFooterText(settings.site.footerText ?? '')
      setCustomCss(settings.site.customCss ?? '')
      setCustomJs(settings.site.customJs ?? '')
    }
  }, [settings])

  // 仅在当前行填写完整时才允许继续添加，避免保存时出现空引擎。
  const canAddEngine =
    searchEngines.length < 8 && searchEngines.every((engine) => engine.name.trim() && engine.url.trim())

  function updateEngine(index: number, key: 'name' | 'url', value: string) {
    setSearchEngines((prev) => prev.map((engine, i) => (i === index ? { ...engine, [key]: value } : engine)))
  }

  function addEngine() {
    setSearchEngines((prev) => (prev.length >= 8 ? prev : [...prev, { name: '', url: '' }]))
  }

  function removeEngine(index: number) {
    setSearchEngines((prev) => prev.filter((_, i) => i !== index))
    setSearchEngine((prev) => {
      if (prev === index + 1) return 0
      if (prev > index + 1) return prev - 1
      return prev
    })
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await api.updateSettings({
        defaultTheme,
        cardDensity,
        subCategoryLayout,
        backgroundLight,
        backgroundDark,
        searchEnabled,
        searchEngines,
        searchEngine,
        announcement,
        footerText,
        customCss,
        customJs,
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
      <div>
        <h1 className='text-xl font-semibold tracking-tight'>外观设置</h1>
        <p className='text-sm text-muted-foreground'>
          配置首页的主题、卡片密度、分类展示、背景色彩、搜索框、公告与自定义代码。
        </p>
      </div>

      <form onSubmit={save} className='space-y-6'>
        <Card className='shadow-xs'>
          <CardHeader>
            <CardTitle>主题与密度</CardTitle>
            <CardDescription>全站默认值，访客可在本机覆盖。</CardDescription>
          </CardHeader>
          <CardContent className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
            <Field
              label='默认主题'
              htmlFor='appearance-default-theme'
              hint='访客手动切换后以本地选择为准。'
            >
              <select
                id='appearance-default-theme'
                value={defaultTheme}
                onChange={(e) => setDefaultTheme(e.target.value as DefaultTheme)}
                className={selectClass}
              >
                <option value='system'>跟随系统</option>
                <option value='light'>浅色</option>
                <option value='dark'>深色</option>
              </select>
            </Field>

            <Field label='卡片密度' htmlFor='appearance-card-density'>
              <select
                id='appearance-card-density'
                value={cardDensity}
                onChange={(e) => setCardDensity(e.target.value as CardDensity)}
                className={selectClass}
              >
                <option value='comfortable'>标准</option>
                <option value='compact'>紧凑</option>
                <option value='dense'>密集</option>
              </select>
            </Field>
          </CardContent>
        </Card>

        <Card className='shadow-xs'>
          <CardHeader>
            <CardTitle>分类展示</CardTitle>
            <CardDescription>一级分类下二级分类的呈现方式。</CardDescription>
          </CardHeader>
          <CardContent>
            <Field
              label='二级分类'
              htmlFor='appearance-sub-category-layout'
              hint='标签页模式默认选中第一个二级分类，点选标签切换内容。'
            >
              <select
                id='appearance-sub-category-layout'
                value={subCategoryLayout}
                onChange={(e) => setSubCategoryLayout(e.target.value as SubCategoryLayout)}
                className={selectClass}
              >
                <option value='stack'>堆叠展开全部</option>
                <option value='tabs'>标签页切换</option>
              </select>
            </Field>
          </CardContent>
        </Card>

        <Card className='shadow-xs'>
          <CardHeader>
            <CardTitle>背景色彩</CardTitle>
            <CardDescription>首页整体背景色，按当前主题分别生效。</CardDescription>
          </CardHeader>
          <CardContent className='space-y-4'>
            <Field label='亮色背景' htmlFor='appearance-bg-light' hint='支持 HEX 或 CSS 颜色值，留空使用默认背景'>
              <div className='flex items-center gap-3'>
                <Input
                  id='appearance-bg-light'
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

            <Field label='暗色背景' htmlFor='appearance-bg-dark' hint='支持 HEX 或 CSS 颜色值，留空使用默认背景'>
              <div className='flex items-center gap-3'>
                <Input
                  id='appearance-bg-dark'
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

        <Card className='shadow-xs'>
          <CardHeader>
            <CardTitle>搜索框</CardTitle>
            <CardDescription>首页搜索框的开关、默认引擎与外部搜索列表。</CardDescription>
          </CardHeader>
          <CardContent className='space-y-4'>
            <div className='flex items-center gap-2'>
              <input
                type='checkbox'
                id='appearance-search-enabled'
                checked={searchEnabled}
                onChange={(e) => setSearchEnabled(e.target.checked)}
                className='size-4 rounded border-input text-primary focus:ring-ring'
              />
              <label htmlFor='appearance-search-enabled' className='text-sm text-foreground select-none cursor-pointer'>
                显示搜索框
              </label>
            </div>

            {searchEnabled && (
              <>
                <Field label='默认搜索引擎' htmlFor='appearance-search-default'>
                  <select
                    id='appearance-search-default'
                    value={searchEngine}
                    onChange={(e) => setSearchEngine(Number(e.target.value))}
                    className={selectClass}
                  >
                    <option value={0}>站内</option>
                    {searchEngines.map((engine, index) => (
                      <option key={index} value={index + 1}>
                        {engine.name || `引擎 ${index + 1}`}
                      </option>
                    ))}
                  </select>
                </Field>

                <div className='space-y-2'>
                  <span className='text-sm font-medium text-foreground'>外部搜索引擎</span>
                  {searchEngines.map((engine, index) => (
                    <div key={index} className='flex items-center gap-2'>
                      <Input
                        value={engine.name}
                        maxLength={16}
                        placeholder='名称'
                        className='w-24 shrink-0'
                        onChange={(e) => updateEngine(index, 'name', e.target.value)}
                      />
                      <Input
                        value={engine.url}
                        placeholder='https://example.com/search?q='
                        onChange={(e) => updateEngine(index, 'url', e.target.value)}
                      />
                      <Button
                        type='button'
                        variant='ghost'
                        size='icon'
                        className='shrink-0 text-muted-foreground'
                        title='删除搜索引擎'
                        onClick={() => removeEngine(index)}
                      >
                        <Trash2 className='size-4' />
                      </Button>
                    </div>
                  ))}
                  {canAddEngine && (
                    <Button type='button' variant='outline' size='sm' className='gap-1.5' onClick={addEngine}>
                      <Plus className='size-3.5' />
                      <span>添加搜索引擎</span>
                    </Button>
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card className='shadow-xs'>
          <CardHeader>
            <CardTitle>公告与页脚</CardTitle>
            <CardDescription>首页顶部的滚动公告与底部文案，留空不显示。</CardDescription>
          </CardHeader>
          <CardContent className='space-y-4'>
            <Field
              label='公告'
              htmlFor='appearance-announcement'
              hint='显示在搜索框上方，超出可视宽度时自动横向滚动，悬停暂停。'
            >
              <Input
                id='appearance-announcement'
                value={announcement}
                maxLength={500}
                placeholder='例如：内部导航，仅限办公网访问'
                onChange={(e) => setAnnouncement(e.target.value)}
              />
            </Field>

            <Field label='页脚文案' htmlFor='appearance-footer-text' hint='显示在首页底部'>
              <Input
                id='appearance-footer-text'
                value={footerText}
                maxLength={200}
                placeholder='例如：© 2026 某某团队'
                onChange={(e) => setFooterText(e.target.value)}
              />
            </Field>
          </CardContent>
        </Card>

        <Card className='shadow-xs'>
          <CardHeader>
            <CardTitle>自定义代码</CardTitle>
            <CardDescription>注入页面入口的 CSS 与脚本，可覆盖样式或挂载统计代码。</CardDescription>
          </CardHeader>
          <CardContent className='space-y-4'>
            <Field label='自定义 CSS' htmlFor='appearance-custom-css' hint='保存后全站生效'>
              <Textarea
                id='appearance-custom-css'
                rows={4}
                className='font-mono text-xs'
                maxLength={32768}
                placeholder='.nav-card { border-radius: 16px; }'
                value={customCss}
                onChange={(e) => setCustomCss(e.target.value)}
              />
            </Field>

            <Field label='自定义脚本' htmlFor='appearance-custom-js' hint='保存后全站生效，仅填写可信代码'>
              <Textarea
                id='appearance-custom-js'
                rows={4}
                className='font-mono text-xs'
                maxLength={32768}
                placeholder="document.documentElement.lang = 'zh-CN'"
                value={customJs}
                onChange={(e) => setCustomJs(e.target.value)}
              />
            </Field>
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
