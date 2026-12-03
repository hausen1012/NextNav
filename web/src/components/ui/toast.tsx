import { useEffect, useSyncExternalStore } from 'react'
import { CheckCircle2, CircleAlert, X } from 'lucide-react'
import { dismissToast, getToasts, subscribeToasts, type ToastItem } from '@/lib/toast'

const AUTO_DISMISS_MS = 3500

function ToastEntry({ item }: { item: ToastItem }) {
  useEffect(() => {
    const timer = window.setTimeout(() => dismissToast(item.id), AUTO_DISMISS_MS)
    return () => window.clearTimeout(timer)
  }, [item.id])

  const isError = item.kind === 'error'

  return (
    <div
      className='toast-entry pointer-events-auto flex w-fit max-w-sm items-start gap-2.5 rounded-lg border border-border bg-popover px-3.5 py-3 text-popover-foreground shadow-lg'
      role={isError ? 'alert' : 'status'}
    >
      {isError ? (
        <CircleAlert className='mt-0.5 size-4 shrink-0 text-destructive' />
      ) : (
        <CheckCircle2 className='mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400' />
      )}
      <p className='min-w-0 flex-1 break-words text-sm leading-5'>{item.message}</p>
      <button
        type='button'
        onClick={() => dismissToast(item.id)}
        aria-label='关闭提示'
        className='-mr-1 -mt-1 rounded p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground'
      >
        <X className='size-3.5' />
      </button>
    </div>
  )
}

export function ToastViewport() {
  const items = useSyncExternalStore(subscribeToasts, getToasts)

  return (
    <div
      className='pointer-events-none fixed inset-x-0 top-4 z-[100] flex justify-center px-4'
      aria-live='polite'
    >
      <div className='flex max-w-sm flex-col items-center gap-2'>
        {items.map((item) => (
          <ToastEntry key={item.id} item={item} />
        ))}
      </div>
    </div>
  )
}
