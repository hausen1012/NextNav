import { Paintbrush, RotateCcw } from 'lucide-react'
import type {
  CardDensity,
  CategoryInitialState,
  ContentWidth,
  MobileLayout,
  SidebarWidth,
  SubCategoryLayout,
} from '@/lib/api'
import type { Theme } from '@/lib/theme'
import { cn } from '@/lib/utils'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

interface AppearanceMenuProps {
  theme: Theme
  cardDensity: CardDensity
  mobileLayout: MobileLayout
  showMobileLayout: boolean
  tileMode: boolean
  sidebarWidth: SidebarWidth
  contentWidth: ContentWidth
  subCategoryLayout: SubCategoryLayout
  categoryInitialState: CategoryInitialState
  categoryAccordion: boolean
  searchEnabled: boolean
  onThemeChange: (theme: Theme) => void
  onCardDensityChange: (density: CardDensity) => void
  onMobileLayoutChange: (layout: MobileLayout) => void
  onSidebarWidthChange: (width: SidebarWidth) => void
  onContentWidthChange: (width: ContentWidth) => void
  onSubCategoryLayoutChange: (layout: SubCategoryLayout) => void
  onCategoryInitialStateChange: (state: CategoryInitialState) => void
  onCategoryAccordionChange: (enabled: boolean) => void
  onSearchEnabledChange: (enabled: boolean) => void
  onReset: () => void
}

const MOBILE_LAYOUT_OPTIONS: { value: MobileLayout; label: string }[] = [
  { value: 'cards', label: '卡片' },
  { value: 'tiles', label: '图标' },
]

const DENSITY_OPTIONS: { value: CardDensity; label: string }[] = [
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

const LAYOUT_OPTIONS: { value: SubCategoryLayout; label: string }[] = [
  { value: 'stack', label: '堆叠' },
  { value: 'tabs', label: '标签页' },
]

const CATEGORY_STATE_OPTIONS: { value: CategoryInitialState; label: string }[] = [
  { value: 'expanded', label: '全展开' },
  { value: 'collapsed', label: '全收缩' },
]

const segmentClass =
  'h-7 flex-1 justify-center rounded-md ps-2 pe-2 py-0 text-xs text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 focus:bg-zinc-100 focus:text-zinc-900 data-[state=checked]:bg-zinc-900 data-[state=checked]:text-white data-[state=checked]:hover:bg-zinc-900 data-[state=checked]:hover:text-white data-[state=checked]:focus:bg-zinc-900 data-[state=checked]:focus:text-white dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white dark:focus:bg-zinc-800 dark:focus:text-white dark:data-[state=checked]:bg-zinc-100 dark:data-[state=checked]:text-zinc-900 dark:data-[state=checked]:hover:bg-zinc-100 dark:data-[state=checked]:hover:text-zinc-900 dark:data-[state=checked]:focus:bg-zinc-100 dark:data-[state=checked]:focus:text-zinc-900 [&>span:first-child]:hidden'

const rowLabelClass = 'w-14 shrink-0 text-xs text-zinc-500 dark:text-zinc-400'
const trackClass = 'flex flex-1 gap-0.5 rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-800'

// 菜单项选中后保持面板打开，便于连续调整多项外观。
function keepMenuOpen(event: Event) {
  event.preventDefault()
}

function ToggleItem({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <DropdownMenuCheckboxItem
      checked={checked}
      onCheckedChange={(next) => onChange(next === true)}
      onSelect={keepMenuOpen}
      className='justify-between rounded-lg ps-2 pe-2 py-2 text-xs text-zinc-600 focus:bg-zinc-100 focus:text-zinc-900 [&>span:first-child]:hidden dark:text-zinc-300 dark:focus:bg-zinc-800 dark:focus:text-white'
    >
      <span>{label}</span>
      <span
        aria-hidden
        className={cn(
          'relative h-4 w-7 shrink-0 rounded-full transition-colors',
          checked ? 'bg-zinc-900 dark:bg-zinc-300' : 'bg-zinc-200 dark:bg-zinc-700'
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 size-3 rounded-full bg-white shadow-sm transition-transform dark:bg-zinc-900',
            checked ? 'translate-x-3.5' : 'translate-x-0.5'
          )}
        />
      </span>
    </DropdownMenuCheckboxItem>
  )
}

export function AppearanceMenu({
  theme,
  cardDensity,
  mobileLayout,
  showMobileLayout,
  tileMode,
  sidebarWidth,
  contentWidth,
  subCategoryLayout,
  categoryInitialState,
  categoryAccordion,
  searchEnabled,
  onThemeChange,
  onCardDensityChange,
  onMobileLayoutChange,
  onSidebarWidthChange,
  onContentWidthChange,
  onSubCategoryLayoutChange,
  onCategoryInitialStateChange,
  onCategoryAccordionChange,
  onSearchEnabledChange,
  onReset,
}: AppearanceMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type='button'
          className='flex size-9 items-center justify-center rounded-xl text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-none dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white'
          title='外观设置'
          aria-label='外观设置'
        >
          <Paintbrush className='size-4' />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={showMobileLayout ? 'center' : 'end'}
        side='top'
        sideOffset={10}
        collisionPadding={12}
        className='w-72 p-1.5'
      >
        <div className='space-y-1'>
          <div className='flex items-center gap-3 px-2'>
            <span className={rowLabelClass}>主题</span>
            <DropdownMenuRadioGroup
              value={theme}
              onValueChange={(value) => onThemeChange(value as Theme)}
              className={trackClass}
            >
              <DropdownMenuRadioItem value='light' onSelect={keepMenuOpen} className={segmentClass}>
                浅色
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value='dark' onSelect={keepMenuOpen} className={segmentClass}>
                深色
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </div>

          {showMobileLayout && (
            <div className='flex items-center gap-3 px-2'>
              <span className={rowLabelClass}>展示模式</span>
              <DropdownMenuRadioGroup
                value={mobileLayout}
                onValueChange={(value) => onMobileLayoutChange(value as MobileLayout)}
                className={trackClass}
              >
                {MOBILE_LAYOUT_OPTIONS.map((option) => (
                  <DropdownMenuRadioItem
                    key={option.value}
                    value={option.value}
                    onSelect={keepMenuOpen}
                    className={segmentClass}
                  >
                    {option.label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </div>
          )}

          {!tileMode && (
            <>
              <div className='flex items-center gap-3 px-2'>
                <span className={rowLabelClass}>卡片排列</span>
                <DropdownMenuRadioGroup
                  value={cardDensity}
                  onValueChange={(value) => onCardDensityChange(value as CardDensity)}
                  className={trackClass}
                >
                  {DENSITY_OPTIONS.map((option) => (
                    <DropdownMenuRadioItem
                      key={option.value}
                      value={option.value}
                      onSelect={keepMenuOpen}
                      className={segmentClass}
                    >
                      {option.label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </div>

              <div className='flex items-center gap-3 px-2'>
                <span className={rowLabelClass}>侧栏宽度</span>
                <DropdownMenuRadioGroup
                  value={sidebarWidth}
                  onValueChange={(value) => onSidebarWidthChange(value as SidebarWidth)}
                  className={trackClass}
                >
                  {SIDEBAR_WIDTH_OPTIONS.map((option) => (
                    <DropdownMenuRadioItem
                      key={option.value}
                      value={option.value}
                      onSelect={keepMenuOpen}
                      className={segmentClass}
                    >
                      {option.label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </div>

              <div className='flex items-center gap-3 px-2'>
                <span className={rowLabelClass}>内容宽度</span>
                <DropdownMenuRadioGroup
                  value={contentWidth}
                  onValueChange={(value) => onContentWidthChange(value as ContentWidth)}
                  className={trackClass}
                >
                  {CONTENT_WIDTH_OPTIONS.map((option) => (
                    <DropdownMenuRadioItem
                      key={option.value}
                      value={option.value}
                      onSelect={keepMenuOpen}
                      className={segmentClass}
                    >
                      {option.label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </div>

              <div className='flex items-center gap-3 px-2'>
                <span className={rowLabelClass}>二级分类</span>
                <DropdownMenuRadioGroup
                  value={subCategoryLayout}
                  onValueChange={(value) => onSubCategoryLayoutChange(value as SubCategoryLayout)}
                  className={trackClass}
                >
                  {LAYOUT_OPTIONS.map((option) => (
                    <DropdownMenuRadioItem
                      key={option.value}
                      value={option.value}
                      onSelect={keepMenuOpen}
                      className={segmentClass}
                    >
                      {option.label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </div>

              <div className='flex items-center gap-3 px-2'>
                <span className={rowLabelClass}>分类展开</span>
                <DropdownMenuRadioGroup
                  value={categoryInitialState}
                  onValueChange={(value) => onCategoryInitialStateChange(value as CategoryInitialState)}
                  className={trackClass}
                >
                  {CATEGORY_STATE_OPTIONS.map((option) => (
                    <DropdownMenuRadioItem
                      key={option.value}
                      value={option.value}
                      onSelect={keepMenuOpen}
                      className={segmentClass}
                    >
                      {option.label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </div>
            </>
          )}
        </div>

        <DropdownMenuSeparator className='my-1.5' />

        {!tileMode && categoryInitialState === 'collapsed' && (
          <ToggleItem
            label='展开时收缩其他分类'
            checked={categoryAccordion}
            onChange={onCategoryAccordionChange}
          />
        )}

        <ToggleItem label='显示搜索栏' checked={searchEnabled} onChange={onSearchEnabledChange} />

        <DropdownMenuSeparator className='my-1.5' />

        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault()
            onReset()
          }}
          className='justify-center gap-1.5 rounded-lg px-2 py-2 text-xs text-zinc-500 focus:bg-zinc-100 focus:text-zinc-900 dark:text-zinc-400 dark:focus:bg-zinc-800 dark:focus:text-white'
        >
          <RotateCcw className='size-3.5' />
          恢复默认
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
