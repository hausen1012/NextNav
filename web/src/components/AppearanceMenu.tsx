import { Paintbrush, RotateCcw } from 'lucide-react'
import type { CardDensity, SubCategoryLayout } from '@/lib/api'
import type { Theme } from '@/lib/theme'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

interface AppearanceMenuProps {
  theme: Theme
  cardDensity: CardDensity
  subCategoryLayout: SubCategoryLayout
  searchEnabled: boolean
  onThemeChange: (theme: Theme) => void
  onCardDensityChange: (density: CardDensity) => void
  onSubCategoryLayoutChange: (layout: SubCategoryLayout) => void
  onSearchEnabledChange: (enabled: boolean) => void
  onReset: () => void
}

const DENSITY_OPTIONS: { value: CardDensity; label: string }[] = [
  { value: 'comfortable', label: '标准' },
  { value: 'compact', label: '紧凑' },
  { value: 'dense', label: '密集' },
]

const LAYOUT_OPTIONS: { value: SubCategoryLayout; label: string }[] = [
  { value: 'stack', label: '堆叠' },
  { value: 'tabs', label: '标签页' },
]

export function AppearanceMenu({
  theme,
  cardDensity,
  subCategoryLayout,
  searchEnabled,
  onThemeChange,
  onCardDensityChange,
  onSubCategoryLayoutChange,
  onSearchEnabledChange,
  onReset,
}: AppearanceMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type='button'
          className='flex size-9 items-center justify-center rounded-xl text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white transition'
          title='外观设置'
          aria-label='外观设置'
        >
          <Paintbrush className='size-4' />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' side='top' className='w-44'>
        <DropdownMenuLabel>主题</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={theme} onValueChange={(value) => onThemeChange(value as Theme)}>
          <DropdownMenuRadioItem value='light'>浅色</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value='dark'>深色</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>

        <DropdownMenuSeparator />
        <DropdownMenuLabel>卡片密度</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={cardDensity}
          onValueChange={(value) => onCardDensityChange(value as CardDensity)}
        >
          {DENSITY_OPTIONS.map((option) => (
            <DropdownMenuRadioItem key={option.value} value={option.value}>
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>

        <DropdownMenuSeparator />
        <DropdownMenuLabel>二级分类</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={subCategoryLayout}
          onValueChange={(value) => onSubCategoryLayoutChange(value as SubCategoryLayout)}
        >
          {LAYOUT_OPTIONS.map((option) => (
            <DropdownMenuRadioItem key={option.value} value={option.value}>
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>

        <DropdownMenuSeparator />
        <DropdownMenuCheckboxItem
          checked={searchEnabled}
          onCheckedChange={(checked) => onSearchEnabledChange(checked === true)}
        >
          显示搜索栏
        </DropdownMenuCheckboxItem>

        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onReset}>
          <RotateCcw className='size-3.5' />
          恢复默认
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
