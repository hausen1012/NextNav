import { useEffect, useRef, useState, type ReactNode } from 'react'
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Field } from '@/components/Field'
import { Check, Plus, Trash2, Upload } from 'lucide-react'
import { SiteBrand } from '@/components/SiteBrand'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { cn } from '@/lib/utils'

const SECTIONS = [
  { id: 'brand', label: '品牌标识' },
  { id: 'theme', label: '主题' },
  { id: 'layout', label: '布局' },
  { id: 'content', label: '搜索与内容' },
  { id: 'mobile', label: '移动端' },
  { id: 'advanced', label: '高级' },
] as const

type SectionId = (typeof SECTIONS)[number]['id']

const selectClass =
  'flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30'

const LOGO_MODE_OPTIONS: { value: LogoMode; label: string }[] = [
  { value: 'text_only', label: '仅文字' },
  { value: 'text', label: '图标 + 文字' },
  { value: 'image', label: '图片 Logo' },
]

const DEFAULT_THEME_OPTIONS: { value: DefaultTheme; label: string }[] = [
  { value: 'system', label: '跟随系统' },
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
]

const CARD_DENSITY_OPTIONS: { value: CardDensity; label: string }[] = [
  { value: 'loose', label: '宽松' },
  { value: 'comfortable', label: '标准' },
  { value: 'compact', label: '紧凑' },
  { value: 'dense', label: '密集' },
]

const SIDEBAR_WIDTH_OPTIONS: { value: SidebarWidth; label: string }[] = [
  { value: 'narrow', label: '窄' },
  { value: 'normal', label: '标准' },
  { value: 'wide', label: '宽' },
]

const CONTENT_WIDTH_OPTIONS: { value: ContentWidth; label: string }[] = [
  { value: 'narrow', label: '窄' },
  { value: 'normal', label: '标准' },
  { value: 'wide', label: '宽' },
  { value: 'full', label: '铺满' },
]

const SUB_CATEGORY_LAYOUT_OPTIONS: { value: SubCategoryLayout; label: string }[] = [
  { value: 'stack', label: '堆叠' },
  { value: 'tabs', label: '标签页' },
]

const CATEGORY_INITIAL_STATE_OPTIONS: { value: CategoryInitialState; label: string }[] = [
  { value: 'expanded', label: '全展开' },
  { value: 'collapsed', label: '全收缩' },
]

const MOBILE_LAYOUT_OPTIONS: { value: MobileLayout; label: string }[] = [
  { value: 'cards', label: '卡片列表' },
  { value: 'tiles', label: '图标网格' },
]

const MOBILE_TILE_COLUMN_OPTIONS: { value: number; label: string }[] = [
  { value: 4, label: '4 列' },
  { value: 5, label: '5 列' },
]

const MOBILE_SEARCH_POSITION_OPTIONS: { value: MobileSearchPosition; label: string }[] = [
  { value: 'hero', label: '品牌下方' },
  { value: 'top', label: '顶部' },
  { value: 'bare', label: '顶部无品牌' },
]

// 复选列表增删：checked 为 true 时加入，否则移除。
function toggleInList<T>(list: T[], value: T, checked: boolean): T[] {
  return checked ? (list.includes(value) ? list : [...list, value]) : list.filter((item) => item !== value)
}

/** 分段选项组：点击整块区域即可切换，选中共用主色描边。 */
function OptionGroup<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: { value: T; label: string; disabled?: boolean }[]
  onChange: (value: T) => void
}) {
  return (
    <div role='radiogroup' aria-label={label} className='flex flex-wrap gap-2'>
      {options.map((option) => {
        const checked = option.value === value
        const disabled = option.disabled === true
        return (
          <button
            key={String(option.value)}
            type='button'
            role='radio'
            aria-checked={checked}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              'h-9 min-w-28 rounded-lg border px-3 text-sm transition-colors',
              disabled
                ? 'cursor-not-allowed border-zinc-200 text-muted-foreground opacity-50 dark:border-zinc-800'
                : checked
                  ? 'border-primary bg-primary/5 font-medium text-foreground'
                  : 'border-zinc-200 text-muted-foreground hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

/** 原生下拉，统一高度与其余输入控件一致。 */
function NativeSelect({
  id,
  value,
  options,
  onChange,
}: {
  id?: string
  value: string | number
  options: { value: string | number; label: string }[]
  onChange: (value: string) => void
}) {
  return (
    <select id={id} value={value} onChange={(event) => onChange(event.target.value)} className={selectClass}>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  )
}

/** 单行开关，说明文字直接归属选项，不再单独占一行 hint。 */
function Toggle({
  id,
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  id: string
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  description?: string
  disabled?: boolean
}) {
  return (
    <div className={cn('flex items-start gap-3', disabled && 'opacity-50')}>
      <Checkbox
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(next) => onChange(next === true)}
        className='mt-0.5'
      />
      <div className='space-y-0.5'>
        <label
          htmlFor={id}
          className={cn('block text-sm select-none', disabled ? 'cursor-not-allowed' : 'cursor-pointer')}
        >
          {label}
        </label>
        {description && <p className='text-xs text-muted-foreground'>{description}</p>}
      </div>
    </div>
  )
}

/** 分区卡片：标题 + 一句话说明 + 内容。 */
function SettingsCard({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <Card className='shadow-xs'>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className='space-y-5'>{children}</CardContent>
    </Card>
  )
}

export function AdminAppearanceSettingsPage() {
  const { data: appearance } = useAppearanceSettings()
  const { data: categoriesData } = useAdminCategories()
  const qc = useQueryClient()
  const refreshHome = useRefreshHomeData()
  const confirm = useConfirm()
  const categoryGroups = categoriesData?.groups ?? []

  const [section, setSection] = useState<SectionId>('brand')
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

  // 与已保存数据逐字段比较，决定保存按钮是否可用。
  const dirty =
    !!appearance &&
    (appearance.defaultTheme !== defaultTheme ||
      appearance.logoMode !== logoMode ||
      appearance.logoText !== logoText ||
      appearance.cardDensity !== cardDensity ||
      appearance.sidebarWidth !== sidebarWidth ||
      appearance.contentWidth !== contentWidth ||
      appearance.subCategoryLayout !== subCategoryLayout ||
      appearance.categoryInitialState !== categoryInitialState ||
      appearance.categoryAccordion !== categoryAccordion ||
      appearance.hideCategoryIcons !== hideCategoryIcons ||
      appearance.backgroundLight !== backgroundLight ||
      appearance.backgroundDark !== backgroundDark ||
      appearance.searchEnabled !== searchEnabled ||
      appearance.searchEngine !== searchEngine ||
      appearance.announcement !== announcement ||
      appearance.footerText !== footerText ||
      appearance.customCss !== customCss ||
      appearance.customHeader !== customHeader ||
      appearance.customFooter !== customFooter ||
      appearance.mobileLayout !== mobileLayout ||
      appearance.mobileTileColumns !== mobileTileColumns ||
      appearance.mobileSearchEnabled !== mobileSearchEnabled ||
      appearance.mobileSearchPosition !== mobileSearchPosition ||
      appearance.mobileAnnouncementEnabled !== mobileAnnouncementEnabled ||
      appearance.searchEngines.length !== searchEngines.length ||
      appearance.searchEngines.some(
        (engine, i) => engine.name !== searchEngines[i]?.name || engine.url !== searchEngines[i]?.url,
      ) ||
      appearance.mobileHiddenCategoryIds.length !== mobileHiddenCategoryIds.length ||
      appearance.mobileHiddenCategoryIds.some((id) => !mobileHiddenCategoryIds.includes(id)))

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (allRootsHidden) {
      setSection('mobile')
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
    <div className='max-w-3xl'>
      <form onSubmit={save} className='space-y-6'>
        <div className='sticky top-16 z-10 space-y-3 border-b border-border/60 bg-background/95 py-3 backdrop-blur'>
          <div className='flex flex-wrap items-center justify-between gap-3'>
            <h2 className='text-lg font-semibold tracking-tight'>外观设置</h2>
            <div className='flex items-center gap-3'>
              <span className='text-xs text-muted-foreground'>
                {dirty ? '有未保存的更改' : '所有更改已保存'}
              </span>
              <Button type='submit' size='sm' disabled={saving || !dirty} className='gap-1.5'>
                <Check className='size-4' />
                <span>{saving ? '保存中...' : '保存更改'}</span>
              </Button>
            </div>
          </div>

          <nav
            aria-label='外观设置分区'
            className='flex gap-1 overflow-x-auto rounded-lg bg-muted/60 p-1'
          >
            {SECTIONS.map((item) => (
              <button
                key={item.id}
                type='button'
                onClick={() => setSection(item.id)}
                aria-current={section === item.id ? 'page' : undefined}
                className={cn(
                  'shrink-0 rounded-md px-3 py-1.5 text-sm transition-colors',
                  section === item.id
                    ? 'bg-background font-medium text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>

        {section === 'brand' && (
          <SettingsCard title='品牌标识' description='站点名称与 Logo，显示在前台顶部。'>
            <Field label='标识文字' htmlFor='appearance-logo-text'>
              <Input
                id='appearance-logo-text'
                value={logoText}
                onChange={(e) => setLogoText(e.target.value)}
                maxLength={32}
                placeholder='NextNav'
              />
            </Field>

            <Field label='展示方式' hint='图片 Logo 需先上传图片。'>
              <OptionGroup
                label='展示方式'
                value={logoMode}
                onChange={setLogoMode}
                options={LOGO_MODE_OPTIONS.map((option) => ({
                  ...option,
                  disabled: option.value === 'image' && !appearance?.logoUrl,
                }))}
              />
            </Field>

            <Field label='Logo 图片'>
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
          </SettingsCard>
        )}

        {section === 'theme' && (
          <SettingsCard title='主题' description='访客首次访问时使用的配色。'>
            <Field label='默认主题' htmlFor='appearance-default-theme'>
              <NativeSelect
                id='appearance-default-theme'
                value={defaultTheme}
                onChange={(value) => setDefaultTheme(value as DefaultTheme)}
                options={DEFAULT_THEME_OPTIONS}
              />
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
          </SettingsCard>
        )}

        {section === 'layout' && (
          <div className='space-y-6'>
            <SettingsCard title='页面布局' description='桌面端卡片与内容区域的尺寸。'>
              <div className='grid grid-cols-1 gap-4 sm:grid-cols-3'>
                <Field label='卡片排列' htmlFor='appearance-card-density'>
                  <NativeSelect
                    id='appearance-card-density'
                    value={cardDensity}
                    onChange={(value) => setCardDensity(value as CardDensity)}
                    options={CARD_DENSITY_OPTIONS}
                  />
                </Field>

                <Field label='侧栏宽度' htmlFor='appearance-sidebar-width'>
                  <NativeSelect
                    id='appearance-sidebar-width'
                    value={sidebarWidth}
                    onChange={(value) => setSidebarWidth(value as SidebarWidth)}
                    options={SIDEBAR_WIDTH_OPTIONS}
                  />
                </Field>

                <Field label='内容宽度' htmlFor='appearance-content-width'>
                  <NativeSelect
                    id='appearance-content-width'
                    value={contentWidth}
                    onChange={(value) => setContentWidth(value as ContentWidth)}
                    options={CONTENT_WIDTH_OPTIONS}
                  />
                </Field>
              </div>
            </SettingsCard>

            <SettingsCard title='分类侧栏' description='分类的展开方式与图标显示。'>
              <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
                <Field label='二级分类' htmlFor='appearance-sub-category-layout'>
                  <NativeSelect
                    id='appearance-sub-category-layout'
                    value={subCategoryLayout}
                    onChange={(value) => setSubCategoryLayout(value as SubCategoryLayout)}
                    options={SUB_CATEGORY_LAYOUT_OPTIONS}
                  />
                </Field>

                <Field label='分类展开' htmlFor='appearance-category-initial-state'>
                  <NativeSelect
                    id='appearance-category-initial-state'
                    value={categoryInitialState}
                    onChange={(value) => setCategoryInitialState(value as CategoryInitialState)}
                    options={CATEGORY_INITIAL_STATE_OPTIONS}
                  />
                </Field>
              </div>

              <Toggle
                id='appearance-hide-category-icons'
                checked={hideCategoryIcons}
                onChange={setHideCategoryIcons}
                label='隐藏分类图标'
              />

              {categoryInitialState === 'collapsed' && (
                <Toggle
                  id='appearance-category-accordion'
                  checked={categoryAccordion}
                  onChange={setCategoryAccordion}
                  label='展开时收缩其他分类'
                />
              )}
            </SettingsCard>
          </div>
        )}

        {section === 'content' && (
          <div className='space-y-6'>
            <SettingsCard title='搜索栏' description='站内搜索与外部搜索引擎。'>
              <Toggle
                id='appearance-search-enabled'
                checked={searchEnabled}
                onChange={setSearchEnabled}
                label='显示搜索栏'
              />

              {searchEnabled && (
                <>
                  <Field label='默认搜索引擎' htmlFor='appearance-search-default'>
                    <NativeSelect
                      id='appearance-search-default'
                      value={searchEngine}
                      onChange={(value) => setSearchEngine(Number(value))}
                      options={[
                        { value: 0, label: '站内' },
                        ...searchEngines.map((engine, index) => ({
                          value: index + 1,
                          label: engine.name || `引擎 ${index + 1}`,
                        })),
                      ]}
                    />
                  </Field>

                  <Field label='外部搜索引擎' hint='最多 8 个，填完当前项才能继续添加。'>
                    <div className='space-y-2'>
                      {searchEngines.length === 0 && (
                        <p className='text-xs text-muted-foreground'>尚未添加外部搜索引擎。</p>
                      )}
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
                  </Field>
                </>
              )}
            </SettingsCard>

            <SettingsCard title='页面内容' description='页面顶部公告与底部文案。'>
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
            </SettingsCard>
          </div>
        )}

        {section === 'mobile' && (
          <div className='space-y-6'>
            <SettingsCard title='移动端布局' description='仅小屏生效，桌面布局不变。'>
              <Field label='展示模式'>
                <OptionGroup
                  label='展示模式'
                  value={mobileLayout}
                  onChange={setMobileLayout}
                  options={MOBILE_LAYOUT_OPTIONS}
                />
              </Field>

              {mobileLayout === 'tiles' && (
                <Field label='图标列数' hint='图标网格每行展示的图标数量。'>
                  <OptionGroup
                    label='图标列数'
                    value={mobileTileColumns}
                    onChange={setMobileTileColumns}
                    options={MOBILE_TILE_COLUMN_OPTIONS}
                  />
                </Field>
              )}
            </SettingsCard>

            <SettingsCard title='移动端内容' description='小屏下的搜索、公告与分类可见性。'>
              <Toggle
                id='appearance-mobile-search'
                checked={searchEnabled && mobileSearchEnabled}
                disabled={!searchEnabled}
                onChange={setMobileSearchEnabled}
                label='在小屏显示搜索栏'
                description={searchEnabled ? undefined : '需先开启搜索栏。'}
              />

              {mobileLayout === 'tiles' && searchEnabled && mobileSearchEnabled && (
                <Field label='搜索栏位置' hint='品牌下方保留更大留白，接近浏览器起始页。'>
                  <OptionGroup
                    label='搜索栏位置'
                    value={mobileSearchPosition}
                    onChange={setMobileSearchPosition}
                    options={MOBILE_SEARCH_POSITION_OPTIONS}
                  />
                </Field>
              )}

              <Toggle
                id='appearance-mobile-announcement'
                checked={mobileAnnouncementEnabled}
                onChange={setMobileAnnouncementEnabled}
                label='在小屏显示公告'
                description='默认不展示，开启后与桌面一致。'
              />

              <Field label='展示分类' hint='取消勾选后该分类及其链接仅在小屏隐藏。'>
                {categoryGroups.length === 0 ? (
                  <p className='text-xs text-muted-foreground'>暂无分类。</p>
                ) : (
                  <div className='max-h-72 space-y-0.5 overflow-y-auto rounded-lg border border-zinc-200 p-1.5 dark:border-zinc-800'>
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
            </SettingsCard>
          </div>
        )}

        {section === 'advanced' && (
          <SettingsCard title='自定义代码' description='仅注入前台页面，管理端不生效；仅填写可信内容。'>
            <Field label='自定义 CSS' htmlFor='appearance-custom-css'>
              <Textarea
                id='appearance-custom-css'
                rows={5}
                className='font-mono text-xs'
                maxLength={32768}
                placeholder='.nav-card { border-radius: 16px; }'
                value={customCss}
                onChange={(e) => setCustomCss(e.target.value)}
              />
            </Field>

            <Field label='自定义 Header' htmlFor='appearance-custom-header' hint='显示在搜索栏上方'>
              <Textarea
                id='appearance-custom-header'
                rows={5}
                className='font-mono text-xs'
                maxLength={32768}
                placeholder='<div class="...">xxxx</div>'
                value={customHeader}
                onChange={(e) => setCustomHeader(e.target.value)}
              />
            </Field>

            <Field label='自定义 Footer' htmlFor='appearance-custom-footer' hint='显示在页脚文案下方'>
              <Textarea
                id='appearance-custom-footer'
                rows={5}
                className='font-mono text-xs'
                maxLength={32768}
                placeholder='<div class="...">xxxx</div>'
                value={customFooter}
                onChange={(e) => setCustomFooter(e.target.value)}
              />
            </Field>
          </SettingsCard>
        )}
      </form>
    </div>
  )
}
