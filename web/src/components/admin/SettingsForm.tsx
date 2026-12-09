import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'

const selectClass =
  'flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30'

/** 设置页顶部操作栏：标题、保存状态、保存按钮与分区导航，随页面滚动吸附。 */
export function SettingsToolbar<T extends string>({
  title,
  sections,
  active,
  onSelect,
  dirty,
  saving,
}: {
  title: string
  sections: readonly { id: T; label: string }[]
  active: T
  onSelect: (id: T) => void
  dirty: boolean
  saving: boolean
}) {
  return (
    <div className='sticky top-16 z-10 space-y-3 border-b border-border/60 bg-background/95 py-3 backdrop-blur'>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <h2 className='text-lg font-semibold tracking-tight'>{title}</h2>
        <div className='flex items-center gap-3'>
          <span className='text-xs text-muted-foreground'>{dirty ? '有未保存的更改' : '所有更改已保存'}</span>
          <Button type='submit' size='sm' disabled={saving || !dirty} className='gap-1.5'>
            <Check className='size-4' />
            <span>{saving ? '保存中...' : '保存更改'}</span>
          </Button>
        </div>
      </div>

      <nav aria-label={`${title}分区`} className='flex gap-1 overflow-x-auto rounded-lg bg-muted/60 p-1'>
        {sections.map((item) => (
          <button
            key={item.id}
            type='button'
            onClick={() => onSelect(item.id)}
            aria-current={active === item.id ? 'page' : undefined}
            className={cn(
              'shrink-0 rounded-md px-3 py-1.5 text-sm transition-colors',
              active === item.id
                ? 'bg-background font-medium text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {item.label}
          </button>
        ))}
      </nav>
    </div>
  )
}

/** 分区卡片：标题 + 一句话说明 + 内容。 */
export function SettingsCard({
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

/** 分段选项组：点击整块区域即可切换，选中共用主色描边。 */
export function OptionGroup<T extends string | number>({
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
export function NativeSelect({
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
export function Toggle({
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
