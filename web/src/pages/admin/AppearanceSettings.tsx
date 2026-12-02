import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  api,
  type CardDensity,
  type CategoryInitialState,
  type DefaultTheme,
  type LogoMode,
  type SearchEngineDTO,
  type SidebarWidth,
  type SiteDTO,
  type SubCategoryLayout,
} from '@/lib/api'
import { notifyError, notifySuccess } from '@/lib/toast'
import { useRefreshHomeData, useSettings } from '@/lib/query'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Field } from '@/components/Field'
import { Check, Plus, Trash2, Upload } from 'lucide-react'
import { SiteBrand } from '@/components/SiteBrand'
import { useConfirm } from '@/components/ui/confirm-dialog'

const selectClass =
  'flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30'

export function AdminAppearanceSettingsPage() {
  const { data: settings } = useSettings()
  const qc = useQueryClient()
  const refreshHome = useRefreshHomeData()
  const confirm = useConfirm()

  const [defaultTheme, setDefaultTheme] = useState<DefaultTheme>('system')
  const [logoMode, setLogoMode] = useState<LogoMode>('text')
  const [logoText, setLogoText] = useState('')
  const [cardDensity, setCardDensity] = useState<CardDensity>('comfortable')
  const [sidebarWidth, setSidebarWidth] = useState<SidebarWidth>('normal')
  const [subCategoryLayout, setSubCategoryLayout] = useState<SubCategoryLayout>('stack')
  const [categoryInitialState, setCategoryInitialState] = useState<CategoryInitialState>('expanded')
  const [categoryAccordion, setCategoryAccordion] = useState(false)
  const [backgroundLight, setBackgroundLight] = useState('')
  const [backgroundDark, setBackgroundDark] = useState('')
  const [searchEnabled, setSearchEnabled] = useState(true)
  const [searchEngines, setSearchEngines] = useState<SearchEngineDTO[]>([])
  const [searchEngine, setSearchEngine] = useState(0)
  const [announcement, setAnnouncement] = useState('')
  const [footerText, setFooterText] = useState('')
  const [customCss, setCustomCss] = useState('')
  const [customJs, setCustomJs] = useState('')
  const [customHeader, setCustomHeader] = useState('')
  const [customFooter, setCustomFooter] = useState('')
  const [saving, setSaving] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (settings) {
      setDefaultTheme(settings.site.defaultTheme ?? 'system')
      setLogoMode(settings.site.logoMode ?? 'text')
      setLogoText(settings.site.logoText ?? '')
      setCardDensity(settings.site.cardDensity ?? 'comfortable')
      setSidebarWidth(settings.site.sidebarWidth ?? 'normal')
      setSubCategoryLayout(settings.site.subCategoryLayout ?? 'stack')
      setCategoryInitialState(settings.site.categoryInitialState ?? 'expanded')
      setCategoryAccordion(settings.site.categoryAccordion ?? false)
      setBackgroundLight(settings.site.backgroundLight ?? '')
      setBackgroundDark(settings.site.backgroundDark ?? '')
      setSearchEnabled(settings.site.searchEnabled ?? true)
      setSearchEngines(settings.site.searchEngines ?? [])
      setSearchEngine(settings.site.searchEngine ?? 0)
      setAnnouncement(settings.site.announcement ?? '')
      setFooterText(settings.site.footerText ?? '')
      setCustomCss(settings.site.customCss ?? '')
      setCustomJs(settings.site.customJs ?? '')
      setCustomHeader(settings.site.customHeader ?? '')
      setCustomFooter(settings.site.customFooter ?? '')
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
        old
          ? {
              site: {
                ...old.site,
                logoUrl: null,
                logoMode: old.site.logoMode === 'image' ? 'text' : old.site.logoMode,
              },
            }
          : old,
      )
      setLogoMode((prev) => (prev === 'image' ? 'text' : prev))
      void refreshHome()
      notifySuccess('已恢复为默认 Logo')
    } catch (err) {
      notifyError(err, '清除 Logo 失败')
    } finally {
      setUploadingLogo(false)
    }
  }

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
        logoMode,
        logoText,
        cardDensity,
        sidebarWidth,
        subCategoryLayout,
        categoryInitialState,
        categoryAccordion,
        backgroundLight,
        backgroundDark,
        searchEnabled,
        searchEngines,
        searchEngine,
        announcement,
        footerText,
        customCss,
        customJs,
        customHeader,
        customFooter,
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
      <h2 className='text-lg font-semibold tracking-tight'>外观设置</h2>

      <form onSubmit={save} className='space-y-6'>
        <Card className='shadow-xs'>
          <CardHeader>
            <CardTitle>站点标识</CardTitle>
          </CardHeader>
          <CardContent className='space-y-4'>
            <Field label='标识文字' htmlFor='appearance-logo-text' hint='仅用于前台站点标识'>
              <Input
                id='appearance-logo-text'
                value={logoText}
                onChange={(e) => setLogoText(e.target.value)}
                maxLength={32}
                placeholder='NextNav'
              />
            </Field>

            <Field label='展示方式' hint='图片 Logo 需先上传图片。'>
              <div className='flex flex-wrap gap-2'>
                {([
                  { value: 'text_only', label: '文字' },
                  { value: 'text', label: '图标 + 文字' },
                  { value: 'image', label: '图片 Logo' },
                ] as const).map((option) => {
                  const disabled = option.value === 'image' && !settings?.site.logoUrl
                  return (
                    <label
                      key={option.value}
                      className={`flex min-w-28 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm transition ${
                        disabled
                          ? 'cursor-not-allowed opacity-50'
                          : logoMode === option.value
                            ? 'cursor-pointer border-primary bg-primary/5 font-medium'
                            : 'cursor-pointer border-zinc-200 text-muted-foreground hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700'
                      }`}
                    >
                      <input
                        type='radio'
                        name='appearance-logo-mode'
                        value={option.value}
                        checked={logoMode === option.value}
                        disabled={disabled}
                        onChange={() => setLogoMode(option.value)}
                        className='size-4 accent-primary'
                      />
                      {option.label}
                    </label>
                  )
                })}
              </div>
            </Field>

            <Field label='Logo 图片' htmlFor='appearance-logo-file'>
              <div className='rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800'>
                <div className='flex h-16 items-center justify-center border-b border-zinc-200/60 px-4 dark:border-zinc-800/60'>
                  <SiteBrand
                    name={logoText || 'NextNav'}
                    logoUrl={settings?.site.logoUrl}
                    logoMode={logoMode}
                    className='max-w-full'
                  >
                    <span
                      className={`min-w-0 truncate font-bold ${
                        logoMode === 'text_only' ? 'text-2xl' : 'text-xl'
                      }`}
                    >
                      {logoText || 'NextNav'}
                    </span>
                  </SiteBrand>
                </div>
                <div className='space-y-2 p-4'>
                  <div className='flex flex-wrap items-center justify-center gap-2'>
                    <input
                      type='file'
                      ref={fileInputRef}
                      onChange={handleLogoFileChange}
                      accept='image/png,image/jpeg,image/webp'
                      className='hidden'
                      id='appearance-logo-file'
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
                  <p className='text-center text-xs text-muted-foreground'>
                    支持 PNG、JPEG、WebP 格式。
                  </p>
                </div>
              </div>
            </Field>
          </CardContent>
        </Card>

        <Card className='shadow-xs'>
          <CardHeader>
            <CardTitle>主题与密度</CardTitle>
          </CardHeader>
          <CardContent className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
            <Field
              label='默认主题'
              htmlFor='appearance-default-theme'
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
                <option value='loose'>宽松</option>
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
          </CardHeader>
          <CardContent className='space-y-4'>
            <Field
              label='二级分类'
              htmlFor='appearance-sub-category-layout'
            >
              <select
                id='appearance-sub-category-layout'
                value={subCategoryLayout}
                onChange={(e) => setSubCategoryLayout(e.target.value as SubCategoryLayout)}
                className={selectClass}
              >
                <option value='stack'>堆叠</option>
                <option value='tabs'>标签页</option>
              </select>
            </Field>

            <Field label='侧栏宽度' htmlFor='appearance-sidebar-width'>
              <select
                id='appearance-sidebar-width'
                value={sidebarWidth}
                onChange={(e) => setSidebarWidth(e.target.value as SidebarWidth)}
                className={selectClass}
              >
                <option value='narrow'>窄</option>
                <option value='normal'>标准</option>
                <option value='wide'>宽</option>
              </select>
            </Field>

            <Field
              label='分类展开'
              htmlFor='appearance-category-initial-state'
              hint='分类侧栏的默认展开状态'
            >
              <select
                id='appearance-category-initial-state'
                value={categoryInitialState}
                onChange={(e) => setCategoryInitialState(e.target.value as CategoryInitialState)}
                className={selectClass}
              >
                <option value='expanded'>全展开</option>
                <option value='collapsed'>全收缩</option>
              </select>
            </Field>

            {categoryInitialState === 'collapsed' && (
              <div className='flex items-center gap-2'>
                <input
                  type='checkbox'
                  id='appearance-category-accordion'
                  checked={categoryAccordion}
                  onChange={(e) => setCategoryAccordion(e.target.checked)}
                  className='size-4 rounded border-input text-primary focus:ring-ring'
                />
                <label
                  htmlFor='appearance-category-accordion'
                  className='text-sm text-foreground select-none cursor-pointer'
                >
                  展开时收缩其他分类
                </label>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className='shadow-xs'>
          <CardHeader>
            <CardTitle>背景色彩</CardTitle>
          </CardHeader>
          <CardContent className='space-y-4'>
            <Field label='亮色背景' htmlFor='appearance-bg-light' hint='支持 HEX 或 CSS 颜色值'>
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

            <Field label='暗色背景' htmlFor='appearance-bg-dark' hint='支持 HEX 或 CSS 颜色值'>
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
            <CardTitle>搜索栏</CardTitle>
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
                显示搜索栏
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
          </CardHeader>
          <CardContent className='space-y-4'>
            <Field
              label='公告'
              htmlFor='appearance-announcement'
              hint='超出可视宽度时横向滚动，悬停暂停'
            >
              <Input
                id='appearance-announcement'
                value={announcement}
                maxLength={500}
                placeholder='例如：内部导航，仅限办公网访问'
                onChange={(e) => setAnnouncement(e.target.value)}
              />
            </Field>

            <Field label='页脚文案' htmlFor='appearance-footer-text'>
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
          </CardHeader>
          <CardContent className='space-y-4'>
            <Field
              label='自定义 Header（HTML）'
              htmlFor='appearance-custom-header'
              hint='显示在首页搜索框上方，仅填写可信 HTML'
            >
              <Textarea
                id='appearance-custom-header'
                rows={4}
                className='font-mono text-xs'
                maxLength={32768}
                placeholder='<div class="...">置顶内容</div>'
                value={customHeader}
                onChange={(e) => setCustomHeader(e.target.value)}
              />
            </Field>

            <Field
              label='自定义 Footer（HTML）'
              htmlFor='appearance-custom-footer'
              hint='显示在首页页脚下方，仅填写可信 HTML'
            >
              <Textarea
                id='appearance-custom-footer'
                rows={4}
                className='font-mono text-xs'
                maxLength={32768}
                placeholder='<div class="...">底部内容</div>'
                value={customFooter}
                onChange={(e) => setCustomFooter(e.target.value)}
              />
            </Field>

            <Field label='自定义 CSS' htmlFor='appearance-custom-css'>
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

            <Field label='自定义脚本' htmlFor='appearance-custom-js' hint='仅填写可信代码'>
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
