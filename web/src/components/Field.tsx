import type { ReactNode } from 'react'
import { CircleHelp } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

/** 标签旁的问号提示，悬浮展示补充说明。 */
export function FieldHint({ children }: { children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type='button'
          aria-label='字段说明'
          className='inline-flex shrink-0 text-muted-foreground transition hover:text-foreground'
        >
          <CircleHelp className='size-3.5' />
        </button>
      </TooltipTrigger>
      <TooltipContent side='right'>{children}</TooltipContent>
    </Tooltip>
  )
}

/** Label + control + hint, matching the shadcn look. */
export function Field({
  label,
  hint,
  htmlFor,
  children,
}: {
  label: ReactNode
  hint?: string
  htmlFor?: string
  children: ReactNode
}) {
  return (
    <div className='space-y-1.5'>
      <label htmlFor={htmlFor} className='flex items-center gap-1 text-sm font-medium leading-none'>
        {label}
      </label>
      {children}
      {hint && <p className='text-xs text-muted-foreground'>{hint}</p>}
    </div>
  )
}