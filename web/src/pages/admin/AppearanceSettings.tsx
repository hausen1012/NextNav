import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  api,
  type AppearanceSettingsDTO,
  type CardDensity,
  type CategoryInitialState,
  type ContentWidth,
  type DefaultTheme,
  type LogoMode,
  type MobileLayout,
  type MobileSearchPosition,
  type SearchEngineDTO,
  type SidebarWidth,
  type SubCategoryLayout,
} from '@/lib/api'
import { notifyError, notifySuccess } from '@/lib/toast'
import { useAdminCategories, useAppearanceSettings, useRefreshHomeData } from '@/lib/query'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Field } from '@/components/Field'
import { Check, Plus, Trash2, Upload } from 'lucide-react'
import { SiteBrand } from '@/components/SiteBrand'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { cn } from '@/lib/utils'

const selectClass =
  'flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30'

const MOBILE_LAYOUT_OPTIONS: { value: MobileLayout; label: string }[] = [
  { value: 'cards', label: '卡片列表' },
  { value: 'tiles', label: '图标网格' },
]

const MOBILE_TILE_COLUMN_OPTIONS = [4, 5]

const MOBILE_SEARCH_POSITION_OPTIONS: { value: MobileSearchPosition; label: string }[] = [
  { value: 'hero', label: '品牌下方' },
  { value: 'top', label: '顶部' },
  { value: 'bare', label: '顶部无品牌' },
]

// 复选列表增删：checked 为 true 时加入，否则移除。
function toggleInList<T>(list: T[], value: T, checked: boolean): T[] {
  return checked ? (list.includes(value) ? list : [...list, value]) : list.filter((item) => item !== value)
}

export function AdminAppearanceSettingsPage() {
  const { data: appearance } = useAppearanceSettings()
  const { data: categoriesData } = useAdminCategories()
  const qc = useQueryClient()
  const refreshHome = useRefreshHomeData()
  const confirm = useConfirm()
  const categoryGroups = categoriesData?.groups ?? []

  const [defaultTheme, setDefaultTheme] = useState<DefaultTheme>('system')
  const [logoMode, setLogoMode] = useState<LogoMode>('text')
  const [logoText, setLogoText] = useState('')
  const [cardDensity, setCardDensity] = useState<CardDensity>('comfortable')
  const [sidebarWidth, setSidebarWidth] = useState<SidebarWidth>('normal')
  const [contentWidth, setContentWidth] = useState<ContentWidth>('normal')
  const [subCategoryLayout, setSubCategoryLayout] = useState<SubCategoryLayout>('stack')
  const [categoryInitialState, setCategoryInitialState] = useState<CategoryInitialState>('expanded')
  const [categoryAccordion, setCategoryAccordion] = useState(false)
  const [hideCategoryIcons, setHideCategoryIcons] = useState(false)
  const [backgroundLight, setBackgroundLight] = useState('')
  const [backgroundDark, setBackgroundDark] = useState('')
  const [searchEnabled, setSearchEnabled] = useState(true)
  const [searchEngines, setSearchEngines] = useState<SearchEngineDTO[]>([])
  const [searchEngine, setSearchEngine] = useState(0)
  const [announcement, setAnnouncement] = useState('')
  const [footerText, setFooterText] = useState('')
  const [customCss, setCustomCss] = useState('')
  const [customHeader, setCustomHeader] = useState('')
  const [customFooter, setCustomFooter] = useState('')
  const [mobileLayout, setMobileLayout] = useState<MobileLayout>('cards')
  const [mobileTileColumns, setMobileTileColumns] = useState(5)
  const [mobileSearchEnabled, setMobileSearchEnabled] = useState(true)
  const [mobileSearchPosition, setMobileSearchPosition] = useState<MobileSearchPosition>('hero')
  const [mobileAnnouncementEnabled, setMobileAnnouncementEnabled] = useState(false)
  const [mobileHiddenCategoryIds, setMobileHiddenCategoryIds] = useState<number[]>([])
  const [saving, setSaving] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (appearance) {
      setDefaultTheme(appearance.defaultTheme)
      setLogoMode(appearance.logoMode)
      setLogoText(appearance.logoText)
      setCardDensity(appearance.cardDensity)
      setSidebarWidth(appearance.sidebarWidth)
      setContentWidth(appearance.contentWidth)
      setSubCategoryLayout(appearance.subCategoryLayout)
      setCategoryInitialState(appearance.categoryInitialState)
      setCategoryAccordion(appearance.categoryAccordion)
      setHideCategoryIcons(appearance.hideCategoryIcons)
      setBackgroundLight(appearance.backgroundLight)
      setBackgroundDark(appearance.backgroundDark)
      setSearchEnabled(appearance.searchEnabled)
      setSearchEngines(appearance.searchEngines)
      setSearchEngine(appearance.searchEngine)
      setAnnouncement(appearance.announcement)
      setFooterText(appearance.footerText)
      setCustomCss(appearance.customCss)
      setCustomHeader(appearance.customHeader)
      setCustomFooter(appearance.customFooter)
      setMobileLayout(appearance.mobileLayout)
      setMobileTileColumns(appearance.mobileTileColumns)
      setMobileSearchEnabled(appearance.mobileSearchEnabled)
      setMobileSearchPosition(appearance.mobileSearchPosition)
      setMobileAnnouncementEnabled(appearance.mobileAnnouncementEnabled)
      setMobileHiddenCategoryIds(appearance.mobileHiddenCategoryIds)
    }
  }, [appearance])

  async function handleLogoFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadingLogo(true)
    try {
      const res = await api.uploadLogo(file)
      qc.setQueryData<{ appearance: AppearanceSettingsDTO }>(['appearance-settings'], (old) =>
        old ? { appearance: { ...old.appearance, logoUrl: res.logoUrl } } : old,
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
      qc.setQueryData<{ appearance: AppearanceSettingsDTO }>(['appearance-settings'], (old) =>
        old
          ? {
              appearance: {
                ...old.appearance,
                logoUrl: null,
                logoMode: old.appearance.logoMode === 'image' ? 'text' : old.appearance.logoMode,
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

  // 至少保留一个一级分类在小屏展示，避免移动端整页空白。
  const allRootsHidden =
    categoryGroups.length > 0 && categoryGroups.every((group) => mobileHiddenCategoryIds.includes(group.id))

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (allRootsHidden) {
      notifyError('至少保留一个分类在小屏展示')
      return
    }
    setSaving(true)
    try {
      const res = await api.updateAppearanceSettings({
        defaultTheme,
        logoMode,
        logoText,
        cardDensity,
        sidebarWidth,
        contentWidth,
        subCategoryLayout,
        categoryInitialState,
        categoryAccordion,
        hideCategoryIcons,
        backgroundLight,
        backgroundDark,
        searchEnabled,
        searchEngines,
        searchEngine,
        announcement,
        footerText,
        customCss,
        customHeader,
        customFooter,
        mobileLayout,
        mobileTileColumns,
        mobileSearchEnabled,
        mobileSearchPosition,
        mobileAnnouncementEnabled,
        mobileHiddenCategoryIds,
      })
      qc.setQueryData(['appearance-settings'], res)
      void qc.invalidateQueries({ queryKey: ['settings'] })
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
                  const disabled = option.value === 'image' && !appearance?.logoUrl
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
                    logoUrl={appearance?.logoUrl}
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
                      accept='image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif,image/svg+xml,image/x-icon'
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
                    {appearance?.logoUrl && (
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
                    支持 PNG、JPEG、WebP、GIF、BMP、AVIF、SVG、ICO 格式。
                  </p>
                </div>
              </div>
            </Field>
          </CardContent>
        </Card>

        <Card className='shadow-xs'>
          <CardHeader>
            <CardTitle>主题</CardTitle>
          </CardHeader>
          <CardContent className='space-y-4'>
            <Field label='默认主题' htmlFor='appearance-default-theme'>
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

            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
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
            </div>
          </CardContent>
        </Card>

        <Card className='shadow-xs'>
          <CardHeader>
            <CardTitle>布局样式</CardTitle>
          </CardHeader>
          <CardContent className='space-y-4'>
            <div className='grid grid-cols-1 gap-4 sm:grid-cols-3'>
              <Field label='卡片排列' htmlFor='appearance-card-density'>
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

              <Field label='内容宽度' htmlFor='appearance-content-width'>
                <select
                  id='appearance-content-width'
                  value={contentWidth}
                  onChange={(e) => setContentWidth(e.target.value as ContentWidth)}
                  className={selectClass}
                >
                  <option value='narrow'>窄</option>
                  <option value='normal'>标准</option>
                  <option value='wide'>宽</option>
                  <option value='full'>铺满</option>
                </select>
              </Field>
            </div>

            <Field
              label='自定义 CSS'
              htmlFor='appearance-custom-css'
              hint='全站生效，管理端不注入'
            >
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
          </CardContent>
        </Card>

        <Card className='shadow-xs'>
          <CardHeader>
            <CardTitle>移动端</CardTitle>
          </CardHeader>
          <CardContent className='space-y-4'>
            <Field label='展示模式' hint='仅小屏生效，桌面布局不变。'>
              <div className='flex flex-wrap gap-2'>
                {MOBILE_LAYOUT_OPTIONS.map((option) => (
                  <label
                    key={option.value}
                    className={`flex min-w-28 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm transition ${
                      mobileLayout === option.value
                        ? 'cursor-pointer border-primary bg-primary/5 font-medium'
                        : 'cursor-pointer border-zinc-200 text-muted-foreground hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700'
                    }`}
                  >
                    <input
                      type='radio'
                      name='appearance-mobile-layout'
                      value={option.value}
                      checked={mobileLayout === option.value}
                      onChange={() => setMobileLayout(option.value)}
                      className='size-4 accent-primary'
                    />
                    {option.label}
                  </label>
                ))}
              </div>
            </Field>

            {mobileLayout === 'tiles' && (
              <Field label='图标列数' hint='图标网格每行展示的图标数量。'>
                <div className='flex flex-wrap gap-2'>
                  {MOBILE_TILE_COLUMN_OPTIONS.map((columns) => (
                    <label
                      key={columns}
                      className={`flex min-w-20 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm transition ${
                        mobileTileColumns === columns
                          ? 'cursor-pointer border-primary bg-primary/5 font-medium'
                          : 'cursor-pointer border-zinc-200 text-muted-foreground hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700'
                      }`}
                    >
                      <input
                        type='radio'
                        name='appearance-mobile-tile-columns'
                        value={columns}
                        checked={mobileTileColumns === columns}
                        onChange={() => setMobileTileColumns(columns)}
                        className='size-4 accent-primary'
                      />
                      {columns} 列
                    </label>
                  ))}
                </div>
              </Field>
            )}

            <Field label='搜索栏' hint='全站搜索关闭时小屏同样不显示。'>
              <label
                className={cn(
                  'flex items-center gap-2 text-sm',
                  searchEnabled ? 'cursor-pointer' : 'cursor-not-allowed opacity-50',
                )}
              >
                <Checkbox
                  checked={searchEnabled && mobileSearchEnabled}
                  disabled={!searchEnabled}
                  onCheckedChange={(next) => setMobileSearchEnabled(next === true)}
                />
                <span>在小屏显示搜索栏</span>
              </label>
            </Field>

            {mobileLayout === 'tiles' && searchEnabled && mobileSearchEnabled && (
              <Field label='搜索栏位置' hint='品牌下方保留更大留白，接近浏览器起始页。'>
                <div className='flex flex-wrap gap-2'>
                  {MOBILE_SEARCH_POSITION_OPTIONS.map((option) => (
                    <label
                      key={option.value}
                      className={`flex min-w-28 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm transition ${
                        mobileSearchPosition === option.value
                          ? 'cursor-pointer border-primary bg-primary/5 font-medium'
                          : 'cursor-pointer border-zinc-200 text-muted-foreground hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700'
                      }`}
                    >
                      <input
                        type='radio'
                        name='appearance-mobile-search-position'
                        value={option.value}
                        checked={mobileSearchPosition === option.value}
                        onChange={() => setMobileSearchPosition(option.value)}
                        className='size-4 accent-primary'
                      />
                      {option.label}
                    </label>
                  ))}
                </div>
              </Field>
            )}

            <Field label='公告' hint='小屏默认不展示，开启后与桌面一致。'>
              <label className='flex cursor-pointer items-center gap-2 text-sm'>
                <Checkbox
                  checked={mobileAnnouncementEnabled}
                  onCheckedChange={(next) => setMobileAnnouncementEnabled(next === true)}
                />
                <span>在小屏显示公告</span>
              </label>
            </Field>

            <Field label='展示分类' hint='取消勾选后该分类及其链接仅在小屏隐藏。'>
              {categoryGroups.length === 0 ? (
                <p className='text-xs text-muted-foreground'>暂无分类。</p>
              ) : (
                <div className='max-h-64 space-y-0.5 overflow-y-auto rounded-lg border border-zinc-200 p-1.5 dark:border-zinc-800'>
                  {categoryGroups.map((group) => {
                    const groupHidden = mobileHiddenCategoryIds.includes(group.id)
                    return (
                      <div key={group.id} className='space-y-0.5 rounded-md px-2 py-1.5 hover:bg-muted/60'>
                        <label className='flex cursor-pointer items-center gap-2 text-sm'>
                          <Checkbox
                            checked={!groupHidden}
                            onCheckedChange={(next) =>
                              setMobileHiddenCategoryIds((prev) => toggleInList(prev, group.id, next !== true))
                            }
                          />
                          <span className={groupHidden ? 'text-muted-foreground' : undefined}>{group.name}</span>
                        </label>
                        {group.categories.length > 0 && (
                          <div className='space-y-1 pl-6'>
                            {group.categories.map((category) => {
                              const categoryHidden = groupHidden || mobileHiddenCategoryIds.includes(category.id)
                              return (
                                <label
                                  key={category.id}
                                  className={cn(
                                    'flex items-center gap-2 text-xs text-muted-foreground',
                                    groupHidden ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
                                  )}
                                >
                                  <Checkbox
                                    checked={!categoryHidden}
                                    disabled={groupHidden}
                                    onCheckedChange={(next) =>
                                      setMobileHiddenCategoryIds((prev) =>
                                        toggleInList(prev, category.id, next !== true),
                                      )
                                    }
                                  />
                                  <span>{category.name}</span>
                                </label>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
              {allRootsHidden && <p className='text-xs text-destructive'>至少保留一个分类在小屏展示。</p>}
            </Field>
          </CardContent>
        </Card>

        <Card className='shadow-xs'>
          <CardHeader>
            <CardTitle>分类侧栏</CardTitle>
          </CardHeader>
          <CardContent className='space-y-4'>
            <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
              <Field label='二级分类' htmlFor='appearance-sub-category-layout'>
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

              <Field label='分类展开' htmlFor='appearance-category-initial-state'>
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
            </div>

            <div className='flex items-center gap-2'>
              <input
                type='checkbox'
                id='appearance-hide-category-icons'
                checked={hideCategoryIcons}
                onChange={(e) => setHideCategoryIcons(e.target.checked)}
                className='size-4 rounded border-input text-primary focus:ring-ring'
              />
              <label
                htmlFor='appearance-hide-category-icons'
                className='text-sm text-foreground select-none cursor-pointer'
              >
                隐藏分类图标
              </label>
            </div>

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
            <CardTitle>页面内容</CardTitle>
          </CardHeader>
          <CardContent className='space-y-4'>
            <Field
              label='公告'
              htmlFor='appearance-announcement'
              hint='显示在页面顶部，单行滚动，换行会合并为空格'
            >
              <Textarea
                id='appearance-announcement'
                rows={3}
                maxLength={500}
                placeholder='例如：内部导航，仅限办公网访问'
                value={announcement}
                onChange={(e) => setAnnouncement(e.target.value)}
              />
            </Field>

            <Field label='页脚文案' htmlFor='appearance-footer-text' hint='显示在页面底部'>
              <Input
                id='appearance-footer-text'
                value={footerText}
                maxLength={200}
                placeholder='例如：© 2026 某某团队'
                onChange={(e) => setFooterText(e.target.value)}
              />
            </Field>

            <Field
              label='自定义 Header'
              htmlFor='appearance-custom-header'
              hint='显示在搜索栏上方，仅填写可信 HTML'
            >
              <Textarea
                id='appearance-custom-header'
                rows={4}
                className='font-mono text-xs'
                maxLength={32768}
                placeholder='<div class="...">xxxx</div>'
                value={customHeader}
                onChange={(e) => setCustomHeader(e.target.value)}
              />
            </Field>

            <Field
              label='自定义 Footer'
              htmlFor='appearance-custom-footer'
              hint='显示在页脚文案下方，仅填写可信 HTML'
            >
              <Textarea
                id='appearance-custom-footer'
                rows={4}
                className='font-mono text-xs'
                maxLength={32768}
                placeholder='<div class="...">xxxx</div>'
                value={customFooter}
                onChange={(e) => setCustomFooter(e.target.value)}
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
